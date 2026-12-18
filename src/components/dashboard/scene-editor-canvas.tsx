"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import { ImageOff } from "lucide-react"
import { cn } from "cn"

import { useAssetPreviewUrl } from "@/hooks/use-asset-preview-url"
import { CanvasCharacter } from "@/components/dashboard/canvas-character"
import { SceneBackground } from "@/components/dashboard/scene-background"
import {
  MAX_POSITION_FRACTION,
  MIN_CLIP_DURATION_MS,
  MIN_POSITION_FRACTION,
  evaluateElementAtTime,
  isElementVisibleAtTime,
  resolveElementTiming,
  updateElementTransformAtTime,
  type EvaluatedElementState,
} from "@/lib/animation"
import {
  buildCaptionWordTimings,
  getActiveCaptionWordIndex,
  hexToRgba,
  resolveCaptionCueTiming,
} from "@/lib/captions"
import type {
  Asset,
  CaptionTextAlign,
  SceneAudioElement,
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneCaptionElement,
  SceneElement,
  SceneVideoElement,
} from "@/lib/database/types"
import {
  evaluateCameraAtTime,
  resolveSceneBackgroundSettings,
} from "@/lib/scene-backgrounds"
import {
  MAX_FONT_SIZE_RATIO,
  MIN_ELEMENT_SIZE,
  MIN_FONT_SIZE_RATIO,
  clamp,
  hasSoloedMedia,
  isElementLocked,
  isElementVisible,
  isMediaElementMuted,
} from "@/lib/scene-editor"

interface SceneEditorCanvasProps {
  canvasWidth: number
  canvasHeight: number
  backgroundColor: string
  backgroundMode?: SceneBackgroundMode
  backgroundPresetId?: SceneBackgroundPresetId
  backgroundAssetId?: string
  backgroundOverlay?: number
  cameraMotion?: SceneCameraMotion
  elements: SceneElement[]
  assetsById: Map<string, Asset>
  selectedId: string | null
  playheadMs: number
  sceneDurationMs: number
  isPlaying: boolean
  /** Renders the scene without editing gestures, selection UI, or hotkeys. */
  readOnly?: boolean
  className?: string
  onSelect: (id: string | null) => void
  onChange: (element: SceneElement) => void
  onDelete: (id: string) => void
  onBeginGesture: () => void
  onEndGesture: () => void
}

interface DragState {
  pointerId: number
  startClientX: number
  startClientY: number
  rectWidth: number
  rectHeight: number
  originX: number
  originY: number
}

interface ResizeState {
  pointerId: number
  startClientX: number
  startClientY: number
  rectWidth: number
  rectHeight: number
  originWidth: number
  originHeight: number
  originX: number
  originY: number
  pixelAspect: number
}

function CanvasImage({ asset }: { asset: Asset }) {
  const { status, url } = useAssetPreviewUrl(asset)

  if (status === "loading") {
    return <span className="size-full animate-pulse bg-slate-200" />
  }

  if (status === "error" || !url) {
    return (
      <span className="flex size-full flex-col items-center justify-center gap-1 bg-slate-200/80 text-slate-500">
        <ImageOff className="size-5" />
        <span className="text-[10px] font-medium">Media missing</span>
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={asset.name}
      draggable={false}
      className="size-full object-cover"
    />
  )
}

function MissingImage() {
  return (
    <span className="flex size-full flex-col items-center justify-center gap-1 bg-slate-200/80 text-slate-500">
      <ImageOff className="size-5" />
      <span className="text-[10px] font-medium">Media missing</span>
    </span>
  )
}

interface CanvasVideoProps {
  element: SceneVideoElement
  asset: Asset
  isPlaying: boolean
  playheadMs: number
  sceneDurationMs: number
  soloActive: boolean
}

/**
 * Video preview driven by the single GSAP playhead. The native video element is
 * only used as a renderer: the editor playhead decides the source time, and the
 * video is asked to play/pause to match. Audio stays muted unless the element is
 * explicitly unmuted in the properties panel.
 */
function CanvasVideo({
  element,
  asset,
  isPlaying,
  playheadMs,
  sceneDurationMs,
  soloActive,
}: CanvasVideoProps) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const { status, url } = useAssetPreviewUrl(asset)
  const timing = resolveElementTiming(element, sceneDurationMs)
  const volume = clamp(element.volume ?? 1, 0, 1)
  const muted = isMediaElementMuted(element, soloActive)

  function resolvePlaybackSeconds(): number {
    const clipDurationMs = Math.max(
      MIN_CLIP_DURATION_MS,
      timing.endTimeMs - timing.startTimeMs
    )
    const relativeMs = clamp(
      playheadMs - timing.startTimeMs,
      0,
      clipDurationMs
    )

    return relativeMs / 1000
  }

  useEffect(() => {
    const video = videoRef.current

    if (!video) {
      return
    }

    video.muted = muted
    video.volume = volume
  }, [muted, volume, status])

  useEffect(() => {
    const video = videoRef.current

    if (!video || status !== "ready") {
      return
    }

    const desiredSeconds = resolvePlaybackSeconds()

    if (isPlaying) {
      // Correct real drift occasionally without fighting normal playback.
      if (
        video.readyState >= HTMLMediaElement.HAVE_METADATA &&
        Math.abs(video.currentTime - desiredSeconds) > 0.25
      ) {
        try {
          video.currentTime = desiredSeconds
        } catch {
          // Seeking before metadata is ready can throw; retry on metadata load.
        }
      }

      if (video.paused) {
        void video.play().catch(() => {
          // Autoplay can be blocked (e.g. unmuted without a gesture). The
          // playhead keeps running and the next tick retries.
        })
      }
    } else {
      if (!video.paused) {
        video.pause()
      }

      if (Math.abs(video.currentTime - desiredSeconds) > 0.05) {
        try {
          video.currentTime = desiredSeconds
        } catch {
          // Ignore transient seek failures while metadata loads.
        }
      }
    }
  })

  useEffect(() => {
    const video = videoRef.current

    return () => {
      video?.pause()
    }
  }, [])

  if (status === "loading") {
    return <span className="size-full animate-pulse bg-slate-800" />
  }

  if (status === "error" || !url) {
    return <MissingImage />
  }

  return (
    <video
      ref={videoRef}
      src={url}
      muted={muted}
      playsInline
      preload="auto"
      disablePictureInPicture
      onLoadedMetadata={() => {
        const video = videoRef.current

        if (!video) {
          return
        }

        try {
          video.currentTime = resolvePlaybackSeconds()
        } catch {
          // Ignore seek failures; the sync effect retries on the next tick.
        }
      }}
      aria-label={`Video preview: ${asset.name}`}
      className="pointer-events-none size-full rounded-sm object-cover select-none"
    />
  )
}

interface SceneAudioPlaybackProps {
  element: SceneAudioElement
  asset: Asset
  isPlaying: boolean
  playheadMs: number
  sceneDurationMs: number
  soloActive: boolean
}

/**
 * Hidden audio renderer driven by the same GSAP playhead as the canvas. The
 * element only cues playback inside its clip window; seeking, scrubbing, and
 * pausing the editor keeps the audio position aligned without a second clock.
 */
function SceneAudioPlayback({
  element,
  asset,
  isPlaying,
  playheadMs,
  sceneDurationMs,
  soloActive,
}: SceneAudioPlaybackProps) {
  const audioRef = useRef<HTMLAudioElement>(null)
  const { status, url } = useAssetPreviewUrl(asset)
  const timing = resolveElementTiming(element, sceneDurationMs)
  const volume = clamp(element.volume ?? 1, 0, 1)
  const muted = isMediaElementMuted(element, soloActive)
  const active =
    isElementVisible(element) &&
    isElementVisibleAtTime(
      timing.startTimeMs,
      timing.endTimeMs,
      playheadMs,
      sceneDurationMs
    )

  function resolvePlaybackSeconds(): number {
    const clipDurationMs = Math.max(
      MIN_CLIP_DURATION_MS,
      timing.endTimeMs - timing.startTimeMs
    )
    const relativeMs = clamp(
      playheadMs - timing.startTimeMs,
      0,
      clipDurationMs
    )

    return relativeMs / 1000
  }

  useEffect(() => {
    const audio = audioRef.current

    if (!audio) {
      return
    }

    audio.muted = muted
    audio.volume = volume
  }, [muted, volume, status])

  useEffect(() => {
    const audio = audioRef.current

    if (!audio || status !== "ready") {
      return
    }

    const desiredSeconds = resolvePlaybackSeconds()

    if (isPlaying && active) {
      if (
        audio.readyState >= HTMLMediaElement.HAVE_METADATA &&
        Math.abs(audio.currentTime - desiredSeconds) > 0.25
      ) {
        try {
          audio.currentTime = desiredSeconds
        } catch {
          // Seeking before metadata is ready can throw; retry on metadata load.
        }
      }

      if (audio.paused) {
        void audio.play().catch(() => {
          // Autoplay can be blocked until the user interacts with the page.
          // The playhead keeps running and the next tick retries.
        })
      }
    } else {
      if (!audio.paused) {
        audio.pause()
      }

      if (Math.abs(audio.currentTime - desiredSeconds) > 0.05) {
        try {
          audio.currentTime = desiredSeconds
        } catch {
          // Ignore transient seek failures while metadata loads.
        }
      }
    }
  })

  useEffect(() => {
    const audio = audioRef.current

    return () => {
      audio?.pause()
    }
  }, [])

  if (status !== "ready" || !url) {
    return null
  }

  return (
    <audio
      ref={audioRef}
      src={url}
      muted={muted}
      preload="auto"
      aria-hidden="true"
      onLoadedMetadata={() => {
        const audio = audioRef.current

        if (!audio) {
          return
        }

        try {
          audio.currentTime = resolvePlaybackSeconds()
        } catch {
          // Ignore seek failures; the sync effect retries on the next tick.
        }
      }}
      className="hidden"
    />
  )
}

interface CanvasCaptionProps {
  element: SceneCaptionElement
  playheadMs: number
  sceneDurationMs: number
  opacity: number
  /** Stage width / height, used to fit the caption inside its placement box. */
  canvasAspect: number
}

const CAPTION_LINE_HEIGHT = 1.2
const CAPTION_AVERAGE_CHAR_EM = 0.52
const CAPTION_FIT_SAFETY = 0.94

function captionJustifyContent(
  align: CaptionTextAlign
): React.CSSProperties["justifyContent"] {
  if (align === "left") {
    return "flex-start"
  }

  if (align === "right") {
    return "flex-end"
  }

  return "center"
}

/**
 * Generated captions live in a fixed-height box. A fixed font size overflowed
 * that box (and was clipped top and bottom) as soon as the sentence was longer
 * than one line, so the largest font size that still fits the wrapped text is
 * resolved here. Both units are stage width ratios, which keeps the result
 * identical in the editor and the full project preview.
 */
function resolveCaptionFontSize(
  element: SceneCaptionElement,
  canvasAspect: number
): number {
  const requested = clamp(
    element.fontSize,
    MIN_FONT_SIZE_RATIO,
    MAX_FONT_SIZE_RATIO
  )
  const text = element.text.trim()

  if (!text) {
    return requested
  }

  const width = clamp(element.width, 0.1, 1)
  const height = clamp(element.height, 0.05, 1)
  // element.height is a share of the stage height; convert it to stage width
  // units because element.fontSize is a share of the stage width.
  const availableHeight =
    (height * CAPTION_FIT_SAFETY) / Math.max(0.1, canvasAspect)
  const verticalPadding = element.backgroundEnabled ? 0.6 : 0
  const textWidth = width * CAPTION_FIT_SAFETY

  const fits = (fontSize: number): boolean => {
    const charsPerLine = Math.max(
      6,
      textWidth / (CAPTION_AVERAGE_CHAR_EM * fontSize)
    )
    const lines = Math.max(1, Math.ceil(text.length / charsPerLine))
    const needed = fontSize * (lines * CAPTION_LINE_HEIGHT + verticalPadding)

    return needed <= availableHeight
  }

  if (fits(requested)) {
    return requested
  }

  // Binary search keeps the caption as large as possible without clipping.
  let low = MIN_FONT_SIZE_RATIO
  let high = requested

  for (let attempt = 0; attempt < 18; attempt += 1) {
    const mid = (low + high) / 2

    if (fits(mid)) {
      low = mid
    } else {
      high = mid
    }
  }

  return low
}

/**
 * Renders one caption cue from the shared editor playhead. All four animation
 * styles are pure functions of `playheadMs`; no timers, CSS animation clocks, or
 * second playback loop are involved.
 */
function CanvasCaption({
  element,
  playheadMs,
  sceneDurationMs,
  opacity,
  canvasAspect,
}: CanvasCaptionProps) {
  const timing = resolveCaptionCueTiming(element, sceneDurationMs)
  const cueDurationMs = Math.max(1, timing.endTimeMs - timing.startTimeMs)
  const elapsedMs = clamp(playheadMs - timing.startTimeMs, 0, cueDurationMs)
  const wordTimings = buildCaptionWordTimings(
    element.text,
    timing.startTimeMs,
    timing.endTimeMs
  )
  const activeWordIndex = getActiveCaptionWordIndex(wordTimings, playheadMs)
  const enterProgress = clamp(elapsedMs / 220, 0, 1)
  const captionScale =
    element.animationStyle === "pop-up" ? 0.86 + 0.14 * enterProgress : 1
  const words = wordTimings
  const fontSize = useMemo(
    () => resolveCaptionFontSize(element, canvasAspect),
    [element, canvasAspect]
  )

  const backgroundStyle = element.backgroundEnabled
    ? {
        backgroundColor: hexToRgba(element.backgroundColor, 0.82),
        borderRadius: "0.35em",
        padding: "0.3em 0.55em",
      }
    : {
        textShadow: "0 1px 3px rgba(0, 0, 0, 0.65)",
      }

  return (
    <div
      data-caption-cue={element.id}
      data-caption-style={element.animationStyle}
      style={{
        opacity,
        width: "100%",
        color: element.color,
        fontFamily: element.fontFamily,
        fontSize: `${fontSize * 100}cqw`,
        fontWeight: element.fontWeight,
        lineHeight: CAPTION_LINE_HEIGHT,
        textAlign: element.textAlign,
      }}
    >
      <span
        style={{
          display: "inline-block",
          maxWidth: "100%",
          transform: `scale(${captionScale})`,
          transformOrigin: "center bottom",
          ...backgroundStyle,
        }}
      >
        <span
          style={{
            display: "flex",
            flexWrap: "wrap",
            justifyContent: captionJustifyContent(element.textAlign),
            columnGap: "0.28em",
            rowGap: "0.1em",
          }}
        >
          {words.map((word) => {
            const active = word.index === activeWordIndex
            const revealed =
              element.animationStyle !== "word-by-word" ||
              word.index <= activeWordIndex
            let color = element.color
            let wordBackground = "transparent"
            let boxShadow: string | undefined
            let wordScale = 1

            if (element.animationStyle === "karaoke") {
              color = active
                ? element.highlightColor
                : hexToRgba(element.color, 0.62)
              wordScale = active ? 1.04 : 1
            }

            if (element.animationStyle === "highlight" && active) {
              color = "#0f172a"
              wordBackground = element.highlightColor
              boxShadow = `0 0 0 0.14em ${element.highlightColor}`
            }

            return (
              <span
                key={`${word.index}-${word.word}`}
                style={{
                  display: "inline-block",
                  opacity: revealed ? 1 : 0,
                  color,
                  backgroundColor: wordBackground,
                  boxShadow,
                  borderRadius: "0.18em",
                  transform: `scale(${wordScale})`,
                  overflowWrap: "break-word",
                }}
              >
                {word.word}
              </span>
            )
          })}
        </span>
      </span>
    </div>
  )
}

/**
 * The word-timing helper always returns at least one entry for non-empty text,
 * so an empty sanitized cue simply renders nothing.
 */
interface CanvasElementProps {
  element: SceneElement
  evaluated: EvaluatedElementState
  asset: Asset | null
  selected: boolean
  isPlaying: boolean
  readOnly: boolean
  playheadMs: number
  sceneDurationMs: number
  canvasWidth: number
  canvasHeight: number
  soloActive: boolean
  onSelect: (id: string) => void
  onChange: (element: SceneElement) => void
  onFocusCanvas: () => void
  onBeginGesture: () => void
  onEndGesture: () => void
}

function CanvasElement({
  element,
  evaluated,
  asset,
  selected,
  isPlaying,
  readOnly,
  playheadMs,
  sceneDurationMs,
  canvasWidth,
  canvasHeight,
  soloActive,
  onSelect,
  onChange,
  onFocusCanvas,
  onBeginGesture,
  onEndGesture,
}: CanvasElementProps) {
  const [drag, setDrag] = useState<DragState | null>(null)
  const [resize, setResize] = useState<ResizeState | null>(null)
  const locked = isElementLocked(element)

  function beginDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (readOnly) {
      return
    }

    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    event.stopPropagation()
    onSelect(element.id)
    onFocusCanvas()

    // Locked layers stay selectable so they can be unlocked, but they never
    // start a transform gesture on the canvas.
    if (locked) {
      return
    }

    const stage = event.currentTarget.parentElement

    if (!stage) {
      return
    }

    const rect = stage.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    onBeginGesture()
    setDrag({
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      rectWidth: Math.max(rect.width, 1),
      rectHeight: Math.max(rect.height, 1),
      originX: evaluated.x,
      originY: evaluated.y,
    })
  }

  function moveDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (!drag || drag.pointerId !== event.pointerId) {
      return
    }

    const deltaX = (event.clientX - drag.startClientX) / drag.rectWidth
    const deltaY = (event.clientY - drag.startClientY) / drag.rectHeight

    onChange(
      updateElementTransformAtTime(element, playheadMs, sceneDurationMs, {
        x: clamp(
          drag.originX + deltaX,
          MIN_POSITION_FRACTION,
          MAX_POSITION_FRACTION
        ),
        y: clamp(
          drag.originY + deltaY,
          MIN_POSITION_FRACTION,
          MAX_POSITION_FRACTION
        ),
      })
    )
  }

  function endDrag(event: React.PointerEvent<HTMLDivElement>) {
    if (drag?.pointerId === event.pointerId) {
      setDrag(null)
      onEndGesture()
    }
  }

  function beginResize(event: React.PointerEvent<HTMLSpanElement>) {
    if (readOnly) {
      return
    }

    if (element.type === "text" || element.type === "caption") {
      return
    }

    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    event.stopPropagation()
    onSelect(element.id)
    onFocusCanvas()

    if (locked) {
      return
    }

    const stage = event.currentTarget.closest("[data-canvas-stage]")

    if (!stage) {
      return
    }

    const rect = stage.getBoundingClientRect()
    event.currentTarget.setPointerCapture(event.pointerId)
    onBeginGesture()
    setResize({
      pointerId: event.pointerId,
      startClientX: event.clientX,
      startClientY: event.clientY,
      rectWidth: Math.max(rect.width, 1),
      rectHeight: Math.max(rect.height, 1),
      originWidth: element.width,
      originHeight: element.height,
      originX: evaluated.x,
      originY: evaluated.y,
      pixelAspect:
        (element.width * canvasWidth) / Math.max(element.height * canvasHeight, 1),
    })
  }

  function moveResize(event: React.PointerEvent<HTMLSpanElement>) {
    if (!resize || resize.pointerId !== event.pointerId) {
      return
    }

    const deltaX = (event.clientX - resize.startClientX) / resize.rectWidth
    const minWidth = Math.max(MIN_ELEMENT_SIZE, 32 / canvasWidth)
    let nextWidth = clamp(resize.originWidth + deltaX, minWidth, 1)
    let nextHeight =
      (nextWidth * canvasWidth) / resize.pixelAspect / canvasHeight

    if (nextHeight > 1) {
      nextHeight = 1
      nextWidth = (nextHeight * canvasHeight * resize.pixelAspect) / canvasWidth
    }

    onChange({
      ...element,
      width: clamp(nextWidth, minWidth, 1),
      height: clamp(nextHeight, MIN_ELEMENT_SIZE, 1),
    })
  }

  function endResize(event: React.PointerEvent<HTMLSpanElement>) {
    if (resize?.pointerId === event.pointerId) {
      setResize(null)
      onEndGesture()
    }
  }

  const selectionClass =
    isPlaying || readOnly
      ? ""
      : selected
        ? "ring-2 ring-indigo-500 ring-offset-2 ring-offset-white/40"
        : "hover:ring-2 hover:ring-indigo-300"

  const transformCss = `scale(${evaluated.scale}) rotate(${evaluated.rotation}deg)`

  if (element.type === "text") {
    return (
      <div
        role="button"
        tabIndex={-1}
        aria-label={`Text element: ${element.text.slice(0, 40)}`}
        aria-pressed={selected}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(event) => {
          event.stopPropagation()
          onSelect(element.id)

          if (locked || readOnly) {
            return
          }

          const textInput = document.getElementById("element-text")
          if (textInput instanceof HTMLTextAreaElement) {
            textInput.focus()
            textInput.select()
          }
        }}
        className={cn(
          "absolute min-h-[1em] touch-none rounded-sm outline-none select-none",
          readOnly
            ? "cursor-default"
            : locked
              ? "cursor-pointer"
              : "cursor-move",
          selectionClass
        )}
        style={{
          left: `${evaluated.x * 100}%`,
          top: `${evaluated.y * 100}%`,
          width: `${element.width * 100}%`,
          transform: transformCss,
          transformOrigin: "center center",
        }}
      >
        <div
          style={{
            opacity: evaluated.opacity,
            color: element.color,
            fontSize: `${clamp(
              element.fontSize,
              MIN_FONT_SIZE_RATIO,
              MAX_FONT_SIZE_RATIO
            ) * 100}cqw`,
            fontWeight: element.fontWeight,
            lineHeight: 1.15,
            textAlign: element.textAlign ?? "left",
            whiteSpace: "pre-wrap",
            overflowWrap: "break-word",
            ...(element.backgroundEnabled
              ? {
                  backgroundColor: hexToRgba(
                    element.backgroundColor ?? "#0f172a",
                    0.88
                  ),
                  borderRadius: "0.35em",
                  padding: "0.24em 0.52em",
                  boxShadow: "0 4px 14px rgba(15, 23, 42, 0.22)",
                }
              : {}),
          }}
        >
          {element.text || " "}
        </div>
      </div>
    )
  }

  if (element.type === "character") {
    return (
      <div
        role="button"
        tabIndex={-1}
        aria-label={`Character element: ${element.characterId}`}
        aria-pressed={selected}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        className={cn(
          "group absolute touch-none rounded-sm outline-none select-none",
          readOnly
            ? "cursor-default"
            : locked
              ? "cursor-pointer"
              : "cursor-move",
          selectionClass
        )}
        style={{
          left: `${evaluated.x * 100}%`,
          top: `${evaluated.y * 100}%`,
          width: `${element.width * 100}%`,
          height: `${element.height * 100}%`,
          transform: transformCss,
          transformOrigin: "center center",
        }}
      >
        <CanvasCharacter
          characterId={element.characterId}
          pose={element.pose}
          expression={element.expression}
          facing={element.facing}
          effect={element.effect}
          talking={element.talking}
          speechBubble={element.speechBubble}
          playheadMs={playheadMs}
          opacity={evaluated.opacity}
          seed={element.zIndex ?? 0}
        />

        {selected && !isPlaying && !locked && !readOnly ? (
          <span
            role="presentation"
            aria-hidden="true"
            onPointerDown={beginResize}
            onPointerMove={moveResize}
            onPointerUp={endResize}
            onPointerCancel={endResize}
            className="absolute -right-1.5 -bottom-1.5 size-3.5 cursor-se-resize touch-none rounded-sm border border-white bg-indigo-600 shadow-sm"
          />
        ) : null}

        {selected && !isPlaying && !readOnly ? (
          <span className="absolute top-1 left-1 rounded bg-rose-600/90 px-1 py-0.5 text-[9px] font-medium text-white">
            Character
          </span>
        ) : null}
      </div>
    )
  }

  if (element.type === "caption") {
    return (
      <div
        role="button"
        tabIndex={-1}
        aria-label={`Caption cue: ${element.text.slice(0, 40)}`}
        aria-pressed={selected}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onDoubleClick={(event) => {
          event.stopPropagation()
          onSelect(element.id)

          if (locked || readOnly) {
            return
          }

          const captionInput = document.getElementById("element-caption-text")
          if (captionInput instanceof HTMLTextAreaElement) {
            captionInput.focus()
            captionInput.select()
          }
        }}
        className={cn(
          "absolute flex touch-none items-center overflow-hidden rounded-sm outline-none select-none",
          readOnly
            ? "cursor-default"
            : locked
              ? "cursor-pointer"
              : "cursor-move",
          selectionClass
        )}
        style={{
          left: `${evaluated.x * 100}%`,
          top: `${evaluated.y * 100}%`,
          width: `${element.width * 100}%`,
          height: `${element.height * 100}%`,
          transform: transformCss,
          transformOrigin: "center center",
        }}
      >
        <CanvasCaption
          element={element}
          playheadMs={playheadMs}
          sceneDurationMs={sceneDurationMs}
          opacity={evaluated.opacity}
          canvasAspect={canvasWidth / Math.max(canvasHeight, 1)}
        />
      </div>
    )
  }

  const isVideo = element.type === "video"
  const isMedia = element.type === "image" || isVideo

  return (
    <div
      role="button"
      tabIndex={-1}
      aria-label={
        asset
          ? `${isVideo ? "Video" : "Image"} element: ${asset.name}`
          : isVideo
            ? "Video element"
            : "Image element"
      }
      aria-pressed={selected}
      onPointerDown={beginDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className={cn(
        "group absolute touch-none rounded-sm outline-none select-none",
        readOnly
          ? "cursor-default"
          : locked
            ? "cursor-pointer"
            : "cursor-move",
        selectionClass
      )}
      style={{
        left: `${evaluated.x * 100}%`,
        top: `${evaluated.y * 100}%`,
        width: `${element.width * 100}%`,
        height: `${element.height * 100}%`,
        transform: transformCss,
        transformOrigin: "center center",
      }}
    >
      <div
        className="size-full overflow-hidden rounded-sm"
        style={{ opacity: evaluated.opacity }}
      >
        {asset ? (
          element.type === "video" ? (
            <CanvasVideo
              element={element}
              asset={asset}
              isPlaying={isPlaying}
              playheadMs={playheadMs}
              sceneDurationMs={sceneDurationMs}
              soloActive={soloActive}
            />
          ) : (
            <CanvasImage asset={asset} />
          )
        ) : (
          <MissingImage />
        )}
      </div>

      {selected && !isPlaying && !locked && !readOnly && isMedia ? (
        <span
          role="presentation"
          aria-hidden="true"
          onPointerDown={beginResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          onPointerCancel={endResize}
          className="absolute -right-1.5 -bottom-1.5 size-3.5 cursor-se-resize touch-none rounded-sm border border-white bg-indigo-600 shadow-sm"
        />
      ) : null}

      {selected && !isPlaying && !readOnly ? (
        <span className="absolute top-1 left-1 rounded bg-indigo-600/90 px-1 py-0.5 text-[9px] font-medium text-white">
          {isVideo ? "Video" : "Image"}
        </span>
      ) : null}
    </div>
  )
}

export function SceneEditorCanvas({
  canvasWidth,
  canvasHeight,
  backgroundColor,
  backgroundMode,
  backgroundPresetId,
  backgroundAssetId,
  backgroundOverlay,
  cameraMotion,
  elements,
  assetsById,
  selectedId,
  playheadMs,
  sceneDurationMs,
  isPlaying,
  readOnly = false,
  className,
  onSelect,
  onChange,
  onDelete,
  onBeginGesture,
  onEndGesture,
}: SceneEditorCanvasProps) {
  const stageRef = useRef<HTMLDivElement>(null)
  const safeWidth = Math.max(1, Math.round(canvasWidth))
  const safeHeight = Math.max(1, Math.round(canvasHeight))
  const stageWidth = `min(100cqw, calc(100cqh * ${safeWidth} / ${safeHeight}))`
  const soloActive = hasSoloedMedia(elements)
  const background = resolveSceneBackgroundSettings({
    backgroundColor,
    backgroundMode,
    backgroundPresetId,
    backgroundAssetId,
    backgroundOverlay,
    cameraMotion,
  })
  const backgroundAsset = background.imageAssetId
    ? (assetsById.get(background.imageAssetId) ?? null)
    : null
  const camera = evaluateCameraAtTime(
    background.cameraMotion,
    playheadMs,
    sceneDurationMs
  )

  function focusCanvas() {
    stageRef.current?.focus({ preventScroll: true })
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    if (readOnly || !selectedId) {
      return
    }

    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault()
      onDelete(selectedId)
      return
    }

    if (event.key === "Escape") {
      event.preventDefault()
      onSelect(null)
    }
  }

  return (
    <div
      className={cn(
        "flex h-[44vh] min-h-[260px] max-h-[420px] w-full items-center justify-center xl:h-auto xl:min-h-0 xl:max-h-none xl:flex-1",
        className
      )}
      style={{ containerType: "size" }}
    >
      <div
        ref={stageRef}
        data-canvas-stage
        role="application"
        aria-label="Scene canvas"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={(event) => {
          const target = event.target as HTMLElement
          if (
            !readOnly &&
            (target === event.currentTarget ||
              target.dataset.canvasCamera === "true")
          ) {
            onSelect(null)
          }
        }}
        className="relative shrink-0 overflow-hidden rounded-xl border border-slate-300 shadow-inner outline-none focus-visible:ring-3 focus-visible:ring-indigo-500/25"
        style={{
          width: stageWidth,
          aspectRatio: `${safeWidth} / ${safeHeight}`,
          backgroundColor,
          containerType: "inline-size",
          touchAction: "none",
        }}
      >
        <SceneBackground
          mode={background.mode}
          backgroundColor={background.backgroundColor}
          presetId={background.presetId ?? undefined}
          imageAsset={backgroundAsset}
          overlay={background.overlay}
        />

        <div
          data-canvas-camera="true"
          className="absolute inset-0"
          style={{
            transform: `translate(${camera.translateXPercent}%, ${camera.translateYPercent}%) scale(${camera.scale})`,
            transformOrigin: "center center",
          }}
        >
          {elements.map((element) => {
            if (!isElementVisible(element) || element.type === "audio") {
              return null
            }

            const evaluated = evaluateElementAtTime(
              element,
              playheadMs,
              sceneDurationMs
            )

            if (!evaluated.visible) {
              return null
            }

            return (
              <CanvasElement
                key={element.id}
                element={element}
                evaluated={evaluated}
                asset={
                  element.type === "image" || element.type === "video"
                    ? (assetsById.get(element.assetId) ?? null)
                    : null
                }
                selected={element.id === selectedId}
                isPlaying={isPlaying}
                readOnly={readOnly}
                playheadMs={playheadMs}
                sceneDurationMs={sceneDurationMs}
                canvasWidth={safeWidth}
                canvasHeight={safeHeight}
                soloActive={soloActive}
                onSelect={(id) => {
                  onSelect(id)
                  focusCanvas()
                }}
                onChange={onChange}
                onFocusCanvas={focusCanvas}
                onBeginGesture={onBeginGesture}
                onEndGesture={onEndGesture}
              />
            )
          })}
        </div>

        {elements.length === 0 && !readOnly ? (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-1 p-6 text-center">
            <span className="text-xs font-medium text-slate-500">
              This scene is empty
            </span>
            <span className="text-[11px] text-slate-400">
              Add text, an image, a video, or audio to start building the frame.
            </span>
          </div>
        ) : null}
      </div>

      {elements.map((element) => {
        if (element.type !== "audio") {
          return null
        }

        const asset = assetsById.get(element.assetId)

        if (!asset) {
          return null
        }

        return (
          <SceneAudioPlayback
            key={element.id}
            element={element}
            asset={asset}
            isPlaying={isPlaying}
            playheadMs={playheadMs}
            sceneDurationMs={sceneDurationMs}
            soloActive={soloActive}
          />
        )
      })}
    </div>
  )
}
