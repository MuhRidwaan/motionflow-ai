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
import type { Asset } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

interface DeleteAssetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  assets: Asset[]
  onConfirm: () => Promise<void>
}

interface DeleteConfirmationProps {
  assets: Asset[]
  onConfirm: () => Promise<void>
  onCancel: () => void
}

function describeSelection(assets: Asset[]): string {
  if (assets.length === 0) {
    return "The selected media files will be permanently removed from this project and from local browser storage."
  }

  if (assets.length === 1) {
    return `"${assets[0].originalName}" will be permanently removed from this project and from local browser storage.`
  }

  const [first, second] = assets

  if (assets.length === 2) {
    return `"${first.originalName}" and "${second.originalName}" will be permanently removed from this project and from local browser storage.`
  }

  return `"${first.originalName}", "${second.originalName}" and ${
    assets.length - 2
  } more will be permanently removed from this project and from local browser storage.`
}

function DeleteConfirmation({
  assets,
  onConfirm,
  onCancel,
}: DeleteConfirmationProps) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const multiple = assets.length > 1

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
          multiple
            ? "Unable to delete the selected media files. Please try again."
            : "Unable to delete this media file. Please try again."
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
        <DialogTitle className="mt-2">
          {multiple
            ? `Delete ${assets.length} media files?`
            : "Delete media file?"}
        </DialogTitle>
        <DialogDescription>
          {describeSelection(assets)} This action cannot be undone.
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
          disabled={deleting || assets.length === 0}
        >
          {deleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
          {deleting
            ? "Deleting..."
            : multiple
              ? "Delete files"
              : "Delete file"}
        </Button>
      </DialogFooter>
    </>
  )
}

export function DeleteAssetDialog({
  open,
  onOpenChange,
  assets,
  onConfirm,
}: DeleteAssetDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DeleteConfirmation
          assets={assets}
          onConfirm={onConfirm}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
