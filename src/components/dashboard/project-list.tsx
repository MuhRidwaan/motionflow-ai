"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Clapperboard,
  FolderKanban,
  Images,
  MoreHorizontal,
  Pencil,
  Plus,
  RefreshCw,
  Smartphone,
  Square,
  Trash2,
  TriangleAlert,
  type LucideIcon,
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
import type { ProjectsStatus } from "@/hooks/use-projects"
import type {
  Project,
  ProjectStatus,
  VideoRatio,
} from "@/lib/database/types"
import {
  formatProjectDate,
  videoRatioThumbnail,
} from "@/lib/project-meta"

const listGrid =
  "md:grid md:grid-cols-[minmax(0,1fr)_88px_110px_132px_36px] md:items-center md:gap-4"

const ratioIcons: Record<VideoRatio, LucideIcon> = {
  "16:9": Clapperboard,
  "9:16": Smartphone,
  "1:1": Square,
}

const statusStyles: Record<
  ProjectStatus,
  { label: string; variant: "muted" | "success"; dot: string }
> = {
  draft: { label: "Draft", variant: "muted", dot: "bg-slate-400" },
  completed: {
    label: "Completed",
    variant: "success",
    dot: "bg-emerald-500",
  },
}

function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const config = statusStyles[status]

  return (
    <Badge variant={config.variant}>
      <span className={cn("size-1.5 rounded-full", config.dot)} />
      {config.label}
    </Badge>
  )
}

function ProjectListHeader() {
  return (
    <div
      className={cn(
        "hidden gap-4 border-b border-border/70 bg-muted/30 px-6 py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase",
        listGrid
      )}
    >
      <span>Project</span>
      <span>Ratio</span>
      <span>Status</span>
      <span>Last modified</span>
      <span className="sr-only">Actions</span>
    </div>
  )
}

interface ProjectActionsProps {
  project: Project
  onEdit: () => void
  onDelete: () => void
}

function ProjectActions({ project, onEdit, onDelete }: ProjectActionsProps) {
  const router = useRouter()

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Actions for ${project.name}`}
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon-sm" }),
          "text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100"
        )}
      >
        <MoreHorizontal className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        <DropdownMenuItem
          onClick={() =>
            router.push(`/dashboard/projects/${project.id}/scenes`)
          }
        >
          <Clapperboard />
          Open scenes
        </DropdownMenuItem>
        <DropdownMenuItem
          onClick={() =>
            router.push(`/dashboard/projects/${project.id}/media`)
          }
        >
          <Images />
          Open media
        </DropdownMenuItem>
        <DropdownMenuItem onClick={onEdit}>
          <Pencil />
          Edit project
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onDelete} className="text-rose-600">
          <Trash2 />
          Delete project
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

interface ProjectRowProps {
  project: Project
  onEdit: (project: Project) => void
  onDelete: (project: Project) => void
}

function ProjectRow({ project, onEdit, onDelete }: ProjectRowProps) {
  const Icon = ratioIcons[project.videoRatio]

  return (
    <div
      className={cn(
        "group px-4 py-4 transition-colors hover:bg-muted/40 sm:px-6",
        listGrid
      )}
    >
      <div className="flex min-w-0 items-start gap-3">
        <div
          className={cn(
            "relative flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br",
            videoRatioThumbnail[project.videoRatio]
          )}
        >
          <div className="absolute -top-3 -right-2 size-8 rounded-full bg-white/20" />
          <div className="absolute -bottom-4 -left-2 size-9 rounded-full bg-black/10" />
          <Icon className="relative size-5 text-white/90" />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-2">
            <Link
              href={`/dashboard/projects/${project.id}/scenes`}
              className="block truncate text-sm font-medium text-foreground transition-colors hover:text-indigo-600"
            >
              {project.name}
            </Link>
            <div className="shrink-0 md:hidden">
              <ProjectActions
                project={project}
                onEdit={() => onEdit(project)}
                onDelete={() => onDelete(project)}
              />
            </div>
          </div>
          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {project.description || "No description yet."}
          </p>
          <div className="mt-2 flex flex-wrap items-center gap-2 md:hidden">
            <Badge variant="outline">
              <Icon />
              {project.videoRatio}
            </Badge>
            <ProjectStatusBadge status={project.status} />
            <span className="text-[11px] text-muted-foreground">
              {formatProjectDate(project.updatedAt)}
            </span>
          </div>
        </div>
      </div>

      <div className="hidden md:block">
        <Badge variant="outline">
          <Icon />
          {project.videoRatio}
        </Badge>
      </div>

      <div className="hidden md:block">
        <ProjectStatusBadge status={project.status} />
      </div>

      <div className="hidden text-sm whitespace-nowrap text-muted-foreground md:block">
        {formatProjectDate(project.updatedAt)}
      </div>

      <div className="hidden md:block md:justify-self-end">
        <ProjectActions
          project={project}
          onEdit={() => onEdit(project)}
          onDelete={() => onDelete(project)}
        />
      </div>
    </div>
  )
}

function ProjectListSkeleton() {
  return (
    <Card className="overflow-hidden">
      <ProjectListHeader />
      <div className="divide-y divide-border/70">
        {Array.from({ length: 3 }).map((_, index) => (
          <div
            key={index}
            className="flex items-center gap-3 px-4 py-4 sm:px-6"
          >
            <div className="h-12 w-16 shrink-0 animate-pulse rounded-lg bg-muted" />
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
        <FolderKanban className="size-7" />
      </div>
      <div className="max-w-sm space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">
          No projects yet
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Create your first project to start building an animation. Everything
          is saved locally in your browser.
        </p>
      </div>
      <Button
        size="lg"
        onClick={onCreate}
        className="h-9 gap-1.5 px-3 shadow-sm shadow-indigo-600/20"
      >
        <Plus className="size-4" />
        Create Project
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
          Could not load your projects
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {error ?? "Something went wrong while reading local projects."}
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

interface ProjectListProps {
  status: ProjectsStatus
  projects: Project[]
  error: string | null
  onRetry: () => void
  onCreate: () => void
  onEdit: (project: Project) => void
  onDelete: (project: Project) => void
}

export function ProjectList({
  status,
  projects,
  error,
  onRetry,
  onCreate,
  onEdit,
  onDelete,
}: ProjectListProps) {
  if (status === "loading") {
    return <ProjectListSkeleton />
  }

  if (status === "error") {
    return <ErrorState error={error} onRetry={onRetry} />
  }

  if (projects.length === 0) {
    return <EmptyState onCreate={onCreate} />
  }

  return (
    <Card className="overflow-hidden">
      <ProjectListHeader />
      <div className="divide-y divide-border/70">
        {projects.map((project) => (
          <ProjectRow
            key={project.id}
            project={project}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
    </Card>
  )
}
