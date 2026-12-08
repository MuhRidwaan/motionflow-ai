"use client"

import { useMemo, useRef, useState } from "react"
import {
  Image as ImageIcon,
  Pause,
  Play,
  Plus,
  SkipBack,
  Trash2,
  Type,
  Video as VideoIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  KEYFRAME_SNAP_MS,
  MIN_CLIP_DURATION_MS,
  findKeyframeAtTime,
  formatTimelineSeconds,
  moveKeyframeInElement,
  normalizeTimeMs,
  removeKeyframeFromElement,
  resolveElementTiming,
  sortKeyframes,
  upsertKeyframeAtTime,
} from "@/lib/animation"
import type { Asset, SceneElement } from "@/lib/database/types"
import { clamp, getSceneElementLabel } from "@/lib/scene-editor"
import { MAX_SCENE_DURATION } from "@/lib/scene-meta"

interface SceneTimelineProps {
  elements: SceneElement[]
  assetsById: Map<string, Asset>
  selectedId: string | null
  playheadMs: number
  sceneDurationMs: number
  isPlaying: boolean
  onTogglePlay: () => void
  onSeek: (timeMs: number) => void
  onSceneDurationChange: (seconds: number) => void
  onSelect: (id: string | null) => void
  onChangeElement: (element: SceneElement) => void
  onBeginElementGesture: () => void
  onEndElementGesture: () => void
}

const RULER_STEPS_MS = [
  500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000,
]

function pickRulerStepMs(durationMs: number): number {
  for (const step of RULER_STEPS_MS) {
    if (durationMs / step <= 10) {
      return step
    }
  }

  return 300000
}

function formatTickLabel(timeMs: number): string {
  const seconds = timeMs / 1000
  return Number.isInteger(seconds) ? `${seconds}s` : `${seconds.toFixed(1)}s`
}

interface ClipDragState {
  pointerId: number
  mode: "move" | "start" | "end"
  startClientX: number
  laneWidth: number
  originStartMs: number
  originEndMs: number
}

interface KeyframeDragState {
  pointerId: number
  keyframeId: string
  startClientX: number
  laneWidth: number
  originTimeMs: number
  moved: boolean
}

function TimelineTrackRow({
  element,
  label,
  selected,
  playheadMs,
  sceneDurationMs,
  onSelect,
  onSeek,
  onChange,
  onBeginGesture,
  onEndGesture,
}: {
  element: SceneElement
  label: string
  selected: boolean
  playheadMs: number
  sceneDurationMs: number
  onSelect: (id: string) => void
  onSeek: (timeMs: number) => void
  onChange: (element: SceneElement) => void
  onBeginGesture: () => void
  onEndGesture: () => void
}) {
  const laneRef = useRef<HTMLDivElement>(null)
  const [clipDrag, setClipDrag] = useState<ClipDragState | null>(null)
  const [kfDrag, setKfDrag] = useState<KeyframeDragState | null>(null)

  const timing = resolveElementTiming(element, sceneDurationMs)
  const keyframes = sortKeyframes(element.keyframes)
  const activeKeyframe = findKeyframeAtTime(keyframes, playheadMs)

  const startPercent = (timing.startTimeMs / sceneDurationMs) * 100
  const widthPercent =
    ((timing.endTimeMs - timing.startTimeMs) / sceneDurationMs) * 100

  function beginClipDrag(
    event: React.PointerEvent<HTMLElement>,
    mode: ClipDragState["mode"]
  ) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    event.stopPropagation()
    onSelect(element.id)

    const lane = laneRef.current
    if (!lane) {
      return
    }

    const rect = lane.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    onBeginGesture()
    setClipDrag({
      pointerId: event.pointerId,
      mode,
      startClientX: event.clientX,
      laneWidth: Math.max(rect.width, 1),
      originStartMs: timing.startTimeMs,
      originEndMs: timing.endTimeMs,
    })
  }

  function moveClipDrag(event: React.PointerEvent<HTMLElement>) {
    if (!clipDrag || clipDrag.pointerId !== event.pointerId) {
      return
    }

    const deltaRatio = (event.clientX - clipDrag.startClientX) / clipDrag.laneWidth
    const rawDeltaMs = deltaRatio * sceneDurationMs
    const deltaMs = Math.round(rawDeltaMs / KEYFRAME_SNAP_MS) * KEYFRAME_SNAP_MS

    if (clipDrag.mode === "start") {
      const nextStartMs = clamp(
        clipDrag.originStartMs + deltaMs,
        0,
        clipDrag.originEndMs - MIN_CLIP_DURATION_MS
      )
      onChange({
        ...element,
        startTimeMs: nextStartMs,
        endTimeMs: clipDrag.originEndMs,
      })
      return
    }

    if (clipDrag.mode === "end") {
      const nextEndMs = clamp(
        clipDrag.originEndMs + deltaMs,
        clipDrag.originStartMs + MIN_CLIP_DURATION_MS,
        sceneDurationMs
      )
      onChange({
        ...element,
        startTimeMs: clipDrag.originStartMs,
        endTimeMs: nextEndMs,
      })
      return
    }

    const clipLength = clipDrag.originEndMs - clipDrag.originStartMs
    const nextStartMs = clamp(
      clipDrag.originStartMs + deltaMs,
      0,
      Math.max(0, sceneDurationMs - clipLength)
    )
    onChange({
      ...element,
      startTimeMs: nextStartMs,
      endTimeMs: nextStartMs + clipLength,
    })
  }

  function endClipDrag(event: React.PointerEvent<HTMLElement>) {
    if (clipDrag?.pointerId === event.pointerId) {
      setClipDrag(null)
      onEndGesture()
    }
  }

  function beginKeyframeDrag(
    event: React.PointerEvent<HTMLButtonElement>,
    keyframeId: string,
    originTimeMs: number
  ) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    event.stopPropagation()
    onSelect(element.id)
    onSeek(originTimeMs)

    const lane = laneRef.current
    if (!lane) {
      return
    }

    const rect = lane.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    onBeginGesture()
    setKfDrag({
      pointerId: event.pointerId,
      keyframeId,
      startClientX: event.clientX,
      laneWidth: Math.max(rect.width, 1),
      originTimeMs,
      moved: false,
    })
  }

  function moveKeyframeDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (!kfDrag || kfDrag.pointerId !== event.pointerId) {
      return
    }

    const deltaPx = event.clientX - kfDrag.startClientX
    if (!kfDrag.moved && Math.abs(deltaPx) < 3) {
      return
    }

    const deltaMs = (deltaPx / kfDrag.laneWidth) * sceneDurationMs
    const targetMs = normalizeTimeMs(
      kfDrag.originTimeMs + deltaMs,
      sceneDurationMs
    )
    const updated = moveKeyframeInElement(
      element,
      kfDrag.keyframeId,
      targetMs,
      sceneDurationMs
    )
    const movedKeyframe = updated.keyframes?.find(
      (item) => item.id === kfDrag.keyframeId
    )

    setKfDrag((previous) => (previous ? { ...previous, moved: true } : null))
    onChange(updated)

    if (movedKeyframe) {
      onSeek(movedKeyframe.timeMs)
    }
  }

  function endKeyframeDrag(event: React.PointerEvent<HTMLButtonElement>) {
    if (kfDrag?.pointerId === event.pointerId) {
      setKfDrag(null)
      onEndGesture()
    }
  }

  const isText = element.type === "text"
  const isVideo = element.type === "video"

  return (
    <div
      data-timeline-track={element.id}
      className={cn(
        "flex items-stretch border-b border-border/70 last:border-b-0",
        selected ? "bg-indigo-50/45" : "hover:bg-muted/25"
      )}
    >
      <button
        type="button"
        onClick={() => onSelect(element.id)}
        className="flex w-40 shrink-0 items-center gap-2 border-r border-border/70 px-3 py-2 text-left transition-colors sm:w-48"
      >
        <span
          className={cn(
            "flex size-6 shrink-0 items-center justify-center rounded-md",
            isText
              ? "bg-indigo-50 text-indigo-600"
              : isVideo
                ? "bg-sky-50 text-sky-600"
                : "bg-emerald-50 text-emerald-600"
          )}
        >
          {isText ? (
            <Type className="size-3.5" />
          ) : isVideo ? (
            <VideoIcon className="size-3.5" />
          ) : (
            <ImageIcon className="size-3.5" />
          )}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-xs font-medium text-foreground">
            {label}
          </span>
          <span className="block text-[10px] text-muted-foreground">
            {formatTimelineSeconds(timing.startTimeMs)}–
            {formatTimelineSeconds(timing.endTimeMs)}
          </span>
        </span>
      </button>

      <div
        ref={laneRef}
        onPointerDown={() => onSelect(element.id)}
        className="relative flex-1 py-1.5"
      >
        <div className="relative h-7">
          <div
            onPointerDown={(event) => beginClipDrag(event, "move")}
            onPointerMove={moveClipDrag}
            onPointerUp={endClipDrag}
            onPointerCancel={endClipDrag}
            className={cn(
              "absolute inset-y-0.5 flex cursor-grab items-center rounded-md border px-2 text-[10px] font-medium select-none active:cursor-grabbing",
              isText
                ? "border-indigo-300 bg-indigo-100/80 text-indigo-900"
                : isVideo
                  ? "border-sky-300 bg-sky-100/80 text-sky-900"
                  : "border-emerald-300 bg-emerald-100/80 text-emerald-900",
              selected && "ring-2 ring-indigo-500/70"
            )}
            style={{
              left: `${startPercent}%`,
              width: `${Math.max(widthPercent, 1.5)}%`,
            }}
          >
            <span
              role="presentation"
              aria-label="Trim start"
              onPointerDown={(event) => beginClipDrag(event, "start")}
              onPointerMove={moveClipDrag}
              onPointerUp={endClipDrag}
              onPointerCancel={endClipDrag}
              className="absolute inset-y-0 left-0 w-2 cursor-ew-resize rounded-l-md hover:bg-black/10"
            />
            <span className="truncate px-1">{label}</span>
            <span
              role="presentation"
              aria-label="Trim end"
              onPointerDown={(event) => beginClipDrag(event, "end")}
              onPointerMove={moveClipDrag}
              onPointerUp={endClipDrag}
              onPointerCancel={endClipDrag}
              className="absolute inset-y-0 right-0 w-2 cursor-ew-resize rounded-r-md hover:bg-black/10"
            />
          </div>

          {keyframes.map((keyframe) => {
            const leftPercent = (keyframe.timeMs / sceneDurationMs) * 100
            const isActive = activeKeyframe?.id === keyframe.id

            return (
              <button
                key={keyframe.id}
                type="button"
                aria-label={`Keyframe at ${formatTimelineSeconds(keyframe.timeMs)}`}
                title={`Keyframe @ ${formatTimelineSeconds(keyframe.timeMs)} (drag to move)`}
                onPointerDown={(event) =>
                  beginKeyframeDrag(event, keyframe.id, keyframe.timeMs)
                }
                onPointerMove={moveKeyframeDrag}
                onPointerUp={endKeyframeDrag}
                onPointerCancel={endKeyframeDrag}
                className={cn(
                  "absolute top-1/2 z-10 flex size-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 cursor-ew-resize items-center justify-center rounded-[2px] border shadow-xs transition-transform",
                  isActive
                    ? "scale-125 border-white bg-amber-500 ring-2 ring-amber-400/50"
                    : "border-white bg-indigo-600 hover:scale-110"
                )}
                style={{ left: `${leftPercent}%` }}
              />
            )
          })}
        </div>
      </div>
    </div>
  )
}

export function SceneTimeline({
  elements,
  assetsById,
  selectedId,
  playheadMs,
  sceneDurationMs,
  isPlaying,
  onTogglePlay,
  onSeek,
  onSceneDurationChange,
  onSelect,
  onChangeElement,
  onBeginElementGesture,
  onEndElementGesture,
}: SceneTimelineProps) {
  const rulerRef = useRef<HTMLDivElement>(null)
  const [scrubPointerId, setScrubPointerId] = useState<number | null>(null)
  const [durationDraft, setDurationDraft] = useState<string | null>(null)

  const durationSeconds = sceneDurationMs / 1000
  const displayDuration =
    durationDraft ?? String(Number(durationSeconds.toFixed(2)))

  const selectedElement = useMemo(
    () => elements.find((item) => item.id === selectedId) ?? null,
    [elements, selectedId]
  )
  const activeKeyframe = selectedElement
    ? findKeyframeAtTime(selectedElement.keyframes, playheadMs)
    : null

  const rulerTicks = useMemo(() => {
    const stepMs = pickRulerStepMs(sceneDurationMs)
    const ticks: number[] = []
    for (let time = 0; time <= sceneDurationMs; time += stepMs) {
      ticks.push(time)
    }
    if (ticks[ticks.length - 1] !== sceneDurationMs) {
      ticks.push(sceneDurationMs)
    }
    return ticks
  }, [sceneDurationMs])

  function scrubToClientX(clientX: number) {
    const ruler = rulerRef.current
    if (!ruler) {
      return
    }

    const rect = ruler.getBoundingClientRect()
    const ratio = clamp((clientX - rect.left) / Math.max(rect.width, 1), 0, 1)
    const nextMs = normalizeTimeMs(ratio * sceneDurationMs, sceneDurationMs)
    onSeek(nextMs)
  }

  function handleRulerPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    event.currentTarget.setPointerCapture(event.pointerId)
    setScrubPointerId(event.pointerId)
    scrubToClientX(event.clientX)
  }

  function handleRulerPointerMove(event: React.PointerEvent<HTMLDivElement>) {
    if (scrubPointerId === event.pointerId) {
      scrubToClientX(event.clientX)
    }
  }

  function handleRulerPointerUp(event: React.PointerEvent<HTMLDivElement>) {
    if (scrubPointerId === event.pointerId) {
      setScrubPointerId(null)
    }
  }

  function commitDurationDraft() {
    if (durationDraft === null) {
      return
    }

    const parsed = Number(durationDraft.trim())
    setDurationDraft(null)

    if (!Number.isFinite(parsed) || parsed <= 0) {
      return
    }

    const clamped = clamp(
      Math.round(parsed * 100) / 100,
      0.5,
      MAX_SCENE_DURATION
    )
    onSceneDurationChange(clamped)
  }

  function handleQuickAddKeyframe() {
    if (!selectedElement) {
      return
    }

    const result = upsertKeyframeAtTime(
      selectedElement,
      playheadMs,
      sceneDurationMs
    )
    onChangeElement(result.element)
    onSeek(result.keyframe.timeMs)
  }

  function handleQuickRemoveKeyframe() {
    if (!selectedElement || !activeKeyframe) {
      return
    }

    onChangeElement(
      removeKeyframeFromElement(selectedElement, activeKeyframe.id)
    )
  }

  const playheadPercent = clamp(
    (playheadMs / Math.max(sceneDurationMs, 1)) * 100,
    0,
    100
  )

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/70 bg-muted/20 px-4 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant={isPlaying ? "secondary" : "default"}
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pause playback" : "Play animation"}
            className="h-8 gap-1.5 px-3"
          >
            {isPlaying ? (
              <Pause className="size-3.5" />
            ) : (
              <Play className="size-3.5" />
            )}
            {isPlaying ? "Pause" : "Play"}
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            onClick={() => onSeek(0)}
            aria-label="Reset playhead to start"
            title="Jump to 0.00s"
          >
            <SkipBack className="size-3.5" />
          </Button>
          <span
            data-testid="timeline-playhead-readout"
            className="rounded-md border border-border bg-white px-2.5 py-1 font-mono text-xs font-medium text-foreground tabular-nums"
          >
            {formatTimelineSeconds(playheadMs)} /{" "}
            {formatTimelineSeconds(sceneDurationMs)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedElement ? (
            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleQuickAddKeyframe}
                className="h-8 gap-1.5 px-2.5 text-xs"
              >
                <Plus className="size-3.5 text-indigo-600" />
                {activeKeyframe ? "Update Keyframe" : "Add Keyframe"}
              </Button>
              {activeKeyframe ? (
                <Button
                  type="button"
                  size="icon-sm"
                  variant="ghost"
                  onClick={handleQuickRemoveKeyframe}
                  aria-label="Delete keyframe"
                  title="Delete keyframe at playhead"
                  className="text-rose-600 hover:text-rose-700"
                >
                  <Trash2 className="size-3.5" />
                </Button>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-center gap-1.5">
            <label
              htmlFor="scene-duration-input"
              className="text-xs font-medium text-muted-foreground"
            >
              Duration
            </label>
            <div className="relative w-20">
              <Input
                id="scene-duration-input"
                type="number"
                value={displayDuration}
                min={0.5}
                max={MAX_SCENE_DURATION}
                step={0.5}
                onFocus={() =>
                  setDurationDraft(String(Number(durationSeconds.toFixed(2))))
                }
                onChange={(event) => setDurationDraft(event.target.value)}
                onBlur={commitDurationDraft}
                onKeyDown={(event) => {
                  if (event.key === "Enter") {
                    event.currentTarget.blur()
                  } else if (event.key === "Escape") {
                    setDurationDraft(null)
                    event.currentTarget.blur()
                  }
                }}
                className="h-8 pr-5 text-xs"
              />
              <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted-foreground">
                s
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="relative min-w-[560px]">
          <div className="flex items-stretch border-b border-border/70 bg-muted/30">
            <div className="flex w-40 shrink-0 items-center border-r border-border/70 px-3 py-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase sm:w-48">
              Tracks ({elements.length})
            </div>
            <div
              ref={rulerRef}
              role="slider"
              aria-label="Timeline playhead"
              aria-valuemin={0}
              aria-valuemax={sceneDurationMs}
              aria-valuenow={Math.round(playheadMs)}
              tabIndex={0}
              onPointerDown={handleRulerPointerDown}
              onPointerMove={handleRulerPointerMove}
              onPointerUp={handleRulerPointerUp}
              onPointerCancel={handleRulerPointerUp}
              onKeyDown={(event) => {
                if (event.key === "ArrowLeft") {
                  event.preventDefault()
                  onSeek(Math.max(0, playheadMs - 100))
                } else if (event.key === "ArrowRight") {
                  event.preventDefault()
                  onSeek(Math.min(sceneDurationMs, playheadMs + 100))
                }
              }}
              className="relative h-7 flex-1 cursor-pointer select-none"
            >
              {rulerTicks.map((tickMs) => {
                const percent = (tickMs / sceneDurationMs) * 100
                const isLast = tickMs === sceneDurationMs
                return (
                  <div
                    key={tickMs}
                    className="pointer-events-none absolute inset-y-0 flex flex-col justify-end"
                    style={{ left: `${percent}%` }}
                  >
                    <span
                      className={cn(
                        "mb-0.5 font-mono text-[10px] text-muted-foreground",
                        isLast ? "-translate-x-full pr-1" : "pl-1"
                      )}
                    >
                      {formatTickLabel(tickMs)}
                    </span>
                    <span className="h-2 w-px bg-border" />
                  </div>
                )
              })}
            </div>
          </div>

          <div className="relative">
            {elements.length === 0 ? (
              <div className="px-4 py-6 text-center text-xs text-muted-foreground">
                Add text, an image, or a video above to create timeline tracks.
              </div>
            ) : (
              elements.map((element) => (
                <TimelineTrackRow
                  key={element.id}
                  element={element}
                  label={getSceneElementLabel(element, assetsById)}
                  selected={element.id === selectedId}
                  playheadMs={playheadMs}
                  sceneDurationMs={sceneDurationMs}
                  onSelect={onSelect}
                  onSeek={onSeek}
                  onChange={onChangeElement}
                  onBeginGesture={onBeginElementGesture}
                  onEndGesture={onEndElementGesture}
                />
              ))
            )}

            <div className="pointer-events-none absolute inset-y-0 right-0 left-40 sm:left-48">
              <div
                className="absolute inset-y-0 w-px bg-indigo-600"
                style={{ left: `${playheadPercent}%` }}
              >
                <span className="absolute -top-2 -left-1.5 h-2.5 w-3 rounded-b-sm bg-indigo-600" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </Card>
  )
}
