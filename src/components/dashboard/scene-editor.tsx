"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import gsap from "gsap"
import {
  ArrowLeft,
  Captions,
  Check,
  Clapperboard,
  Images,
  LoaderCircle,
  Redo2,
  RefreshCw,
  Save,
  Smile,
  Sparkles,
  TriangleAlert,
  Type,
  Undo2,
} from "lucide-react"
import { cn } from "cn"

import { AiGenerationDialog } from "@/components/dashboard/ai-generation-dialog"
import type { AiGenerationApplyOptions } from "@/components/dashboard/ai-generation-form"
import { CaptionStudioDialog } from "@/components/dashboard/caption-studio-dialog"
import { SceneEditorCanvas } from "@/components/dashboard/scene-editor-canvas"
import {
  SceneCanvasSettings,
  SceneElementProperties,
} from "@/components/dashboard/scene-element-properties"
import { SceneLayersPanel } from "@/components/dashboard/scene-layers-panel"
import { SceneMediaPickerDialog } from "@/components/dashboard/scene-media-picker-dialog"
import {
  SceneProjectPreview,
  type ProjectPreviewScene,
  type ProjectPreviewStatus,
} from "@/components/dashboard/scene-project-preview"
import { SceneTimeline } from "@/components/dashboard/scene-timeline"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useEditorHistory } from "@/hooks/use-editor-history"
import { useSceneEditor } from "@/hooks/use-scene-editor"
import {
  buildAiAudioElement,
  buildAiSceneElements,
  fitAiSceneToVoiceover,
  resolveAiNarrationWindow,
  type AiGeneratedScene,
} from "@/lib/ai/ai-generation"
import { createAiVoiceoverAsset, deleteAiVoiceoverAsset } from "@/lib/ai/voiceover-asset"
import {
  buildPresetKeyframes,
  clampElementTimingForDuration,
  resolveSceneDurationMs,
} from "@/lib/animation"
import {
  createCaptionElement,
  type CaptionCueDraft,
} from "@/lib/captions"
import {
  MAX_ELEMENTS,
  getSceneElements,
  saveSceneEditor,
  verifyAudioAssetAvailable,
  verifyImageAssetAvailable,
  verifyVideoAssetAvailable,
} from "@/lib/database/scene-element-service"
import type {
  Asset,
  Project,
  Scene,
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneCaptionElement,
  SceneElement,
} from "@/lib/database/types"
import type { EditorDocument, EditorDocumentUpdater } from "@/lib/editor-history"
import { getErrorMessage } from "@/lib/errors"
import {
  DEFAULT_BACKGROUND_OVERLAY,
  DEFAULT_SCENE_BACKGROUND_PRESET_ID,
  isSceneBackgroundPresetId,
  resolveSceneBackgroundSettings,
} from "@/lib/scene-backgrounds"
import {
  MAX_CANVAS_SIZE,
  MIN_CANVAS_SIZE,
  formatSceneDuration,
  isValidCanvasDimension,
  resolveSceneCanvasSize,
} from "@/lib/scene-meta"
import {
  clamp,
  createAudioElement,
  createCharacterElement,
  createImageElement,
  createTextElement,
  createVideoElement,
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
    <div className="space-y-3">
      <BackToScenes projectId={projectId} />
      <div className="space-y-2">
        <div className="h-7 w-56 animate-pulse rounded bg-muted" />
        <div className="h-3.5 w-72 max-w-full animate-pulse rounded bg-muted" />
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:h-[clamp(360px,calc(100dvh-340px),620px)] xl:grid-cols-[228px_minmax(0,1fr)_296px] 2xl:grid-cols-[252px_minmax(0,1fr)_320px]">
        <div className="order-2 h-[320px] animate-pulse rounded-xl border border-border bg-muted/40 xl:order-1 xl:h-full" />
        <div className="order-1 flex flex-col gap-2.5 md:col-span-2 xl:order-2 xl:col-span-1 xl:h-full">
          <div className="h-12 shrink-0 animate-pulse rounded-xl border border-border bg-muted/40" />
          <div className="h-[320px] flex-1 animate-pulse rounded-xl border border-border bg-muted/40 xl:h-auto" />
        </div>
        <div className="order-3 h-[320px] animate-pulse rounded-xl border border-border bg-muted/40 xl:h-full" />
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
  initialScenes: Scene[]
  initialElements: SceneElement[]
  assets: Asset[]
}

function SceneEditorWorkspace({
  projectId,
  project,
  scene,
  initialScenes,
  initialElements,
  assets,
}: SceneEditorWorkspaceProps) {
  const router = useRouter()
  const initialCanvas = resolveSceneCanvasSize(scene, project.videoRatio)
  const initialBackground = resolveSceneBackgroundSettings(scene)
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
    backgroundMode: initialBackground.mode,
    backgroundPresetId: initialBackground.presetId ?? undefined,
    backgroundAssetId: initialBackground.imageAssetId ?? undefined,
    backgroundOverlay: initialBackground.overlay,
    cameraMotion: initialBackground.cameraMotion,
    canvasWidth: initialCanvas.width,
    canvasHeight: initialCanvas.height,
    durationSeconds: scene.duration,
  }))
  const {
    elements,
    backgroundColor,
    backgroundMode = "solid",
    backgroundPresetId,
    backgroundAssetId,
    backgroundOverlay = DEFAULT_BACKGROUND_OVERLAY,
    cameraMotion = "none",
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
  const [captionStudioOpen, setCaptionStudioOpen] = useState(false)
  const [aiDialogOpen, setAiDialogOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  const [pendingSceneId, setPendingSceneId] = useState<string | null>(null)
  const fieldSessionRef = useRef<number | null>(null)
  const pointerSessionRef = useRef<number | null>(null)
  const projectPreviewSessionRef = useRef(0)
  const [projectPreviewOpen, setProjectPreviewOpen] = useState(false)
  const [projectPreviewStatus, setProjectPreviewStatus] =
    useState<ProjectPreviewStatus>("loading")
  const [projectPreviewError, setProjectPreviewError] = useState<string | null>(
    null
  )
  const [projectPreviewScenes, setProjectPreviewScenes] = useState<
    ProjectPreviewScene[]
  >([])

  const sceneDurationMs = resolveSceneDurationMs(durationSeconds)

  const assetsById = useMemo(
    () => new Map(localAssets.map((asset) => [asset.id, asset])),
    [localAssets]
  )
  const imageAssets = useMemo(
    () => localAssets.filter((asset) => asset.type === "image"),
    [localAssets]
  )

  const selectedElement = useMemo(
    () => elements.find((element) => element.id === selectedId) ?? null,
    [elements, selectedId]
  )
  const activeSelectedId = selectedElement ? selectedId : null

  const sceneCaptions = useMemo(
    () =>
      elements.filter(
        (element): element is SceneCaptionElement => element.type === "caption"
      ),
    [elements]
  )

  const selectedAsset =
    selectedElement &&
    (selectedElement.type === "image" ||
      selectedElement.type === "video" ||
      selectedElement.type === "audio")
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

      if (
        isInteractive ||
        pickerOpen ||
        projectPreviewOpen ||
        captionStudioOpen ||
        aiDialogOpen
      ) {
        return
      }

      event.preventDefault()
      handleTogglePlay()
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [
    aiDialogOpen,
    captionStudioOpen,
    handleTogglePlay,
    pickerOpen,
    projectPreviewOpen,
  ])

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
        captionStudioOpen ||
        aiDialogOpen ||
        projectPreviewOpen ||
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
  }, [
    aiDialogOpen,
    captionStudioOpen,
    handleRedo,
    handleUndo,
    pickerOpen,
    projectPreviewOpen,
    saving,
  ])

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
        sceneDurationMs,
      }),
      scale: 1,
      opacity: 1,
      rotation: 0,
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

  function handleAddCharacter() {
    const baseElement = createCharacterElement({
      projectId,
      sceneId: scene.id,
      sceneDurationMs,
      characterId: "raka",
      pose: "lambai",
      expression: "senang",
      facing: "front",
      effect: "kilau",
      talking: true,
    })
    const element: SceneElement = {
      ...baseElement,
      keyframes: buildPresetKeyframes(baseElement, "pop-bounce", sceneDurationMs, {
        holdAtEnd: true,
      }),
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

  function handleAddCaption() {
    const element = createCaptionElement({
      projectId,
      sceneId: scene.id,
      sceneDurationMs,
      startTimeMs: playheadRef.current,
    })

    commitChange((previous) => ({
      ...previous,
      elements: [
        ...previous.elements,
        { ...element, zIndex: previous.elements.length },
      ],
    }))
    setSelectedId(element.id)
  }

  function handleCreateCaptionCues(cues: CaptionCueDraft[]) {
    if (cues.length === 0) {
      return
    }

    const created = cues.map((cue) =>
      createCaptionElement({
        projectId,
        sceneId: scene.id,
        sceneDurationMs,
        text: cue.text,
        startTimeMs: cue.startTimeMs,
        endTimeMs: cue.endTimeMs,
      })
    )

    commitChange((previous) => {
      const baseIndex = previous.elements.length

      return {
        ...previous,
        elements: [
          ...previous.elements,
          ...created.map((element, index) => ({
            ...element,
            zIndex: baseIndex + index,
          })),
        ],
      }
    })
    setSelectedId(created[0]?.id ?? null)
  }

  async function handleApplyAiScene(
    generated: AiGeneratedScene,
    options: AiGenerationApplyOptions
  ) {
    const room = MAX_ELEMENTS - elements.length

    if (room <= 0) {
      throw new Error(
        "This scene already has the maximum number of elements. Delete a layer and try again."
      )
    }

    const targetDurationMs = Math.max(
      sceneDurationMs,
      resolveSceneDurationMs(generated.durationSeconds)
    )
    const narrationWindow = options.includeVoiceover
      ? resolveAiNarrationWindow(generated, targetDurationMs)
      : null
    const wantsVoiceover = Boolean(
      narrationWindow && generated.narration.trim()
    )
    const elementRoom = room - (wantsVoiceover ? 1 : 0)

    if (elementRoom <= 0) {
      throw new Error(
        "This scene has room for one more layer, and the generated voiceover needs it. Delete a layer and try again."
      )
    }

    let voiceoverAsset: Asset | null = null
    let voiceoverDurationSeconds: number | null = null

    if (wantsVoiceover && narrationWindow) {
      const result = await createAiVoiceoverAsset({
        projectId,
        text: generated.narration,
        durationSeconds: Math.max(
          0.2,
          (narrationWindow.endMs - narrationWindow.startMs) / 1000
        ),
        tone: options.tone,
        name: `AI voiceover · ${scene.name}`,
      })

      voiceoverAsset = result.asset
      voiceoverDurationSeconds = result.asset.duration ?? null
    }

    const fitted = fitAiSceneToVoiceover(
      generated,
      targetDurationMs,
      voiceoverDurationSeconds
    )
    const appliedScene = fitted.scene
    const appliedDurationMs = fitted.sceneDurationMs
    const created = buildAiSceneElements({
      projectId,
      sceneId: scene.id,
      sceneDurationMs: appliedDurationMs,
      scene: appliedScene,
      backgroundColor,
    }).slice(0, elementRoom)

    if (created.length === 0) {
      if (voiceoverAsset) {
        await deleteAiVoiceoverAsset(voiceoverAsset)
      }

      throw new Error("The generated draft did not contain any usable elements.")
    }

    const audioElement = voiceoverAsset
      ? buildAiAudioElement({
          projectId,
          sceneId: scene.id,
          scene: appliedScene,
          sceneDurationMs: appliedDurationMs,
          asset: voiceoverAsset,
        })
      : null

    const aiBackgroundPresetId =
      appliedScene.backgroundPresetId &&
      isSceneBackgroundPresetId(appliedScene.backgroundPresetId)
        ? appliedScene.backgroundPresetId
        : undefined

    try {
      commitChange((previous) => {
        const baseIndex = previous.elements.length
        const appended = created.map((element, index) => ({
          ...element,
          zIndex: baseIndex + index,
        }))

        if (audioElement) {
          appended.push({
            ...audioElement,
            zIndex: baseIndex + appended.length,
          })
        }

        return {
          ...previous,
          durationSeconds: Math.round(appliedDurationMs / 10) / 100,
          backgroundColor: appliedScene.backgroundColor,
          backgroundMode: aiBackgroundPresetId ? "preset" : "solid",
          backgroundPresetId: aiBackgroundPresetId,
          backgroundAssetId: undefined,
          backgroundOverlay:
            appliedScene.backgroundOverlay ??
            previous.backgroundOverlay ??
            DEFAULT_BACKGROUND_OVERLAY,
          cameraMotion: appliedScene.cameraMotion ?? "none",
          elements: [...previous.elements, ...appended],
        }
      })
    } catch (applyError) {
      if (voiceoverAsset) {
        await deleteAiVoiceoverAsset(voiceoverAsset)
      }

      throw applyError
    }

    if (voiceoverAsset) {
      handleAssetUploaded(voiceoverAsset)
    }

    setSelectedId(created[0].id)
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
        sceneDurationMs,
      }),
      scale: 1,
      opacity: 1,
      rotation: 0,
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
          zIndex: previous.elements.length,
        },
      ],
    }))
    setSelectedId(element.id)
    setPickerOpen(false)
  }

  async function handleAddVideo(asset: Asset) {
    const verifiedAsset = await verifyVideoAssetAvailable(projectId, asset.id)
    const element: SceneElement = {
      ...createVideoElement({
        projectId,
        sceneId: scene.id,
        asset: verifiedAsset,
        canvasWidth,
        canvasHeight,
        sceneDurationMs,
      }),
      scale: 1,
      opacity: 1,
      rotation: 0,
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
          zIndex: previous.elements.length,
        },
      ],
    }))
    setSelectedId(element.id)
    setPickerOpen(false)
  }

  async function handleAddMediaAsset(asset: Asset) {
    if (asset.type === "image") {
      await handleAddImage(asset)
      return
    }

    if (asset.type === "video") {
      await handleAddVideo(asset)
      return
    }

    if (asset.type === "audio") {
      await handleAddAudio(asset)
    }
  }

  async function handleAddAudio(asset: Asset) {
    const verifiedAsset = await verifyAudioAssetAvailable(projectId, asset.id)
    const element: SceneElement = {
      ...createAudioElement({
        projectId,
        sceneId: scene.id,
        asset: verifiedAsset,
        sceneDurationMs,
      }),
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

  function handleBackgroundModeChange(mode: SceneBackgroundMode) {
    commitChange((previous) => {
      if (mode === "preset") {
        return {
          ...previous,
          backgroundMode: mode,
          backgroundPresetId:
            previous.backgroundPresetId ?? DEFAULT_SCENE_BACKGROUND_PRESET_ID,
        }
      }

      return { ...previous, backgroundMode: mode }
    })
  }

  function handleBackgroundPresetChange(presetId: SceneBackgroundPresetId) {
    commitChange((previous) => ({
      ...previous,
      backgroundMode: "preset",
      backgroundPresetId: presetId,
    }))
  }

  async function handleBackgroundAssetChange(assetId: string | null) {
    if (!assetId) {
      commitChange((previous) => ({
        ...previous,
        backgroundAssetId: undefined,
      }))
      return
    }

    try {
      const verified = await verifyImageAssetAvailable(projectId, assetId)
      commitChange((previous) => ({
        ...previous,
        backgroundMode: "image",
        backgroundAssetId: verified.id,
      }))
    } catch (error) {
      setSaveError(
        getErrorMessage(error, "Unable to use that image as the background.")
      )
    }
  }

  function handleBackgroundOverlayChange(overlay: number) {
    applyChange((previous) => ({
      ...previous,
      backgroundOverlay: overlay,
    }))
  }

  function handleCameraMotionChange(motion: SceneCameraMotion) {
    commitChange((previous) => ({
      ...previous,
      cameraMotion: motion,
    }))
  }

  async function handleSave(): Promise<boolean> {
    if (saving) {
      return false
    }

    if (!dirty) {
      return true
    }

    if (!canvasValid) {
      setSaveError(
        `Canvas width and height must be whole numbers between ${MIN_CANVAS_SIZE} and ${MAX_CANVAS_SIZE} pixels.`
      )
      return false
    }

    if (
      elements.some(
        (element) =>
          (element.type === "text" || element.type === "caption") &&
          !element.text.trim()
      )
    ) {
      setSaveError(
        "Text and caption elements cannot be empty. Add text or delete them."
      )
      return false
    }

    setSaving(true)
    setSaveError(null)

    try {
      const saved = await saveSceneEditor({
        projectId,
        sceneId: scene.id,
        backgroundColor,
        backgroundMode,
        backgroundPresetId: backgroundPresetId ?? null,
        backgroundAssetId: backgroundAssetId ?? null,
        backgroundOverlay,
        cameraMotion,
        canvasWidth,
        canvasHeight,
        duration: durationSeconds,
        elements,
      })
      const savedBackground = resolveSceneBackgroundSettings(saved.scene)
      const savedDocument: EditorDocument = {
        elements: saved.elements,
        backgroundColor: saved.scene.backgroundColor,
        backgroundMode: savedBackground.mode,
        backgroundPresetId: savedBackground.presetId ?? undefined,
        backgroundAssetId: savedBackground.imageAssetId ?? undefined,
        backgroundOverlay: savedBackground.overlay,
        cameraMotion: savedBackground.cameraMotion,
        canvasWidth: saved.scene.canvasWidth ?? canvasWidth,
        canvasHeight: saved.scene.canvasHeight ?? canvasHeight,
        durationSeconds: saved.scene.duration,
      }

      markSaved(savedDocument)
      setSavedAt(new Date())
      return true
    } catch (error) {
      setSaveError(
        getErrorMessage(
          error,
          "Unable to save this scene. Please try again."
        )
      )
      return false
    } finally {
      setSaving(false)
    }
  }

  function navigateToScene(sceneId: string) {
    setIsPlaying(false)
    router.push(`/dashboard/projects/${projectId}/scenes/${sceneId}`)
  }

  function handleRequestSceneSwitch(sceneId: string) {
    if (sceneId === scene.id) {
      return
    }

    if (!dirty) {
      navigateToScene(sceneId)
      return
    }

    setIsPlaying(false)
    setPendingSceneId(sceneId)
  }

  async function handleSaveAndSwitch() {
    const targetSceneId = pendingSceneId

    if (!targetSceneId) {
      return
    }

    const saved = await handleSave()

    if (!saved) {
      return
    }

    setPendingSceneId(null)
    navigateToScene(targetSceneId)
  }

  function handleDiscardAndSwitch() {
    const targetSceneId = pendingSceneId

    if (!targetSceneId) {
      return
    }

    setPendingSceneId(null)
    navigateToScene(targetSceneId)
  }

  /**
   * Builds the full-project preview document. The active scene comes from the
   * live editor document so unsaved edits are previewed exactly as they look,
   * while every other scene is read from Dexie. Nothing is written back, so
   * starting a preview can never discard unsaved work.
   */
  async function loadProjectPreview() {
    const session = projectPreviewSessionRef.current + 1
    projectPreviewSessionRef.current = session

    setIsPlaying(false)
    setProjectPreviewOpen(true)
    setProjectPreviewStatus("loading")
    setProjectPreviewError(null)

    try {
      const orderedScenes = [...initialScenes]
        .sort((first, second) => first.order - second.order)
        .map((item) =>
          item.id === scene.id
            ? {
                ...item,
                duration: durationSeconds,
                backgroundColor,
                backgroundMode,
                backgroundPresetId,
                backgroundAssetId,
                backgroundOverlay,
                cameraMotion,
                canvasWidth,
                canvasHeight,
              }
            : item
        )

      const elementsByScene = await Promise.all(
        orderedScenes.map((item) =>
          item.id === scene.id
            ? Promise.resolve(elements)
            : getSceneElements(item.id)
        )
      )

      if (session !== projectPreviewSessionRef.current) {
        return
      }

      const prepared = orderedScenes.map<ProjectPreviewScene>((item, index) => {
        const canvas = resolveSceneCanvasSize(item, project.videoRatio)
        const itemBackground = resolveSceneBackgroundSettings(item)

        return {
          id: item.id,
          name: item.name,
          order: item.order,
          durationMs: resolveSceneDurationMs(item.duration),
          canvasWidth: canvas.width,
          canvasHeight: canvas.height,
          backgroundColor: item.backgroundColor,
          backgroundMode: itemBackground.mode,
          backgroundPresetId: itemBackground.presetId ?? undefined,
          backgroundAssetId: itemBackground.imageAssetId ?? undefined,
          backgroundOverlay: itemBackground.overlay,
          cameraMotion: itemBackground.cameraMotion,
          elements: normalizeLayerStack(elementsByScene[index]),
        }
      })

      setProjectPreviewScenes(prepared)
      setProjectPreviewStatus("ready")
    } catch (error) {
      if (session !== projectPreviewSessionRef.current) {
        return
      }

      setProjectPreviewScenes([])
      setProjectPreviewStatus("error")
      setProjectPreviewError(
        getErrorMessage(error, "Unable to load the project scenes for preview.")
      )
    }
  }

  function closeProjectPreview() {
    projectPreviewSessionRef.current += 1
    setProjectPreviewOpen(false)
    setProjectPreviewStatus("loading")
    setProjectPreviewError(null)
    setProjectPreviewScenes([])
  }

  return (
    <div className="space-y-3">
      <BackToScenes projectId={projectId} />

      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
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
          <p className="mt-1 text-sm text-muted-foreground">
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

      <div className="grid gap-3 md:grid-cols-2 xl:h-[clamp(360px,calc(100dvh-340px),620px)] xl:grid-cols-[228px_minmax(0,1fr)_296px] 2xl:grid-cols-[252px_minmax(0,1fr)_320px]">
        <SceneLayersPanel
          elements={elements}
          assetsById={assetsById}
          selectedId={activeSelectedId}
          onSelect={setSelectedId}
          onToggleVisibility={handleToggleVisibility}
          onToggleLock={handleToggleLock}
          onMoveLayer={handleMoveLayer}
          className="order-2 max-h-[360px] xl:order-1 xl:h-full xl:max-h-none"
        />

        <div className="order-1 flex min-w-0 flex-col gap-2.5 md:col-span-2 xl:order-2 xl:col-span-1 xl:h-full xl:min-h-0">
          <Card className="shrink-0 flex-row flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleAddText}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Type className="size-3.5 text-indigo-600" />
                Add Text
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleAddCharacter}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Smile className="size-3.5 text-rose-600" />
                Add Character
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={handleAddCaption}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Captions className="size-3.5 text-amber-600" />
                Add Caption
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  setIsPlaying(false)
                  setCaptionStudioOpen(true)
                }}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Captions className="size-3.5 text-indigo-600" />
                Caption Studio
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => {
                  setIsPlaying(false)
                  setAiDialogOpen(true)
                }}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Sparkles className="size-3.5 text-indigo-600" />
                AI Draft
              </Button>
              <Button
                type="button"
                variant="outline"
                size="lg"
                onClick={() => setPickerOpen(true)}
                className="h-8 gap-1.5 px-3 text-xs"
              >
                <Images className="size-3.5 text-indigo-600" />
                Add Media
              </Button>
            </div>
            <span className="px-1 text-xs text-muted-foreground">
              {elements.length}{" "}
              {elements.length === 1 ? "element" : "elements"}
            </span>
          </Card>

          <Card className="flex min-h-0 flex-1 flex-col bg-slate-100/70 p-2.5 sm:p-3">
            <SceneEditorCanvas
              canvasWidth={canvasWidth}
              canvasHeight={canvasHeight}
              backgroundColor={backgroundColor}
              backgroundMode={backgroundMode}
              backgroundPresetId={backgroundPresetId}
              backgroundAssetId={backgroundAssetId}
              backgroundOverlay={backgroundOverlay}
              cameraMotion={cameraMotion}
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
            <p className="mt-2 shrink-0 text-center text-[11px] text-muted-foreground">
              Click an element to select, drag to move, or press Space to
              play/pause.
            </p>
          </Card>
        </div>

        <Card className="order-3 flex max-h-[420px] min-h-0 flex-col overflow-hidden xl:h-full xl:max-h-none">
          <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
            <h2 className="text-sm font-semibold text-foreground">
              {selectedElement
                ? selectedElement.type === "text"
                  ? "Text Properties"
                  : selectedElement.type === "caption"
                    ? "Caption Properties"
                    : selectedElement.type === "character"
                      ? "Character Properties"
                      : selectedElement.type === "video"
                        ? "Video Properties"
                        : selectedElement.type === "audio"
                          ? "Audio Properties"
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

          <div className="min-h-0 flex-1 overflow-y-auto">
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
                <p className="border-b border-border/70 bg-muted/20 px-3.5 py-2 text-[11px] text-muted-foreground">
                  Click an element on the canvas or timeline to edit it, or
                  adjust the scene below.
                </p>
                <SceneCanvasSettings
                  backgroundColor={backgroundColor}
                  backgroundMode={backgroundMode}
                  backgroundPresetId={backgroundPresetId}
                  backgroundAssetId={backgroundAssetId}
                  backgroundOverlay={backgroundOverlay}
                  cameraMotion={cameraMotion}
                  imageAssets={imageAssets}
                  canvasWidth={canvasWidth}
                  canvasHeight={canvasHeight}
                  onBackgroundColorChange={handleBackgroundColorChange}
                  onBackgroundModeChange={handleBackgroundModeChange}
                  onBackgroundPresetChange={handleBackgroundPresetChange}
                  onBackgroundAssetChange={(assetId) => {
                    void handleBackgroundAssetChange(assetId)
                  }}
                  onBackgroundOverlayChange={handleBackgroundOverlayChange}
                  onCameraMotionChange={handleCameraMotionChange}
                  onCanvasSizeChange={handleCanvasSizeChange}
                  onEditStart={beginFieldSession}
                  onEditEnd={endFieldSession}
                />
              </div>
            )}
          </div>
        </Card>
      </div>

      <SceneTimeline
        elements={elements}
        assetsById={assetsById}
        selectedId={activeSelectedId}
        playheadMs={playheadMs}
        sceneDurationMs={sceneDurationMs}
        isPlaying={isPlaying}
        scenes={initialScenes}
        currentSceneId={scene.id}
        isDirty={dirty}
        onTogglePlay={handleTogglePlay}
        onOpenProjectPreview={() => {
          void loadProjectPreview()
        }}
        onSeek={handleSeek}
        onSceneDurationChange={handleSceneDurationChange}
        onSelect={setSelectedId}
        onChangeElement={handleElementChange}
        onBeginElementGesture={beginPointerSession}
        onEndElementGesture={endPointerSession}
        onSwitchScene={handleRequestSceneSwitch}
      />

      <Dialog
        open={pendingSceneId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPendingSceneId(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Save changes before switching scenes?</DialogTitle>
            <DialogDescription>
              “{scene.name}” has unsaved changes. Save them before opening the
              next scene, or discard them and continue. Media files already in
              the local library are never removed.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPendingSceneId(null)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDiscardAndSwitch}
            >
              Discard & switch
            </Button>
            <Button
              type="button"
              onClick={handleSaveAndSwitch}
              disabled={saving}
              className="gap-1.5"
            >
              {saving ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <Save />
              )}
              Save & switch
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {aiDialogOpen ? (
        <AiGenerationDialog
          open={aiDialogOpen}
          onOpenChange={setAiDialogOpen}
          mode="scene"
          sceneDurationSeconds={durationSeconds}
          onApplyScene={handleApplyAiScene}
        />
      ) : null}

      {captionStudioOpen ? (
        <CaptionStudioDialog
          open={captionStudioOpen}
          onOpenChange={setCaptionStudioOpen}
          sceneDurationMs={sceneDurationMs}
          playheadMs={playheadMs}
          captions={sceneCaptions}
          onCreateCues={handleCreateCaptionCues}
          onUpdateCaption={handleElementChange}
          onDeleteCaption={handleDeleteElement}
          onSelectCaption={(id) => {
            setSelectedId(id)
            const caption = sceneCaptions.find((item) => item.id === id)

            if (caption) {
              handleSeek(caption.startTimeMs ?? 0)
            }
          }}
          onBeginEdit={beginFieldSession}
          onEndEdit={endFieldSession}
        />
      ) : null}

      <SceneMediaPickerDialog
        open={pickerOpen}
        onOpenChange={setPickerOpen}
        projectId={projectId}
        sceneId={scene.id}
        assets={localAssets}
        onSelect={handleAddMediaAsset}
        onUploaded={handleAssetUploaded}
      />

      {projectPreviewOpen ? (
        <SceneProjectPreview
          status={projectPreviewStatus}
          error={projectPreviewError}
          scenes={projectPreviewScenes}
          assetsById={assetsById}
          projectName={project.name}
          isDirty={dirty}
          onRetry={() => {
            void loadProjectPreview()
          }}
          onClose={closeProjectPreview}
        />
      ) : null}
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
      initialScenes={editor.scenes}
      initialElements={editor.elements}
      assets={editor.assets}
    />
  )
}
