"use client"

import { useMemo, useRef, useState } from "react"
import {
  Captions,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Headphones,
  Image as ImageIcon,
  Lock,
  Magnet,
  Minus,
  MonitorPlay,
  Music2,
  Pause,
  Play,
  Plus,
  SkipBack,
  Smile,
  Trash2,
  Type,
  Unlock,
  Video as VideoIcon,
  Volume2,
  VolumeX,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useVideoFilmstrip } from "@/hooks/use-video-filmstrip"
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
import type { Asset, Scene, SceneElement } from "@/lib/database/types"
import { resolveFilmstripFrameCount } from "@/lib/media/video-filmstrip"
import {
  clamp,
  getSceneElementLabel,
  hasSoloedMedia,
  isElementLocked,
  isElementSolo,
  isElementVisible,
} from "@/lib/scene-editor"
import { MAX_SCENE_DURATION } from "@/lib/scene-meta"

interface SceneTimelineProps {
  elements: SceneElement[]
  assetsById: Map<string, Asset>
  selectedId: string | null
  playheadMs: number
  sceneDurationMs: number
  isPlaying: boolean
  scenes: Scene[]
  currentSceneId: string
  isDirty: boolean
  onTogglePlay: () => void
  onOpenProjectPreview: () => void
  onSeek: (timeMs: number) => void
  onSceneDurationChange: (seconds: number) => void
  onSelect: (id: string | null) => void
  onChangeElement: (element: SceneElement) => void
  onBeginElementGesture: () => void
  onEndElementGesture: () => void
  onSwitchScene: (sceneId: string) => void
}

type TimelineCategory =
  | "video"
  | "image"
  | "character"
  | "text"
  | "caption"
  | "audio"

interface CategoryMeta {
  key: TimelineCategory
  label: string
  icon: typeof Type
  iconClass: string
  clipClass: string
}

const CATEGORIES: CategoryMeta[] = [
  {
    key: "video",
    label: "Videos",
    icon: VideoIcon,
    iconClass: "bg-sky-50 text-sky-600",
    clipClass: "border-sky-300 bg-sky-100/80 text-sky-900",
  },
  {
    key: "image",
    label: "Images",
    icon: ImageIcon,
    iconClass: "bg-emerald-50 text-emerald-600",
    clipClass: "border-emerald-300 bg-emerald-100/80 text-emerald-900",
  },
  {
    key: "character",
    label: "Characters",
    icon: Smile,
    iconClass: "bg-rose-50 text-rose-600",
    clipClass: "border-rose-300 bg-rose-100/80 text-rose-900",
  },
  {
    key: "text",
    label: "Text",
    icon: Type,
    iconClass: "bg-indigo-50 text-indigo-600",
    clipClass: "border-indigo-300 bg-indigo-100/80 text-indigo-900",
  },
  {
    key: "caption",
    label: "Captions",
    icon: Captions,
    iconClass: "bg-amber-50 text-amber-600",
    clipClass: "border-amber-300 bg-amber-100/80 text-amber-900",
  },
  {
    key: "audio",
    label: "Audio",
    icon: Music2,
    iconClass: "bg-violet-50 text-violet-600",
    clipClass: "border-violet-300 bg-violet-100/80 text-violet-900",
  },
]

const CATEGORY_BY_KEY = new Map(CATEGORIES.map((item) => [item.key, item]))

const RULER_STEPS_MS = [
  50, 100, 200, 250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000,
  300000,
]

const RULER_HEIGHT = 30
const SCENE_ROW_HEIGHT = 34
const CATEGORY_ROW_HEIGHT = 26
const ELEMENT_ROW_HEIGHT = 32

const MIN_ZOOM = 1
const MAX_ZOOM = 8

/**
 * Trim handles never take more than this share of a clip, so even a clip that
 * is only a few milliseconds long keeps a draggable area in the middle.
 */
const TRIM_HANDLE_MAX_RATIO = 0.22
const TRIM_HANDLE_STYLE = {
  width: `min(0.5rem, ${TRIM_HANDLE_MAX_RATIO * 100}%)`,
} as const

/**
 * A very short clip still needs a real hit area. The visual width may differ
 * from the exact duration by a few pixels, but the timing math stays exact.
 */
const MIN_CLIP_HIT_WIDTH_PX = 16

function pickRulerStepMs(durationMs: number, zoom: number): number {
  const visibleDuration = durationMs / Math.max(zoom, 1)

  for (const step of RULER_STEPS_MS) {
    if (visibleDuration / step <= 8) {
      return step
    }
  }

  return RULER_STEPS_MS[RULER_STEPS_MS.length - 1]
}

function formatTickLabel(timeMs: number): string {
  if (timeMs === 0) {
    return "0s"
  }

  if (timeMs < 1000) {
    return `${(timeMs / 1000)
      .toFixed(2)
      .replace(/0+$/, "")
      .replace(/\.$/, "")}s`
  }

  const seconds = timeMs / 1000
  return Number.isInteger(seconds) ? `${seconds}s` : `${seconds.toFixed(1)}s`
}

function getCategoryCollapseKey(
  sceneId: string,
  category: TimelineCategory
): string {
  return `${sceneId}:${category}`
}

function getElementIconClass(type: SceneElement["type"]): string {
  return CATEGORY_BY_KEY.get(type)?.iconClass ?? "bg-muted text-muted-foreground"
}

function getElementClipClass(type: SceneElement["type"]): string {
  return (
    CATEGORY_BY_KEY.get(type)?.clipClass ??
    "border-border bg-muted text-muted-foreground"
  )
}

function ElementIcon({
  type,
  className,
}: {
  type: SceneElement["type"]
  className?: string
}) {
  const meta = CATEGORY_BY_KEY.get(type)
  const Icon = meta?.icon ?? Type

  return (
    <span
      className={cn(
        "flex size-5 shrink-0 items-center justify-center rounded",
        getElementIconClass(type),
        className
      )}
    >
      <Icon className="size-3" />
    </span>
  )
}

interface SceneSummary {
  scene: Scene
  startMs: number
  endMs: number
  durationMs: number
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

interface ElementQuickControlsProps {
  element: SceneElement
  soloActive: boolean
  onChange: (element: SceneElement) => void
}

function ElementQuickControls({
  element,
  soloActive,
  onChange,
}: ElementQuickControlsProps) {
  const visible = isElementVisible(element)
  const locked = isElementLocked(element)
  const isMedia = element.type === "video" || element.type === "audio"
  const solo = isElementSolo(element)
  const baseMuted = isMedia
    ? element.type === "video"
      ? element.muted !== false
      : element.muted === true
    : false
  const silencedBySolo = soloActive && isMedia && !solo && !baseMuted
  const effectiveMuted = baseMuted || silencedBySolo

  return (
    <div className="flex shrink-0 items-center gap-0.5">
      {isMedia ? (
        <>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={baseMuted ? "Unmute track" : "Mute track"}
            aria-pressed={effectiveMuted}
            title={
              silencedBySolo
                ? "Silenced because another media track is soloed"
                : baseMuted
                  ? "Unmute track"
                  : "Mute track"
            }
            onClick={() => onChange({ ...element, muted: !baseMuted })}
            className={cn(
              "text-muted-foreground",
              effectiveMuted && "text-rose-600"
            )}
          >
            {effectiveMuted ? (
              <VolumeX className="size-3.5" />
            ) : (
              <Volume2 className="size-3.5" />
            )}
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={solo ? "Unsolo track" : "Solo track"}
            aria-pressed={solo}
            title={
              solo
                ? "Unsolo track"
                : "Solo track (silences other video/audio tracks)"
            }
            onClick={() => onChange({ ...element, solo: !solo })}
            className={cn(
              "text-muted-foreground",
              solo && "bg-amber-100 text-amber-700 hover:text-amber-800"
            )}
          >
            <Headphones className="size-3.5" />
          </Button>
        </>
      ) : null}

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={visible ? "Hide layer" : "Show layer"}
        aria-pressed={!visible}
        title={visible ? "Hide layer" : "Show layer"}
        onClick={() => onChange({ ...element, visible: !visible })}
        className={cn("text-muted-foreground", !visible && "text-indigo-600")}
      >
        {visible ? (
          <Eye className="size-3.5" />
        ) : (
          <EyeOff className="size-3.5" />
        )}
      </Button>

      <Button
        type="button"
        variant="ghost"
        size="icon-xs"
        aria-label={locked ? "Unlock layer" : "Lock layer"}
        aria-pressed={locked}
        title={locked ? "Unlock layer" : "Lock layer"}
        onClick={() => onChange({ ...element, locked: !locked })}
        className={cn("text-muted-foreground", locked && "text-amber-600")}
      >
        {locked ? (
          <Lock className="size-3.5" />
        ) : (
          <Unlock className="size-3.5" />
        )}
      </Button>
    </div>
  )
}

interface TimelineElementLaneProps {
  element: SceneElement
  label: string
  videoAsset: Asset | null
  selected: boolean
  playheadMs: number
  sceneDurationMs: number
  snapEnabled: boolean
  onSelect: (id: string) => void
  onSeek: (timeMs: number) => void
  onChange: (element: SceneElement) => void
  onBeginGesture: () => void
  onEndGesture: () => void
}

function VideoClipFilmstrip({
  asset,
  frameCount,
}: {
  asset: Asset
  frameCount: number
}) {
  const { status, frames } = useVideoFilmstrip(asset, frameCount)

  if (status !== "ready" || frames.length === 0) {
    return null
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 flex overflow-hidden rounded-[5px]"
    >
      {frames.map((frame, index) => (
        <span
          key={`${asset.id}-${index}`}
          className="h-full min-w-0 flex-1 bg-slate-700 bg-cover bg-center"
          style={{ backgroundImage: `url(${frame})` }}
        />
      ))}
    </div>
  )
}

function TimelineElementLane({
  element,
  label,
  videoAsset,
  selected,
  playheadMs,
  sceneDurationMs,
  snapEnabled,
  onSelect,
  onSeek,
  onChange,
  onBeginGesture,
  onEndGesture,
}: TimelineElementLaneProps) {
  const laneRef = useRef<HTMLDivElement>(null)
  const [clipDrag, setClipDrag] = useState<ClipDragState | null>(null)
  const [kfDrag, setKfDrag] = useState<KeyframeDragState | null>(null)

  const timing = resolveElementTiming(element, sceneDurationMs)
  const keyframes = sortKeyframes(element.keyframes)
  const activeKeyframe = findKeyframeAtTime(keyframes, playheadMs)

  const startPercent = (timing.startTimeMs / sceneDurationMs) * 100
  const widthPercent =
    ((timing.endTimeMs - timing.startTimeMs) / sceneDurationMs) * 100
  const isAudio = element.type === "audio"
  const isVideo = element.type === "video"
  const locked = isElementLocked(element)
  const filmstripFrameCount = isVideo
    ? resolveFilmstripFrameCount(
        timing.endTimeMs - timing.startTimeMs,
        sceneDurationMs
      )
    : 0

  function beginClipDrag(
    event: React.PointerEvent<HTMLElement>,
    mode: ClipDragState["mode"]
  ) {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return
    }

    event.stopPropagation()
    onSelect(element.id)

    // Locked layers can still be inspected, but never retimed from the
    // timeline. The quick controls stay available to unlock them.
    if (isElementLocked(element)) {
      return
    }

    const lane = laneRef.current
    if (!lane) {
      return
    }

    const rect = lane.getBoundingClientRect()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture is an optimization. Dragging still works without it.
    }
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
    const deltaMs = snapEnabled
      ? Math.round(rawDeltaMs / KEYFRAME_SNAP_MS) * KEYFRAME_SNAP_MS
      : Math.round(rawDeltaMs)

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

    if (isElementLocked(element)) {
      return
    }

    const lane = laneRef.current
    if (!lane) {
      return
    }

    const rect = lane.getBoundingClientRect()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Capture is an optional enhancement for keys created without it.
    }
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
    const targetMs = kfDrag.originTimeMs + deltaMs
    const updated = moveKeyframeInElement(
      element,
      kfDrag.keyframeId,
      targetMs,
      sceneDurationMs,
      snapEnabled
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

  return (
    <div
      ref={laneRef}
      data-timeline-track={element.id}
      onPointerDown={() => onSelect(element.id)}
      style={{ height: ELEMENT_ROW_HEIGHT }}
      className={cn(
        "relative border-b border-border/60",
        selected ? "bg-indigo-50/45" : "hover:bg-muted/20"
      )}
    >
      <div className="absolute inset-x-0 inset-y-1">
        <div
          onPointerDown={(event) => beginClipDrag(event, "move")}
          onPointerMove={moveClipDrag}
          onPointerUp={endClipDrag}
          onPointerCancel={endClipDrag}
          className={cn(
            "absolute inset-y-0 flex touch-none items-center rounded-md border px-2 text-[10px] font-medium select-none",
            locked
              ? "cursor-not-allowed"
              : "cursor-grab active:cursor-grabbing",
            getElementClipClass(element.type),
            selected && "ring-2 ring-indigo-500/70"
          )}
          style={{
            left: `${startPercent}%`,
            width: `${Math.max(widthPercent, 1.5)}%`,
            minWidth: MIN_CLIP_HIT_WIDTH_PX,
          }}
        >
          {isVideo && videoAsset ? (
            <VideoClipFilmstrip
              asset={videoAsset}
              frameCount={filmstripFrameCount}
            />
          ) : null}
          <span
            role="presentation"
            aria-label="Trim start"
            onPointerDown={(event) => beginClipDrag(event, "start")}
            onPointerMove={moveClipDrag}
            onPointerUp={endClipDrag}
            onPointerCancel={endClipDrag}
            style={TRIM_HANDLE_STYLE}
            className="absolute inset-y-0 left-0 z-[3] touch-none cursor-ew-resize rounded-l-md hover:bg-black/10"
          />
          <span
            className={cn(
              "relative z-[2] truncate px-1",
              isVideo &&
                "min-w-0 rounded-sm bg-slate-950/65 px-1.5 py-0.5 text-[9px] font-semibold text-white shadow-sm"
            )}
          >
            {label}
          </span>
          <span
            role="presentation"
            aria-label="Trim end"
            onPointerDown={(event) => beginClipDrag(event, "end")}
            onPointerMove={moveClipDrag}
            onPointerUp={endClipDrag}
            onPointerCancel={endClipDrag}
            style={TRIM_HANDLE_STYLE}
            className="absolute inset-y-0 right-0 z-[3] touch-none cursor-ew-resize rounded-r-md hover:bg-black/10"
          />
        </div>

        {isAudio || element.type === "caption"
          ? null
          : keyframes.map((keyframe) => {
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
  )
}

export function SceneTimeline({
  elements,
  assetsById,
  selectedId,
  playheadMs,
  sceneDurationMs,
  isPlaying,
  scenes,
  currentSceneId,
  isDirty,
  onTogglePlay,
  onOpenProjectPreview,
  onSeek,
  onSceneDurationChange,
  onSelect,
  onChangeElement,
  onBeginElementGesture,
  onEndElementGesture,
  onSwitchScene,
}: SceneTimelineProps) {
  const rulerRef = useRef<HTMLDivElement>(null)
  const [scrubPointerId, setScrubPointerId] = useState<number | null>(null)
  const [durationDraft, setDurationDraft] = useState<string | null>(null)
  const [zoom, setZoom] = useState(MIN_ZOOM)
  const [snapEnabled, setSnapEnabled] = useState(true)
  const [collapsedScenes, setCollapsedScenes] = useState<Set<string>>(
    () => new Set()
  )
  const [collapsedCategories, setCollapsedCategories] = useState<Set<string>>(
    () => new Set()
  )

  const durationSeconds = sceneDurationMs / 1000
  const displayDuration =
    durationDraft ?? String(Number(durationSeconds.toFixed(2)))

  const activeScene = useMemo(
    () => scenes.find((item) => item.id === currentSceneId) ?? null,
    [scenes, currentSceneId]
  )

  const sceneSummaries = useMemo<SceneSummary[]>(() => {
    const ordered = [...scenes].sort((first, second) => first.order - second.order)
    const summaries: SceneSummary[] = []
    let cursor = 0

    for (const scene of ordered) {
      const durationMs =
        scene.id === currentSceneId
          ? sceneDurationMs
          : Math.max(1, Math.round(scene.duration * 1000))
      const startMs = cursor
      cursor += durationMs
      summaries.push({ scene, startMs, endMs: cursor, durationMs })
    }

    return summaries
  }, [scenes, currentSceneId, sceneDurationMs])

  const projectDurationMs = sceneSummaries.reduce(
    (total, summary) => total + summary.durationMs,
    0
  )

  const sceneStripColumns = sceneSummaries.length
    ? sceneSummaries
        .map(
          (summary) =>
            `minmax(120px, ${Math.max(summary.durationMs, 1)}fr)`
        )
        .join(" ")
    : "minmax(120px, 1fr)"

  const selectedElement = useMemo(
    () => elements.find((item) => item.id === selectedId) ?? null,
    [elements, selectedId]
  )
  const activeKeyframe = selectedElement
    ? findKeyframeAtTime(selectedElement.keyframes, playheadMs)
    : null
  const soloActive = hasSoloedMedia(elements)

  const groupedElements = useMemo(() => {
    const grouped: Record<TimelineCategory, SceneElement[]> = {
      video: [],
      image: [],
      character: [],
      text: [],
      caption: [],
      audio: [],
    }

    for (const element of elements) {
      grouped[element.type].push(element)
    }

    for (const category of CATEGORIES) {
      grouped[category.key].sort(
        (first, second) =>
          (second.zIndex ?? 0) - (first.zIndex ?? 0)
      )
    }

    return grouped
  }, [elements])

  const sceneCollapsed = collapsedScenes.has(currentSceneId)

  const rows = useMemo(() => {
    const timelineRows: Array<
      | { kind: "scene" }
      | { kind: "category"; category: TimelineCategory; count: number }
      | { kind: "element"; element: SceneElement }
    > = [{ kind: "scene" }]

    if (sceneCollapsed) {
      return timelineRows
    }

    for (const category of CATEGORIES) {
      const items = groupedElements[category.key]
      timelineRows.push({
        kind: "category",
        category: category.key,
        count: items.length,
      })

      if (
        collapsedCategories.has(
          getCategoryCollapseKey(currentSceneId, category.key)
        )
      ) {
        continue
      }

      for (const element of items) {
        timelineRows.push({ kind: "element", element })
      }
    }

    return timelineRows
  }, [
    collapsedCategories,
    currentSceneId,
    groupedElements,
    sceneCollapsed,
  ])

  function toggleSceneCollapsed() {
    setCollapsedScenes((previous) => {
      const next = new Set(previous)
      if (next.has(currentSceneId)) {
        next.delete(currentSceneId)
      } else {
        next.add(currentSceneId)
      }
      return next
    })
  }

  function toggleCategoryCollapsed(category: TimelineCategory) {
    const key = getCategoryCollapseKey(currentSceneId, category)
    setCollapsedCategories((previous) => {
      const next = new Set(previous)
      if (next.has(key)) {
        next.delete(key)
      } else {
        next.add(key)
      }
      return next
    })
  }

  const rulerTicks = useMemo(() => {
    const stepMs = pickRulerStepMs(sceneDurationMs, zoom)
    const ticks: number[] = []
    for (let time = 0; time <= sceneDurationMs; time += stepMs) {
      ticks.push(time)
    }
    if (ticks[ticks.length - 1] !== sceneDurationMs) {
      ticks.push(sceneDurationMs)
    }
    return ticks
  }, [sceneDurationMs, zoom])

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
    if (
      !selectedElement ||
      selectedElement.type === "audio" ||
      selectedElement.type === "caption"
    ) {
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
  const canAddKeyframe =
    selectedElement !== null &&
    selectedElement.type !== "audio" &&
    selectedElement.type !== "caption"

  function handleZoomChange(next: number) {
    setZoom(clamp(Math.round(next), MIN_ZOOM, MAX_ZOOM))
  }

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
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            onClick={() => onSeek(Math.max(0, playheadMs - 100))}
            aria-label="Step playhead back"
            title="Step back 100ms"
          >
            <ChevronLeft className="size-3.5" />
          </Button>
          <Button
            type="button"
            size="icon-sm"
            variant="outline"
            onClick={() => onSeek(Math.min(sceneDurationMs, playheadMs + 100))}
            aria-label="Step playhead forward"
            title="Step forward 100ms"
          >
            <ChevronRight className="size-3.5" />
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={onOpenProjectPreview}
            aria-label="Open full project preview"
            title="Play every scene in project order"
            className="h-8 gap-1.5 px-2.5 text-xs"
          >
            <MonitorPlay className="size-3.5 text-indigo-600" />
            Preview project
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
          <div className="flex items-center gap-1.5 rounded-md border border-border bg-white px-1.5 py-0.5">
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={() => handleZoomChange(zoom - 1)}
              disabled={zoom <= MIN_ZOOM}
              aria-label="Zoom timeline out"
              title="Zoom out"
            >
              <Minus className="size-3" />
            </Button>
            <input
              type="range"
              min={MIN_ZOOM}
              max={MAX_ZOOM}
              step={1}
              value={zoom}
              onChange={(event) => handleZoomChange(Number(event.target.value))}
              aria-label="Timeline zoom"
              className="h-1.5 w-16 cursor-pointer accent-indigo-600"
            />
            <Button
              type="button"
              size="icon-xs"
              variant="ghost"
              onClick={() => handleZoomChange(zoom + 1)}
              disabled={zoom >= MAX_ZOOM}
              aria-label="Zoom timeline in"
              title="Zoom in"
            >
              <Plus className="size-3" />
            </Button>
            <span className="w-6 text-center text-[10px] font-medium text-muted-foreground tabular-nums">
              {zoom}×
            </span>
          </div>

          <Button
            type="button"
            size="sm"
            variant={snapEnabled ? "secondary" : "outline"}
            onClick={() => setSnapEnabled((previous) => !previous)}
            aria-pressed={snapEnabled}
            title="Snap clip and keyframe drags to 10ms"
            className={cn(
              "h-8 gap-1.5 px-2.5 text-xs",
              snapEnabled && "text-indigo-700"
            )}
          >
            <Magnet className="size-3.5" />
            Snap
          </Button>

          <div className="flex items-center gap-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={handleQuickAddKeyframe}
              disabled={!canAddKeyframe}
              title={
                canAddKeyframe
                  ? "Add or update a keyframe at the playhead"
                  : "Select a text, image, or video layer to add keyframes"
              }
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

      <div className="border-b border-border/70 bg-muted/10 px-3 py-2">
        <div className="mb-1.5 flex items-center justify-between gap-2 px-0.5">
          <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
            Scenes · {sceneSummaries.length}
          </span>
          <span className="text-[10px] text-muted-foreground">
            Total {formatTimelineSeconds(projectDurationMs)}
          </span>
        </div>
        <div className="overflow-x-auto">
          <div
            className="grid min-w-full gap-1.5"
            style={{ gridTemplateColumns: sceneStripColumns }}
          >
            {sceneSummaries.map((summary) => {
              const isActive = summary.scene.id === currentSceneId

              return (
                <button
                  key={summary.scene.id}
                  type="button"
                  data-scene-block={summary.scene.id}
                  aria-current={isActive ? "true" : undefined}
                  title={`${summary.scene.name} · ${formatTimelineSeconds(
                    summary.durationMs
                  )}`}
                  onClick={() => {
                    if (!isActive) {
                      onSwitchScene(summary.scene.id)
                    }
                  }}
                  className={cn(
                    "flex min-w-0 flex-col justify-center rounded-lg border px-2.5 py-1.5 text-left transition-colors",
                    isActive
                      ? "border-indigo-400 bg-indigo-50/70 ring-1 ring-indigo-300"
                      : "border-border bg-white hover:border-indigo-200 hover:bg-muted/40"
                  )}
                >
                  <span className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "flex size-4 shrink-0 items-center justify-center rounded text-[9px] font-semibold",
                        isActive
                          ? "bg-indigo-600 text-white"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {summary.scene.order + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground">
                      {summary.scene.name}
                    </span>
                    {isActive && isDirty ? (
                      <span
                        aria-label="Unsaved changes in this scene"
                        title="Unsaved changes"
                        className="size-1.5 shrink-0 rounded-full bg-amber-500"
                      />
                    ) : null}
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2 text-[10px] text-muted-foreground">
                    <span className="truncate font-mono">
                      {formatTimelineSeconds(summary.startMs)}–
                      {formatTimelineSeconds(summary.endMs)}
                    </span>
                    <span className="shrink-0 tabular-nums">
                      {formatTimelineSeconds(summary.durationMs)}
                    </span>
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      </div>

      <div className="flex">
        <div className="w-52 shrink-0 border-r border-border/70 sm:w-60">
          <div
            style={{ height: RULER_HEIGHT }}
            className="flex items-center border-b border-border/70 bg-muted/30 px-2 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase"
          >
            Tracks
          </div>

          {rows.map((row) => {
            if (row.kind === "scene") {
              return (
                <div
                  key="scene-row"
                  style={{ height: SCENE_ROW_HEIGHT }}
                  className="flex items-center gap-1.5 border-b border-border/70 bg-muted/20 pr-2 pl-1.5"
                >
                  <button
                    type="button"
                    onClick={toggleSceneCollapsed}
                    aria-expanded={!sceneCollapsed}
                    aria-label={
                      sceneCollapsed ? "Expand scene group" : "Collapse scene group"
                    }
                    className="flex size-5 shrink-0 items-center justify-center rounded outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <ChevronDown
                      className={cn(
                        "size-3.5 text-muted-foreground transition-transform",
                        sceneCollapsed && "-rotate-90"
                      )}
                    />
                  </button>
                  <span className="flex min-w-0 flex-1 items-center gap-1.5">
                    <span className="flex size-5 shrink-0 items-center justify-center rounded bg-indigo-600 text-[9px] font-semibold text-white">
                      {(activeScene?.order ?? 0) + 1}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[11px] font-semibold text-foreground">
                      {activeScene?.name ?? "Current scene"}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono text-[10px] text-muted-foreground tabular-nums">
                    {formatTimelineSeconds(sceneDurationMs)}
                  </span>
                </div>
              )
            }

            if (row.kind === "category") {
              const meta =
                CATEGORY_BY_KEY.get(row.category) ?? CATEGORIES[0]
              const Icon = meta.icon
              const expanded = !collapsedCategories.has(
                getCategoryCollapseKey(currentSceneId, row.category)
              )

              return (
                <div
                  key={`category-${row.category}`}
                  style={{ height: CATEGORY_ROW_HEIGHT }}
                  className="flex items-center gap-1 border-b border-border/60 bg-muted/10 pr-2 pl-3"
                >
                  <button
                    type="button"
                    onClick={() => toggleCategoryCollapsed(row.category)}
                    aria-expanded={expanded}
                    aria-label={
                      expanded
                        ? `Collapse ${meta.label}`
                        : `Expand ${meta.label}`
                    }
                    className="flex size-5 shrink-0 items-center justify-center rounded outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <ChevronDown
                      className={cn(
                        "size-3 text-muted-foreground transition-transform",
                        !expanded && "-rotate-90"
                      )}
                    />
                  </button>
                  <span
                    className={cn(
                      "flex size-4 shrink-0 items-center justify-center rounded",
                      meta.iconClass
                    )}
                  >
                    <Icon className="size-2.5" />
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[11px] font-medium text-foreground">
                    {meta.label}
                  </span>
                  <span className="shrink-0 rounded bg-background px-1 text-[9px] font-medium text-muted-foreground tabular-nums">
                    {row.count}
                  </span>
                </div>
              )
            }

            const element = row.element
            const selected = element.id === selectedId
            const label = getSceneElementLabel(element, assetsById)

            return (
              <div
                key={element.id}
                data-timeline-hierarchy-id={element.id}
                style={{ height: ELEMENT_ROW_HEIGHT }}
                className={cn(
                  "flex items-center gap-1 border-b border-border/60 pr-1.5 pl-6",
                  selected ? "bg-indigo-50/60" : "hover:bg-muted/20"
                )}
              >
                <ElementIcon type={element.type} />
                <button
                  type="button"
                  onClick={() => onSelect(element.id)}
                  aria-pressed={selected}
                  className={cn(
                    "min-w-0 flex-1 truncate rounded px-1 py-0.5 text-left text-[11px] outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40",
                    selected ? "font-medium text-foreground" : "text-foreground"
                  )}
                  title={label}
                >
                  {label}
                </button>
                <ElementQuickControls
                  element={element}
                  soloActive={soloActive}
                  onChange={onChangeElement}
                />
              </div>
            )
          })}
        </div>

        <div className="min-w-0 flex-1 overflow-x-auto">
          <div
            className="relative"
            style={{ width: `${zoom * 100}%`, minWidth: "100%" }}
          >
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
              style={{ height: RULER_HEIGHT }}
              className="relative cursor-pointer border-b border-border/70 bg-muted/30 select-none"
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

            {rows.map((row) => {
              if (row.kind === "scene") {
                return (
                  <div
                    key="scene-lane"
                    style={{ height: SCENE_ROW_HEIGHT }}
                    className="relative border-b border-border/70 bg-muted/10"
                  >
                    <div className="absolute inset-x-0 inset-y-1.5 flex items-center rounded-md border border-indigo-200/70 bg-indigo-50/40 px-2 text-[9px] font-medium text-indigo-700">
                      <span className="truncate">
                        Scene clip · {formatTimelineSeconds(sceneDurationMs)}
                      </span>
                    </div>
                  </div>
                )
              }

              if (row.kind === "category") {
                return (
                  <div
                    key={`category-lane-${row.category}`}
                    style={{ height: CATEGORY_ROW_HEIGHT }}
                    className="border-b border-border/60 bg-muted/10"
                  />
                )
              }

              return (
                <TimelineElementLane
                  key={row.element.id}
                  element={row.element}
                  label={getSceneElementLabel(row.element, assetsById)}
                  videoAsset={
                    row.element.type === "video"
                      ? assetsById.get(row.element.assetId) ?? null
                      : null
                  }
                  selected={row.element.id === selectedId}
                  playheadMs={playheadMs}
                  sceneDurationMs={sceneDurationMs}
                  snapEnabled={snapEnabled}
                  onSelect={onSelect}
                  onSeek={onSeek}
                  onChange={onChangeElement}
                  onBeginGesture={onBeginElementGesture}
                  onEndGesture={onEndElementGesture}
                />
              )
            })}

            <div className="pointer-events-none absolute inset-y-0 right-0 left-0">
              <div
                className="absolute inset-y-0 w-px bg-indigo-600"
                style={{ left: `${playheadPercent}%` }}
              >
                <span className="absolute top-0 -left-1.5 h-2.5 w-3 rounded-b-sm bg-indigo-600" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {elements.length === 0 ? (
        <div className="border-t border-border/70 px-4 py-3 text-center text-[11px] text-muted-foreground">
          Add text, captions, an image, a video, or audio above to create
          timeline tracks.
        </div>
      ) : null}
    </Card>
  )
}
