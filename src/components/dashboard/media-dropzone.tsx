"use client"

import { useRef, useState, type DragEvent, type ChangeEvent } from "react"
import { FolderOpen, UploadCloud } from "lucide-react"
import { cn } from "cn"

import { Button } from "@/components/ui/button"
import type { AssetType } from "@/lib/database/types"
import {
  assetTypeLabels,
  mediaAcceptAttribute,
  mediaSizeLimits,
  supportedMediaSummary,
} from "@/lib/media/media-config"
import { formatFileSize } from "@/lib/media/media-format"

const limitSummary = (["video", "image", "audio"] as AssetType[])
  .map(
    (type) =>
      `${assetTypeLabels[type]} up to ${formatFileSize(mediaSizeLimits[type])}`
  )
  .join(" · ")

interface MediaDropzoneProps {
  disabled?: boolean
  onFilesSelected: (files: File[]) => void
}

export function MediaDropzone({
  disabled = false,
  onFilesSelected,
}: MediaDropzoneProps) {
  const inputRef = useRef<HTMLInputElement>(null)
  const dragDepth = useRef(0)
  const [dragging, setDragging] = useState(false)

  function handleDragEnter(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()

    if (disabled) {
      return
    }

    dragDepth.current += 1
    setDragging(true)
  }

  function handleDragOver(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()

    if (!disabled) {
      event.dataTransfer.dropEffect = "copy"
    }
  }

  function handleDragLeave(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()

    if (disabled) {
      return
    }

    dragDepth.current = Math.max(0, dragDepth.current - 1)

    if (dragDepth.current === 0) {
      setDragging(false)
    }
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()

    if (disabled) {
      return
    }

    dragDepth.current = 0
    setDragging(false)

    const files = Array.from(event.dataTransfer.files)

    if (files.length > 0) {
      onFilesSelected(files)
    }
  }

  function handleInputChange(event: ChangeEvent<HTMLInputElement>) {
    const files = event.target.files ? Array.from(event.target.files) : []
    event.target.value = ""

    if (files.length > 0) {
      onFilesSelected(files)
    }
  }

  return (
    <div
      aria-disabled={disabled}
      onDragEnter={handleDragEnter}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      className={cn(
        "flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-white px-6 py-9 text-center transition-colors",
        dragging && !disabled
          ? "border-indigo-400 bg-indigo-50/60"
          : "hover:border-indigo-200",
        disabled && "cursor-not-allowed opacity-60"
      )}
    >
      <div
        className={cn(
          "flex size-12 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600 transition-transform",
          dragging && !disabled && "scale-105"
        )}
      >
        <UploadCloud className="size-6" />
      </div>

      <div className="space-y-1">
        <p className="text-sm font-semibold text-foreground">
          {dragging && !disabled
            ? "Drop files to upload"
            : "Drag and drop media files here"}
        </p>
        <p className="text-xs text-muted-foreground">
          Add videos, images, or audio to this project. Files stay in this
          browser.
        </p>
      </div>

      <input
        ref={inputRef}
        type="file"
        multiple
        accept={mediaAcceptAttribute}
        onChange={handleInputChange}
        disabled={disabled}
        aria-label="Choose media files to upload"
        className="sr-only"
      />

      <Button
        type="button"
        size="lg"
        variant="outline"
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
        className="h-9 gap-1.5 px-3"
      >
        <FolderOpen className="size-4" />
        Browse files
      </Button>

      <div className="space-y-1">
        <p className="text-[11px] text-muted-foreground">
          {supportedMediaSummary}
        </p>
        <p className="text-[11px] text-muted-foreground/80">{limitSummary}</p>
      </div>
    </div>
  )
}
