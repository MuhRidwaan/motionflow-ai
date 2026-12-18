"use client"

import { useState } from "react"
import {
  Diamond,
  ImageOff,
  Lock,
  Music2,
  Plus,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react"
import { cn } from "cn"

import { useAssetPreviewUrl } from "@/hooks/use-asset-preview-url"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  ANIMATION_PRESETS,
  KEYFRAME_EASINGS,
  MAX_ELEMENT_OPACITY,
  MAX_ELEMENT_ROTATION,
  MAX_ELEMENT_SCALE,
  MAX_POSITION_FRACTION,
  MIN_CLIP_DURATION_MS,
  MIN_ELEMENT_OPACITY,
  MIN_ELEMENT_ROTATION,
  MIN_ELEMENT_SCALE,
  MIN_POSITION_FRACTION,
  buildPresetKeyframes,
  evaluateElementAtTime,
  findKeyframeAtTime,
  formatTimelineSeconds,
  removeKeyframeFromElement,
  resolveElementTiming,
  sortKeyframes,
  updateElementTransformAtTime,
  upsertKeyframeAtTime,
  type AnimationPresetId,
} from "@/lib/animation"
import {
  CHARACTER_CAST,
  CHARACTER_EFFECT_OPTIONS,
  CHARACTER_EXPRESSION_OPTIONS,
  CHARACTER_FACING_OPTIONS,
  CHARACTER_POSE_OPTIONS,
} from "@/lib/characters"
import type {
  Asset,
  CharacterEffect,
  CharacterExpression,
  CharacterFacing,
  CharacterId,
  CharacterPose,
  KeyframeEasing,
  SceneAudioElement,
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneCaptionElement,
  SceneCharacterElement,
  SceneElement,
  SceneImageElement,
  SceneTextElement,
  SceneVideoElement,
} from "@/lib/database/types"
import {
  CAPTION_ANIMATION_STYLES,
  CAPTION_FONT_OPTIONS,
  CAPTION_TEXT_ALIGN_OPTIONS,
  hexToRgba,
} from "@/lib/captions"
import {
  formatDimensions,
  formatFileSize,
  formatMediaDuration,
} from "@/lib/media/media-format"
import {
  DEFAULT_SCENE_BACKGROUND_PRESET_ID,
  MAX_BACKGROUND_OVERLAY,
  SCENE_BACKGROUND_MODES,
  SCENE_BACKGROUND_PRESETS,
  SCENE_CAMERA_MOTIONS,
  getSceneBackgroundPreset,
} from "@/lib/scene-backgrounds"
import {
  CANVAS_PRESETS,
  MAX_CANVAS_SIZE,
  MIN_CANVAS_SIZE,
  findCanvasPreset,
  isValidCanvasDimension,
} from "@/lib/scene-meta"
import {
  FONT_WEIGHT_OPTIONS,
  MAX_FONT_SIZE_RATIO,
  MIN_FONT_SIZE_RATIO,
  clamp,
  fractionToPx,
  pxToFraction,
} from "@/lib/scene-editor"

const backgroundSwatches = [
  "#ffffff",
  "#f8fafc",
  "#0f172a",
  "#1e293b",
  "#4f46e5",
  "#f43f5e",
  "#10b981",
]

function PropertiesSection({
  title,
  children,
}: {
  title: string
  children: React.ReactNode
}) {
  return (
    <section className="space-y-2.5 border-b border-border/70 px-3.5 py-3 last:border-b-0">
      <h3 className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        {title}
      </h3>
      {children}
    </section>
  )
}

function Field({
  label,
  htmlFor,
  children,
}: {
  label: string
  htmlFor: string
  children: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <label
        htmlFor={htmlFor}
        className="text-xs font-medium text-foreground"
      >
        {label}
      </label>
      {children}
    </div>
  )
}

function roundToDecimals(value: number, decimals: number): number {
  if (decimals <= 0) {
    return Math.round(value)
  }

  const factor = 10 ** decimals
  return Math.round(value * factor) / factor
}

function NumberField({
  id,
  label,
  value,
  min,
  max,
  step = 1,
  decimals = 0,
  onChange,
  suffix,
  onEditStart,
  onEditEnd,
}: {
  id: string
  label: string
  value: number
  min?: number
  max?: number
  step?: number
  decimals?: number
  onChange: (value: number) => void
  suffix?: string
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const formattedValue = String(roundToDecimals(value, decimals))
  const displayValue = draft ?? formattedValue

  function commitDraft(raw: string) {
    const trimmed = raw.trim()
    const next = Number(trimmed)

    if (trimmed !== "" && Number.isFinite(next)) {
      const aboveMin = min === undefined ? next : Math.max(next, min)
      const clamped = max === undefined ? aboveMin : Math.min(aboveMin, max)
      onChange(roundToDecimals(clamped, decimals))
    }

    setDraft(null)
  }

  return (
    <Field label={label} htmlFor={id}>
      <div className="relative">
        <Input
          id={id}
          type="number"
          value={displayValue}
          min={min}
          max={max}
          step={step}
          onFocus={() => {
            setDraft(formattedValue)
            onEditStart?.()
          }}
          onChange={(event) => {
            const raw = event.target.value
            setDraft(raw)

            if (raw.trim() === "") {
              return
            }

            const next = Number(raw)

            if (!Number.isFinite(next)) {
              return
            }

            const aboveMin = min === undefined || next >= min
            const belowMax = max === undefined || next <= max

            if (aboveMin && belowMax) {
              onChange(roundToDecimals(next, decimals))
            }
          }}
          onBlur={() => {
            if (draft !== null) {
              commitDraft(draft)
            }
            onEditEnd?.()
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur()
            } else if (event.key === "Escape") {
              setDraft(null)
              event.currentTarget.blur()
            }
          }}
          className={cn("h-8 text-xs", suffix && "pr-7")}
        />
        {suffix ? (
          <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted-foreground">
            {suffix}
          </span>
        ) : null}
      </div>
    </Field>
  )
}

function ColorField({
  id,
  label,
  value,
  onChange,
  onEditStart,
  onEditEnd,
}: {
  id: string
  label: string
  value: string
  onChange: (value: string) => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const [hexDraft, setHexDraft] = useState<string | null>(null)
  const displayHex = hexDraft ?? value

  return (
    <Field label={label} htmlFor={id}>
      <div className="flex h-8 items-center gap-2 rounded-lg border border-input px-2">
        <input
          id={id}
          type="color"
          value={value}
          onPointerDown={onEditStart}
          onFocus={onEditStart}
          onBlur={onEditEnd}
          onChange={(event) => {
            setHexDraft(null)
            onChange(event.target.value.toLowerCase())
          }}
          className="size-4 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
        />
        <input
          type="text"
          aria-label={`${label} hex value`}
          value={displayHex}
          maxLength={7}
          spellCheck={false}
          onFocus={() => {
            setHexDraft(value)
            onEditStart?.()
          }}
          onChange={(event) => {
            const raw = event.target.value
            setHexDraft(raw)

            const normalized = raw.trim().toLowerCase()
            if (/^#[0-9a-f]{6}$/.test(normalized)) {
              onChange(normalized)
            }
          }}
          onBlur={() => {
            setHexDraft(null)
            onEditEnd?.()
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur()
            } else if (event.key === "Escape") {
              setHexDraft(null)
              event.currentTarget.blur()
            }
          }}
          className="w-full min-w-0 bg-transparent font-mono text-[11px] text-muted-foreground uppercase outline-none focus:text-foreground"
        />
      </div>
    </Field>
  )
}

function DeleteElementButton({
  onDelete,
  element,
}: {
  onDelete: () => void
  element: SceneElement
}) {
  return (
    <Button
      type="button"
      variant="destructive"
      size="lg"
      onClick={onDelete}
      className="h-8 w-full gap-1.5 text-xs"
      aria-label={`Delete selected ${element.type}`}
    >
      <Trash2 className="size-3.5" />
      {element.type === "text"
        ? "Delete text"
        : element.type === "caption"
          ? "Delete caption"
          : element.type === "character"
            ? "Delete character"
            : element.type === "video"
              ? "Delete video"
              : element.type === "audio"
                ? "Delete audio"
                : "Delete image"}
    </Button>
  )
}

function SharedElementAnimationSections({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  showKeyframes = true,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  showKeyframes?: boolean
  onSeek: (timeMs: number) => void
  onChange: (element: SceneElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const evaluated = evaluateElementAtTime(element, playheadMs, sceneDurationMs)
  const keyframes = sortKeyframes(element.keyframes)
  const activeKeyframe = findKeyframeAtTime(keyframes, playheadMs)
  const timing = resolveElementTiming(element, sceneDurationMs)

  const x = fractionToPx(evaluated.x, canvasWidth)
  const y = fractionToPx(evaluated.y, canvasHeight)
  const minX = Math.round(canvasWidth * MIN_POSITION_FRACTION)
  const maxX = Math.round(canvasWidth * MAX_POSITION_FRACTION)
  const minY = Math.round(canvasHeight * MIN_POSITION_FRACTION)
  const maxY = Math.round(canvasHeight * MAX_POSITION_FRACTION)

  function updateTransform(
    patch: Parameters<typeof updateElementTransformAtTime>[3]
  ) {
    onChange(
      updateElementTransformAtTime(element, playheadMs, sceneDurationMs, patch)
    )
  }

  function handleAddOrUpdateKeyframe() {
    const result = upsertKeyframeAtTime(element, playheadMs, sceneDurationMs)
    onChange(result.element)
    onSeek(result.keyframe.timeMs)
  }

  function handleRemoveActiveKeyframe() {
    if (!activeKeyframe) {
      return
    }

    onChange(removeKeyframeFromElement(element, activeKeyframe.id))
  }

  return (
    <>
      <PropertiesSection title="Position & transform">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted-foreground">
            At {formatTimelineSeconds(playheadMs)}
          </span>
          <Badge variant={activeKeyframe ? "indigo" : "outline"}>
            {activeKeyframe
              ? "Keyframe"
              : keyframes.length > 0
                ? "Interpolated"
                : "Static"}
          </Badge>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="element-x"
            label="X"
            value={x}
            min={minX}
            max={maxX}
            suffix="px"
            onChange={(next) =>
              updateTransform({
                x: clamp(
                  pxToFraction(next, canvasWidth),
                  MIN_POSITION_FRACTION,
                  MAX_POSITION_FRACTION
                ),
              })
            }
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-y"
            label="Y"
            value={y}
            min={minY}
            max={maxY}
            suffix="px"
            onChange={(next) =>
              updateTransform({
                y: clamp(
                  pxToFraction(next, canvasHeight),
                  MIN_POSITION_FRACTION,
                  MAX_POSITION_FRACTION
                ),
              })
            }
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          <NumberField
            id="element-scale"
            label="Scale"
            value={evaluated.scale}
            min={MIN_ELEMENT_SCALE}
            max={MAX_ELEMENT_SCALE}
            step={0.1}
            decimals={2}
            suffix="×"
            onChange={(scale) => updateTransform({ scale })}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-opacity"
            label="Opacity"
            value={evaluated.opacity}
            min={MIN_ELEMENT_OPACITY}
            max={MAX_ELEMENT_OPACITY}
            step={0.05}
            decimals={2}
            onChange={(opacity) => updateTransform({ opacity })}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-rotation"
            label="Rotate"
            value={Math.round(evaluated.rotation)}
            min={MIN_ELEMENT_ROTATION}
            max={MAX_ELEMENT_ROTATION}
            step={1}
            suffix="°"
            onChange={(rotation) => updateTransform({ rotation })}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>
      </PropertiesSection>

      {showKeyframes ? (
        <PropertiesSection title="Motion & keyframes">
          <div className="space-y-1.5">
            <label
              htmlFor="element-motion-preset"
              className="text-xs font-medium text-foreground"
            >
              Quick animation preset
            </label>
            <select
              id="element-motion-preset"
              defaultValue=""
              onChange={(event) => {
                const value = event.target.value as AnimationPresetId | ""
                if (!value) {
                  return
                }

                const nextKeyframes = buildPresetKeyframes(
                  element,
                  value,
                  sceneDurationMs,
                  { holdAtEnd: element.type === "character" }
                )
                onChange({
                  ...element,
                  keyframes: nextKeyframes,
                })
                event.target.value = ""
              }}
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              <option value="" disabled>
                Choose preset to apply…
              </option>
              {ANIMATION_PRESETS.map((preset) => (
                <option key={preset.value} value={preset.value}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddOrUpdateKeyframe}
              className="h-8 flex-1 gap-1.5 text-xs"
            >
              <Plus className="size-3.5 text-indigo-600" />
              {activeKeyframe ? "Update keyframe" : "Add keyframe"}
            </Button>
            {activeKeyframe ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleRemoveActiveKeyframe}
                aria-label="Delete keyframe at playhead"
                className="h-8 px-2.5 text-xs text-rose-600 hover:text-rose-700"
              >
                <Trash2 className="size-3.5" />
              </Button>
            ) : null}
          </div>

          {activeKeyframe ? (
            <Field label="Keyframe easing" htmlFor="keyframe-easing">
              <select
                id="keyframe-easing"
                value={activeKeyframe.easing ?? "linear"}
                onChange={(event) => {
                  const easing = event.target.value as KeyframeEasing
                  onChange({
                    ...element,
                    keyframes: keyframes.map((kf) =>
                      kf.id === activeKeyframe.id ? { ...kf, easing } : kf
                    ),
                  })
                }}
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
              >
                {KEYFRAME_EASINGS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </Field>
          ) : null}

          {keyframes.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {keyframes.map((keyframe) => {
                const isActive = activeKeyframe?.id === keyframe.id
                return (
                  <button
                    key={keyframe.id}
                    type="button"
                    onClick={() => onSeek(keyframe.timeMs)}
                    className={cn(
                      "inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[10px] font-medium transition-colors",
                      isActive
                        ? "border-indigo-400 bg-indigo-50 text-indigo-700"
                        : "border-border bg-white text-muted-foreground hover:border-indigo-200 hover:text-foreground"
                    )}
                  >
                    <Diamond className="size-2.5 fill-current" />
                    {formatTimelineSeconds(keyframe.timeMs)}
                  </button>
                )
              })}
            </div>
          ) : (
            <p className="text-[11px] text-muted-foreground">
              Pick a quick preset or add keyframes at different times to animate
              position, scale, opacity, or rotation.
            </p>
          )}
        </PropertiesSection>
      ) : null}

      <PropertiesSection title="Clip timing">
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="element-start-time"
            label="Start"
            value={timing.startTimeMs / 1000}
            min={0}
            max={(timing.endTimeMs - MIN_CLIP_DURATION_MS) / 1000}
            step={0.1}
            decimals={2}
            suffix="s"
            onChange={(seconds) => {
              const nextStartMs = clamp(
                Math.round(seconds * 1000),
                0,
                Math.max(0, timing.endTimeMs - MIN_CLIP_DURATION_MS)
              )
              onChange({
                ...element,
                startTimeMs: nextStartMs,
                endTimeMs: timing.endTimeMs,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-end-time"
            label="End"
            value={timing.endTimeMs / 1000}
            min={(timing.startTimeMs + MIN_CLIP_DURATION_MS) / 1000}
            max={sceneDurationMs / 1000}
            step={0.1}
            decimals={2}
            suffix="s"
            onChange={(seconds) => {
              const nextEndMs = clamp(
                Math.round(seconds * 1000),
                timing.startTimeMs + MIN_CLIP_DURATION_MS,
                sceneDurationMs
              )
              onChange({
                ...element,
                startTimeMs: timing.startTimeMs,
                endTimeMs: nextEndMs,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>
      </PropertiesSection>

      <PropertiesSection title="Actions">
        <DeleteElementButton element={element} onDelete={onDelete} />
      </PropertiesSection>
    </>
  )
}

function TextElementProperties({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneTextElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  onSeek: (timeMs: number) => void
  onChange: (element: SceneTextElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const width = fractionToPx(element.width, canvasWidth)
  const fontSize = fractionToPx(element.fontSize, canvasWidth)

  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Text">
        <Field label="Content" htmlFor="element-text">
          <Textarea
            id="element-text"
            value={element.text}
            onChange={(event) =>
              onChange({ ...element, text: event.target.value })
            }
            onFocus={onEditStart}
            onBlur={onEditEnd}
            rows={3}
            maxLength={2000}
            placeholder="Type your text..."
            className="min-h-16 text-xs"
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <ColorField
            id="element-color"
            label="Color"
            value={element.color}
            onChange={(color) => onChange({ ...element, color })}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-font-size"
            label="Font size"
            value={fontSize}
            min={1}
            max={Math.round(canvasWidth * MAX_FONT_SIZE_RATIO)}
            suffix="px"
            onChange={(next) =>
              onChange({
                ...element,
                fontSize: clamp(
                  pxToFraction(next, canvasWidth),
                  MIN_FONT_SIZE_RATIO,
                  MAX_FONT_SIZE_RATIO
                ),
              })
            }
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Weight" htmlFor="element-font-weight">
            <select
              id="element-font-weight"
              value={element.fontWeight}
              onChange={(event) =>
                onChange({ ...element, fontWeight: Number(event.target.value) })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {FONT_WEIGHT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>

          <NumberField
            id="element-width"
            label="Box width"
            value={width}
            min={1}
            max={canvasWidth}
            suffix="px"
            onChange={(next) => {
              const nextWidth = clamp(
                pxToFraction(next, canvasWidth),
                0.05,
                1
              )

              onChange({
                ...element,
                width: nextWidth,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Align" htmlFor="element-text-align">
            <select
              id="element-text-align"
              value={element.textAlign ?? "left"}
              onChange={(event) =>
                onChange({
                  ...element,
                  textAlign: event.target
                    .value as SceneCaptionElement["textAlign"],
                })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CAPTION_TEXT_ALIGN_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Title pill" htmlFor="element-text-pill">
            <Button
              id="element-text-pill"
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={element.backgroundEnabled === true}
              onClick={() =>
                onChange({
                  ...element,
                  backgroundEnabled: !element.backgroundEnabled,
                })
              }
              className="h-8 w-full justify-start text-xs"
            >
              {element.backgroundEnabled ? "Backdrop: on" : "Backdrop: off"}
            </Button>
          </Field>
        </div>

        {element.backgroundEnabled ? (
          <ColorField
            id="element-text-background-color"
            label="Backdrop color"
            value={element.backgroundColor ?? "#0f172a"}
            onChange={(backgroundColor) =>
              onChange({ ...element, backgroundColor })
            }
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        ) : null}
      </PropertiesSection>

      <SharedElementAnimationSections
        element={element}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        onSeek={onSeek}
        onChange={(updated) => onChange(updated as SceneTextElement)}
        onDelete={onDelete}
        onEditStart={onEditStart}
        onEditEnd={onEditEnd}
      />
    </div>
  )
}

function CharacterElementProperties({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneCharacterElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  onSeek: (timeMs: number) => void
  onChange: (element: SceneCharacterElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Character">
        <Field label="Cast preset" htmlFor="character-id">
          <select
            id="character-id"
            value={element.characterId}
            onChange={(event) =>
              onChange({
                ...element,
                characterId: event.target.value as CharacterId,
              })
            }
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
          >
            {CHARACTER_CAST.map((item) => (
              <option key={item.id} value={item.id}>
                {item.name} — {item.role}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Pose" htmlFor="character-pose">
            <select
              id="character-pose"
              value={element.pose}
              onChange={(event) =>
                onChange({
                  ...element,
                  pose: event.target.value as CharacterPose,
                })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_POSE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Expression" htmlFor="character-expression">
            <select
              id="character-expression"
              value={element.expression}
              onChange={(event) =>
                onChange({
                  ...element,
                  expression: event.target.value as CharacterExpression,
                })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_EXPRESSION_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Facing" htmlFor="character-facing">
            <select
              id="character-facing"
              value={element.facing}
              onChange={(event) =>
                onChange({
                  ...element,
                  facing: event.target.value as CharacterFacing,
                })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_FACING_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Emotion icon" htmlFor="character-effect">
            <select
              id="character-effect"
              value={element.effect}
              onChange={(event) =>
                onChange({
                  ...element,
                  effect: event.target.value as CharacterEffect,
                })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_EFFECT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={element.talking}
          onClick={() => onChange({ ...element, talking: !element.talking })}
          className="h-8 w-full justify-start text-xs"
        >
          {element.talking
            ? "Talking mouth animation: on"
            : "Talking mouth animation: off"}
        </Button>

        <Field label="Speech bubble (optional)" htmlFor="character-bubble">
          <Input
            id="character-bubble"
            value={element.speechBubble ?? ""}
            maxLength={140}
            placeholder="Halo semuanya!"
            onFocus={onEditStart}
            onBlur={onEditEnd}
            onChange={(event) =>
              onChange({
                ...element,
                speechBubble: event.target.value,
              })
            }
            className="h-8 text-xs"
          />
        </Field>
      </PropertiesSection>

      <SharedElementAnimationSections
        element={element}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        onSeek={onSeek}
        onChange={(updated) => onChange(updated as SceneCharacterElement)}
        onDelete={onDelete}
        onEditStart={onEditStart}
        onEditEnd={onEditEnd}
      />
    </div>
  )
}

function ImageElementProperties({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  asset,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneImageElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  asset: Asset | null
  onSeek: (timeMs: number) => void
  onChange: (element: SceneImageElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const width = fractionToPx(element.width, canvasWidth)
  const height = fractionToPx(element.height, canvasHeight)

  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Image">
        {asset ? (
          <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
            <p className="truncate text-xs font-medium text-foreground">
              {asset.name}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {formatDimensions(asset.width, asset.height)} ·{" "}
              {formatFileSize(asset.size)}
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
            <ImageOff className="mt-0.5 size-3.5 shrink-0" />
            <span>
              This media is no longer in the project library. Delete the element
              or add the image again.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="element-width"
            label="Width"
            value={width}
            min={1}
            max={canvasWidth}
            suffix="px"
            onChange={(next) => {
              const nextWidth = clamp(
                pxToFraction(next, canvasWidth),
                0.02,
                1
              )

              onChange({
                ...element,
                width: nextWidth,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-height"
            label="Height"
            value={height}
            min={1}
            max={canvasHeight}
            suffix="px"
            onChange={(next) => {
              const nextHeight = clamp(
                pxToFraction(next, canvasHeight),
                0.02,
                1
              )

              onChange({
                ...element,
                height: nextHeight,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>
      </PropertiesSection>

      <SharedElementAnimationSections
        element={element}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        onSeek={onSeek}
        onChange={(updated) => onChange(updated as SceneImageElement)}
        onDelete={onDelete}
        onEditStart={onEditStart}
        onEditEnd={onEditEnd}
      />
    </div>
  )
}

function VideoElementProperties({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  asset,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneVideoElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  asset: Asset | null
  onSeek: (timeMs: number) => void
  onChange: (element: SceneVideoElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const width = fractionToPx(element.width, canvasWidth)
  const height = fractionToPx(element.height, canvasHeight)
  const volume = clamp(element.volume ?? 1, 0, 1)
  const muted = element.muted !== false

  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Video">
        {asset ? (
          <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
            <p className="truncate text-xs font-medium text-foreground">
              {asset.name}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {formatDimensions(asset.width, asset.height)} ·{" "}
              {formatFileSize(asset.size)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Original duration {formatMediaDuration(asset.duration)}
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
            <ImageOff className="mt-0.5 size-3.5 shrink-0" />
            <span>
              This video is no longer in the project library. Delete the element
              or add the video again.
            </span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="element-width"
            label="Width"
            value={width}
            min={1}
            max={canvasWidth}
            suffix="px"
            onChange={(next) => {
              const nextWidth = clamp(
                pxToFraction(next, canvasWidth),
                0.02,
                1
              )

              onChange({
                ...element,
                width: nextWidth,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="element-height"
            label="Height"
            value={height}
            min={1}
            max={canvasHeight}
            suffix="px"
            onChange={(next) => {
              const nextHeight = clamp(
                pxToFraction(next, canvasHeight),
                0.02,
                1
              )

              onChange({
                ...element,
                height: nextHeight,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>
      </PropertiesSection>

      <PropertiesSection title="Playback audio">
        <Field label="Volume" htmlFor="element-volume">
          <div className="flex items-center gap-2">
            <input
              id="element-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(volume * 100)}
              onChange={(event) =>
                onChange({
                  ...element,
                  volume: Number(event.target.value) / 100,
                })
              }
              onFocus={onEditStart}
              onBlur={onEditEnd}
              className="h-1.5 flex-1 cursor-pointer accent-indigo-600"
            />
            <span className="w-9 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </Field>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={muted}
          onClick={() => onChange({ ...element, muted: !muted })}
          className="h-8 w-full justify-start gap-1.5 text-xs"
        >
          {muted ? (
            <VolumeX className="size-3.5 text-rose-600" />
          ) : (
            <Volume2 className="size-3.5 text-emerald-600" />
          )}
          {muted ? "Muted" : "Sound on"}
        </Button>

        <p className="text-[11px] text-muted-foreground">
          Videos are muted by default. Unmute to hear audio during preview
          playback. Mute overrides the volume level.
        </p>
      </PropertiesSection>

      <SharedElementAnimationSections
        element={element}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        onSeek={onSeek}
        onChange={(updated) => onChange(updated as SceneVideoElement)}
        onDelete={onDelete}
        onEditStart={onEditStart}
        onEditEnd={onEditEnd}
      />
    </div>
  )
}

function AudioElementProperties({
  element,
  sceneDurationMs,
  asset,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneAudioElement
  sceneDurationMs: number
  asset: Asset | null
  onChange: (element: SceneAudioElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const volume = clamp(element.volume ?? 1, 0, 1)
  const muted = element.muted === true
  const timing = resolveElementTiming(element, sceneDurationMs)
  const clipDurationMs = timing.endTimeMs - timing.startTimeMs

  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Audio">
        {asset ? (
          <div className="rounded-lg border border-border bg-muted/20 px-2.5 py-2">
            <p className="flex items-center gap-1.5 truncate text-xs font-medium text-foreground">
              <Music2 className="size-3.5 shrink-0 text-violet-600" />
              {asset.name}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {formatFileSize(asset.size)} · Original duration{" "}
              {formatMediaDuration(asset.duration)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Scene clip {formatTimelineSeconds(clipDurationMs)}
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[11px] text-amber-800">
            <ImageOff className="mt-0.5 size-3.5 shrink-0" />
            <span>
              This audio is no longer in the project library. Delete the element
              or add the audio again.
            </span>
          </div>
        )}
      </PropertiesSection>

      <PropertiesSection title="Playback audio">
        <Field label="Volume" htmlFor="audio-element-volume">
          <div className="flex items-center gap-2">
            <input
              id="audio-element-volume"
              type="range"
              min={0}
              max={100}
              step={1}
              value={Math.round(volume * 100)}
              onChange={(event) =>
                onChange({
                  ...element,
                  volume: Number(event.target.value) / 100,
                })
              }
              onFocus={onEditStart}
              onBlur={onEditEnd}
              className="h-1.5 flex-1 cursor-pointer accent-indigo-600"
            />
            <span className="w-9 text-right font-mono text-[11px] text-muted-foreground tabular-nums">
              {Math.round(volume * 100)}%
            </span>
          </div>
        </Field>

        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={muted}
          onClick={() => onChange({ ...element, muted: !muted })}
          className="h-8 w-full justify-start gap-1.5 text-xs"
        >
          {muted ? (
            <VolumeX className="size-3.5 text-rose-600" />
          ) : (
            <Volume2 className="size-3.5 text-emerald-600" />
          )}
          {muted ? "Muted" : "Sound on"}
        </Button>

        <p className="text-[11px] text-muted-foreground">
          Audio plays in sync with the timeline. Mute overrides the volume level.
        </p>
      </PropertiesSection>

      <PropertiesSection title="Clip timing">
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="audio-element-start-time"
            label="Start"
            value={timing.startTimeMs / 1000}
            min={0}
            max={(timing.endTimeMs - MIN_CLIP_DURATION_MS) / 1000}
            step={0.1}
            decimals={2}
            suffix="s"
            onChange={(seconds) => {
              const nextStartMs = clamp(
                Math.round(seconds * 1000),
                0,
                Math.max(0, timing.endTimeMs - MIN_CLIP_DURATION_MS)
              )
              onChange({
                ...element,
                startTimeMs: nextStartMs,
                endTimeMs: timing.endTimeMs,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="audio-element-end-time"
            label="End"
            value={timing.endTimeMs / 1000}
            min={(timing.startTimeMs + MIN_CLIP_DURATION_MS) / 1000}
            max={sceneDurationMs / 1000}
            step={0.1}
            decimals={2}
            suffix="s"
            onChange={(seconds) => {
              const nextEndMs = clamp(
                Math.round(seconds * 1000),
                timing.startTimeMs + MIN_CLIP_DURATION_MS,
                sceneDurationMs
              )
              onChange({
                ...element,
                startTimeMs: timing.startTimeMs,
                endTimeMs: nextEndMs,
              })
            }}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>
      </PropertiesSection>

      <PropertiesSection title="Actions">
        <DeleteElementButton element={element} onDelete={onDelete} />
      </PropertiesSection>
    </div>
  )
}

function CaptionElementProperties({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneCaptionElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  onSeek: (timeMs: number) => void
  onChange: (element: SceneCaptionElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const width = fractionToPx(element.width, canvasWidth)
  const fontSize = fractionToPx(element.fontSize, canvasWidth)
  const previewFontSize = clamp(
    Math.round(element.fontSize * canvasWidth * 0.28),
    12,
    22
  )

  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Caption">
        <Field label="Text" htmlFor="element-caption-text">
          <Textarea
            id="element-caption-text"
            value={element.text}
            onChange={(event) =>
              onChange({ ...element, text: event.target.value })
            }
            onFocus={onEditStart}
            onBlur={onEditEnd}
            rows={3}
            maxLength={2000}
            placeholder="Type the subtitle for this cue..."
            className="min-h-16 text-xs"
          />
        </Field>

        <Field label="Animation style" htmlFor="element-caption-animation">
          <select
            id="element-caption-animation"
            value={element.animationStyle}
            onChange={(event) =>
              onChange({
                ...element,
                animationStyle: event.target
                  .value as SceneCaptionElement["animationStyle"],
              })
            }
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
          >
            {CAPTION_ANIMATION_STYLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <p className="text-[11px] text-muted-foreground">
          {
            CAPTION_ANIMATION_STYLES.find(
              (option) => option.value === element.animationStyle
            )?.description
          }
        </p>

        <div
          className="rounded-lg border border-border p-2.5 text-center"
          style={{
            backgroundColor: element.backgroundEnabled
              ? hexToRgba(element.backgroundColor, 0.82)
              : "#0f172a",
          }}
        >
          <span
            style={{
              color: element.color,
              fontFamily: element.fontFamily,
              fontSize: `${previewFontSize}px`,
              fontWeight: element.fontWeight,
              lineHeight: 1.2,
            }}
          >
            {element.text.trim() || "Caption preview"}
          </span>
        </div>
      </PropertiesSection>

      <PropertiesSection title="Typography">
        <Field label="Font family" htmlFor="element-caption-font-family">
          <select
            id="element-caption-font-family"
            value={element.fontFamily}
            onChange={(event) =>
              onChange({ ...element, fontFamily: event.target.value })
            }
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
          >
            {CAPTION_FONT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="element-caption-font-size"
            label="Font size"
            value={fontSize}
            min={1}
            max={Math.round(canvasWidth * MAX_FONT_SIZE_RATIO)}
            suffix="px"
            onChange={(next) =>
              onChange({
                ...element,
                fontSize: clamp(
                  pxToFraction(next, canvasWidth),
                  MIN_FONT_SIZE_RATIO,
                  MAX_FONT_SIZE_RATIO
                ),
              })
            }
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />

          <Field label="Weight" htmlFor="element-caption-font-weight">
            <select
              id="element-caption-font-weight"
              value={element.fontWeight}
              onChange={(event) =>
                onChange({ ...element, fontWeight: Number(event.target.value) })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {FONT_WEIGHT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Text align" htmlFor="element-caption-align">
            <select
              id="element-caption-align"
              value={element.textAlign}
              onChange={(event) =>
                onChange({
                  ...element,
                  textAlign: event.target
                    .value as SceneCaptionElement["textAlign"],
                })
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CAPTION_TEXT_ALIGN_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </Field>

          <NumberField
            id="element-caption-width"
            label="Box width"
            value={width}
            min={1}
            max={canvasWidth}
            suffix="px"
            onChange={(next) =>
              onChange({
                ...element,
                width: clamp(pxToFraction(next, canvasWidth), 0.05, 1),
              })
            }
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>
      </PropertiesSection>

      <PropertiesSection title="Colors & background">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-pressed={element.backgroundEnabled}
          onClick={() =>
            onChange({
              ...element,
              backgroundEnabled: !element.backgroundEnabled,
            })
          }
          className="h-8 w-full justify-start gap-1.5 text-xs"
        >
          {element.backgroundEnabled
            ? "Background box: on"
            : "Background box: off"}
        </Button>

        <ColorField
          id="element-caption-color"
          label="Text color"
          value={element.color}
          onChange={(color) => onChange({ ...element, color })}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />

        <ColorField
          id="element-caption-background-color"
          label="Background color"
          value={element.backgroundColor}
          onChange={(backgroundColor) =>
            onChange({ ...element, backgroundColor })
          }
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />

        <ColorField
          id="element-caption-highlight-color"
          label="Highlight color"
          value={element.highlightColor}
          onChange={(highlightColor) =>
            onChange({ ...element, highlightColor })
          }
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />

        <p className="text-[11px] text-muted-foreground">
          Highlight color is used by karaoke and highlight styles. Caption word
          timing follows the cue start and end automatically.
        </p>
      </PropertiesSection>

      <SharedElementAnimationSections
        element={element}
        canvasWidth={canvasWidth}
        canvasHeight={canvasHeight}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        showKeyframes={false}
        onSeek={onSeek}
        onChange={(updated) => onChange(updated as SceneCaptionElement)}
        onDelete={onDelete}
        onEditStart={onEditStart}
        onEditEnd={onEditEnd}
      />
    </div>
  )
}

export function SceneElementProperties({
  element,
  canvasWidth,
  canvasHeight,
  playheadMs,
  sceneDurationMs,
  asset,
  onSeek,
  onChange,
  onDelete,
  onEditStart,
  onEditEnd,
}: {
  element: SceneElement
  canvasWidth: number
  canvasHeight: number
  playheadMs: number
  sceneDurationMs: number
  asset: Asset | null
  onSeek: (timeMs: number) => void
  onChange: (element: SceneElement) => void
  onDelete: () => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const locked = element.locked === true

  return (
    <fieldset
      disabled={locked}
      className="m-0 min-w-0 border-0 p-0 disabled:opacity-100"
    >
      {locked ? (
        <div className="flex items-start gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2.5 text-[11px] text-amber-800">
          <Lock className="mt-0.5 size-3.5 shrink-0" />
          <span>
            This layer is locked. Unlock it from the Layers panel to edit it.
          </span>
        </div>
      ) : null}

      {element.type === "text" ? (
        <TextElementProperties
          element={element}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          playheadMs={playheadMs}
          sceneDurationMs={sceneDurationMs}
          onSeek={onSeek}
          onChange={onChange}
          onDelete={onDelete}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />
      ) : element.type === "caption" ? (
        <CaptionElementProperties
          element={element}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          playheadMs={playheadMs}
          sceneDurationMs={sceneDurationMs}
          onSeek={onSeek}
          onChange={onChange}
          onDelete={onDelete}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />
      ) : element.type === "character" ? (
        <CharacterElementProperties
          element={element}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          playheadMs={playheadMs}
          sceneDurationMs={sceneDurationMs}
          onSeek={onSeek}
          onChange={onChange}
          onDelete={onDelete}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />
      ) : element.type === "video" ? (
        <VideoElementProperties
          element={element}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          playheadMs={playheadMs}
          sceneDurationMs={sceneDurationMs}
          asset={asset}
          onSeek={onSeek}
          onChange={onChange}
          onDelete={onDelete}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />
      ) : element.type === "audio" ? (
        <AudioElementProperties
          element={element}
          sceneDurationMs={sceneDurationMs}
          asset={asset}
          onChange={onChange}
          onDelete={onDelete}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />
      ) : (
        <ImageElementProperties
          element={element}
          canvasWidth={canvasWidth}
          canvasHeight={canvasHeight}
          playheadMs={playheadMs}
          sceneDurationMs={sceneDurationMs}
          asset={asset}
          onSeek={onSeek}
          onChange={onChange}
          onDelete={onDelete}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />
      )}
    </fieldset>
  )
}

function BackgroundImageThumb({ asset }: { asset: Asset }) {
  const { status, url } = useAssetPreviewUrl(asset)

  if (status === "ready" && url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt=""
        draggable={false}
        className="absolute inset-0 size-full object-cover"
      />
    )
  }

  return (
    <span className="absolute inset-0 flex items-center justify-center bg-slate-800 text-[9px] text-slate-300">
      {status === "error" ? "Missing" : "Loading"}
    </span>
  )
}

export function SceneCanvasSettings({
  backgroundColor,
  backgroundMode,
  backgroundPresetId,
  backgroundAssetId,
  backgroundOverlay,
  cameraMotion,
  imageAssets,
  canvasWidth,
  canvasHeight,
  onBackgroundColorChange,
  onBackgroundModeChange,
  onBackgroundPresetChange,
  onBackgroundAssetChange,
  onBackgroundOverlayChange,
  onCameraMotionChange,
  onCanvasSizeChange,
  onEditStart,
  onEditEnd,
}: {
  backgroundColor: string
  backgroundMode: SceneBackgroundMode
  backgroundPresetId?: SceneBackgroundPresetId
  backgroundAssetId?: string
  backgroundOverlay: number
  cameraMotion: SceneCameraMotion
  imageAssets: Asset[]
  canvasWidth: number
  canvasHeight: number
  onBackgroundColorChange: (color: string) => void
  onBackgroundModeChange: (mode: SceneBackgroundMode) => void
  onBackgroundPresetChange: (presetId: SceneBackgroundPresetId) => void
  onBackgroundAssetChange: (assetId: string | null) => void
  onBackgroundOverlayChange: (overlay: number) => void
  onCameraMotionChange: (motion: SceneCameraMotion) => void
  onCanvasSizeChange: (width: number, height: number) => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const preset = findCanvasPreset(canvasWidth, canvasHeight)
  const presetValue = preset
    ? `${preset.width}x${preset.height}`
    : "custom"
  const canvasValid =
    isValidCanvasDimension(canvasWidth) &&
    isValidCanvasDimension(canvasHeight)
  const activePreset = getSceneBackgroundPreset(
    backgroundPresetId ?? DEFAULT_SCENE_BACKGROUND_PRESET_ID
  )
  const activeCamera =
    SCENE_CAMERA_MOTIONS.find((option) => option.value === cameraMotion) ??
    SCENE_CAMERA_MOTIONS[0]

  return (
    <div className="divide-y divide-border/70">
      <PropertiesSection title="Scene canvas">
        <ColorField
          id="scene-background"
          label="Background"
          value={backgroundColor}
          onChange={onBackgroundColorChange}
          onEditStart={onEditStart}
          onEditEnd={onEditEnd}
        />

        <div className="flex flex-wrap gap-1.5">
          {backgroundSwatches.map((color) => (
            <button
              key={color}
              type="button"
              onClick={() => onBackgroundColorChange(color)}
              aria-label={`Set background to ${color}`}
              aria-pressed={backgroundColor === color}
              className={cn(
                "size-6 rounded-md border transition-transform hover:scale-110",
                backgroundColor === color
                  ? "border-indigo-500 ring-2 ring-indigo-200"
                  : "border-border"
              )}
              style={{ backgroundColor: color }}
            />
          ))}
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-medium text-foreground">
            Background style
          </span>
          <div
            className="grid grid-cols-3 gap-1.5"
            role="group"
            aria-label="Background style"
          >
            {SCENE_BACKGROUND_MODES.map((option) => (
              <button
                key={option.value}
                type="button"
                title={option.description}
                aria-pressed={backgroundMode === option.value}
                onClick={() => onBackgroundModeChange(option.value)}
                className={cn(
                  "h-8 rounded-lg border text-xs font-medium transition-colors",
                  backgroundMode === option.value
                    ? "border-indigo-500 bg-indigo-50 text-indigo-700"
                    : "border-border text-muted-foreground hover:bg-muted/50"
                )}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {backgroundMode === "preset" ? (
          <div className="space-y-1.5">
            <div
              className="grid grid-cols-3 gap-2"
              role="group"
              aria-label="Background presets"
            >
              {SCENE_BACKGROUND_PRESETS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  title={option.description}
                  aria-label={`Use ${option.label} background`}
                  aria-pressed={activePreset?.id === option.id}
                  onClick={() => onBackgroundPresetChange(option.id)}
                  className={cn(
                    "overflow-hidden rounded-lg border text-left transition-all",
                    activePreset?.id === option.id
                      ? "border-indigo-500 ring-2 ring-indigo-200"
                      : "border-border hover:border-indigo-300"
                  )}
                >
                  <span
                    className="block h-11 w-full"
                    style={option.backgroundStyle}
                  />
                  <span className="block truncate bg-white px-1.5 py-1 text-[10px] font-medium text-foreground">
                    {option.label}
                  </span>
                </button>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">
              {activePreset?.description ?? "Choose a preset backdrop."}
            </p>
          </div>
        ) : null}

        {backgroundMode === "image" ? (
          <div className="space-y-2.5">
            {imageAssets.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-2.5 py-2 text-[11px] leading-relaxed text-muted-foreground">
                No image media in this project yet. Upload an image from the
                project Media Library, then pick it here.
              </p>
            ) : (
              <div
                className="grid grid-cols-3 gap-2"
                role="group"
                aria-label="Background images"
              >
                {imageAssets.map((asset) => (
                  <button
                    key={asset.id}
                    type="button"
                    title={asset.name}
                    aria-label={`Use image ${asset.name} as background`}
                    aria-pressed={backgroundAssetId === asset.id}
                    onClick={() => onBackgroundAssetChange(asset.id)}
                    className={cn(
                      "relative h-14 overflow-hidden rounded-lg border bg-slate-900 transition-all",
                      backgroundAssetId === asset.id
                        ? "border-indigo-500 ring-2 ring-indigo-200"
                        : "border-border hover:border-indigo-300"
                    )}
                  >
                    <BackgroundImageThumb asset={asset} />
                  </button>
                ))}
              </div>
            )}

            <Field
              label={`Image overlay · ${Math.round(backgroundOverlay * 100)}%`}
              htmlFor="background-overlay"
            >
              <input
                id="background-overlay"
                type="range"
                min={0}
                max={MAX_BACKGROUND_OVERLAY}
                step={0.05}
                value={backgroundOverlay}
                onPointerDown={onEditStart}
                onPointerUp={onEditEnd}
                onPointerCancel={onEditEnd}
                onBlur={onEditEnd}
                onChange={(event) =>
                  onBackgroundOverlayChange(Number(event.target.value))
                }
                className="h-1.5 w-full cursor-pointer accent-indigo-600"
              />
            </Field>
            <p className="text-[11px] text-muted-foreground">
              Darkens the image so characters and text stay readable.
            </p>
          </div>
        ) : null}

        <Field label="Size preset" htmlFor="canvas-preset">
          <select
            id="canvas-preset"
            value={presetValue}
            onChange={(event) => {
              const next = CANVAS_PRESETS.find(
                (option) =>
                  `${option.width}x${option.height}` === event.target.value
              )

              if (next) {
                onCanvasSizeChange(next.width, next.height)
              }
            }}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
          >
            {presetValue === "custom" ? (
              <option value="custom">Custom</option>
            ) : null}
            {CANVAS_PRESETS.map((option) => (
              <option
                key={option.label}
                value={`${option.width}x${option.height}`}
              >
                {option.label} · {option.width}×{option.height}
              </option>
            ))}
          </select>
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <NumberField
            id="canvas-width"
            label="Width"
            value={canvasWidth}
            min={MIN_CANVAS_SIZE}
            max={MAX_CANVAS_SIZE}
            suffix="px"
            onChange={(next) => onCanvasSizeChange(next, canvasHeight)}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
          <NumberField
            id="canvas-height"
            label="Height"
            value={canvasHeight}
            min={MIN_CANVAS_SIZE}
            max={MAX_CANVAS_SIZE}
            suffix="px"
            onChange={(next) => onCanvasSizeChange(canvasWidth, next)}
            onEditStart={onEditStart}
            onEditEnd={onEditEnd}
          />
        </div>

        {!canvasValid ? (
          <p className="text-[11px] text-rose-600">
            Canvas width and height must be whole numbers between{" "}
            {MIN_CANVAS_SIZE} and {MAX_CANVAS_SIZE} pixels.
          </p>
        ) : (
          <p className="text-[11px] text-muted-foreground">
            {canvasWidth}×{canvasHeight} · aspect{" "}
            {(canvasWidth / canvasHeight).toFixed(2)}:1. Element positions scale
            with the canvas.
          </p>
        )}
      </PropertiesSection>

      <PropertiesSection title="Camera motion">
        <Field label="Scene camera" htmlFor="scene-camera-motion">
          <select
            id="scene-camera-motion"
            value={cameraMotion}
            onChange={(event) => {
              const next = SCENE_CAMERA_MOTIONS.find(
                (option) => option.value === event.target.value
              )

              if (next) {
                onCameraMotionChange(next.value)
              }
            }}
            className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
          >
            {SCENE_CAMERA_MOTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <p className="text-[11px] text-muted-foreground">
          {activeCamera.description} Camera motion moves the whole frame
          (background and all layers) during playback and project preview.
        </p>
      </PropertiesSection>
    </div>
  )
}
