"use client"

import {
  LoaderCircle,
  Music2,
  TriangleAlert,
} from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useAssetPreviewUrl } from "@/hooks/use-asset-preview-url"
import type { Asset } from "@/lib/database/types"
import { assetTypeLabels } from "@/lib/media/media-config"
import {
  formatDimensions,
  formatFileSize,
  formatMediaDuration,
} from "@/lib/media/media-format"
import { formatProjectDate } from "@/lib/project-meta"

function MetaItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
        {label}
      </dt>
      <dd className="mt-0.5 truncate text-xs font-medium text-foreground">
        {value}
      </dd>
    </div>
  )
}

function PreviewContent({ asset }: { asset: Asset }) {
  const { status, url, error } = useAssetPreviewUrl(asset)

  return (
    <>
      <DialogHeader>
        <DialogTitle className="pr-8">{asset.name}</DialogTitle>
        <DialogDescription>
          {asset.originalName} · {assetTypeLabels[asset.type]}
        </DialogDescription>
      </DialogHeader>

      <div className="mt-4 space-y-4">
        {status === "loading" ? (
          <div className="flex min-h-52 flex-col items-center justify-center gap-3 rounded-lg border border-border bg-muted/30 text-sm text-muted-foreground">
            <LoaderCircle className="size-5 animate-spin" />
            Loading preview from local storage...
          </div>
        ) : null}

        {status === "error" ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-3 text-xs text-rose-700"
          >
            <TriangleAlert className="mt-0.5 size-4 shrink-0" />
            <span>
              {error ?? "This stored file could not be opened for preview."}
            </span>
          </div>
        ) : null}

        {status === "ready" && url ? (
          <div className="overflow-hidden rounded-lg border border-border bg-slate-950">
            {asset.type === "image" ? (
              <div className="flex max-h-[58vh] items-center justify-center bg-slate-950 p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={asset.name}
                  className="max-h-[56vh] w-auto max-w-full object-contain"
                />
              </div>
            ) : null}

            {asset.type === "video" ? (
              <video
                src={url}
                controls
                playsInline
                preload="metadata"
                className="max-h-[58vh] w-full bg-black"
              >
                Your browser does not support video playback.
              </video>
            ) : null}

            {asset.type === "audio" ? (
              <div className="flex flex-col items-center gap-4 bg-gradient-to-br from-violet-500 via-indigo-500 to-indigo-600 px-6 py-8">
                <span className="flex size-14 items-center justify-center rounded-full bg-white/15 text-white">
                  <Music2 className="size-7" />
                </span>
                <audio src={url} controls className="w-full max-w-xl">
                  Your browser does not support audio playback.
                </audio>
              </div>
            ) : null}
          </div>
        ) : null}

        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border bg-muted/20 p-3 sm:grid-cols-3">
          <MetaItem label="Type" value={assetTypeLabels[asset.type]} />
          <MetaItem label="Format" value={asset.extension.toUpperCase()} />
          <MetaItem label="Size" value={formatFileSize(asset.size)} />
          <MetaItem
            label="Dimensions"
            value={formatDimensions(asset.width, asset.height)}
          />
          <MetaItem
            label="Duration"
            value={formatMediaDuration(asset.duration)}
          />
          <MetaItem label="Added" value={formatProjectDate(asset.createdAt)} />
        </dl>
      </div>
    </>
  )
}

interface AssetPreviewDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  asset: Asset | null
}

export function AssetPreviewDialog({
  open,
  onOpenChange,
  asset,
}: AssetPreviewDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        {open && asset ? (
          <PreviewContent key={asset.id} asset={asset} />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}
