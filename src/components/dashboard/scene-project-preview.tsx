"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import gsap from "gsap"
import {
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  LoaderCircle,
  Pause,
  Play,
  RotateCcw,
  TriangleAlert,
  X,
} from "lucide-react"

import { SceneEditorCanvas } from "@/components/dashboard/scene-editor-canvas"
import { Button } from "@/components/ui/button"
import { formatTimelineSeconds } from "@/lib/animation"
import type {
  Asset,
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneElement,
} from "@/lib/database/types"

/**
 * One scene prepared for full project playback. The current scene may include
 * unsaved editor changes, so its elements are passed in live instead of being
 * re-read from Dexie.
 */
export interface ProjectPreviewScene {
  id: string
  name: string
  order: number
  durationMs: number
  canvasWidth: number
  canvasHeight: number
  backgroundColor: string
  backgroundMode?: SceneBackgroundMode
  backgroundPresetId?: SceneBackgroundPresetId
  backgroundAssetId?: string
  backgroundOverlay?: number
  cameraMotion?: SceneCameraMotion
  elements: SceneElement[]
}

export type ProjectPreviewStatus = "loading" | "ready" | "error"

export interface SceneProjectPreviewProps {
  status: ProjectPreviewStatus
  error: string | null
  scenes: ProjectPreviewScene[]
  assetsById: Map<string, Asset>
  projectName: string
  isDirty: boolean
  onRetry: () => void
  onClose: () => void
}

/** Preview surfaces are read-only, so every editor callback becomes a no-op. */
const noop = () => {}

function sceneDurationMs(scene: ProjectPreviewScene): number {
  return Math.max(1, Math.round(scene.durationMs))
}

function PreviewHeader({
  projectName,
  isDirty,
  onClose,
}: {
  projectName: string
  isDirty: boolean
  onClose: () => void
}) {
  return (
    <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-slate-950/70 px-3 py-2.5 sm:px-6">
      <div className="flex min-w-0 items-center gap-2.5">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-300">
          <Clapperboard className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold">
            Full project preview
            <span className="rounded-full border border-indigo-400/40 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-medium tracking-wide text-indigo-200 uppercase">
              All scenes
            </span>
          </p>
          <p className="truncate text-[11px] text-slate-400">
            {projectName} · Playing every scene in project order
            {isDirty ? " · includes unsaved changes" : ""}
          </p>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        onClick={onClose}
        aria-label="Close full project preview"
        title="Close preview (Esc)"
        className="shrink-0 text-slate-300 hover:bg-white/10 hover:text-white"
      >
        <X className="size-4" />
      </Button>
    </header>
  )
}

function PreviewLoading() {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 text-slate-300">
      <LoaderCircle className="size-6 animate-spin text-indigo-400" />
      <p className="text-sm">Loading all scenes from local storage…</p>
    </div>
  )
}

function PreviewError({
  error,
  onRetry,
  onClose,
}: {
  error: string | null
  onRetry: () => void
  onClose: () => void
}) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 px-6 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-500/15 text-rose-300">
        <TriangleAlert className="size-7" />
      </div>
      <div className="max-w-md space-y-1.5">
        <h2 className="text-base font-semibold">Could not start the preview</h2>
        <p className="text-sm leading-relaxed text-slate-300">
          {error ?? "Something went wrong while reading local scene data."}
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Button type="button" variant="secondary" onClick={onRetry} className="gap-1.5">
          <RotateCcw className="size-4" />
          Try again
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={onClose}
          className="text-slate-300 hover:bg-white/10 hover:text-white"
        >
          Close
        </Button>
      </div>
    </div>
  )
}

function PreviewEmpty({ onClose }: { onClose: () => void }) {
  return (
    <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center text-slate-300">
      <p className="text-sm">This project has no scenes to preview yet.</p>
      <Button
        type="button"
        variant="secondary"
        onClick={onClose}
        className="gap-1.5"
      >
        <X className="size-4" />
        Close preview
      </Button>
    </div>
  )
}

/**
 * Plays every scene in project order using the shared GSAP ticker. The editor's
 * scene ticker is stopped before this mounts, so exactly one time source drives
 * playback. Each scene transition swaps the canvas elements; media components
 * unmount cleanly and revoke their OPFS object URLs through their own hooks.
 */
function ProjectPreviewPlayer({
  scenes,
  assetsById,
}: {
  scenes: ProjectPreviewScene[]
  assetsById: Map<string, Asset>
}) {
  const [playing, setPlaying] = useState(true)
  const [sceneIndex, setSceneIndex] = useState(0)
  const [elapsedMs, setElapsedMs] = useState(0)
  const [finished, setFinished] = useState(false)
  const indexRef = useRef(0)
  const elapsedRef = useRef(0)

  const totalDurationMs = useMemo(
    () => scenes.reduce((total, item) => total + sceneDurationMs(item), 0),
    [scenes]
  )

  const activeIndex = Math.min(
    Math.max(Math.round(sceneIndex), 0),
    Math.max(scenes.length - 1, 0)
  )
  const activeScene = scenes[activeIndex]

  const applyPosition = useCallback((nextIndex: number, nextElapsedMs: number) => {
    indexRef.current = nextIndex
    elapsedRef.current = nextElapsedMs
    setSceneIndex(nextIndex)
    setElapsedMs(nextElapsedMs)
    setFinished(false)
  }, [])

  const togglePlayback = useCallback(() => {
    if (playing) {
      setPlaying(false)
      return
    }

    if (finished) {
      indexRef.current = 0
      elapsedRef.current = 0
      setSceneIndex(0)
      setElapsedMs(0)
      setFinished(false)
    }

    setPlaying(true)
  }, [finished, playing])

  useEffect(() => {
    if (!playing || scenes.length === 0) {
      return
    }

    let lastTimestamp = performance.now()

    function tick() {
      const now = performance.now()
      const deltaMs = Math.max(0, now - lastTimestamp)
      lastTimestamp = now

      let nextIndex = indexRef.current
      let nextElapsed = elapsedRef.current + deltaMs

      while (
        nextIndex < scenes.length &&
        nextElapsed >= sceneDurationMs(scenes[nextIndex])
      ) {
        nextElapsed -= sceneDurationMs(scenes[nextIndex])
        nextIndex += 1
      }

      if (nextIndex >= scenes.length) {
        // Reached the end: reset to the first scene and stop cleanly.
        indexRef.current = 0
        elapsedRef.current = 0
        setSceneIndex(0)
        setElapsedMs(0)
        setPlaying(false)
        setFinished(true)
        return
      }

      if (nextIndex !== indexRef.current) {
        indexRef.current = nextIndex
        setSceneIndex(nextIndex)
      }

      elapsedRef.current = nextElapsed
      setElapsedMs(nextElapsed)
    }

    gsap.ticker.add(tick)

    return () => {
      gsap.ticker.remove(tick)
    }
  }, [playing, scenes])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space" || event.repeat) {
        return
      }

      const target = event.target as HTMLElement | null
      const isInteractive =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLButtonElement ||
        Boolean(target?.isContentEditable)

      if (isInteractive) {
        return
      }

      event.preventDefault()
      togglePlayback()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [togglePlayback])

  const globalElapsedMs = useMemo(() => {
    let offset = 0

    for (let index = 0; index < activeIndex; index += 1) {
      offset += sceneDurationMs(scenes[index])
    }

    return Math.min(
      offset + elapsedMs,
      Math.max(0, totalDurationMs)
    )
  }, [activeIndex, elapsedMs, scenes, totalDurationMs])

  function seekToGlobal(targetMs: number) {
    const clamped = Math.min(Math.max(targetMs, 0), totalDurationMs)
    let remaining = clamped
    let nextIndex = 0

    while (
      nextIndex < scenes.length - 1 &&
      remaining >= sceneDurationMs(scenes[nextIndex])
    ) {
      remaining -= sceneDurationMs(scenes[nextIndex])
      nextIndex += 1
    }

    applyPosition(
      nextIndex,
      Math.min(remaining, sceneDurationMs(scenes[nextIndex]))
    )
  }

  function goToScene(targetIndex: number) {
    const clamped = Math.min(Math.max(targetIndex, 0), scenes.length - 1)
    applyPosition(clamped, 0)
  }

  function handlePreviousScene() {
    if (elapsedMs > 700) {
      goToScene(activeIndex)
      return
    }

    goToScene(activeIndex - 1)
  }

  function handleNextScene() {
    if (activeIndex >= scenes.length - 1) {
      indexRef.current = 0
      elapsedRef.current = 0
      setSceneIndex(0)
      setElapsedMs(0)
      setPlaying(false)
      setFinished(true)
      return
    }

    goToScene(activeIndex + 1)
  }

  function handleRestart() {
    indexRef.current = 0
    elapsedRef.current = 0
    setSceneIndex(0)
    setElapsedMs(0)
    setFinished(false)
    setPlaying(true)
  }

  if (!activeScene) {
    return null
  }

  const playLabel = playing ? "Pause" : finished ? "Replay" : "Play"

  return (
    <>
      <div
        className="flex min-h-0 flex-1 items-center justify-center px-3 py-3 sm:px-6"
        data-project-preview-scene={activeScene.id}
        data-project-preview-index={activeIndex}
      >
        <SceneEditorCanvas
          readOnly
          className="h-full min-h-0 max-h-none xl:h-full xl:max-h-none xl:flex-none"
          canvasWidth={activeScene.canvasWidth}
          canvasHeight={activeScene.canvasHeight}
          backgroundColor={activeScene.backgroundColor}
          backgroundMode={activeScene.backgroundMode}
          backgroundPresetId={activeScene.backgroundPresetId}
          backgroundAssetId={activeScene.backgroundAssetId}
          backgroundOverlay={activeScene.backgroundOverlay}
          cameraMotion={activeScene.cameraMotion}
          elements={activeScene.elements}
          assetsById={assetsById}
          selectedId={null}
          playheadMs={elapsedMs}
          sceneDurationMs={activeScene.durationMs}
          isPlaying={playing}
          onSelect={noop}
          onChange={noop}
          onDelete={noop}
          onBeginGesture={noop}
          onEndGesture={noop}
        />
      </div>

      <div className="shrink-0 border-t border-white/10 bg-slate-950/80 px-3 py-3 sm:px-6">
        <div className="mx-auto flex max-w-5xl flex-col gap-2.5">
          <input
            type="range"
            min={0}
            max={Math.max(totalDurationMs, 1)}
            step={10}
            value={Math.round(globalElapsedMs)}
            onChange={(event) => seekToGlobal(Number(event.target.value))}
            aria-label="Project preview position"
            className="h-1.5 w-full cursor-pointer accent-indigo-400"
          />

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={togglePlayback}
              aria-label={playing ? "Pause project preview" : "Play project preview"}
              data-project-preview-toggle={playing ? "pause" : "play"}
              className="h-8 gap-1.5 px-3"
            >
              {playing ? (
                <Pause className="size-3.5" />
              ) : (
                <Play className="size-3.5" />
              )}
              {playLabel}
            </Button>

            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              onClick={handleRestart}
              aria-label="Restart project preview from the first scene"
              title="Restart from 0.00s"
              className="border-white/20 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <RotateCcw className="size-3.5" />
            </Button>

            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              onClick={handlePreviousScene}
              aria-label="Previous scene"
              title="Previous scene"
              className="border-white/20 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <ChevronLeft className="size-3.5" />
            </Button>

            <Button
              type="button"
              size="icon-sm"
              variant="outline"
              onClick={handleNextScene}
              aria-label="Next scene"
              title="Next scene"
              className="border-white/20 bg-transparent text-slate-200 hover:bg-white/10 hover:text-white"
            >
              <ChevronRight className="size-3.5" />
            </Button>

            <span
              data-testid="project-preview-readout"
              data-project-preview-playing={playing ? "true" : "false"}
              data-project-preview-finished={finished ? "true" : "false"}
              className="rounded-md border border-white/15 bg-slate-900/80 px-2.5 py-1 font-mono text-xs font-medium text-slate-200 tabular-nums"
            >
              {formatTimelineSeconds(globalElapsedMs)} /{" "}
              {formatTimelineSeconds(totalDurationMs)}
            </span>

            <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] text-slate-300">
              Scene {activeIndex + 1} / {scenes.length} · {activeScene.name}
            </span>

            {finished ? (
              <span className="text-[11px] font-medium text-indigo-300">
                Preview finished · reset to scene 1
              </span>
            ) : null}
          </div>
        </div>
      </div>
    </>
  )
}

export function SceneProjectPreview({
  status,
  error,
  scenes,
  assetsById,
  projectName,
  isDirty,
  onRetry,
  onClose,
}: SceneProjectPreviewProps) {
  const dialogRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    dialogRef.current?.focus({ preventScroll: true })
  }, [])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape") {
        return
      }

      event.preventDefault()
      onClose()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onClose])

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Full project preview"
      tabIndex={-1}
      data-project-preview="true"
      className="fixed inset-0 z-50 flex flex-col bg-slate-950/90 text-white outline-none backdrop-blur-sm"
    >
      <PreviewHeader
        projectName={projectName}
        isDirty={isDirty}
        onClose={onClose}
      />

      {status === "loading" ? <PreviewLoading /> : null}
      {status === "error" ? (
        <PreviewError error={error} onRetry={onRetry} onClose={onClose} />
      ) : null}
      {status === "ready" && scenes.length > 0 ? (
        <ProjectPreviewPlayer scenes={scenes} assetsById={assetsById} />
      ) : null}
      {status === "ready" && scenes.length === 0 ? (
        <PreviewEmpty onClose={onClose} />
      ) : null}
    </div>
  )
}
