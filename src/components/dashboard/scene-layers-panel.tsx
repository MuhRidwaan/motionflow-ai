"use client"

import {
  ArrowDown,
  ArrowUp,
  Captions,
  ChevronsDown,
  ChevronsUp,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Layers,
  Lock,
  Music2,
  Smile,
  Unlock,
  Type,
  Video as VideoIcon,
} from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import type { Asset, SceneElement } from "@/lib/database/types"
import {
  getSceneElementLabel,
  isElementLocked,
  isElementVisible,
  type LayerOrderDirection,
} from "@/lib/scene-editor"

interface SceneLayersPanelProps {
  elements: SceneElement[]
  assetsById: Map<string, Asset>
  selectedId: string | null
  onSelect: (id: string) => void
  onToggleVisibility: (id: string) => void
  onToggleLock: (id: string) => void
  onMoveLayer: (id: string, direction: LayerOrderDirection) => void
  className?: string
}

const orderActions: Array<{
  direction: LayerOrderDirection
  label: string
  icon: typeof ChevronsUp
}> = [
  { direction: "front", label: "Bring to front", icon: ChevronsUp },
  { direction: "forward", label: "Move forward", icon: ArrowUp },
  { direction: "backward", label: "Move backward", icon: ArrowDown },
  { direction: "back", label: "Send to back", icon: ChevronsDown },
]

export function SceneLayersPanel({
  elements,
  assetsById,
  selectedId,
  onSelect,
  onToggleVisibility,
  onToggleLock,
  onMoveLayer,
  className,
}: SceneLayersPanelProps) {
  // The editor stores elements back-to-front, so the panel shows the front
  // layer at the top to match what the user sees on the canvas.
  const orderedElements = [...elements].reverse()
  const selectedIndex = elements.findIndex(
    (element) => element.id === selectedId
  )
  const hasSelection = selectedIndex !== -1
  const canMoveForward =
    hasSelection && selectedIndex < elements.length - 1
  const canMoveBackward = hasSelection && selectedIndex > 0

  function isOrderActionDisabled(direction: LayerOrderDirection): boolean {
    if (!hasSelection) {
      return true
    }

    if (direction === "front" || direction === "forward") {
      return !canMoveForward
    }

    return !canMoveBackward
  }

  return (
    <Card className={cn("flex min-h-0 flex-col overflow-hidden", className)}>
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/70 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Layers className="size-4 text-indigo-600" />
          <h2 className="text-sm font-semibold text-foreground">Layers</h2>
        </div>
        <span className="text-[11px] text-muted-foreground">
          {elements.length} {elements.length === 1 ? "layer" : "layers"}
        </span>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-1 border-b border-border/70 bg-muted/20 px-2 py-1.5">
        <span className="min-w-0 truncate px-1 text-[10px] text-muted-foreground">
          {hasSelection
            ? "Reorder selected layer"
            : "Select a layer to reorder"}
        </span>
        <div className="flex shrink-0 items-center gap-0.5">
          {orderActions.map((action) => {
            const Icon = action.icon
            return (
              <Button
                key={action.direction}
                type="button"
                variant="ghost"
                size="icon-xs"
                title={action.label}
                aria-label={action.label}
                disabled={isOrderActionDisabled(action.direction)}
                onClick={() => {
                  if (selectedId) {
                    onMoveLayer(selectedId, action.direction)
                  }
                }}
              >
                <Icon className="size-3.5" />
              </Button>
            )
          })}
        </div>
      </div>

      {elements.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-1.5 px-4 py-8 text-center">
          <span className="flex size-9 items-center justify-center rounded-xl bg-muted text-muted-foreground">
            <Layers className="size-4" />
          </span>
          <p className="text-xs font-medium text-foreground">No layers yet</p>
          <p className="text-[11px] leading-relaxed text-muted-foreground">
            Add text, a caption, an image, a video, or audio to start building
            this scene.
          </p>
        </div>
      ) : (
        <ul className="max-h-[280px] min-h-0 flex-1 space-y-1 overflow-y-auto p-2 xl:max-h-none">
          {orderedElements.map((element) => {
            const visible = isElementVisible(element)
            const locked = isElementLocked(element)
            const selected = element.id === selectedId
            const label = getSceneElementLabel(element, assetsById)

            return (
              <li key={element.id}>
                <div
                  data-layer-id={element.id}
                  className={cn(
                    "flex items-center gap-1 rounded-lg border px-1.5 py-1.5 transition-colors",
                    selected
                      ? "border-indigo-300 bg-indigo-50/70"
                      : "border-transparent hover:border-border hover:bg-muted/30"
                  )}
                >
                  <button
                    type="button"
                    onClick={() => onSelect(element.id)}
                    aria-pressed={selected}
                    className="flex min-w-0 flex-1 items-center gap-2 rounded-md px-1 py-1 text-left outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                  >
                    <span
                      className={cn(
                        "flex size-6 shrink-0 items-center justify-center rounded-md",
                        element.type === "text"
                          ? "bg-indigo-50 text-indigo-600"
                          : element.type === "caption"
                            ? "bg-amber-50 text-amber-600"
                            : element.type === "character"
                              ? "bg-rose-50 text-rose-600"
                              : element.type === "video"
                                ? "bg-sky-50 text-sky-600"
                                : element.type === "audio"
                                  ? "bg-violet-50 text-violet-600"
                                  : "bg-emerald-50 text-emerald-600",
                        !visible && "opacity-50"
                      )}
                    >
                      {element.type === "text" ? (
                        <Type className="size-3.5" />
                      ) : element.type === "caption" ? (
                        <Captions className="size-3.5" />
                      ) : element.type === "character" ? (
                        <Smile className="size-3.5" />
                      ) : element.type === "video" ? (
                        <VideoIcon className="size-3.5" />
                      ) : element.type === "audio" ? (
                        <Music2 className="size-3.5" />
                      ) : (
                        <ImageIcon className="size-3.5" />
                      )}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span
                        className={cn(
                          "block truncate text-xs font-medium",
                          visible
                            ? "text-foreground"
                            : "text-muted-foreground line-through"
                        )}
                      >
                        {label}
                      </span>
                      <span className="block text-[10px] text-muted-foreground">
                        {element.type === "text"
                          ? "Text"
                          : element.type === "caption"
                            ? "Caption"
                            : element.type === "character"
                              ? "Character"
                              : element.type === "video"
                                ? "Video"
                                : element.type === "audio"
                                  ? "Audio"
                                  : "Image"}
                        {!visible ? " · Hidden" : ""}
                        {locked ? " · Locked" : ""}
                      </span>
                    </span>
                  </button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={
                      visible ? `Hide ${label}` : `Show ${label}`
                    }
                    aria-pressed={!visible}
                    title={visible ? "Hide layer" : "Show layer"}
                    onClick={() => onToggleVisibility(element.id)}
                    className={cn(
                      "text-muted-foreground",
                      !visible && "text-indigo-600"
                    )}
                  >
                    {visible ? (
                      <Eye className="size-3.5" />
                    ) : (
                      <EyeOff className="size-3.5" />
                    )}
                  </Button>

                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-xs"
                    aria-label={locked ? `Unlock ${label}` : `Lock ${label}`}
                    aria-pressed={locked}
                    title={locked ? "Unlock layer" : "Lock layer"}
                    onClick={() => onToggleLock(element.id)}
                    className={cn(
                      "text-muted-foreground",
                      locked && "text-amber-600"
                    )}
                  >
                    {locked ? (
                      <Lock className="size-3.5" />
                    ) : (
                      <Unlock className="size-3.5" />
                    )}
                  </Button>
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <p className="shrink-0 border-t border-border/70 bg-muted/20 px-3.5 py-2 text-[10px] text-muted-foreground">
        The top layer renders in front on the canvas.
      </p>
    </Card>
  )
}
