import type { AssetType } from "@/lib/database/types"

const METADATA_TIMEOUT_MS = 12_000

export interface ExtractedMediaMetadata {
  duration: number | null
  width: number | null
  height: number | null
}

const emptyMetadata: ExtractedMediaMetadata = {
  duration: null,
  width: null,
  height: null,
}

function normalizeDuration(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) {
    return null
  }

  return value
}

function normalizeDimension(value: number): number | null {
  if (!Number.isFinite(value) || value <= 0) {
    return null
  }

  return Math.round(value)
}

function readImageMetadata(file: File): Promise<ExtractedMediaMetadata> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const image = new Image()
    let settled = false

    function finish(metadata: ExtractedMediaMetadata) {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timer)
      image.onload = null
      image.onerror = null
      image.src = ""
      URL.revokeObjectURL(url)
      resolve(metadata)
    }

    const timer = setTimeout(() => finish(emptyMetadata), METADATA_TIMEOUT_MS)

    image.onload = () =>
      finish({
        duration: null,
        width: normalizeDimension(image.naturalWidth),
        height: normalizeDimension(image.naturalHeight),
      })
    image.onerror = () => finish(emptyMetadata)
    image.src = url
  })
}

function readAudioVideoMetadata(
  file: File,
  type: "audio" | "video"
): Promise<ExtractedMediaMetadata> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const element =
      type === "video"
        ? document.createElement("video")
        : document.createElement("audio")
    const videoElement =
      type === "video" ? (element as HTMLVideoElement) : null
    let settled = false

    function finish(metadata: ExtractedMediaMetadata) {
      if (settled) {
        return
      }

      settled = true
      clearTimeout(timer)
      element.onloadedmetadata = null
      element.onerror = null
      element.removeAttribute("src")

      try {
        element.load()
      } catch {
        // The element is being discarded; a failed reset is harmless.
      }

      URL.revokeObjectURL(url)
      resolve(metadata)
    }

    const timer = setTimeout(() => finish(emptyMetadata), METADATA_TIMEOUT_MS)

    element.preload = "metadata"
    element.onloadedmetadata = () =>
      finish({
        duration: normalizeDuration(element.duration),
        width: videoElement
          ? normalizeDimension(videoElement.videoWidth)
          : null,
        height: videoElement
          ? normalizeDimension(videoElement.videoHeight)
          : null,
      })
    element.onerror = () => finish(emptyMetadata)
    element.src = url

    try {
      element.load()
    } catch {
      finish(emptyMetadata)
    }
  })
}

/**
 * Metadata extraction is best effort: a file that cannot report its duration or
 * dimensions is still useful, so uploads continue with `null` values.
 */
export async function readMediaMetadata(
  file: File,
  type: AssetType
): Promise<ExtractedMediaMetadata> {
  if (typeof document === "undefined") {
    return emptyMetadata
  }

  try {
    if (type === "image") {
      return await readImageMetadata(file)
    }

    return await readAudioVideoMetadata(file, type)
  } catch {
    return emptyMetadata
  }
}
