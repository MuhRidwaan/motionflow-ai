"use client"

import { useRef, useState, type ChangeEvent } from "react"
import Link from "next/link"
import {
  Image as ImageIcon,
  ImageOff,
  Images,
  Info,
  LoaderCircle,
  TriangleAlert,
  Upload,
  Video as VideoIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button, buttonVariants } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useAssetPreviewUrl } from "@/hooks/use-asset-preview-url"
import type { Asset } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import { imageVideoAcceptAttribute } from "@/lib/media/media-config"
import {
  formatDimensions,
  formatFileSize,
  formatMediaDuration,
} from "@/lib/media/media-format"
import { uploadMediaFile } from "@/lib/media/upload-media-file"
import { validateMediaFile } from "@/lib/media/validate-media-file"

function PickerThumbnail({ asset }: { asset: Asset }) {
  const { status, url } = useAssetPreviewUrl(asset)

  if (status === "loading") {
    return <span className="block size-full animate-pulse bg-muted" />
  }

  if (status === "error" || !url) {
    return (
      <span className="flex size-full items-center justify-center bg-slate-100 text-slate-400">
        <ImageOff className="size-5" />
      </span>
    )
  }

  if (asset.type === "video") {
    return (
      <span className="relative block size-full bg-slate-900">
        <video
          src={`${url}#t=0.1`}
          muted
          playsInline
          preload="metadata"
          aria-hidden="true"
          className="size-full object-cover"
        />
        <span className="absolute right-1.5 bottom-1.5 flex items-center gap-1 rounded bg-black/70 px-1.5 py-0.5 text-[9px] font-medium text-white">
          <VideoIcon className="size-2.5" />
          Video
        </span>
      </span>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={url}
      alt={asset.name}
      className="size-full object-cover"
      loading="lazy"
    />
  )
}

interface SceneMediaPickerDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  sceneId: string
  assets: Asset[]
  onSelect: (asset: Asset) => Promise<void> | void
  onUploaded?: (asset: Asset) => void
}

export function SceneMediaPickerDialog({
  open,
  onOpenChange,
  projectId,
  sceneId,
  assets,
  onSelect,
  onUploaded,
}: SceneMediaPickerDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const actionLockRef = useRef(false)
  const [selectingId, setSelectingId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [pickerError, setPickerError] = useState<string | null>(null)

  const media = assets
    .filter((asset) => asset.type === "image" || asset.type === "video")
    .sort(
      (first, second) =>
        second.createdAt.getTime() - first.createdAt.getTime() ||
        first.name.localeCompare(second.name)
    )

  const hasAudioAssets = assets.some((asset) => asset.type === "audio")
  const busy = uploading || selectingId !== null
  const mediaLibraryHref = `/dashboard/projects/${projectId}/media?sceneId=${encodeURIComponent(sceneId)}`

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen) {
      setPickerError(null)
      setSelectingId(null)
    }

    onOpenChange(nextOpen)
  }

  async function handlePickAsset(asset: Asset) {
    if (actionLockRef.current || uploading) {
      return
    }

    actionLockRef.current = true
    setSelectingId(asset.id)
    setPickerError(null)

    try {
      await onSelect(asset)
    } catch (error) {
      setPickerError(
        getErrorMessage(
          error,
          "This media file could not be added to the scene. Please try again."
        )
      )
    } finally {
      actionLockRef.current = false
      setSelectingId(null)
    }
  }

  async function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ""

    if (!file || actionLockRef.current || uploading) {
      return
    }

    actionLockRef.current = true
    setUploading(true)
    setPickerError(null)

    try {
      const validated = await validateMediaFile(file)

      if (validated.type === "audio") {
        throw new Error(
          "Audio files cannot be added to the scene canvas yet. Upload an image or video instead."
        )
      }

      const uploadedAsset = await uploadMediaFile({ projectId, file })
      onUploaded?.(uploadedAsset)
      await onSelect(uploadedAsset)
    } catch (error) {
      setPickerError(
        getErrorMessage(
          error,
          "Unable to upload this media file. Please try another file."
        )
      )
    } finally {
      actionLockRef.current = false
      setUploading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>Add media to scene</DialogTitle>
          <DialogDescription>
            Choose an image or video from this project or upload a new one.
            Files stay in your local browser storage.
          </DialogDescription>
        </DialogHeader>

        <input
          ref={fileInputRef}
          type="file"
          accept={imageVideoAcceptAttribute}
          onChange={(event) => void handleFileSelected(event)}
          disabled={busy}
          aria-label="Upload image or video for scene"
          className="sr-only"
        />

        {pickerError ? (
          <div
            role="alert"
            className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            <span>{pickerError}</span>
          </div>
        ) : null}

        <div className="mt-4 space-y-3">
          {media.length === 0 ? (
            <div className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-lg border border-dashed border-border bg-muted/20 p-6 text-center">
              <span className="flex size-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
                <ImageIcon className="size-6" />
              </span>
              <div className="space-y-1">
                <p className="text-sm font-semibold text-foreground">
                  No images or videos in this project
                </p>
                <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">
                  Upload an image or video now to place it on the canvas, or
                  pick from the project media library.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                <Button
                  type="button"
                  size="lg"
                  disabled={busy}
                  onClick={() => fileInputRef.current?.click()}
                  className="h-9 gap-1.5 px-3"
                >
                  {uploading ? (
                    <LoaderCircle className="size-4 animate-spin" />
                  ) : (
                    <Upload className="size-4" />
                  )}
                  {uploading ? "Uploading..." : "Upload media"}
                </Button>
                <Link
                  href={mediaLibraryHref}
                  onClick={() => handleOpenChange(false)}
                  className={cn(
                    buttonVariants({ variant: "outline", size: "lg" }),
                    "h-9 gap-1.5 px-3"
                  )}
                >
                  <Images className="size-4" />
                  Open media library
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  Click an image or video to add it to the canvas.
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy}
                    onClick={() => fileInputRef.current?.click()}
                    className="gap-1.5"
                  >
                    {uploading ? (
                      <LoaderCircle className="size-3.5 animate-spin" />
                    ) : (
                      <Upload className="size-3.5" />
                    )}
                    {uploading ? "Uploading..." : "Upload media"}
                  </Button>
                  <Link
                    href={mediaLibraryHref}
                    onClick={() => handleOpenChange(false)}
                    className={cn(
                      buttonVariants({ variant: "ghost", size: "sm" }),
                      "gap-1.5"
                    )}
                  >
                    <Images className="size-3.5" />
                    Media library
                  </Link>
                </div>
              </div>

              <div className="grid max-h-[54vh] grid-cols-2 gap-3 overflow-y-auto pr-1 sm:grid-cols-3">
                {media.map((asset) => {
                  const isSelecting = selectingId === asset.id

                  return (
                    <button
                      key={asset.id}
                      type="button"
                      disabled={busy}
                      onClick={() => void handlePickAsset(asset)}
                      className="group relative overflow-hidden rounded-lg border border-border bg-white text-left transition-colors hover:border-indigo-300 hover:shadow-sm focus-visible:border-indigo-400 focus-visible:ring-3 focus-visible:ring-indigo-500/20 focus-visible:outline-none disabled:cursor-wait disabled:opacity-70"
                    >
                      <span className="relative block aspect-video overflow-hidden bg-muted">
                        <PickerThumbnail asset={asset} />
                        {isSelecting ? (
                          <span className="absolute inset-0 flex items-center justify-center bg-white/75">
                            <LoaderCircle className="size-5 animate-spin text-indigo-600" />
                          </span>
                        ) : null}
                      </span>
                      <span className="block p-2.5">
                        <span className="block truncate text-xs font-medium text-foreground">
                          {asset.name}
                        </span>
                        <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                          {asset.type === "video"
                            ? `${formatMediaDuration(asset.duration)} · ${formatFileSize(asset.size)}`
                            : `${formatDimensions(asset.width, asset.height)} · ${formatFileSize(asset.size)}`}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </>
          )}

          {hasAudioAssets ? (
            <div className="flex items-start gap-2 rounded-lg border border-border bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0 text-indigo-600" />
              <span>
                Audio files are not shown here. Audio elements are planned for a
                later stage.
              </span>
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  )
}
