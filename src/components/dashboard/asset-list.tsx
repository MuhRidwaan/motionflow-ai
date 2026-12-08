"use client"

import { useMemo, useState } from "react"
import {
  ArrowDownWideNarrow,
  ChevronDown,
  Clapperboard,
  Eye,
  Film,
  Image as ImageIcon,
  Images,
  LayoutGrid,
  List as ListIcon,
  LoaderCircle,
  Music2,
  RefreshCw,
  Search,
  SearchX,
  Trash2,
  TriangleAlert,
  X,
  type LucideIcon,
} from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import type { ProjectAssetsStatus } from "@/hooks/use-project-assets"
import { useAssetPreviewUrl } from "@/hooks/use-asset-preview-url"
import type { Asset, AssetType } from "@/lib/database/types"
import { assetTypeLabels } from "@/lib/media/media-config"
import {
  formatDimensions,
  formatFileSize,
  formatMediaDuration,
} from "@/lib/media/media-format"
import { formatProjectDate } from "@/lib/project-meta"

type MediaFilter = "all" | AssetType

type MediaSort =
  | "newest"
  | "oldest"
  | "name-asc"
  | "name-desc"
  | "size-desc"
  | "size-asc"

type MediaView = "grid" | "list"

const filterOptions: Array<{
  value: MediaFilter
  label: string
  icon: LucideIcon
}> = [
  { value: "all", label: "All media", icon: LayoutGrid },
  { value: "video", label: "Videos", icon: Film },
  { value: "image", label: "Images", icon: ImageIcon },
  { value: "audio", label: "Audio", icon: Music2 },
]

const sortOptions: Array<{ value: MediaSort; label: string }> = [
  { value: "newest", label: "Newest first" },
  { value: "oldest", label: "Oldest first" },
  { value: "name-asc", label: "Name A–Z" },
  { value: "name-desc", label: "Name Z–A" },
  { value: "size-desc", label: "Largest first" },
  { value: "size-asc", label: "Smallest first" },
]

const previewTones: Record<AssetType, string> = {
  video: "from-slate-900 via-slate-800 to-slate-700",
  image: "from-indigo-50 via-sky-50 to-white",
  audio: "from-violet-500 via-indigo-500 to-indigo-600",
}

const iconTones: Record<AssetType, string> = {
  video: "text-white/75",
  image: "text-indigo-300",
  audio: "text-white/90",
}

const listGrid =
  "md:grid md:grid-cols-[32px_minmax(0,1fr)_92px_104px_82px_112px_76px] md:items-center md:gap-4"

function compareAssets(first: Asset, second: Asset, sort: MediaSort): number {
  switch (sort) {
    case "oldest":
      return (
        first.createdAt.getTime() - second.createdAt.getTime() ||
        first.name.localeCompare(second.name)
      )
    case "name-asc":
      return (
        first.name.localeCompare(second.name) ||
        first.createdAt.getTime() - second.createdAt.getTime()
      )
    case "name-desc":
      return (
        second.name.localeCompare(first.name) ||
        first.createdAt.getTime() - second.createdAt.getTime()
      )
    case "size-desc":
      return (
        second.size - first.size || first.name.localeCompare(second.name)
      )
    case "size-asc":
      return (
        first.size - second.size || first.name.localeCompare(second.name)
      )
    case "newest":
    default:
      return (
        second.createdAt.getTime() - first.createdAt.getTime() ||
        first.name.localeCompare(second.name)
      )
  }
}

function formatExtension(asset: Asset): string {
  return asset.extension.toUpperCase()
}

function AssetThumbnail({
  asset,
  className,
}: {
  asset: Asset
  className?: string
}) {
  const { status, url } = useAssetPreviewUrl(asset)
  const Icon = asset.type === "video" ? Film : Music2

  if (asset.type !== "image") {
    return (
      <span
        className={cn(
          "flex size-full items-center justify-center bg-gradient-to-br",
          previewTones[asset.type],
          className
        )}
      >
        <Icon className={cn("size-5", iconTones[asset.type])} />
      </span>
    )
  }

  if (status === "ready" && url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={asset.name}
        className={cn("size-full object-cover", className)}
        loading="lazy"
      />
    )
  }

  if (status === "loading") {
    return <span className="size-full animate-pulse bg-muted/60" />
  }

  return <ImageIcon className="size-8 text-indigo-300" />
}

function AssetCheckbox({
  asset,
  selected,
  onToggle,
  variant,
}: {
  asset: Asset
  selected: boolean
  onToggle: (id: string) => void
  variant: "overlay" | "inline"
}) {
  return (
    <label
      className={cn(
        "flex shrink-0 items-center justify-center",
        variant === "overlay" &&
          "absolute top-2 right-2 size-6 rounded-md border border-border bg-white/95 shadow-sm"
      )}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={() => onToggle(asset.id)}
        aria-label={`Select ${asset.originalName}`}
        className={cn(
          "cursor-pointer accent-indigo-600",
          variant === "overlay" ? "size-3.5" : "size-4"
        )}
      />
    </label>
  )
}

function AssetActions({
  asset,
  onPreview,
  onDelete,
}: {
  asset: Asset
  onPreview: (asset: Asset) => void
  onDelete: (asset: Asset) => void
}) {
  return (
    <div className="flex shrink-0 items-center gap-1">
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Preview ${asset.originalName}`}
        onClick={() => onPreview(asset)}
        className="text-muted-foreground"
      >
        <Eye className="size-4" />
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="icon-sm"
        aria-label={`Delete ${asset.originalName}`}
        onClick={() => onDelete(asset)}
        className="text-muted-foreground hover:text-rose-600"
      >
        <Trash2 className="size-4" />
      </Button>
    </div>
  )
}

function AssetCard({
  asset,
  selected,
  onToggleSelect,
  onPreview,
  onDelete,
}: {
  asset: Asset
  selected: boolean
  onToggleSelect: (id: string) => void
  onPreview: (asset: Asset) => void
  onDelete: (asset: Asset) => void
}) {
  const dimensions = formatDimensions(asset.width, asset.height)
  const duration = formatMediaDuration(asset.duration)

  return (
    <Card
      data-asset-id={asset.id}
      data-selected={selected || undefined}
      className={cn(
        "group overflow-hidden transition-shadow",
        selected && "ring-2 ring-indigo-500 ring-offset-1"
      )}
    >
      <div
        className={cn(
          "relative flex aspect-video items-center justify-center overflow-hidden bg-gradient-to-br",
          previewTones[asset.type]
        )}
      >
        <AssetThumbnail asset={asset} />

        <Badge
          variant="outline"
          className="absolute top-2 left-2 border-white/40 bg-white/90 text-foreground shadow-sm backdrop-blur"
        >
          {assetTypeLabels[asset.type]}
        </Badge>

        <AssetCheckbox
          asset={asset}
          selected={selected}
          onToggle={onToggleSelect}
          variant="overlay"
        />

        {asset.type === "video" && asset.duration !== null ? (
          <span className="absolute right-2 bottom-2 rounded bg-black/65 px-1.5 py-0.5 font-mono text-[10px] text-white">
            {duration}
          </span>
        ) : null}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p
              className="truncate text-sm font-medium text-foreground"
              title={asset.originalName}
            >
              {asset.name}
            </p>
            {asset.originalName !== asset.name ? (
              <p className="mt-0.5 truncate text-xs text-muted-foreground">
                {asset.originalName}
              </p>
            ) : null}
          </div>

          <AssetActions
            asset={asset}
            onPreview={onPreview}
            onDelete={onDelete}
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="outline">{formatExtension(asset)}</Badge>
          <Badge variant="outline">{formatFileSize(asset.size)}</Badge>
          {dimensions !== "—" ? (
            <Badge variant="outline">{dimensions}</Badge>
          ) : null}
          {duration !== "—" ? <Badge variant="outline">{duration}</Badge> : null}
        </div>

        <p className="mt-auto text-[11px] text-muted-foreground">
          Added {formatProjectDate(asset.createdAt)}
        </p>
      </div>
    </Card>
  )
}

function AssetRow({
  asset,
  selected,
  onToggleSelect,
  onPreview,
  onDelete,
}: {
  asset: Asset
  selected: boolean
  onToggleSelect: (id: string) => void
  onPreview: (asset: Asset) => void
  onDelete: (asset: Asset) => void
}) {
  const dimensions = formatDimensions(asset.width, asset.height)
  const duration = formatMediaDuration(asset.duration)

  return (
    <div
      data-asset-id={asset.id}
      data-selected={selected || undefined}
      className={cn(
        "group flex items-start gap-3 px-4 py-3 transition-colors sm:px-5",
        listGrid,
        selected ? "bg-indigo-50/60" : "hover:bg-muted/30"
      )}
    >
      <AssetCheckbox
        asset={asset}
        selected={selected}
        onToggle={onToggleSelect}
        variant="inline"
      />

      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="relative flex size-11 shrink-0 items-center justify-center overflow-hidden rounded-lg">
          <AssetThumbnail asset={asset} />
        </span>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5">
            <p
              className="truncate text-sm font-medium text-foreground"
              title={asset.originalName}
            >
              {asset.name}
            </p>
            <Badge variant="outline">{assetTypeLabels[asset.type]}</Badge>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
            {asset.originalName} · {formatExtension(asset)}
          </p>
          <p className="mt-0.5 text-[11px] text-muted-foreground md:hidden">
            {formatFileSize(asset.size)} · {dimensions} · {duration} ·{" "}
            {formatProjectDate(asset.createdAt)}
          </p>
        </div>
      </div>

      <span className="hidden text-xs text-muted-foreground md:block">
        {formatFileSize(asset.size)}
      </span>
      <span className="hidden text-xs text-muted-foreground md:block">
        {dimensions}
      </span>
      <span className="hidden text-xs text-muted-foreground md:block">
        {duration}
      </span>
      <span className="hidden text-xs text-muted-foreground md:block">
        {formatProjectDate(asset.createdAt)}
      </span>

      <AssetActions asset={asset} onPreview={onPreview} onDelete={onDelete} />
    </div>
  )
}

function AssetListHeader() {
  return (
    <div
      className={cn(
        "hidden gap-4 border-b border-border/70 bg-muted/30 px-5 py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase",
        listGrid
      )}
    >
      <span aria-hidden="true" />
      <span>Media</span>
      <span>Size</span>
      <span>Resolution</span>
      <span>Duration</span>
      <span>Added</span>
      <span aria-hidden="true" />
    </div>
  )
}

function AssetGridSkeleton() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {Array.from({ length: 3 }).map((_, index) => (
        <Card key={index} className="overflow-hidden">
          <div className="aspect-video animate-pulse bg-muted" />
          <div className="space-y-3 p-4">
            <div className="h-3.5 w-32 max-w-full animate-pulse rounded bg-muted" />
            <div className="h-3 w-44 max-w-full animate-pulse rounded bg-muted" />
          </div>
        </Card>
      ))}
    </div>
  )
}

function AssetListError({
  error,
  onRetry,
}: {
  error: string | null
  onRetry: () => void
}) {
  return (
    <Card className="flex min-h-[240px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
      <div className="flex size-14 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
        <TriangleAlert className="size-7" />
      </div>
      <div className="max-w-md space-y-1.5">
        <h2 className="text-base font-semibold text-foreground">
          Could not load the media files
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {error ?? "Something went wrong while reading local media."}
        </p>
      </div>
      <Button
        variant="outline"
        size="lg"
        onClick={onRetry}
        className="h-9 gap-1.5 px-3"
      >
        <RefreshCw className="size-4" />
        Try again
      </Button>
    </Card>
  )
}

interface AssetListProps {
  status: ProjectAssetsStatus
  assets: Asset[]
  error: string | null
  onRetry: () => void
  onPreview: (asset: Asset) => void
  onDelete: (asset: Asset) => void
  onDeleteSelected: (assets: Asset[]) => void
  sceneName?: string
  addingToScene?: boolean
  onAddToScene?: (assets: Asset[]) => Promise<void> | void
}

export function AssetList({
  status,
  assets,
  error,
  onRetry,
  onPreview,
  onDelete,
  onDeleteSelected,
  sceneName,
  addingToScene = false,
  onAddToScene,
}: AssetListProps) {
  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<MediaFilter>("all")
  const [sort, setSort] = useState<MediaSort>("newest")
  const [view, setView] = useState<MediaView>("grid")
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())

  const counts = useMemo(
    () => ({
      all: assets.length,
      video: assets.filter((asset) => asset.type === "video").length,
      image: assets.filter((asset) => asset.type === "image").length,
      audio: assets.filter((asset) => asset.type === "audio").length,
    }),
    [assets]
  )

  const normalizedQuery = query.trim().toLowerCase()

  const visibleAssets = useMemo(() => {
    const matching = assets.filter((asset) => {
      if (filter !== "all" && asset.type !== filter) {
        return false
      }

      if (!normalizedQuery) {
        return true
      }

      return (
        asset.name.toLowerCase().includes(normalizedQuery) ||
        asset.originalName.toLowerCase().includes(normalizedQuery)
      )
    })

    return matching.sort((first, second) =>
      compareAssets(first, second, sort)
    )
  }, [assets, filter, normalizedQuery, sort])

  const selectedAssets = useMemo(
    () => assets.filter((asset) => selectedIds.has(asset.id)),
    [assets, selectedIds]
  )

  const selectedMedia = useMemo(
    () =>
      selectedAssets.filter(
        (asset) => asset.type === "image" || asset.type === "video"
      ),
    [selectedAssets]
  )

  const allVisibleSelected =
    visibleAssets.length > 0 &&
    visibleAssets.every((asset) => selectedIds.has(asset.id))

  const filterLabel =
    filter === "all" ? "media" : assetTypeLabels[filter].toLowerCase()
  const hasActiveFilters = normalizedQuery.length > 0 || filter !== "all"

  function toggleSelect(id: string) {
    setSelectedIds((previous) => {
      const next = new Set(previous)

      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }

      return next
    })
  }

  function toggleSelectAllVisible() {
    if (allVisibleSelected) {
      setSelectedIds(new Set())
      return
    }

    setSelectedIds((previous) => {
      const next = new Set(previous)

      for (const asset of visibleAssets) {
        next.add(asset.id)
      }

      return next
    })
  }

  function clearFilters() {
    setQuery("")
    setFilter("all")
  }

  if (status === "loading") {
    return (
      <div className="space-y-3">
        <div className="space-y-1.5">
          <div className="h-5 w-36 animate-pulse rounded bg-muted" />
          <div className="h-3 w-52 animate-pulse rounded bg-muted" />
        </div>
        <div className="h-[92px] animate-pulse rounded-xl border border-border bg-muted/40" />
        <AssetGridSkeleton />
      </div>
    )
  }

  if (status === "error") {
    return <AssetListError error={error} onRetry={onRetry} />
  }

  if (status === "not-found") {
    return null
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold text-foreground">
            Media library
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {assets.length === 0
              ? "Uploaded files will appear here."
              : `Showing ${visibleAssets.length} of ${assets.length} ${
                  assets.length === 1 ? "file" : "files"
                }`}
          </p>
        </div>

        {visibleAssets.length > 0 ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={toggleSelectAllVisible}
          >
            {allVisibleSelected
              ? "Clear selection"
              : `Select all ${visibleAssets.length}`}
          </Button>
        ) : null}
      </div>

      <Card className="p-3">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search media by file name..."
              aria-label="Search media by file name"
              className="pr-9 pl-9"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
              >
                <X className="size-3.5" />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <ArrowDownWideNarrow className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <select
                value={sort}
                onChange={(event) => setSort(event.target.value as MediaSort)}
                aria-label="Sort media"
                className="h-9 appearance-none rounded-lg border border-input bg-transparent pr-8 pl-8 text-xs font-medium shadow-xs outline-none transition-[color,box-shadow] focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
              >
                {sortOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute top-1/2 right-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>

            <div
              role="group"
              aria-label="Media view"
              className="inline-flex items-center gap-0.5 rounded-lg border border-border bg-muted/40 p-0.5"
            >
              <button
                type="button"
                onClick={() => setView("grid")}
                aria-pressed={view === "grid"}
                aria-label="Grid view"
                className={cn(
                  "flex size-8 items-center justify-center rounded-md transition-colors",
                  view === "grid"
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <LayoutGrid className="size-4" />
              </button>
              <button
                type="button"
                onClick={() => setView("list")}
                aria-pressed={view === "list"}
                aria-label="List view"
                className={cn(
                  "flex size-8 items-center justify-center rounded-md transition-colors",
                  view === "list"
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <ListIcon className="size-4" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-1 rounded-lg border border-border bg-muted/40 p-1">
          {filterOptions.map((option) => {
            const Icon = option.icon
            const active = filter === option.value

            return (
              <button
                key={option.value}
                type="button"
                onClick={() => setFilter(option.value)}
                aria-pressed={active}
                className={cn(
                  "inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition-colors",
                  active
                    ? "bg-white text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <Icon className="size-3.5" />
                {option.label}
                <span
                  className={cn(
                    "rounded-full px-1.5 text-[10px] leading-4",
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "bg-background/70 text-muted-foreground"
                  )}
                >
                  {counts[option.value]}
                </span>
              </button>
            )
          })}
        </div>
      </Card>

      {selectedAssets.length > 0 ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2"
        >
          <div className="min-w-0">
            <p className="text-xs font-medium text-indigo-900">
              {selectedAssets.length} selected
            </p>
            {onAddToScene && selectedMedia.length < selectedAssets.length ? (
              <p className="mt-0.5 text-[11px] text-indigo-800/80">
                Only images and videos can be added to{" "}
                {sceneName ? `"${sceneName}"` : "the scene"} (audio elements are
                not supported on the canvas yet).
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={addingToScene}
              onClick={() => setSelectedIds(new Set())}
            >
              Clear selection
            </Button>
            {onAddToScene ? (
              <Button
                type="button"
                size="sm"
                disabled={addingToScene || selectedMedia.length === 0}
                onClick={() => void onAddToScene(selectedMedia)}
              >
                {addingToScene ? (
                  <LoaderCircle className="size-4 animate-spin" />
                ) : (
                  <Clapperboard className="size-4" />
                )}
                {addingToScene
                  ? "Adding..."
                  : selectedMedia.length > 0
                    ? `Add ${selectedMedia.length} ${
                        selectedMedia.length === 1 ? "file" : "files"
                      } to scene`
                    : "Add to scene"}
              </Button>
            ) : null}
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={addingToScene}
              onClick={() => onDeleteSelected(selectedAssets)}
            >
              <Trash2 className="size-4" />
              Delete selected
            </Button>
          </div>
        </div>
      ) : null}

      {assets.length === 0 ? (
        <Card className="flex min-h-[240px] flex-col items-center justify-center gap-4 border-dashed bg-white p-8 text-center">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Images className="size-7" />
          </div>
          <div className="max-w-sm space-y-1.5">
            <h2 className="text-base font-semibold text-foreground">
              No media yet
            </h2>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Use the upload area above to add videos, images, or audio. Every
              file is stored locally in this browser.
            </p>
          </div>
        </Card>
      ) : visibleAssets.length === 0 ? (
        <Card className="flex min-h-[220px] flex-col items-center justify-center gap-3 border-dashed bg-white p-8 text-center">
          <div className="flex size-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <SearchX className="size-6" />
          </div>
          <div className="max-w-sm space-y-1">
            <h2 className="text-sm font-semibold text-foreground">
              {normalizedQuery
                ? "No media matches your search"
                : `No ${filterLabel} in this project`}
            </h2>
            <p className="text-xs leading-relaxed text-muted-foreground">
              {normalizedQuery
                ? `Nothing matches "${query.trim()}". Try a different file name or clear the filters.`
                : `This project does not have any ${filterLabel} files yet.`}
            </p>
          </div>
          {hasActiveFilters ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={clearFilters}
            >
              Clear filters
            </Button>
          ) : null}
        </Card>
      ) : view === "grid" ? (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {visibleAssets.map((asset) => (
            <AssetCard
              key={asset.id}
              asset={asset}
              selected={selectedIds.has(asset.id)}
              onToggleSelect={toggleSelect}
              onPreview={onPreview}
              onDelete={onDelete}
            />
          ))}
        </div>
      ) : (
        <Card className="overflow-hidden">
          <AssetListHeader />
          <div className="divide-y divide-border/70">
            {visibleAssets.map((asset) => (
              <AssetRow
                key={asset.id}
                asset={asset}
                selected={selectedIds.has(asset.id)}
                onToggleSelect={toggleSelect}
                onPreview={onPreview}
                onDelete={onDelete}
              />
            ))}
          </div>
        </Card>
      )}
    </div>
  )
}
