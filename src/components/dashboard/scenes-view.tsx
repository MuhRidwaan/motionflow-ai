"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Clapperboard,
  FolderKanban,
  Images,
  Plus,
  Sparkles,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"

import { AiGenerationDialog } from "@/components/dashboard/ai-generation-dialog"
import { DeleteSceneDialog } from "@/components/dashboard/delete-scene-dialog"
import {
  SceneFormDialog,
  type SceneFormValues,
} from "@/components/dashboard/scene-form-dialog"
import { SceneList } from "@/components/dashboard/scene-list"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { useProjectScenes } from "@/hooks/use-project-scenes"
import type { AiGenerationApplyOptions } from "@/components/dashboard/ai-generation-form"
import type { AiGeneratedPlan } from "@/lib/ai/ai-generation"
import { applyAiPlanToProject } from "@/lib/ai/apply-ai-plan"
import {
  createScene,
  deleteScene,
  moveScene,
  updateScene,
  type MoveSceneDirection,
} from "@/lib/database/scene-service"
import type { Scene } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import { formatProjectDate } from "@/lib/project-meta"
import {
  DEFAULT_SCENE_DURATION,
  formatTotalDuration,
} from "@/lib/scene-meta"

interface ScenesViewProps {
  projectId: string
}

function BackToProjects() {
  return (
    <Link
      href="/dashboard/projects"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="size-4" />
      Back to projects
    </Link>
  )
}

function ProjectNotFound() {
  return (
    <Card className="flex min-h-[320px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <FolderKanban className="size-7" />
      </div>
      <div className="max-w-md space-y-1.5">
        <h1 className="text-base font-semibold text-foreground">
          Project not found
        </h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          This project may have been deleted, or the link is incorrect. Choose
          another project to continue working on its scenes.
        </p>
      </div>
      <Link
        href="/dashboard/projects"
        className={cn(buttonVariants({ size: "lg" }), "h-9 gap-1.5 px-3")}
      >
        <ArrowLeft className="size-4" />
        Back to projects
      </Link>
    </Card>
  )
}

export function ScenesView({ projectId }: ScenesViewProps) {
  const { status, project, scenes, error, refresh } =
    useProjectScenes(projectId)
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editingScene, setEditingScene] = useState<Scene | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletingScene, setDeletingScene] = useState<Scene | null>(null)
  const [movingSceneId, setMovingSceneId] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const [aiOpen, setAiOpen] = useState(false)
  const [aiNotice, setAiNotice] = useState<string | null>(null)

  const totalDuration = scenes.reduce(
    (sum, scene) => sum + scene.duration,
    0
  )

  async function handleCreate(values: SceneFormValues) {
    await createScene({ projectId, ...values })
    await refresh()
  }

  async function handleApplyAiPlan(
    plan: AiGeneratedPlan,
    options: AiGenerationApplyOptions
  ) {
    const result = await applyAiPlanToProject(projectId, plan, {
      includeVoiceover: options.includeVoiceover,
      tone: options.tone,
    })
    await refresh()
    setAiNotice(
      `Added ${result.sceneIds.length} AI ${
        result.sceneIds.length === 1 ? "scene" : "scenes"
      } with ${result.elementCount} editable ${
        result.elementCount === 1 ? "element" : "elements"
      }${
        result.voiceoverCount > 0
          ? ` and ${result.voiceoverCount} ${
              result.voiceoverCount === 1 ? "voiceover" : "voiceovers"
            } (${result.voiceoverEngine === "remote" ? "remote TTS" : "local voice"})`
          : ""
      }. Open a scene to refine it.`
    )
  }

  async function handleUpdate(values: SceneFormValues) {
    if (!editingScene) {
      return
    }

    await updateScene(editingScene.id, values)
    await refresh()
  }

  async function handleDelete() {
    if (!deletingScene) {
      return
    }

    await deleteScene(deletingScene.id)
    await refresh()
  }

  async function handleMove(
    scene: Scene,
    direction: MoveSceneDirection
  ) {
    setMovingSceneId(scene.id)
    setActionError(null)

    try {
      await moveScene(scene.id, direction)
      await refresh()
    } catch (moveError) {
      setActionError(
        getErrorMessage(
          moveError,
          "Unable to reorder this scene. Please try again."
        )
      )
    } finally {
      setMovingSceneId(null)
    }
  }

  function handleEdit(scene: Scene) {
    setEditingScene(scene)
    setEditOpen(true)
  }

  function handleDeleteRequest(scene: Scene) {
    setDeletingScene(scene)
    setDeleteOpen(true)
  }

  return (
    <div className="space-y-6">
      <BackToProjects />

      {status === "not-found" ? (
        <ProjectNotFound />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  {project?.name ?? "Scenes"}
                </h1>
                {status === "ready" && project ? (
                  <>
                    <Badge variant="outline">
                      <Clapperboard />
                      {project.videoRatio}
                    </Badge>
                    <Badge variant="indigo">
                      {scenes.length}{" "}
                      {scenes.length === 1 ? "scene" : "scenes"}
                    </Badge>
                  </>
                ) : null}
              </div>
              <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
                {project?.description ||
                  "Add, reorder, and fine-tune the scenes that make up this project."}
              </p>
              {status === "ready" && project ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  Created {formatProjectDate(project.createdAt)} · Last modified{" "}
                  {formatProjectDate(project.updatedAt)} · Total duration{" "}
                  {formatTotalDuration(totalDuration)}
                </p>
              ) : null}
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <Link
                href={`/dashboard/projects/${projectId}/media`}
                className={cn(
                  buttonVariants({ variant: "outline", size: "lg" }),
                  "h-9 gap-1.5 px-3"
                )}
              >
                <Images className="size-4" />
                Media
              </Link>
              <Button
                variant="outline"
                size="lg"
                onClick={() => {
                  setAiNotice(null)
                  setAiOpen(true)
                }}
                disabled={status !== "ready"}
                className="h-9 shrink-0 gap-1.5 px-3"
              >
                <Sparkles className="size-4 text-indigo-600" />
                AI Draft
              </Button>
              <Button
                size="lg"
                onClick={() => setCreateOpen(true)}
                disabled={status !== "ready"}
                className="h-9 shrink-0 gap-1.5 px-3 shadow-sm shadow-indigo-600/20"
              >
                <Plus className="size-4" />
                Add Scene
              </Button>
            </div>
          </div>

          {actionError ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>{actionError}</span>
            </div>
          ) : null}

          {aiNotice ? (
            <div
              role="status"
              className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700"
            >
              <Sparkles className="mt-0.5 size-3.5 shrink-0" />
              <span>{aiNotice}</span>
            </div>
          ) : null}

          <SceneList
            status={status}
            scenes={scenes}
            error={error}
            movingSceneId={movingSceneId}
            onRetry={refresh}
            onCreate={() => setCreateOpen(true)}
            onEdit={handleEdit}
            onDelete={handleDeleteRequest}
            onMove={handleMove}
          />
        </>
      )}

      <SceneFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreate}
      />

      <SceneFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        scene={editingScene}
        onSubmit={handleUpdate}
      />

      <DeleteSceneDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        scene={deletingScene}
        onConfirm={handleDelete}
      />

      {aiOpen ? (
        <AiGenerationDialog
          open={aiOpen}
          onOpenChange={setAiOpen}
          mode="project"
          sceneDurationSeconds={DEFAULT_SCENE_DURATION}
          onApplyPlan={handleApplyAiPlan}
        />
      ) : null}
    </div>
  )
}
