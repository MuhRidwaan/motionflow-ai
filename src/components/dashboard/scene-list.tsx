"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ChevronDown,
  ChevronUp,
  Clapperboard,
  Clock3,
  FolderKanban,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { ProjectScenesStatus } from "@/hooks/use-project-scenes"
import type { MoveSceneDirection } from "@/lib/database/scene-service"
import type { Scene } from "@/lib/database/types"
import {
  describeSceneBackground,
  resolveSceneBackgroundPreviewStyle,
} from "@/lib/scene-backgrounds"
import { formatSceneDuration } from "@/lib/scene-meta"

const listGrid =
  "md:grid md:grid-cols-[48px_minmax(0,1fr)_96px_120px_124px] md:items-center md:gap-4"

function SceneListHeader() {
  return (
    <div
      className={cn(
        "hidden gap-4 border-b border-border/70 bg-muted/30 px-6 py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase",
        listGrid
      )}
    >
      <span className="text-center">#</span>
      <span>Scene</span>
      <span>Duration</span>
      <span>Background</span>
      <span className="sr-only">Actions</span>
    </div>
  )
}

interface SceneActionsProps {
  scene: Scene
  isFirst: boolean
  isLast: boolean
  busy: boolean
  onEdit: (scene: Scene) => void
  onDelete: (scene: Scene) => void
  onMove: (scene: Scene, direction: MoveSceneDirection) => void
}

function SceneActions({
  scene,
  isFirst,
  isLast,
  busy,
  onEdit,
  onDelete,
  onMove,
}: SceneActionsProps) {
  const router = useRouter()
  const editorHref = `/dashboard/projects/${scene.projectId}/scenes/${scene.id}`

  return (
    <div className="flex items-center gap-1">
      <Link
        href={editorHref}
        aria-label={`Open editor for ${scene.name}`}
        title="Open scene editor"
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "text-indigo-600"
        )}
      >
        <Clapperboard className="size-4" />
      </Link>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${scene.name} up`}
        disabled={isFirst || busy}
        onClick={() => onMove(scene, "up")}
        className="text-muted-foreground"
      >
        <ChevronUp className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Move ${scene.name} down`}
        disabled={isLast || busy}
        onClick={() => onMove(scene, "down")}
        className="text-muted-foreground"
      >
        <ChevronDown className="size-4" />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          aria-label={`Actions for ${scene.name}`}
          disabled={busy}
          className={cn(
            buttonVariants({ variant: "ghost", size: "icon-sm" }),
            "text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100"
          )}
        >
          <MoreHorizontal className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-44">
          <DropdownMenuItem onClick={() => router.push(editorHref)}>
            <Clapperboard />
            Open editor
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => onEdit(scene)}>
            <Pencil />
            Edit scene
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => onDelete(scene)}
            className="text-rose-600"
          >
            <Trash2 />
            Delete scene
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}

interface SceneRowProps {
  scene: Scene
  isFirst: boolean
  isLast: boolean
  busy: boolean
  onEdit: (scene: Scene) => void
  onDelete: (scene: Scene) => void
  onMove: (scene: Scene, direction: MoveSceneDirection) => void
}

function SceneRow({
  scene,
  isFirst,
  isLast,
  busy,
  onEdit,
  onDelete,
  onMove,
}: SceneRowProps) {
  const position = scene.order + 1
  const backgroundSwatchStyle = resolveSceneBackgroundPreviewStyle(scene)
  const backgroundLabel = describeSceneBackground(scene)

  return (
    <div
      className={cn(
        "group px-4 py-4 transition-colors hover:bg-muted/40 sm:px-6",
        listGrid
      )}
    >
      <div className="hidden md:flex md:justify-center">
        <span className="flex size-9 items-center justify-center rounded-lg bg-indigo-50 text-sm font-semibold text-indigo-700">
          {position}
        </span>
      </div>

      <div className="flex min-w-0 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-50 text-sm font-semibold text-indigo-700 md:hidden">
          {position}
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/dashboard/projects/${scene.projectId}/scenes/${scene.id}`}
              className="min-w-0 flex-1 truncate text-sm font-medium text-foreground transition-colors hover:text-indigo-700 hover:underline"
              title={`Open editor for ${scene.name}`}
            >
              {scene.name}
            </Link>
            <div className="shrink-0 md:hidden">
              <SceneActions
                scene={scene}
                isFirst={isFirst}
                isLast={isLast}
                busy={busy}
                onEdit={onEdit}
                onDelete={onDelete}
                onMove={onMove}
              />
            </div>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {scene.description || "No description yet."}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
            <Badge variant="outline">
              <Clock3 />
              {formatSceneDuration(scene.duration)}
            </Badge>
            <Badge variant="outline">
              <span
                aria-hidden="true"
                className="size-2.5 rounded-full border border-black/10"
                style={backgroundSwatchStyle}
              />
              {backgroundLabel}
            </Badge>
          </div>
        </div>
      </div>

      <div className="hidden items-center gap-1.5 text-sm whitespace-nowrap text-muted-foreground md:flex">
        <Clock3 className="size-3.5" />
        {formatSceneDuration(scene.duration)}
      </div>

      <div className="hidden items-center gap-2 md:flex">
        <span
          className="size-5 shrink-0 rounded-md border border-border"
          style={backgroundSwatchStyle}
        />
        <span className="truncate font-mono text-xs text-muted-foreground">
          {backgroundLabel}
        </span>
      </div>

      <div className="hidden md:flex md:justify-end">
        <SceneActions
          scene={scene}
          isFirst={isFirst}
          isLast={isLast}
          busy={busy}
          onEdit={onEdit}
          onDelete={onDelete}
          onMove={onMove}
        />
      </div>
    </div>
  )
}

function SceneListSkeleton() {
  return (
    <Card className="overflow-hidden">
      <SceneListHeader />
      <div className="divide-y divide-border/70">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 px-4 py-4 sm:px-6"
          >
            <div className="size-9 shrink-0 animate-pulse rounded-lg bg-muted" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="h-3.5 w-40 max-w-full animate-pulse rounded bg-muted" />
              <div className="h-3 w-64 max-w-full animate-pulse rounded bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </Card>
  )
}

function EmptyState({ onCreate }: { onCreate: () => void }) {
  return (
    <Card className="flex min-h-[320px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
        <Clapperboard className="size-7" />
      </div>
      <div className="max-w-sm space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">
          No scenes yet
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Break this project into scenes and arrange the story in the order you
          want to tell it. Changes are saved locally in your browser.
        </p>
      </div>
      <Button
        size="lg"
        onClick={onCreate}
        className="h-9 gap-1.5 px-3 shadow-sm shadow-indigo-600/20"
      >
        <Plus className="size-4" />
        Add Scene
      </Button>
    </Card>
  )
}

function ErrorState({
  error,
  onRetry,
}: {
  error: string | null
  onRetry: () => void
}) {
  return (
    <Card className="flex min-h-[320px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <TriangleAlert className="size-7" />
      </div>
      <div className="max-w-md space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">
          Could not load the scenes
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {error ?? "Something went wrong while reading local scenes."}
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
  )
}

interface SceneListProps {
  status: ProjectScenesStatus
  scenes: Scene[]
  error: string | null
  movingSceneId: string | null
  onRetry: () => void
  onCreate: () => void
  onEdit: (scene: Scene) => void
  onDelete: (scene: Scene) => void
  onMove: (scene: Scene, direction: MoveSceneDirection) => void
}

export function SceneList({
  status,
  scenes,
  error,
  movingSceneId,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
  onMove,
}: SceneListProps) {
  if (status === "loading") {
    return <SceneListSkeleton />
  }

  if (status === "error") {
    return <ErrorState error={error} onRetry={onRetry} />
  }

  if (status === "not-found") {
    return null
  }

  if (scenes.length === 0) {
    return <EmptyState onCreate={onCreate} />
  }

  const busy = movingSceneId !== null

  return (
    <Card className="overflow-hidden">
      <SceneListHeader />
      <div className="divide-y divide-border/70">
        {scenes.map((scene, index) => (
          <SceneRow
            key={scene.id}
            scene={scene}
            isFirst={index === 0}
            isLast={index === scenes.length - 1}
            busy={busy}
            onEdit={onEdit}
            onDelete={onDelete}
            onMove={onMove}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-border/70 bg-muted/20 px-6 py-3 text-xs text-muted-foreground">
        <FolderKanban className="size-3.5" />
        <span>
          {scenes.length} {scenes.length === 1 ? "scene" : "scenes"} stored in
          this project
        </span>
      </div>
    </Card>
  )
}
