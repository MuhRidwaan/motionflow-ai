"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowLeft, Clapperboard, Database, Mic2, Sparkles } from "lucide-react"

import {
  AiGenerationForm,
  type AiGenerationApplyOptions,
} from "@/components/dashboard/ai-generation-form"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import {
  getAiGenerationEngineLabel,
  type AiGeneratedPlan,
} from "@/lib/ai/ai-generation"
import { createAiProject } from "@/lib/ai/apply-ai-plan"
import { getAiVoiceEngineLabel } from "@/lib/ai/voiceover"
import { useAiPlanEngineStatus } from "@/hooks/use-ai-plan-engine"

const creationSteps = [
  "A local project with the video ratio you pick.",
  "Sequential scenes with animated titles & text keyframes.",
  "Expressive stickman/cartoon characters with poses & talking mouth.",
  "Caption cues synced to the generated timing.",
  "Optional voiceover audio layers with aligned timing.",
]

export function AiCreateView() {
  const router = useRouter()
  const engineStatus = useAiPlanEngineStatus()

  async function handleCreateProject(
    plan: AiGeneratedPlan,
    options: AiGenerationApplyOptions
  ) {
    const result = await createAiProject({
      plan,
      name: options.projectName,
      videoRatio: options.videoRatio,
      includeVoiceover: options.includeVoiceover,
      tone: options.tone,
    })
    const firstSceneId = result.sceneIds[0]

    router.push(
      firstSceneId
        ? `/dashboard/projects/${result.projectId}/scenes/${firstSceneId}`
        : `/dashboard/projects/${result.projectId}/scenes`
    )
  }

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/projects"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to projects
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Create with AI
            </h1>
            <Badge variant="indigo">
              <Sparkles />
              Local-first
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Describe an idea once and MotionFlow AI builds a complete local
            project: scenes, captions, and an optional voiceover, ready to edit
            in the Scene Editor.
          </p>
        </div>
        <Badge variant="outline" className="h-7 shrink-0">
          <Clapperboard />
          Prompt to project
        </Badge>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
        <Card className="bg-white p-5 sm:p-6">
          <AiGenerationForm
            mode="new-project"
            sceneDurationSeconds={5}
            onApplyPlan={handleCreateProject}
            autoFocus
          />
        </Card>

        <aside className="space-y-4">
          <Card className="bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Sparkles className="size-4 text-indigo-600" />
              What gets created
            </h2>
            <ul className="mt-3 space-y-2">
              {creationSteps.map((step) => (
                <li
                  key={step}
                  className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground"
                >
                  <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-indigo-500" />
                  {step}
                </li>
              ))}
            </ul>
          </Card>

          <Card className="bg-white p-5">
            <h2 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
              <Database className="size-4 text-indigo-600" />
              Stored on this device
            </h2>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Plan engine</dt>
                <dd className="text-right font-medium text-foreground">
                  {getAiGenerationEngineLabel(engineStatus)}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="flex items-center gap-1 text-muted-foreground">
                  <Mic2 className="size-3" />
                  Voice engine
                </dt>
                <dd className="text-right font-medium text-foreground">
                  {getAiVoiceEngineLabel()}
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Metadata</dt>
                <dd className="text-right font-medium text-foreground">
                  Dexie / IndexedDB
                </dd>
              </div>
              <div className="flex items-start justify-between gap-3">
                <dt className="text-muted-foreground">Audio files</dt>
                <dd className="text-right font-medium text-foreground">
                  OPFS media storage
                </dd>
              </div>
            </dl>
            <p className="mt-3 border-t border-border/70 pt-3 text-[11px] leading-relaxed text-muted-foreground">
              Everything stays in your browser. The generated scenes open
              immediately and remain fully editable, saveable, and undoable.
            </p>
          </Card>
        </aside>
      </div>
    </div>
  )
}
