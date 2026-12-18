"use client"

import { useState } from "react"
import { Check, ClipboardPaste, LoaderCircle, Mic2, Smile, Sparkles, TriangleAlert } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ANIMATION_PRESETS, type AnimationPresetId } from "@/lib/animation"
import { CHARACTER_CAST, getCharacterDefinition } from "@/lib/characters"
import type { CharacterId, VideoRatio } from "@/lib/database/types"
import {
  AI_GENERATION_DEFAULT_DURATION_SECONDS,
  AI_GENERATION_MAX_SCENES,
  AI_TONE_OPTIONS,
  generateAiPlan,
  getAiGenerationEngineLabel,
  type AiGeneratedPlan,
  type AiGeneratedScene,
  type AiGenerationTone,
} from "@/lib/ai/ai-generation"
import {
  composePlanFromPastedText,
  PASTE_COMPOSER_MAX_TEXT_CHARS,
} from "@/lib/ai/paste-composer"
import { getAiVoiceEngineLabel } from "@/lib/ai/voiceover"
import { getErrorMessage } from "@/lib/errors"
import { useAiPlanEngineStatus } from "@/hooks/use-ai-plan-engine"
import { videoRatioOptions } from "@/lib/project-meta"
import { formatSceneDuration } from "@/lib/scene-meta"

export type AiGenerationMode = "scene" | "project" | "new-project"

export type AiInputMode = "prompt" | "paste"

export interface AiGenerationApplyOptions {
  includeVoiceover: boolean
  tone: AiGenerationTone
  /** Only used by the new-project flow. */
  projectName?: string
  /** Only used by the new-project flow. */
  videoRatio?: VideoRatio
}

export interface AiGenerationFormProps {
  mode: AiGenerationMode
  /** Current scene duration in seconds, used when mode is "scene". */
  sceneDurationSeconds: number
  onApplyScene?: (
    scene: AiGeneratedScene,
    options: AiGenerationApplyOptions
  ) => void | Promise<void>
  onApplyPlan?: (
    plan: AiGeneratedPlan,
    options: AiGenerationApplyOptions
  ) => void | Promise<void>
  onApplied?: () => void
  onCancel?: () => void
  autoFocus?: boolean
  className?: string
}

type FormStatus = "idle" | "generating" | "ready" | "applying"

function normalizeDurationInput(value: string, fallback: number): number {
  const parsed = Number(value)

  if (!Number.isFinite(parsed)) {
    return fallback
  }

  return Math.min(60, Math.max(1, Math.round(parsed * 10) / 10))
}

export function AiGenerationForm({
  mode,
  sceneDurationSeconds,
  onApplyScene,
  onApplyPlan,
  onApplied,
  onCancel,
  autoFocus = false,
  className,
}: AiGenerationFormProps) {
  const isSceneMode = mode === "scene"
  const isNewProject = mode === "new-project"
  const [inputMode, setInputMode] = useState<AiInputMode>("prompt")
  const [prompt, setPrompt] = useState("")
  const [pastedText, setPastedText] = useState("")
  const [tone, setTone] = useState<AiGenerationTone>("clear")
  const [sceneCount, setSceneCount] = useState(isSceneMode ? 1 : 3)
  const [sceneCountAuto, setSceneCountAuto] = useState(true)
  const [durationAuto, setDurationAuto] = useState(true)
  const [durationInput, setDurationInput] = useState(
    String(
      isSceneMode
        ? Math.max(1, Math.round(sceneDurationSeconds * 10) / 10)
        : AI_GENERATION_DEFAULT_DURATION_SECONDS
    )
  )
  const [includeCaptions, setIncludeCaptions] = useState(true)
  const [includeVoiceover, setIncludeVoiceover] = useState(!isSceneMode)
  const [includeCharacter, setIncludeCharacter] = useState(true)
  const [characterId, setCharacterId] = useState<"auto" | CharacterId>("auto")
  const [titleAnimation, setTitleAnimation] = useState<
    "auto" | AnimationPresetId
  >("auto")
  const [projectName, setProjectName] = useState("")
  const [videoRatio, setVideoRatio] = useState<VideoRatio>("16:9")
  const [plan, setPlan] = useState<AiGeneratedPlan | null>(null)
  const [engine, setEngine] = useState<"local" | "remote" | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [status, setStatus] = useState<FormStatus>("idle")
  const [error, setError] = useState<string | null>(null)
  const engineStatus = useAiPlanEngineStatus()

  const generating = status === "generating"
  const applying = status === "applying"
  const busy = generating || applying

  async function handleGenerate() {
    setStatus("generating")
    setError(null)

    try {
      if (inputMode === "paste") {
        const plan = composePlanFromPastedText({
          text: pastedText,
          sceneCount: sceneCountAuto ? undefined : sceneCount,
          sceneDurationSeconds: durationAuto
            ? undefined
            : normalizeDurationInput(
                durationInput,
                AI_GENERATION_DEFAULT_DURATION_SECONDS
              ),
          includeCaptions,
          includeVoiceover,
          includeCharacter,
          characterId,
          titleAnimation,
          tone,
        })

        setPlan(plan)
        setEngine("local")
        setNotice(
          "Composed locally from your pasted text. No AI service or tokens were used."
        )
        setStatus("ready")

        if (isNewProject && !projectName.trim()) {
          setProjectName(plan.title.slice(0, 80))
        }

        return
      }

      const result = await generateAiPlan({
        prompt,
        tone,
        sceneCount: isSceneMode ? 1 : sceneCount,
        sceneDurationSeconds:
          isSceneMode || durationAuto
            ? undefined
            : normalizeDurationInput(
                durationInput,
                AI_GENERATION_DEFAULT_DURATION_SECONDS
              ),
        includeCaptions,
        includeVoiceover,
        includeCharacter,
        characterId,
        titleAnimation,
      })

      setPlan(result.plan)
      setEngine(result.mode)
      setNotice(result.notice)
      setStatus("ready")

      if (isNewProject && !projectName.trim()) {
        setProjectName(result.plan.title.slice(0, 80))
      }
    } catch (generateError) {
      setPlan(null)
      setEngine(null)
      setNotice(null)
      setStatus("idle")
      setError(
        getErrorMessage(
          generateError,
          "Could not generate a draft. Please try again."
        )
      )
    }
  }

  async function handleApply() {
    if (!plan) {
      return
    }

    setStatus("applying")
    setError(null)

    const options: AiGenerationApplyOptions = {
      includeVoiceover,
      tone,
      projectName: isNewProject
        ? projectName.trim() || plan.title
        : undefined,
      videoRatio: isNewProject ? videoRatio : undefined,
    }

    try {
      if (isSceneMode) {
        const scene = plan.scenes[0]

        if (!scene) {
          throw new Error("The generated plan did not contain a scene.")
        }

        await onApplyScene?.(scene, options)
      } else {
        await onApplyPlan?.(plan, options)
      }

      onApplied?.()
    } catch (applyError) {
      setStatus("ready")
      setError(
        getErrorMessage(
          applyError,
          "Could not apply this draft. Nothing was changed."
        )
      )
    }
  }

  const elementCount =
    plan?.scenes.reduce(
      (total, scene) => total + scene.elements.length,
      0
    ) ?? 0
  const voiceoverCount =
    plan?.scenes.filter((scene) => scene.narration.trim()).length ?? 0
  const applyLabel = isSceneMode
    ? "Apply to scene"
    : isNewProject
      ? "Create project & open"
      : `Apply ${plan?.scenes.length ?? 0} ${
          plan?.scenes.length === 1 ? "scene" : "scenes"
        }`

  return (
    <div className={className}>
      <div className="space-y-4">
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-foreground">
              Input
            </span>
            <Button
              type="button"
              variant={inputMode === "prompt" ? "default" : "outline"}
              size="sm"
              aria-pressed={inputMode === "prompt"}
              onClick={() => setInputMode("prompt")}
              className="h-7 gap-1.5 text-xs"
            >
              <Sparkles className="size-3" />
              Prompt
            </Button>
            <Button
              type="button"
              variant={inputMode === "paste" ? "default" : "outline"}
              size="sm"
              aria-pressed={inputMode === "paste"}
              onClick={() => setInputMode("paste")}
              className="h-7 gap-1.5 text-xs"
            >
              <ClipboardPaste className="size-3" />
              Paste text
            </Button>
            {inputMode === "paste" ? (
              <Badge variant="outline">No tokens used</Badge>
            ) : null}
          </div>

          {inputMode === "prompt" ? (
            <>
              <label
                htmlFor="ai-generation-prompt"
                className="text-xs font-semibold text-foreground"
              >
                Idea or prompt
              </label>
              <Textarea
                id="ai-generation-prompt"
                value={prompt}
                onChange={(event) => setPrompt(event.target.value)}
                rows={4}
                maxLength={2000}
                autoFocus={autoFocus}
                placeholder="Example: a 20-second explainer about why morning routines help you focus"
                className="min-h-20 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                {engineStatus?.configured
                  ? `${getAiGenerationEngineLabel(
                      engineStatus
                    )}. The plan is generated on the server and validated before it can be applied.`
                  : "Local draft engine (offline). Add OPENROUTER_API_KEY on the server to enable the LLM planner."}
              </p>
            </>
          ) : (
            <>
              <label
                htmlFor="ai-generation-pasted-text"
                className="text-xs font-semibold text-foreground"
              >
                Paste your idea, script, or article
              </label>
              <Textarea
                id="ai-generation-pasted-text"
                value={pastedText}
                onChange={(event) => setPastedText(event.target.value)}
                rows={10}
                maxLength={PASTE_COMPOSER_MAX_TEXT_CHARS}
                autoFocus={autoFocus}
                placeholder="Paste a story, script, or article. It is split into sequential scenes automatically — speaker labels and [tags] are removed, and the original text is kept as the narration."
                className="min-h-40 text-xs"
              />
              <p className="text-[11px] text-muted-foreground">
                Composed entirely in your browser. The text is split into
                scenes in order, nothing is sent to a server, and no tokens
                are used. Scene duration is estimated from the reading pace.
              </p>
            </>
          )}
        </section>

        {isNewProject ? (
          <section className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_130px]">
            <div className="space-y-1">
              <label
                htmlFor="ai-generation-project-name"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Project name
              </label>
              <Input
                id="ai-generation-project-name"
                value={projectName}
                onChange={(event) => setProjectName(event.target.value)}
                placeholder="Filled from the generated plan"
                maxLength={80}
                className="h-8 text-xs"
              />
            </div>
            <div className="space-y-1">
              <label
                htmlFor="ai-generation-ratio"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Format
              </label>
              <select
                id="ai-generation-ratio"
                value={videoRatio}
                onChange={(event) =>
                  setVideoRatio(event.target.value as VideoRatio)
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
              >
                {videoRatioOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label} · {option.description}
                  </option>
                ))}
              </select>
            </div>
          </section>
        ) : null}

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1">
            <label
              htmlFor="ai-generation-tone"
              className="text-[11px] font-medium text-muted-foreground"
            >
              Tone
            </label>
            <select
              id="ai-generation-tone"
              value={tone}
              onChange={(event) =>
                setTone(event.target.value as AiGenerationTone)
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {AI_TONE_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>

          {isSceneMode ? (
            <div className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-medium text-muted-foreground">
                Scene duration
              </span>
              <div className="flex h-8 items-center rounded-lg border border-input bg-muted/30 px-2.5 text-xs text-muted-foreground">
                Auto · fits narration (current clip{" "}
                {formatSceneDuration(sceneDurationSeconds)}, extends if longer)
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <label
                  htmlFor="ai-generation-scene-count"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Scenes
                </label>
                {inputMode === "paste" && sceneCountAuto ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setSceneCountAuto(false)}
                    className="h-8 w-full gap-1.5 text-xs"
                  >
                    Auto · from text length
                  </Button>
                ) : (
                  <Input
                    id="ai-generation-scene-count"
                    type="number"
                    min={1}
                    max={AI_GENERATION_MAX_SCENES}
                    step={1}
                    value={sceneCount}
                    onChange={(event) =>
                      setSceneCount(
                        Math.min(
                          AI_GENERATION_MAX_SCENES,
                          Math.max(
                            1,
                            Math.round(Number(event.target.value) || 1)
                          )
                        )
                      )
                    }
                    className="h-8 text-xs"
                  />
                )}
                {inputMode === "paste" && !sceneCountAuto ? (
                  <button
                    type="button"
                    onClick={() => setSceneCountAuto(true)}
                    className="text-[10px] text-muted-foreground underline-offset-2 hover:underline"
                  >
                    Back to auto
                  </button>
                ) : null}
              </div>
              <div className="space-y-1">
                <label
                  htmlFor="ai-generation-duration"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Scene duration
                </label>
                {durationAuto ? (
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setDurationAuto(false)}
                    title="Switch to a fixed duration per scene"
                    className="h-8 w-full gap-1.5 text-xs"
                  >
                    Auto · fit narration
                  </Button>
                ) : (
                  <Input
                    id="ai-generation-duration"
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    value={durationInput}
                    onChange={(event) => setDurationInput(event.target.value)}
                    onBlur={() =>
                      setDurationInput(
                        String(
                          normalizeDurationInput(
                            durationInput,
                            AI_GENERATION_DEFAULT_DURATION_SECONDS
                          )
                        )
                      )
                    }
                    className="h-8 text-xs"
                  />
                )}
                {!durationAuto ? (
                  <button
                    type="button"
                    onClick={() => setDurationAuto(true)}
                    className="text-[10px] text-muted-foreground underline-offset-2 hover:underline"
                  >
                    Back to auto
                  </button>
                ) : null}
              </div>
            </>
          )}
        </section>

        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={includeCaptions}
              onClick={() => setIncludeCaptions((value) => !value)}
              className="h-8 gap-1.5 text-xs"
            >
              {includeCaptions ? "Captions: on" : "Captions: off"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={includeVoiceover}
              onClick={() => setIncludeVoiceover((value) => !value)}
              className="h-8 gap-1.5 text-xs"
            >
              <Mic2 className="size-3.5" />
              {includeVoiceover ? "Voiceover: on" : "Voiceover: off"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              aria-pressed={includeCharacter}
              onClick={() => setIncludeCharacter((value) => !value)}
              className="h-8 gap-1.5 text-xs"
            >
              <Smile className="size-3.5 text-rose-600" />
              {includeCharacter ? "Character: on" : "Character: off"}
            </Button>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            {includeCharacter ? (
              <div className="space-y-1">
                <label
                  htmlFor="ai-generation-character"
                  className="text-[11px] font-medium text-muted-foreground"
                >
                  Character cast
                </label>
                <select
                  id="ai-generation-character"
                  value={characterId}
                  onChange={(event) =>
                    setCharacterId(event.target.value as "auto" | CharacterId)
                  }
                  className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
                >
                  <option value="auto">Auto · match topic</option>
                  {CHARACTER_CAST.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name} · {item.role}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div className="space-y-1">
              <label
                htmlFor="ai-generation-title-motion"
                className="text-[11px] font-medium text-muted-foreground"
              >
                Title animation
              </label>
              <select
                id="ai-generation-title-motion"
                value={titleAnimation}
                onChange={(event) =>
                  setTitleAnimation(
                    event.target.value as "auto" | AnimationPresetId
                  )
                }
                className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
              >
                <option value="auto">Auto · match tone</option>
                {ANIMATION_PRESETS.filter((item) => item.value !== "none").map(
                  (preset) => (
                    <option key={preset.value} value={preset.value}>
                      {preset.label}
                    </option>
                  )
                )}
              </select>
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {includeCaptions
              ? "Narration becomes editable caption cues."
              : "Narration becomes editable text layers instead."}{" "}
            {includeCharacter
              ? "Includes an animated stickman/cartoon character with matching pose, expression, and keyframe motion."
              : "No character layer is added."}{" "}
            {includeVoiceover
              ? `Each scene gets a narration audio layer. ${getAiVoiceEngineLabel()}.`
              : "No audio is generated for this draft."}
          </p>
        </section>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            onClick={handleGenerate}
            disabled={
              busy ||
              (inputMode === "paste"
                ? pastedText.trim().length < 40
                : prompt.trim().length < 3)
            }
            className="h-8 gap-1.5 text-xs"
          >
            {generating ? (
              <LoaderCircle className="size-3.5 animate-spin" />
            ) : (
              <Sparkles className="size-3.5" />
            )}
            {generating
              ? "Generating..."
              : plan
                ? "Regenerate"
                : "Generate draft"}
          </Button>
          {plan ? (
            <Badge variant="outline">
              {plan.scenes.length}{" "}
              {plan.scenes.length === 1 ? "scene" : "scenes"} ·{" "}
              {elementCount} elements
              {includeVoiceover && voiceoverCount > 0
                ? ` · ${voiceoverCount} voiceovers`
                : ""}
            </Badge>
          ) : null}
          {engine ? (
            <Badge variant={engine === "remote" ? "indigo" : "outline"}>
              {engine === "remote"
                ? "Remote AI"
                : inputMode === "paste"
                  ? "Composed from pasted text"
                  : "Local fallback"}
            </Badge>
          ) : null}
        </div>

        {notice ? (
          <p className="rounded-md border border-border bg-muted/30 px-2.5 py-2 text-[11px] text-muted-foreground">
            {notice}
          </p>
        ) : null}

        {error ? (
          <p
            role="alert"
            className="flex items-start gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            {error}
          </p>
        ) : null}

        {plan ? (
          <section className="max-h-64 space-y-2 overflow-y-auto pr-1">
            <div className="rounded-lg border border-indigo-200 bg-indigo-50/60 px-3 py-2">
              <p className="text-xs font-semibold text-foreground">
                {plan.title}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {plan.summary}
              </p>
            </div>

            {plan.scenes.map((scene, index) => (
              <div
                key={`${scene.title}-${index}`}
                className="rounded-lg border border-border bg-white p-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <p className="text-[11px] font-semibold text-foreground">
                    {index + 1}. {scene.title}
                  </p>
                  <span className="text-[10px] text-muted-foreground">
                    {formatSceneDuration(scene.durationSeconds)} ·{" "}
                    {scene.elements.length + (scene.character ? 1 : 0)} elements
                    {scene.titleAnimation && scene.titleAnimation !== "none"
                      ? ` · ${scene.titleAnimation}`
                      : ""}
                  </span>
                </div>
                {scene.character ? (
                  <p className="mt-1 flex items-center gap-1.5 text-[10px] font-medium text-rose-700">
                    <Smile className="size-3 shrink-0" />
                    {getCharacterDefinition(scene.character.characterId).name} ·{" "}
                    pose {scene.character.pose} · ekspresi{" "}
                    {scene.character.expression}
                    {scene.character.effect !== "none"
                      ? ` · efek ${scene.character.effect}`
                      : ""}
                  </p>
                ) : null}
                <ul className="mt-1.5 space-y-1">
                  {scene.elements.slice(0, 4).map((element, elementIndex) => (
                    <li
                      key={`${elementIndex}-${element.text.slice(0, 12)}`}
                      className="flex items-start gap-1.5 text-[11px] text-muted-foreground"
                    >
                      <span
                        className={
                          element.type === "caption"
                            ? "mt-1 size-1.5 shrink-0 rounded-full bg-amber-500"
                            : "mt-1 size-1.5 shrink-0 rounded-full bg-indigo-500"
                        }
                      />
                      <span className="min-w-0">
                        <span className="font-medium text-foreground">
                          {element.type === "caption"
                            ? "Caption"
                            : element.placement === "title"
                              ? "Title"
                              : "Text"}
                          :
                        </span>{" "}
                        {element.text}
                        <span className="ml-1 font-mono text-[10px] text-muted-foreground">
                          {formatSceneDuration(element.startSeconds)}–
                          {formatSceneDuration(element.endSeconds)}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                {scene.elements.length > 4 ? (
                  <p className="mt-1 text-[10px] text-muted-foreground">
                    +{scene.elements.length - 4} more elements
                  </p>
                ) : null}
                {scene.narration ? (
                  <div className="mt-1.5 flex items-start gap-1.5 rounded-md bg-muted/40 px-2 py-1 text-[10px] text-muted-foreground">
                    <Mic2 className="mt-0.5 size-3 shrink-0" />
                    <span className="min-w-0">
                      <span className="font-medium text-foreground">
                        {includeVoiceover ? "Voiceover" : "Narration"}
                        :
                      </span>{" "}
                      {scene.narration}
                      <span className="ml-1 font-mono">
                        {formatSceneDuration(scene.narrationStartSeconds ?? 0)}–
                        {formatSceneDuration(
                          scene.narrationEndSeconds ?? scene.durationSeconds
                        )}
                      </span>
                    </span>
                  </div>
                ) : null}
              </div>
            ))}
          </section>
        ) : null}
      </div>

      <div className="mt-5 flex flex-col-reverse gap-2 border-t border-border/70 pt-4 sm:flex-row sm:justify-end">
        {onCancel ? (
          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={applying}
          >
            Cancel
          </Button>
        ) : null}
        <Button
          type="button"
          onClick={handleApply}
          disabled={!plan || busy}
          className="gap-1.5"
        >
          {applying ? (
            <LoaderCircle className="size-4 animate-spin" />
          ) : (
            <Check className="size-4" />
          )}
          {applying
            ? isNewProject
              ? "Creating..."
              : "Applying..."
            : applyLabel}
        </Button>
      </div>
    </div>
  )
}
