"use client"

import { useState } from "react"
import { LoaderCircle, Trash2, TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import type { Project } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

interface DeleteProjectDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project: Project | null
  onConfirm: () => Promise<void>
}

interface DeleteConfirmationProps {
  project: Project | null
  onConfirm: () => Promise<void>
  onCancel: () => void
}

function DeleteConfirmation({
  project,
  onConfirm,
  onCancel,
}: DeleteConfirmationProps) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleDelete() {
    setDeleting(true)
    setError(null)

    try {
      await onConfirm()
      onCancel()
    } catch (deleteError) {
      setError(
        getErrorMessage(
          deleteError,
          "Unable to delete this project. Please try again."
        )
      )
    } finally {
      setDeleting(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <span className="flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
          <Trash2 className="size-5" />
        </span>
        <DialogTitle className="mt-2">Delete project?</DialogTitle>
        <DialogDescription>
          {project
            ? `"${project.name}" and its scenes and media files will be permanently removed from this browser.`
            : "This project and its scenes and media files will be permanently removed from this browser."}{" "}
          This action cannot be undone.
        </DialogDescription>
      </DialogHeader>

      {error ? (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={onCancel}
          disabled={deleting}
        >
          Cancel
        </Button>
        <Button
          type="button"
          variant="destructive"
          size="lg"
          onClick={handleDelete}
          disabled={deleting}
        >
          {deleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
          {deleting ? "Deleting..." : "Delete project"}
        </Button>
      </DialogFooter>
    </>
  )
}

export function DeleteProjectDialog({
  open,
  onOpenChange,
  project,
  onConfirm,
}: DeleteProjectDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DeleteConfirmation
          project={project}
          onConfirm={onConfirm}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
