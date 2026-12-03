"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import type { Asset, AssetType } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import { isUploadCanceled, uploadMediaFile } from "@/lib/media/upload-media-file"

export type MediaUploadItemStatus =
  | "queued"
  | "validating"
  | "processing"
  | "uploading"
  | "saving"
  | "success"
  | "error"
  | "canceled"

export interface MediaUploadItem {
  id: string
  file: File
  name: string
  size: number
  mimeType: string
  assetType: AssetType | null
  status: MediaUploadItemStatus
  progress: number
  error: string | null
  assetId: string | null
}

interface UseMediaUploadOptions {
  projectId: string
  onUploaded?: (asset: Asset) => void
}

const activeStatuses = new Set<MediaUploadItemStatus>([
  "queued",
  "validating",
  "processing",
  "uploading",
  "saving",
])

export function isMediaUploadActive(status: MediaUploadItemStatus): boolean {
  return activeStatuses.has(status)
}

function inferAssetType(mimeType: string): AssetType | null {
  const normalized = mimeType.toLowerCase()

  if (normalized.startsWith("video/")) {
    return "video"
  }

  if (normalized.startsWith("image/")) {
    return "image"
  }

  if (normalized.startsWith("audio/")) {
    return "audio"
  }

  return null
}

function createUploadItem(file: File): MediaUploadItem {
  return {
    id: crypto.randomUUID(),
    file,
    name: file.name,
    size: file.size,
    mimeType: file.type,
    assetType: inferAssetType(file.type),
    status: "queued",
    progress: 0,
    error: null,
    assetId: null,
  }
}

type ItemUpdate =
  | Partial<MediaUploadItem>
  | ((item: MediaUploadItem) => Partial<MediaUploadItem>)

/**
 * Manages an upload queue for one project. Files are validated and written one
 * at a time so progress stays readable and storage pressure stays predictable.
 */
export function useMediaUpload({
  projectId,
  onUploaded,
}: UseMediaUploadOptions) {
  const [items, setItems] = useState<MediaUploadItem[]>([])
  const queueRef = useRef<Promise<void>>(Promise.resolve())
  const controllersRef = useRef(new Map<string, AbortController>())
  const canceledRef = useRef(new Set<string>())
  const mountedRef = useRef(true)
  const onUploadedRef = useRef(onUploaded)

  useEffect(() => {
    onUploadedRef.current = onUploaded
  }, [onUploaded])

  useEffect(() => {
    mountedRef.current = true
    const controllers = controllersRef.current

    return () => {
      mountedRef.current = false

      for (const controller of controllers.values()) {
        controller.abort()
      }

      controllers.clear()
    }
  }, [])

  const updateItem = useCallback((id: string, update: ItemUpdate) => {
    if (!mountedRef.current) {
      return
    }

    setItems((previous) =>
      previous.map((item) => {
        if (item.id !== id) {
          return item
        }

        const changes =
          typeof update === "function" ? update(item) : update

        return { ...item, ...changes }
      })
    )
  }, [])

  const processItem = useCallback(
    async (item: MediaUploadItem) => {
      if (canceledRef.current.has(item.id)) {
        canceledRef.current.delete(item.id)
        updateItem(item.id, { status: "canceled", error: null })
        return
      }

      const controller = new AbortController()
      controllersRef.current.set(item.id, controller)

      try {
        updateItem(item.id, {
          status: "validating",
          progress: 1,
          error: null,
          assetId: null,
        })

        const asset = await uploadMediaFile({
          projectId,
          file: item.file,
          signal: controller.signal,
          onProgress: ({ phase, progress, type }) => {
            updateItem(item.id, {
              status: phase,
              progress,
              error: null,
              ...(type ? { assetType: type } : {}),
            })
          },
        })

        if (controller.signal.aborted) {
          throw new DOMException("Upload canceled.", "AbortError")
        }

        updateItem(item.id, {
          status: "success",
          progress: 100,
          error: null,
          assetId: asset.id,
          assetType: asset.type,
        })
        onUploadedRef.current?.(asset)
      } catch (error) {
        if (isUploadCanceled(error) || controller.signal.aborted) {
          updateItem(item.id, { status: "canceled", error: null })
        } else {
          updateItem(item.id, {
            status: "error",
            error: getErrorMessage(
              error,
              "This file could not be uploaded. Please try again."
            ),
          })
        }
      } finally {
        controllersRef.current.delete(item.id)
        canceledRef.current.delete(item.id)
      }
    },
    [projectId, updateItem]
  )

  const enqueue = useCallback(
    (newItems: MediaUploadItem[]) => {
      for (const item of newItems) {
        queueRef.current = queueRef.current
          .then(() => processItem(item))
          .catch(() => undefined)
      }
    },
    [processItem]
  )

  const addFiles = useCallback(
    (files: File[]) => {
      if (files.length === 0 || !mountedRef.current) {
        return
      }

      const newItems = files.map(createUploadItem)
      setItems((previous) => [...previous, ...newItems])
      enqueue(newItems)
    },
    [enqueue]
  )

  const cancelItem = useCallback(
    (id: string) => {
      const controller = controllersRef.current.get(id)

      if (controller) {
        controller.abort()
        updateItem(id, { status: "canceled", error: null })
        return
      }

      canceledRef.current.add(id)
      updateItem(id, { status: "canceled", error: null, progress: 0 })
    },
    [updateItem]
  )

  const cancelAll = useCallback(() => {
    for (const item of items) {
      if (isMediaUploadActive(item.status)) {
        cancelItem(item.id)
      }
    }
  }, [cancelItem, items])

  const retryItem = useCallback(
    (id: string) => {
      const item = items.find((candidate) => candidate.id === id)

      if (
        !item ||
        (item.status !== "error" && item.status !== "canceled")
      ) {
        return
      }

      canceledRef.current.delete(id)
      const retryItemValue: MediaUploadItem = {
        ...item,
        status: "queued",
        progress: 0,
        error: null,
        assetId: null,
      }

      updateItem(id, {
        status: "queued",
        progress: 0,
        error: null,
        assetId: null,
      })
      enqueue([retryItemValue])
    },
    [enqueue, items, updateItem]
  )

  const removeItem = useCallback((id: string) => {
    if (controllersRef.current.has(id) || !mountedRef.current) {
      return
    }

    canceledRef.current.delete(id)
    setItems((previous) => previous.filter((item) => item.id !== id))
  }, [])

  const clearFinished = useCallback(() => {
    if (!mountedRef.current) {
      return
    }

    setItems((previous) =>
      previous.filter((item) => isMediaUploadActive(item.status))
    )
  }, [])

  return {
    items,
    addFiles,
    cancelItem,
    cancelAll,
    retryItem,
    removeItem,
    clearFinished,
  }
}
