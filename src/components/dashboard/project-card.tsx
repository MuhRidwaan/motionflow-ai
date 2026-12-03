"use client"

import { useRouter } from "next/navigation"
import {
  Clock3,
  Copy,
  MoreHorizontal,
  Pencil,
  SquareArrowOutUpRight,
  Trash2,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { Project, ProjectStatus } from "@/lib/mock-data"

export const projectStatusStyles: Record<
  ProjectStatus,
  { label: string; variant: "success" | "warning" | "muted"; dot: string }
> = {
  completed: { label: "Completed", variant: "success", dot: "bg-emerald-500" },
  processing: {
    label: "Processing",
    variant: "warning",
    dot: "bg-amber-500 animate-pulse",
  },
  draft: { label: "Draft", variant: "muted", dot: "bg-slate-400" },
}

function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const config = projectStatusStyles[status]

  return (
    <Badge variant={config.variant}>
      <span className={cn("size-1.5 rounded-full", config.dot)} />
      {config.label}
    </Badge>
  )
}

export function ProjectCard({ project }: { project: Project }) {
  const router = useRouter()
  const Icon = project.icon

  return (
    <div className="group flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 sm:px-6 md:grid md:grid-cols-[minmax(0,1fr)_88px_140px_116px_32px] md:items-center md:gap-4">
      <div className="flex min-w-0 items-center gap-3">
        <div
          className={cn(
            "relative flex h-12 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br",
            project.gradient
          )}
        >
          <div className="absolute -top-3 -right-2 size-8 rounded-full bg-white/20" />
          <div className="absolute -bottom-4 -left-2 size-9 rounded-full bg-black/10" />
          <Icon className="relative size-5 text-white/90" />
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {project.title}
          </p>
          <p className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground md:hidden">
            <Clock3 className="size-3" />
            {project.duration}
            <span className="text-border">·</span>
            {project.updatedAt}
          </p>
          <div className="mt-1.5 md:hidden">
            <ProjectStatusBadge status={project.status} />
          </div>
        </div>
      </div>

      <div className="hidden items-center gap-1.5 text-sm text-muted-foreground md:flex">
        <Clock3 className="size-3.5" />
        {project.duration}
      </div>

      <div className="hidden text-sm text-muted-foreground md:block">
        {project.updatedAt}
      </div>

      <div className="hidden md:block">
        <ProjectStatusBadge status={project.status} />
      </div>

      <div className="ml-auto shrink-0 md:ml-0 md:justify-self-end">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label={`Actions for ${project.title}`}
            className={cn(
              buttonVariants({ variant: "ghost", size: "icon-sm" }),
              "text-muted-foreground opacity-70 transition-opacity group-hover:opacity-100"
            )}
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-48">
            <DropdownMenuItem onClick={() => router.push("/dashboard/projects")}>
              <SquareArrowOutUpRight />
              Open project
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Pencil />
              Rename
            </DropdownMenuItem>
            <DropdownMenuItem>
              <Copy />
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-rose-600">
              <Trash2 />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
