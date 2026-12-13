"use client"

import { useState } from "react"
import Link from "next/link"
import { Plus, Sparkles } from "lucide-react"
import { cn } from "cn"

import { DeleteProjectDialog } from "@/components/dashboard/delete-project-dialog"
import {
  ProjectFormDialog,
  type ProjectFormValues,
} from "@/components/dashboard/project-form-dialog"
import { ProjectList } from "@/components/dashboard/project-list"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import {
  createProject,
  deleteProject,
  updateProject,
} from "@/lib/database/project-service"
import type { Project } from "@/lib/database/types"
import { useProjects } from "@/hooks/use-projects"

export function ProjectsView() {
  const { status, projects, error, refresh } = useProjects()
  const [createOpen, setCreateOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editingProject, setEditingProject] = useState<Project | null>(null)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletingProject, setDeletingProject] = useState<Project | null>(null)

  async function handleCreate(values: ProjectFormValues) {
    await createProject(values)
    await refresh()
  }

  async function handleUpdate(values: ProjectFormValues) {
    if (!editingProject) {
      return
    }

    await updateProject(editingProject.id, values)
    await refresh()
  }

  async function handleDelete() {
    if (!deletingProject) {
      return
    }

    await deleteProject(deletingProject.id)
    await refresh()
  }

  function handleEdit(project: Project) {
    setEditingProject(project)
    setEditOpen(true)
  }

  function handleDeleteRequest(project: Project) {
    setDeletingProject(project)
    setDeleteOpen(true)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              My Projects
            </h1>
            {status === "ready" ? (
              <Badge variant="outline">
                {projects.length}{" "}
                {projects.length === 1 ? "project" : "projects"}
              </Badge>
            ) : null}
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Create, edit, and manage every project stored locally in your
            browser.
          </p>
        </div>
        <div className="flex shrink-0 flex-col gap-2 sm:flex-row">
          <Link
            href="/dashboard/create"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-9 gap-1.5 px-3"
            )}
          >
            <Sparkles className="size-4 text-indigo-600" />
            Create with AI
          </Link>
          <Button
            size="lg"
            onClick={() => setCreateOpen(true)}
            className="h-9 shrink-0 gap-1.5 px-3 shadow-sm shadow-indigo-600/20"
          >
            <Plus className="size-4" />
            Create Project
          </Button>
        </div>
      </div>

      <ProjectList
        status={status}
        projects={projects}
        error={error}
        onRetry={refresh}
        onCreate={() => setCreateOpen(true)}
        onEdit={handleEdit}
        onDelete={handleDeleteRequest}
      />

      <ProjectFormDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreate}
      />

      <ProjectFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        project={editingProject}
        onSubmit={handleUpdate}
      />

      <DeleteProjectDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        project={deletingProject}
        onConfirm={handleDelete}
      />
    </div>
  )
}
