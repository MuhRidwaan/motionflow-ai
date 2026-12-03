"use client"

import {
  Clock3,
  File,
  FileVideo,
  Image as ImageIcon,
  Music2,
  RotateCcw,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  isMediaUploadActive,
  type MediaUploadItem,
  type MediaUploadItemStatus,
} from "@/hooks/use-media-upload"
import type { AssetType } from "@/lib/database/types"
import { assetTypeLabels } from "@/lib/media/media-config"
import { formatFileSize } from "@/lib/media/media-format"

const typeIcons: Record<AssetType, LucideIcon> = {
  video: FileVideo,
  image: ImageIcon,
  audio: Music2,
}

const statusLabels: Record<MediaUploadItemStatus, string> = {
  queued: "Queued",
  validating: "Validating",
  processing: "Reading metadata",
  uploading: "Uploading",
  saving: "Saving",
  success: "Uploaded",
  error: "Failed",
  canceled: "Canceled",
}

const statusStyles: Record<MediaUploadItemStatus, string> = {
  queued: "border-slate-200 bg-slate-100 text-slate-600",
  validating: "border-indigo-200 bg-indigo-50 text-indigo-700",
  processing: "border-indigo-200 bg-indigo-50 text-indigo-700",
  uploading: "border-indigo-200 bg-indigo-50 text-indigo-700",
  saving: "border-indigo-200 bg-indigo-50 text-indigo-700",
  success: "border-emerald-200 bg-emerald-50 text-emerald-700",
  error: "border-rose-200 bg-rose-50 text-rose-700",
  canceled: "border-slate-200 bg-slate-100 text-slate-600",
}

const progressStyles: Record<MediaUploadItemStatus, string> = {
  queued: "bg-slate-300",
  validating: "bg-indigo-600",
  processing: "bg-indigo-600",
  uploading: "bg-indigo-600",
  saving: "bg-indigo-600",
  success: "bg-emerald-500",
  error: "bg-rose-500",
  canceled: "bg-slate-400",
}

interface UploadQueueProps {
  items: MediaUploadItem[]
  onCancel: (id: string) => void
  onCancelAll: () => void
  onRetry: (id: string) => void
  onRemove: (id: string) => void
  onClearFinished: () => void
}

function UploadItemRow({
  item,
  onCancel,
  onRetry,
  onRemove,
}: {
  item: MediaUploadItem
  onCancel: (id: string) => void
  onRetry: (id: string) => void
  onRemove: (id: string) => void
}) {
  const active = isMediaUploadActive(item.status)
  const canRetry = item.status === "error" || item.status === "canceled"
  const Icon = item.assetType ? typeIcons[item.assetType] : File
  const typeLabel = item.assetType
    ? assetTypeLabels[item.assetType]
    : item.mimeType || "File"

  return (
    <li
      data-upload-status={item.status}
      className="flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-start sm:px-5"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            item.status === "error"
              ? "bg-rose-50 text-rose-600"
              : item.status === "success"
                ? "bg-emerald-50 text-emerald-600"
                : "bg-indigo-50 text-indigo-600"
          )}
        >
          <Icon className="size-4.5" />
        </span>

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p
              className="truncate text-sm font-medium text-foreground"
              title={item.name}
            >
              {item.name}
            </p>
            <span
              role="status"
              className={cn(
                "inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-medium",
                statusStyles[item.status]
              )}
            >
              {item.status === "queued" ? (
                <Clock3 className="mr-1 size-2.5" />
              ) : null}
              {statusLabels[item.status]}
            </span>
          </div>

          <p className="mt-1 text-[11px] text-muted-foreground">
            {typeLabel} · {formatFileSize(item.size)}
          </p>

          <div className="mt-2 flex items-center gap-2">
            <div
              role="progressbar"
              aria-label={`Upload progress for ${item.name}`}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={item.progress}
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted"
            >
              <div
                className={cn(
                  "h-full rounded-full transition-[width] duration-200",
                  progressStyles[item.status]
                )}
                style={{ width: `${item.progress}%` }}
              />
            </div>
            <span className="w-9 shrink-0 text-right font-mono text-[10px] text-muted-foreground">
              {item.progress}%
            </span>
          </div>

          {item.error ? (
            <div
              role="alert"
              className="mt-2 flex items-start gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-2 text-xs text-rose-700"
            >
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              <span>{item.error}</span>
            </div>
          ) : null}
        </div>
      </div>

      <div className="flex shrink-0 items-center gap-1 sm:pt-0.5">
        {active ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Cancel upload of ${item.name}`}
            onClick={() => onCancel(item.id)}
            className="text-muted-foreground hover:text-rose-600"
          >
            <X className="size-4" />
          </Button>
        ) : null}

        {canRetry ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Retry upload of ${item.name}`}
            onClick={() => onRetry(item.id)}
            className="text-muted-foreground"
          >
            <RotateCcw className="size-4" />
          </Button>
        ) : null}

        {!active ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Remove ${item.name} from the upload queue`}
            onClick={() => onRemove(item.id)}
            className="text-muted-foreground"
          >
            <Trash2 className="size-4" />
          </Button>
        ) : null}
      </div>
    </li>
  )
}

export function UploadQueue({
  items,
  onCancel,
  onCancelAll,
  onRetry,
  onRemove,
  onClearFinished,
}: UploadQueueProps) {
  if (items.length === 0) {
    return null
  }

  const activeCount = items.filter((item) =>
    isMediaUploadActive(item.status)
  ).length
  const finishedCount = items.length - activeCount

  return (
    <Card
      data-testid="media-upload-queue"
      className="overflow-hidden"
      aria-label="Upload queue"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 bg-muted/20 px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-foreground">Upload queue</p>
          <Badge variant="muted">
            {activeCount > 0
              ? `${activeCount} active`
              : `${finishedCount} finished`}
          </Badge>
        </div>

        <div className="flex items-center gap-1">
          {activeCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onCancelAll}
            >
              Cancel all
            </Button>
          ) : null}
          {finishedCount > 0 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onClearFinished}
            >
              Clear finished
            </Button>
          ) : null}
        </div>
      </div>

      <ul className="divide-y divide-border/70">
        {items.map((item) => (
          <UploadItemRow
            key={item.id}
            item={item}
            onCancel={onCancel}
            onRetry={onRetry}
            onRemove={onRemove}
          />
        ))}
      </ul>
    </Card>
  )
}
