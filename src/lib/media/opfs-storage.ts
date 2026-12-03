const MEDIA_DIRECTORY = "media"
const WRITE_CHUNK_SIZE = 4 * 1024 * 1024
const SAFE_SEGMENT = /^[a-z0-9][a-z0-9._-]*$/i

export type OpfsErrorCode =
  | "unsupported"
  | "quota"
  | "permission"
  | "not-found"
  | "write-failed"
  | "read-failed"

export class OpfsStorageError extends Error {
  readonly code: OpfsErrorCode

  constructor(message: string, code: OpfsErrorCode) {
    super(message)
    this.name = "OpfsStorageError"
    this.code = code
  }
}

export interface SaveMediaFileInput {
  projectId: string
  assetId: string
  extension: string
  file: File
  signal?: AbortSignal
  onProgress?: (writtenBytes: number, totalBytes: number) => void
}

function isDomException(error: unknown, name: string): boolean {
  return (
    typeof DOMException !== "undefined" &&
    error instanceof DOMException &&
    error.name === name
  )
}

export function isAbortError(error: unknown): boolean {
  return (
    isDomException(error, "AbortError") ||
    (error instanceof Error && error.name === "AbortError")
  )
}

function isQuotaError(error: unknown): boolean {
  return (
    isDomException(error, "QuotaExceededError") ||
    isDomException(error, "NS_ERROR_DOM_QUOTA_REACHED") ||
    (error instanceof Error &&
      /quota|storage.*full/i.test(`${error.name} ${error.message}`))
  )
}

function isNotFoundError(error: unknown): boolean {
  return isDomException(error, "NotFoundError")
}

function isPermissionError(error: unknown): boolean {
  return (
    isDomException(error, "NotAllowedError") ||
    isDomException(error, "SecurityError")
  )
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException("Upload canceled.", "AbortError")
  }
}

function toStorageError(
  error: unknown,
  fallbackMessage: string,
  fallbackCode: OpfsErrorCode
): unknown {
  if (error instanceof OpfsStorageError || isAbortError(error)) {
    return error
  }

  if (isQuotaError(error)) {
    return new OpfsStorageError(
      "There is not enough browser storage left to save this file. Free up space and try again.",
      "quota"
    )
  }

  if (isNotFoundError(error)) {
    return new OpfsStorageError(
      "The stored media file could not be found. It may have been removed.",
      "not-found"
    )
  }

  if (isPermissionError(error)) {
    return new OpfsStorageError(
      "The browser blocked access to local media storage. Check your privacy settings and try again.",
      "permission"
    )
  }

  return new OpfsStorageError(fallbackMessage, fallbackCode)
}

function assertSafeSegment(segment: string, label: string): void {
  if (
    !segment ||
    segment === "." ||
    segment === ".." ||
    segment.includes("/") ||
    segment.includes("\\") ||
    !SAFE_SEGMENT.test(segment)
  ) {
    throw new OpfsStorageError(`Invalid ${label}.`, "write-failed")
  }
}

export function isOpfsSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.storage !== "undefined" &&
    typeof navigator.storage.getDirectory === "function"
  )
}

export function buildStoragePath(
  projectId: string,
  assetId: string,
  extension: string
): string {
  assertSafeSegment(projectId, "project ID")
  assertSafeSegment(assetId, "asset ID")
  assertSafeSegment(extension, "file extension")

  return `${MEDIA_DIRECTORY}/${projectId}/${assetId}.${extension}`
}

interface ParsedStoragePath {
  projectId: string
  fileName: string
}

function parseStoragePath(storagePath: string): ParsedStoragePath {
  const segments = storagePath.split("/")

  if (segments.length !== 3 || segments[0] !== MEDIA_DIRECTORY) {
    throw new OpfsStorageError("Invalid media storage path.", "not-found")
  }

  const [, projectId, fileName] = segments

  assertSafeSegment(projectId, "project ID")
  assertSafeSegment(fileName, "file name")

  return { projectId, fileName }
}

async function getMediaRoot(
  create: boolean
): Promise<FileSystemDirectoryHandle | null> {
  if (!isOpfsSupported()) {
    throw new OpfsStorageError(
      "This browser does not support local media storage (OPFS). Use a recent version of Chrome, Edge, Firefox, or Safari.",
      "unsupported"
    )
  }

  const root = await navigator.storage.getDirectory()

  if (create) {
    return root.getDirectoryHandle(MEDIA_DIRECTORY, { create: true })
  }

  try {
    return await root.getDirectoryHandle(MEDIA_DIRECTORY)
  } catch (error) {
    if (isNotFoundError(error)) {
      return null
    }

    throw error
  }
}

async function getProjectDirectory(
  mediaRoot: FileSystemDirectoryHandle,
  projectId: string,
  create: boolean
): Promise<FileSystemDirectoryHandle | null> {
  try {
    return await mediaRoot.getDirectoryHandle(projectId, { create })
  } catch (error) {
    if (!create && isNotFoundError(error)) {
      return null
    }

    throw error
  }
}

/**
 * Writes a file in chunks so large videos can report progress and be canceled
 * mid-write. A failed or aborted write always removes the partial file.
 */
export async function saveMediaFile({
  projectId,
  assetId,
  extension,
  file,
  signal,
  onProgress,
}: SaveMediaFileInput): Promise<string> {
  if (file.size <= 0) {
    throw new OpfsStorageError(
      "This file is empty and cannot be saved.",
      "write-failed"
    )
  }

  const storagePath = buildStoragePath(projectId, assetId, extension)
  const fileName = `${assetId}.${extension}`
  let projectDirectory: FileSystemDirectoryHandle | null = null
  let fileHandle: FileSystemFileHandle | null = null

  try {
    throwIfAborted(signal)

    const mediaRoot = await getMediaRoot(true)

    if (!mediaRoot) {
      throw new OpfsStorageError(
        "Local media storage is unavailable.",
        "unsupported"
      )
    }

    projectDirectory = await getProjectDirectory(mediaRoot, projectId, true)

    if (!projectDirectory) {
      throw new OpfsStorageError(
        "The project media folder could not be created.",
        "write-failed"
      )
    }

    fileHandle = await projectDirectory.getFileHandle(fileName, {
      create: true,
    })

    const writable = await fileHandle.createWritable()
    let writtenBytes = 0

    onProgress?.(0, file.size)

    try {
      while (writtenBytes < file.size) {
        throwIfAborted(signal)

        const chunk = file.slice(
          writtenBytes,
          Math.min(writtenBytes + WRITE_CHUNK_SIZE, file.size)
        )

        await writable.write(chunk)
        writtenBytes += chunk.size
        onProgress?.(writtenBytes, file.size)
      }

      throwIfAborted(signal)
      await writable.close()
    } catch (error) {
      try {
        await writable.abort()
      } catch {
        // The stream may already be closed or discarded.
      }

      throw error
    }

    const savedFile = await fileHandle.getFile()

    if (savedFile.size !== file.size) {
      throw new OpfsStorageError(
        "The file was not fully written to local storage. Try uploading it again.",
        "write-failed"
      )
    }

    return storagePath
  } catch (error) {
    if (projectDirectory && fileName) {
      try {
        await projectDirectory.removeEntry(fileName)
      } catch {
        // Removing a partial file is best effort; the original error matters.
      }
    }

    throw toStorageError(
      error,
      "The file could not be saved to local storage. Please try again.",
      "write-failed"
    )
  }
}

export async function readMediaFile(storagePath: string): Promise<File> {
  const { projectId, fileName } = parseStoragePath(storagePath)

  try {
    const mediaRoot = await getMediaRoot(false)

    if (!mediaRoot) {
      throw new OpfsStorageError(
        "The stored media file could not be found.",
        "not-found"
      )
    }

    const projectDirectory = await getProjectDirectory(
      mediaRoot,
      projectId,
      false
    )

    if (!projectDirectory) {
      throw new OpfsStorageError(
        "The stored media file could not be found.",
        "not-found"
      )
    }

    const fileHandle = await projectDirectory.getFileHandle(fileName)
    return await fileHandle.getFile()
  } catch (error) {
    throw toStorageError(
      error,
      "The stored media file could not be read.",
      "read-failed"
    )
  }
}

export async function mediaFileExists(storagePath: string): Promise<boolean> {
  try {
    await readMediaFile(storagePath)
    return true
  } catch (error) {
    if (error instanceof OpfsStorageError && error.code === "not-found") {
      return false
    }

    throw error
  }
}

/** Returns `true` when a file was removed, `false` when it was already gone. */
export async function deleteMediaFile(storagePath: string): Promise<boolean> {
  const { projectId, fileName } = parseStoragePath(storagePath)

  try {
    const mediaRoot = await getMediaRoot(false)

    if (!mediaRoot) {
      return false
    }

    const projectDirectory = await getProjectDirectory(
      mediaRoot,
      projectId,
      false
    )

    if (!projectDirectory) {
      return false
    }

    await projectDirectory.removeEntry(fileName)
    return true
  } catch (error) {
    if (isNotFoundError(error)) {
      return false
    }

    throw toStorageError(
      error,
      "The stored media file could not be deleted.",
      "write-failed"
    )
  }
}

/** Removes every stored file for a project. Returns `false` if none existed. */
export async function deleteProjectMediaDirectory(
  projectId: string
): Promise<boolean> {
  assertSafeSegment(projectId, "project ID")

  try {
    const mediaRoot = await getMediaRoot(false)

    if (!mediaRoot) {
      return false
    }

    await mediaRoot.removeEntry(projectId, { recursive: true })
    return true
  } catch (error) {
    if (isNotFoundError(error)) {
      return false
    }

    throw toStorageError(
      error,
      "The project media folder could not be removed.",
      "write-failed"
    )
  }
}

/**
 * Creates a preview URL for a stored file. Callers own the URL and must call
 * `URL.revokeObjectURL` when the preview is no longer needed.
 */
export async function createMediaObjectUrl(
  storagePath: string
): Promise<string> {
  const file = await readMediaFile(storagePath)
  return URL.createObjectURL(file)
}
