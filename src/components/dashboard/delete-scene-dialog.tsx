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
import type { Scene } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

interface DeleteSceneDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  scene: Scene | null
  onConfirm: () => Promise<void>
}

interface DeleteConfirmationProps {
  scene: Scene | null
  onConfirm: () => Promise<void>
  onCancel: () => void
}

function DeleteConfirmation({
  scene,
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
          "Unable to delete this scene. Please try again."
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
        <DialogTitle className="mt-2">Delete scene?</DialogTitle>
        <DialogDescription>
          {scene
            ? `"${scene.name}" will be permanently removed from this project.`
            : "This scene will be permanently removed from this project."}{" "}
          The remaining scenes will be renumbered automatically.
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
          {deleting ? "Deleting..." : "Delete scene"}
        </Button>
      </DialogFooter>
    </>
  )
}

export function DeleteSceneDialog({
  open,
  onOpenChange,
  scene,
  onConfirm,
}: DeleteSceneDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DeleteConfirmation
          scene={scene}
          onConfirm={onConfirm}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
