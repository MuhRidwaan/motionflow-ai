"use client"

import {
  HardDrive,
  LoaderCircle,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  useStoragePersistence,
  type StoragePersistenceStatus,
} from "@/hooks/use-storage-persistence"
import { formatFileSize } from "@/lib/media/media-format"

type BadgeVariant = "success" | "warning" | "muted" | "outline"

const statusMeta: Record<
  StoragePersistenceStatus,
  { label: string; variant: BadgeVariant }
> = {
  checking: { label: "Checking", variant: "outline" },
  persistent: { label: "Persistent", variant: "success" },
  "best-effort": { label: "Best effort", variant: "warning" },
  unknown: { label: "Unknown", variant: "outline" },
  unsupported: { label: "Unsupported", variant: "muted" },
  error: { label: "Unavailable", variant: "warning" },
}

const statusDescriptions: Record<
  Exclude<StoragePersistenceStatus, "error">,
  string
> = {
  checking: "Checking whether this browser granted persistent storage.",
  persistent:
    "The browser marked this origin as persistent. Files should survive normal storage pressure, but keep backups of important projects.",
  "best-effort":
    "Files are stored locally, but the browser may evict them when disk space runs low.",
  unknown:
    "The browser did not report whether storage is persistent. Files may still be evicted under storage pressure.",
  unsupported:
    "This browser does not provide persistent storage APIs. Local files remain available only while browser storage is kept.",
}

interface StorageStatusCardProps {
  refreshKey?: string
}

export function StorageStatusCard({
  refreshKey = "",
}: StorageStatusCardProps) {
  const {
    status,
    usage,
    quota,
    canRequest,
    canEstimate,
    requesting,
    requestOutcome,
    error,
    refresh,
    requestPersistence,
  } = useStoragePersistence(refreshKey)
  const meta = statusMeta[status]
  const description =
    status === "error"
      ? (error ?? "Unable to read the browser's local storage status.")
      : statusDescriptions[status]
  const percent =
    usage !== null && quota !== null && quota > 0
      ? Math.min(100, Math.max(0, (usage / quota) * 100))
      : null

  return (
    <Card className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            {status === "persistent" ? (
              <ShieldCheck className="size-4" />
            ) : (
              <HardDrive className="size-4" />
            )}
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-semibold text-foreground">
                Local storage
              </p>
              <Badge variant={meta.variant}>{meta.label}</Badge>
            </div>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted-foreground">
              {description}
            </p>
            {requestOutcome === "denied" ? (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium text-amber-700">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                The browser declined the request, so files stay best-effort.
              </p>
            ) : null}
            {requestOutcome === "unknown" ? (
              <p className="mt-1.5 flex items-start gap-1.5 text-[11px] font-medium text-amber-700">
                <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                The browser did not report whether the request succeeded.
              </p>
            ) : null}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {canRequest && status !== "persistent" ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => void requestPersistence()}
              disabled={requesting}
            >
              {requesting ? (
                <LoaderCircle className="animate-spin" />
              ) : (
                <ShieldCheck />
              )}
              {requesting ? "Requesting..." : "Request persistent storage"}
            </Button>
          ) : null}
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={() => void refresh()}
            aria-label="Refresh local storage status"
            title="Refresh local storage status"
          >
            <RefreshCw />
          </Button>
        </div>
      </div>

      <div className="mt-3 border-t border-border/70 pt-3">
        {percent !== null && usage !== null && quota !== null ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
              <span>
                Using {formatFileSize(usage)} of {formatFileSize(quota)}
              </span>
              <span>{Math.round(percent)}%</span>
            </div>
            <div
              role="progressbar"
              aria-label="Browser storage usage"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(percent)}
              className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-muted"
            >
              <div
                className="h-full rounded-full bg-indigo-500 transition-[width]"
                style={{ width: `${percent}%` }}
              />
            </div>
          </>
        ) : (
          <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            {canEstimate ? (
              <>
                <TriangleAlert className="size-3.5 shrink-0" />
                Browser storage usage is currently unavailable.
              </>
            ) : (
              "This browser does not provide a storage usage estimate."
            )}
          </p>
        )}
      </div>
    </Card>
  )
}
