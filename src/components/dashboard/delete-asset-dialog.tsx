"use client"

import { useEffect, useMemo, useState } from "react"
import {
  LoaderCircle,
  RefreshCw,
  Trash2,
  TriangleAlert,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  getAssetUsage,
  type AssetUsageReport,
} from "@/lib/database/asset-service"
import type { Asset } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

interface DeleteAssetDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  assets: Asset[]
  onConfirm: () => Promise<void>
}

interface DeleteConfirmationProps {
  open: boolean
  projectId: string
  assets: Asset[]
  onConfirm: () => Promise<void>
  onCancel: () => void
}

type UsageCheck =
  | { status: "loading" }
  | { status: "ready"; reports: AssetUsageReport[] }
  | { status: "error"; message: string }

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
  open,
  projectId,
  assets,
  onConfirm,
  onCancel,
}: DeleteConfirmationProps) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [usageCheck, setUsageCheck] = useState<UsageCheck>({
    status: "loading",
  })
  const [usageAttempt, setUsageAttempt] = useState(0)
  const multiple = assets.length > 1
  const assetIds = useMemo(() => assets.map((asset) => asset.id), [assets])
  const assetsById = useMemo(
    () => new Map(assets.map((asset) => [asset.id, asset])),
    [assets]
  )

  useEffect(() => {
    let canceled = false

    if (!open || assetIds.length === 0) {
      return () => {
        canceled = true
      }
    }

    void getAssetUsage(projectId, assetIds)
      .then((reports) => {
        if (!canceled) {
          setUsageCheck({ status: "ready", reports })
        }
      })
      .catch((usageError: unknown) => {
        if (!canceled) {
          setUsageCheck({
            status: "error",
            message: getErrorMessage(
              usageError,
              "Unable to check whether these files are used by a scene."
            ),
          })
        }
      })

    return () => {
      canceled = true
    }
  }, [assetIds, open, projectId, usageAttempt])

  const isBlocked =
    usageCheck.status === "ready" && usageCheck.reports.length > 0
  const isChecking = usageCheck.status === "loading"
  const checkFailed = usageCheck.status === "error"
  const canDelete =
    !deleting &&
    assets.length > 0 &&
    usageCheck.status === "ready" &&
    usageCheck.reports.length === 0

  async function handleDelete() {
    if (!canDelete) {
      return
    }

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

      {isChecking ? (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground"
        >
          <LoaderCircle className="size-3.5 shrink-0 animate-spin" />
          Checking scene references...
        </div>
      ) : null}

      {isBlocked && usageCheck.status === "ready" ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-900"
        >
          <div className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
            <div>
              <p className="font-medium">Deletion blocked</p>
              <p className="mt-0.5 leading-relaxed text-amber-800">
                These files are still used in scenes. Remove them from every
                listed scene before deleting them so scene elements keep their
                media.
              </p>
            </div>
          </div>
          <ul className="mt-2.5 space-y-2">
            {usageCheck.reports.map((report) => {
              const asset = assetsById.get(report.assetId)

              return (
                <li
                  key={report.assetId}
                  className="rounded-md border border-amber-200/80 bg-white/70 px-2.5 py-2"
                >
                  <p className="truncate font-medium text-amber-950">
                    {asset?.originalName ?? "Selected media"}
                  </p>
                  <p className="mt-0.5 leading-relaxed text-amber-800">
                    {report.scenes.length === 1
                      ? "Used in scene: "
                      : "Used in scenes: "}
                    {report.scenes.map((scene) => scene.name).join(", ")}
                  </p>
                </li>
              )
            })}
          </ul>
        </div>
      ) : null}

      {checkFailed && usageCheck.status === "error" ? (
        <div
          role="alert"
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          <div className="flex items-start gap-2">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            <div>
              <p className="font-medium">Could not verify scene references</p>
              <p className="mt-0.5 leading-relaxed">{usageCheck.message}</p>
              <Button
                type="button"
                variant="outline"
                size="xs"
                className="mt-2 border-rose-200 bg-white text-rose-700 hover:bg-rose-100"
                onClick={() => {
                  setUsageCheck({ status: "loading" })
                  setUsageAttempt((attempt) => attempt + 1)
                }}
              >
                <RefreshCw />
                Try again
              </Button>
            </div>
          </div>
        </div>
      ) : null}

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
          disabled={!canDelete}
        >
          {deleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
          {deleting
            ? "Deleting..."
            : isChecking
              ? "Checking..."
              : isBlocked
                ? "Delete blocked"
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
  projectId,
  assets,
  onConfirm,
}: DeleteAssetDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DeleteConfirmation
          key={`${open}:${assets.map((asset) => asset.id).join(",")}`}
          open={open}
          projectId={projectId}
          assets={assets}
          onConfirm={onConfirm}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
