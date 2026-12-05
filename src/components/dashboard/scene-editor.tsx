"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import gsap from "gsap"
import {
  ArrowLeft,
  Check,
  Clapperboard,
  ImagePlus,
  LoaderCircle,
  Redo2,
  RefreshCw,
  Save,
  TriangleAlert,
  Type,
  Undo2,
} from "lucide-react"
import { cn } from "cn"

import { SceneEditorCanvas } from "@/components/dashboard/scene-editor-canvas"
import {
  SceneCanvasSettings,
  SceneElementProperties,
} from "@/components/dashboard/scene-element-properties"
import { SceneLayersPanel } from "@/components/dashboard/scene-layers-panel"
import { SceneMediaPickerDialog } from "@/components/dashboard/scene-media-picker-dialog"
import { SceneTimeline } from "@/components/dashboard/scene-timeline"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useEditorHistory } from "@/hooks/use-editor-history"
import { useSceneEditor } from "@/hooks/use-scene-editor"
import {
  clampElementTimingForDuration,
  resolveSceneDurationMs,
} from "@/lib/animation"
import {
  saveSceneEditor,
  verifyImageAssetAvailable,
} from "@/lib/database/scene-element-service"
import type {
  Asset,
  Project,
  Scene,
  SceneElement,
} from "@/lib/database/types"
import type { EditorDocument, EditorDocumentUpdater } from "@/lib/editor-history"
import { getErrorMessage } from "@/lib/errors"
import {
  MAX_CANVAS_SIZE,
  MIN_CANVAS_SIZE,
  formatSceneDuration,
  isValidCanvasDimension,
  resolveSceneCanvasSize,
} from "@/lib/scene-meta"
import {
  clamp,
  createImageElement,
  createTextElement,
  moveLayer,
  normalizeLayerStack,
  toggleElementLock,
  toggleElementVisibility,
  type LayerOrderDirection,
} from "@/lib/scene-editor"

function BackToScenes({ projectId }: { projectId: string }) {
  return (
    <Link
      href={`/dashboard/projects/${projectId}/scenes`}
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      Back to scenes
    </Link>
  )
}

function EditorLoading({ projectId }: { projectId: string }) {
  return (
    <div className="space-y-4">
      <BackToScenes projectId={projectId} />
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-3">
          <div className="h-12 animate-pulse rounded-xl border border-border bg-muted/40" />
          <div className="h-[420px] animate-pulse rounded-xl border border-border bg-muted/40" />
        </div>
        <div className="h-[420px] animate-pulse rounded-xl border border-border bg-muted/40" />
      </div>
    </div>
  )
}

function SceneNotFound({ projectId }: { projectId: string }) {
  return (
    <div className="space-y-4">
      <BackToScenes projectId={projectId} />
      <Card className="flex min-h-[320px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <Clapperboard className="size-7" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h1 className="text-base font-semibold text-foreground">
            Scene not found
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This scene may have been deleted, or it belongs to another project.
            Open the scene list to choose a scene from this project.
          </p>
        </div>
        <Link
          href={`/dashboard/projects/${projectId}/scenes`}
          className={cn(buttonVariants({ size: "lg" }), "h-9 gap-1.5 px-3")}
        >
          <ArrowLeft className="size-4" />
          Back to scenes
        </Link>
      </Card>
    </div>
  )
}

function EditorError({
  projectId,
  error,
  onRetry,
}: {
  projectId: string
  error: string | null
  onRetry: () => void
}) {
  return (
    <div className="space-y-4">
      <BackToScenes projectId={projectId} />
      <Card className="flex min-h-[320px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
          <TriangleAlert className="size-7" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h1 className="text-base font-semibold text-foreground">
            Could not load this scene
          </h1>
          <p className="text-sm leading-relaxed text-muted-foreground">
            {error ?? "Something went wrong while reading local scene data."}
          </p>
        </div>
        <Button
          variant="outline"
          size="lg"
          onClick={onRetry}
          className="h-9 gap-1.5 px-3"
        >
          <RefreshCw className="size-4" />
          Try again
        </Button>
      </Card>
    </div>
  )
}

interface SceneEditorWorkspaceProps {
  projectId: string
  project: Project
  scene: Scene
  initialElements: SceneElement[]
  assets: Asset[]
}

function SceneEditorWorkspace({
  projectId,
  project,
  scene,
  initialElements,
  assets,
}: SceneEditorWorkspaceProps) {
  const initialCanvas = resolveSceneCanvasSize(scene, project.videoRatio)
  const {
    store: historyStore,
    document: editorDocument,
    canUndo,
    canRedo,
    isDirty: dirty,
    commit: commitDocument,
    apply: applyDocument,
    beginTransaction,
    endTransaction,
    undo: undoDocument,
    redo: redoDocument,
    markSaved,
  } = useEditorHistory(() => ({
    elements: normalizeLayerStack(initialElements),
    backgroundColor: scene.backgroundColor,
    canvasWidth: initialCanvas.width,
    canvasHeight: initialCanvas.height,
    durationSeconds: scene.duration,
  }))
  const {
    elements,
    backgroundColor,
    canvasWidth,
    canvasHeight,
    durationSeconds,
  } = editorDocument

  const [localAssets, setLocalAssets] = useState<Asset[]>(assets)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [playheadMs, setPlayheadMs] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const playheadRef = useRef(0)
  const [pickerOpen, setPickerOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const fieldSessionRef = useRef<number | null>(null)
  const pointerSessionRef = useRef<number | null>(null)

  const sceneDurationMs = resolveSceneDurationMs(durationSeconds)

  const assetsById = useMemo(
    () => new Map(localAssets.map((asset) => [asset.id, asset])),
    [localAssets]
  )

  const selectedElement = useMemo(
    () => elements.find((element) => element.id === selectedId) ?? null,
    [elements, selectedId]
  )
  const activeSelectedId = selectedElement ? selectedId : null

  const selectedAsset =
    selectedElement?.type === "image"
      ? (assetsById.get(selectedElement.assetId) ?? null)
      : null

  const canvasValid =
    isValidCanvasDimension(canvasWidth) &&
    isValidCanvasDimension(canvasHeight)

  const endFieldSession = useCallback(() => {
    const token = fieldSessionRef.current
    fieldSessionRef.current = null

    if (token !== null) {
      endTransaction(token)
    }
  }, [endTransaction])

  const beginFieldSession = useCallback(() => {
    if (pointerSessionRef.current !== null) {
      const pointerToken = pointerSessionRef.current
      pointerSessionRef.current = null
      endTransaction(pointerToken)
    }

    if (fieldSessionRef.current !== null) {
      const previousToken = fieldSessionRef.current
      fieldSessionRef.current = null
      endTransaction(previousToken)
    }

    fieldSessionRef.current = beginTransaction()
  }, [beginTransaction, endTransaction])

  const endPointerSession = useCallback(() => {
    const token = pointerSessionRef.current
    pointerSessionRef.current = null

    if (token !== null) {
      endTransaction(token)
    }
  }, [endTransaction])

  const beginPointerSession = useCallback(() => {
    if (pointerSessionRef.current !== null) {
      return
    }

    // Finish a focused input first so a drag never merges with text typing.
    const fieldToken = fieldSessionRef.current
    if (fieldToken !== null) {
      fieldSessionRef.current = null
      endTransaction(fieldToken)
    }

    pointerSessionRef.current = beginTransaction()
  }, [beginTransaction, endTransaction])

  const commitChange = useCallback(
    (updater: EditorDocumentUpdater) => {
      setSaveError(null)
      commitDocument(updater)
    },
    [commitDocument]
  )

  const applyChange = useCallback(
    (updater: EditorDocumentUpdater) => {
      setSaveError(null)
      applyDocument(updater)
    },
    [applyDocument]
  )

  useEffect(() => {
    if (!dirty) {
      return
    }

    function handleBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault()
      event.returnValue = ""
    }

    window.addEventListener("beforeunload", handleBeforeUnload)

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload)
    }
  }, [dirty])

  useEffect(() => {
    if (!isPlaying) {
      return
    }

    let lastTimestamp = performance.now()
    let currentMs =
      playheadRef.current >= sceneDurationMs ? 0 : playheadRef.current

    function tick() {
      const now = performance.now()
      const deltaMs = now - lastTimestamp
      lastTimestamp = now

      currentMs += deltaMs
      if (currentMs >= sceneDurationMs) {
        playheadRef.current = sceneDurationMs
        setPlayheadMs(sceneDurationMs)
        setIsPlaying(false)
        return
      }

      playheadRef.current = currentMs
      setPlayheadMs(currentMs)
    }

    gsap.ticker.add(tick)

    return () => {
      gsap.ticker.remove(tick)
    }
  }, [isPlaying, sceneDurationMs])

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      setIsPlaying(false)
      return
    }

    if (playheadRef.current >= sceneDurationMs) {
      playheadRef.current = 0
      setPlayheadMs(0)
    }

    setIsPlaying(true)
  }, [isPlaying, sceneDurationMs])

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.code !== "Space") {
        return
      }

      const target = event.target as HTMLElement | null
      const isInteractive =
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement ||
        target instanceof HTMLButtonElement ||
        target?.isContentEditable

      if (isInteractive || pickerOpen) {
        return
      }

      event.preventDefault()
      handleTogglePlay()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleTogglePlay, pickerOpen])

  const clampPlayheadToDuration = useCallback((nextDurationMs: number) => {
    if (playheadRef.current <= nextDurationMs) {
      return
    }

    setIsPlaying(false)
    playheadRef.current = nextDurationMs
    setPlayheadMs(nextDurationMs)
  }, [])

  const handleUndo = useCallback(() => {
    undoDocument()
    setSaveError(null)
    clampPlayheadToDuration(
      resolveSceneDurationMs(historyStore.getDocument().durationSeconds)
    )
  }, [clampPlayheadToDuration, historyStore, undoDocument])

  const handleRedo = useCallback(() => {
    redoDocument()
    setSaveError(null)
    clampPlayheadToDuration(
      resolveSceneDurationMs(historyStore.getDocument().durationSeconds)
    )
  }, [clampPlayheadToDuration, historyStore, redoDocument])

  useEffect(() => {
    function isEditableTarget(target: EventTarget | null) {
      if (!(target instanceof HTMLElement)) {
        return false
      }

      return (
        target.isContentEditable ||
        target instanceof HTMLInputElement ||
        target instanceof HTMLTextAreaElement ||
        target instanceof HTMLSelectElement
      )
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (!(event.ctrlKey || event.metaKey) || event.altKey) {
        return
      }

      const key = event.key.toLowerCase()
      const isUndo = key === "z" && !event.shiftKey
      const isRedo = (key === "z" && event.shiftKey) || key === "y"

      if (!isUndo && !isRedo) {
        return
      }

      if (
        event.defaultPrevented ||
        isEditableTarget(event.target) ||
        saving ||
        pickerOpen ||
        window.document.querySelector('[data-slot="dialog-content"]')
      ) {
        return
      }

      event.preventDefault()

      if (isUndo) {
        handleUndo()
      } else {
        handleRedo()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [handleRedo, handleUndo, pickerOpen, saving])

  function handleSeek(nextMs: number) {
    const clampedMs = clamp(nextMs, 0, sceneDurationMs)
    setIsPlaying(false)
    playheadRef.current = clampedMs
    setPlayheadMs(clampedMs)
  }

  function handleSceneDurationChange(nextSeconds: number) {
    const nextDurationMs = resolveSceneDurationMs(nextSeconds)
    const clampedPlayhead = clamp(playheadRef.current, 0, nextDurationMs)
    setIsPlaying(false)
    playheadRef.current = clampedPlayhead
    setPlayheadMs(clampedPlayhead)
    commitChange((previous) => ({
      ...previous,
      durationSeconds: nextSeconds,
      elements: previous.elements.map((element) =>
        clampElementTimingForDuration(element, nextDurationMs)
      ),
    }))
  }

  function handleElementChange(next: SceneElement) {
    applyChange((previous) => ({
      ...previous,
      elements: previous.elements.map((element) =>
        element.id === next.id ? next : element
      ),
    }))
  }

  function handleAddText() {
    const element: SceneElement = {
      ...createTextElement({
        projectId,
        sceneId: scene.id,
        index: elements.length,
      }),
      scale: 1,
      opacity: 1,
      rotation: 0,
      startTimeMs: 0,
      endTimeMs: sceneDurationMs,
      keyframes: [],
      visible: true,
      locked: false,
    }

    commitChange((previous) => ({
      ...previous,
      elements: [
        ...previous.elements,
        { ...element, zIndex: previous.elements.length },
      ],
    }))
    setSelectedId(element.id)
  }

  function handleAssetUploaded(uploaded: Asset) {
    setLocalAssets((previous) =>
      previous.some((item) => item.id === uploaded.id)
        ? previous
        : [uploaded, ...previous]
    )
  }

  async function handleAddImage(asset: Asset) {
    const verifiedAsset = await verifyImageAssetAvailable(projectId, asset.id)
    const element: SceneElement = {
      ...createImageElement({
        projectId,
        sceneId: scene.id,
        asset: verifiedAsset,
        canvasWidth,
        canvasHeight,
      }),
      scale: 1,
      opacity: 1,
      rotation: 0,
      startTimeMs: 0,
      endTimeMs: sceneDurationMs,
      keyframes: [],
      visible: true,
      locked: false,
    }

    commitChange((previous) => ({
      ...previous,
      elements: [
        ...previous.elements,
        {
          ...element,
          endTimeMs: resolveSceneDurationMs(previous.durationSeconds),
          zIndex: previous.elements.length,
        },
      ],
    }))
    setSelectedId(element.id)
    setPickerOpen(false)
  }

  function handleDeleteElement(id: string) {
    commitChange((previous) => {
      const nextElements = previous.elements.filter(
        (element) => element.id !== id
      )

      return nextElements.length === previous.elements.length
        ? previous
        : { ...previous, elements: nextElements }
    })
    setSelectedId((previous) => (previous === id ? null : previous))
  }

  function handleToggleVisibility(id: string) {
    commitChange((previous) => ({
      ...previous,
      elements: previous.elements.map((element) =>
        element.id === id ? toggleElementVisibility(element) : element
      ),
    }))
  }

  function handleToggleLock(id: string) {
    commitChange((previous) => ({
      ...previous,
      elements: previous.elements.map((element) =>
        element.id === id ? toggleElementLock(element) : element
      ),
    }))
  }

  function handleMoveLayer(id: string, direction: LayerOrderDirection) {
    commitChange((previous) => {
      const next = moveLayer(previous.elements, id, direction)

      return next === previous.elements
        ? previous
        : { ...previous, elements: next }
    })
  }

  function handleCanvasSizeChange(width: number, height: number) {
    applyChange((previous) => ({
      ...previous,
      canvasWidth: Math.round(width),
      canvasHeight: Math.round(height),
    }))
  }

  function handleBackgroundColorChange(color: string) {
    applyChange((previous) => ({
      ...previous,
      backgroundColor: color,
    }))
  }

  async function handleSave() {
    if (saving || !dirty) {
      return
    }

    if (!canvasValid) {
      setSaveError(
        `Canvas width and height must be whole numbers between ${MIN_CANVAS_SIZE} and ${MAX_CANVAS_SIZE} pixels.`
      )
      return
    }

    if (
      elements.some(
        (element) => element.type === "text" && !element.text.trim()
      )
    ) {
      setSaveError("Text elements cannot be empty. Add text or delete them.")
      return
    }

    setSaving(true)
    setSaveError(null)

    try {
      const saved = await saveSceneEditor({
        projectId,
        sceneId: scene.id,
        backgroundColor,
        canvasWidth,
        canvasHeight,
        duration: durationSeconds,
        elements,
      })
      const savedDocument: EditorDocument = {
        elements: saved.elements,
        backgroundColor: saved.scene.backgroundColor,
        canvasWidth: saved.scene.canvasWidth ?? canvasWidth,
        canvasHeight: saved.scene.canvasHeight ?? canvasHeight,
        durationSeconds: saved.scene.duration,
      }

      markSaved(savedDocument)
      setSavedAt(new Date())
    } catch (error) {
      setSaveError(
        getErrorMessage(
          error,
          "Unable to save this scene. Please try again."
        )
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <BackToScenes projectId={projectId} />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="truncate text-2xl font-semibold tracking-tight text-foreground">
              {scene.name}
            </h1>
            <Badge variant="outline">
              <Clapperboard />
              Scene {scene.order + 1}
            </Badge>
            <Badge variant="indigo">
              {canvasWidth}×{canvasHeight}
            </Badge>
            <Badge variant="outline">
              {formatSceneDuration(durationSeconds)}
            </Badge>
          </div>
          <p className="mt-1.5 text-sm text-muted-foreground">
            {project.name} · Canvas editor. Changes are saved locally in your
            browser.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              onClick={handleUndo}
              disabled={!canUndo || saving}
              title="Undo (Ctrl+Z / Cmd+Z)"
              aria-label="Undo last change"
              className="h-9 w-9"
            >
              <Undo2 className="size-4" />
            </Button>
            <Button
              type="button"
              variant="outline"
              size="icon-lg"
              onClick={handleRedo}
              disabled={!canRedo || saving}
              title="Redo (Ctrl+Shift+Z or Ctrl+Y / Cmd+Shift+Z)"
              aria-label="Redo last undone change"
              className="h-9 w-9"
            >
              <Redo2 className="size-4" />
            </Button>
          </div>
          <span className="hidden text-xs text-muted-foreground sm:inline">
            {saving
              ? "Saving..."
              : dirty
                ? "Unsaved changes"
                : savedAt
                  ? "All changes saved"
                  : "No changes yet"}
          </span>
          <Button
            size="lg"
            onClick={handleSave}
            disabled={saving || !dirty}
            className="h-9 gap-1.5 px-3 shadow-sm shadow-indigo-600/20"
          >
            {saving ? (
              <LoaderCircle className="animate-spin" />
            ) : dirty ? (
              <Save />
            ) : (
              <Check />
            )}
            {saving ? "Saving..." : dirty ? "Save changes" : "Saved"}
          </Button>
        </div>
      </div>

      {saveError ? (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>{saveError}</span>
        </div>
      ) : null}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-3">
          <Card className="flex flex-wrap items-center justify-between gap-2 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleAddText}
                className="h-9 gap-1.5 px-3"
              >
                <Type className="size-4 text-indigo-600" />
                Add Text
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setPickerOpen(true)}
                className="h-9 gap-1.5 px-3"
              >
                <ImagePlus className="size-4 text-indigo-600" />
                Add Image
              </Button>
            </div>
            <span className="px-1.5 text-xs text-muted-foreground">
              {elements.length}{" "}
              {elements.length === 1 ? "element" : "elements"}
            </span>
          </Card>

          <Card className="bg-slate-100/70 p-3 sm:p-4">
            <SceneEditorCanvas
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              backgroundColor={backgroundColor}
              elements={elements}
              assetsById={assetsById}
              selectedId={activeSelectedId}
              playheadMs={playheadMs}
              sceneDurationMs={sceneDurationMs}
              isPlaying={isPlaying}
              onSelect={setSelectedId}
              onChange={handleElementChange}
              onDelete={handleDeleteElement}
              onBeginGesture={beginPointerSession}
              onEndGesture={endPointerSession}
            />
            <p className="mt-2.5 text-center text-[11px] text-muted-foreground">
              Click an element to select, drag to move, or press Space to
              play/pause.
            </p>
          </Card>
        </div>

        <div className="space-y-4 xl:sticky xl:top-20 xl:self-start">
          <SceneLayersPanel
            elements={elements}
            assetsById={assetsById}
            selectedId={activeSelectedId}
            onSelect={setSelectedId}
            onToggleVisibility={handleToggleVisibility}
            onToggleLock={handleToggleLock}
            onMoveLayer={handleMoveLayer}
          />

          <Card className="overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
              <h2 className="text-sm font-semibold text-foreground">
                {selectedElement
                  ? selectedElement.type === "text"
                    ? "Text Properties"
                    : "Image Properties"
                  : "Scene Settings"}
              </h2>
              {selectedElement ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setSelectedId(null)}
                  className="h-7 px-2 text-xs text-muted-foreground"
                >
                  Done
                </Button>
              ) : null}
            </div>

            {selectedElement ? (
              <SceneElementProperties
                key={selectedElement.id}
                element={selectedElement}
                canvasWidth={canvasWidth}
                canvasHeight={canvasHeight}
                playheadMs={playheadMs}
                sceneDurationMs={sceneDurationMs}
                asset={selectedAsset}
                onSeek={handleSeek}
                onChange={handleElementChange}
                onDelete={() => handleDeleteElement(selectedElement.id)}
                onEditStart={beginFieldSession}
                onEditEnd={endFieldSession}
              />
            ) : (
              <div>
                <p className="border-b border-border/70 bg-muted/20 px-4 py-2.5 text-[11px] text-muted-foreground">
                  Click an element on the canvas or timeline to edit it, or
                  adjust the scene below.
                </p>
                <SceneCanvasSettings
                  backgroundColor={backgroundColor}
                  canvasWidth={canvasWidth}
                  canvasHeight={canvasHeight}
                  onBackgroundColorChange={handleBackgroundColorChange}
                  onCanvasSizeChange={handleCanvasSizeChange}
                  onEditStart={beginFieldSession}
                  onEditEnd={endFieldSession}
                />
              </div>
            )}
          </Card>
        </div>
      </div>

      <SceneTimeline
        elements={elements}
        assetsById={assetsById}
        selectedId={activeSelectedId}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        isPlaying={isPlaying}
        onTogglePlay={handleTogglePlay}
        onSeek={handleSeek}
        onSceneDurationChange={handleSceneDurationChange}
        onSelect={setSelectedId}
        onChangeElement={handleElementChange}
        onBeginElementGesture={beginPointerSession}
        onEndElementGesture={endPointerSession}
      />

      <SceneMediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        projectId={projectId}
        sceneId={scene.id}
        assets={localAssets}
        onSelect={handleAddImage}
        onUploaded={handleAssetUploaded}
      />
    </div>
  )
}

export function SceneEditor({
  projectId,
  sceneId,
}: {
  projectId: string
  sceneId: string
}) {
  const editor = useSceneEditor(projectId, sceneId)

  if (editor.status === "loading") {
    return <EditorLoading projectId={projectId} />
  }

  if (editor.status === "not-found") {
    return <SceneNotFound projectId={projectId} />
  }

  if (editor.status === "error" || !editor.project || !editor.scene) {
    return (
      <EditorError
        projectId={projectId}
        error={editor.error}
        onRetry={editor.refresh}
      />
    )
  }

  return (
    <SceneEditorWorkspace
      key={`${editor.scene.id}:${editor.loadKey}`}
      projectId={projectId}
      project={editor.project}
      scene={editor.scene}
      initialElements={editor.elements}
      assets={editor.assets}
    />
  )
}
