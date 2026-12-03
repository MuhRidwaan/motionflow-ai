import { createAsset, deleteAssetRecord } from "@/lib/database/asset-service"
import { getProject } from "@/lib/database/project-service"
import type { Asset, AssetType } from "@/lib/database/types"
import { readMediaMetadata } from "@/lib/media/media-metadata"
import { stripFileExtension } from "@/lib/media/media-format"
import {
  buildStoragePath,
  deleteMediaFile,
  isAbortError,
  isOpfsSupported,
  mediaFileExists,
  OpfsStorageError,
  saveMediaFile,
} from "@/lib/media/opfs-storage"
import { validateMediaFile } from "@/lib/media/validate-media-file"

export type MediaUploadPhase =
  | "validating"
  | "processing"
  | "uploading"
  | "saving"

export interface MediaUploadProgress {
  phase: MediaUploadPhase
  progress: number
  type?: AssetType
}

export interface UploadMediaFileInput {
  projectId: string
  file: File
  signal?: AbortSignal
  onProgress?: (progress: MediaUploadProgress) => void
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Upload canceled.", "AbortError")
  }
}

/**
 * Full upload pipeline:
 * validate -> read metadata -> write OPFS -> verify file -> save Dexie row.
 * The storage file is removed again if any later step fails or is canceled.
 */
export async function uploadMediaFile({
  projectId,
  file,
  signal,
  onProgress,
}: UploadMediaFileInput): Promise<Asset> {
  if (!isOpfsSupported()) {
    throw new OpfsStorageError(
      "This browser does not support local media storage (OPFS). Use a recent version of Chrome, Edge, Firefox, or Safari.",
      "unsupported"
    )
  }

  const project = await getProject(projectId)

  if (!project) {
    throw new Error(
      "Project not found. Media can only be uploaded to an existing project."
    )
  }

  onProgress?.({ phase: "validating", progress: 2 })
  const validated = await validateMediaFile(file)

  throwIfAborted(signal)

  onProgress?.({ phase: "processing", progress: 9, type: validated.type })
  const metadata = await readMediaMetadata(file, validated.type)

  throwIfAborted(signal)

  const assetId = crypto.randomUUID()
  const storagePath = buildStoragePath(
    projectId,
    assetId,
    validated.extension
  )
  let fileWritten = false
  let metadataSaved = false
  let savedAsset: Asset | null = null

  try {
    onProgress?.({ phase: "uploading", progress: 12, type: validated.type })

    await saveMediaFile({
      projectId,
      assetId,
      extension: validated.extension,
      file,
      signal,
      onProgress: (writtenBytes, totalBytes) => {
        const ratio = totalBytes > 0 ? writtenBytes / totalBytes : 0
        onProgress?.({
          phase: "uploading",
          progress: 12 + Math.round(ratio * 80),
          type: validated.type,
        })
      },
    })

    fileWritten = true
    throwIfAborted(signal)

    if (!(await mediaFileExists(storagePath))) {
      throw new OpfsStorageError(
        "The uploaded file could not be verified in local storage.",
        "write-failed"
      )
    }

    throwIfAborted(signal)
    onProgress?.({ phase: "saving", progress: 95, type: validated.type })

    try {
      savedAsset = await createAsset({
        id: assetId,
        projectId,
        name: stripFileExtension(file.name).trim() || file.name,
        originalName: file.name,
        type: validated.type,
        mimeType: validated.mimeType,
        extension: validated.extension,
        size: validated.size,
        duration: metadata.duration,
        width: metadata.width,
        height: metadata.height,
        storagePath,
      })
      metadataSaved = true
    } catch (error) {
      if (isAbortError(error)) {
        throw error
      }

      throw new Error(
        "The file was written to local storage, but its details could not be saved. The upload was rolled back. Please try again."
      )
    }

    throwIfAborted(signal)
    onProgress?.({ phase: "saving", progress: 100, type: validated.type })

    return savedAsset
  } catch (error) {
    if (metadataSaved) {
      try {
        await deleteAssetRecord(assetId)
      } catch {
        // Nothing else can be done if the metadata rollback fails.
      }
    }

    if (fileWritten) {
      try {
        await deleteMediaFile(storagePath)
      } catch {
        // A partial or failed upload must not leave an orphaned file behind.
      }
    }

    throw error
  }
}

export function isUploadCanceled(error: unknown): boolean {
  return isAbortError(error)
}
