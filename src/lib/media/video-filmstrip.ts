import { readMediaFile } from "@/lib/media/opfs-storage"

/**
 * Video filmstrip frames are decoded locally from the OPFS file and kept in
 * memory as small JPEG data URLs. Nothing is written back to Dexie, so the
 * editor database never stores thumbnails or media blobs.
 */
export interface FilmstripAsset {
  id: string
  storagePath: string
  /** Best-effort duration reported when the asset was uploaded. */
  duration: number | null
}

const MIN_FRAME_COUNT = 4
const MAX_FRAME_COUNT = 8
const FRAME_WIDTH = 160
const FRAME_HEIGHT = 90
const JPEG_QUALITY = 0.55
const MAX_CACHE_ENTRIES = 24
const METADATA_TIMEOUT_MS = 8_000
const FIRST_FRAME_TIMEOUT_MS = 4_000
const SEEK_TIMEOUT_MS = 3_000

// Map preserves insertion order, which is enough for a small LRU-like eviction.
const frameCache = new Map<string, string[]>()
const inFlight = new Map<string, Promise<string[]>>()

// Media element seeking is expensive; one extraction at a time keeps the
// timeline responsive while clips scroll into view.
let extractionQueue: Promise<unknown> = Promise.resolve()

function enqueueExtraction<T>(task: () => Promise<T>): Promise<T> {
  const run = extractionQueue.then(task, task)
  extractionQueue = run.then(
    () => undefined,
    () => undefined
  )

  return run
}

export function clampFilmstripFrameCount(frameCount: number): number {
  if (!Number.isFinite(frameCount)) {
    return MIN_FRAME_COUNT
  }

  return Math.min(Math.max(Math.round(frameCount), MIN_FRAME_COUNT), MAX_FRAME_COUNT)
}

/**
 * Keeps the strip proportionate to the clip without tying frame count to zoom.
 * Zooming, scrubbing, dragging, and most trims therefore reuse the same cache
 * entry; only crossing a duration bucket triggers one new extraction.
 */
export function resolveFilmstripFrameCount(
  clipDurationMs: number,
  sceneDurationMs: number
): number {
  const ratio =
    Math.max(0, clipDurationMs) / Math.max(1, sceneDurationMs)

  if (ratio < 0.25) {
    return 4
  }

  if (ratio < 0.6) {
    return 6
  }

  return 8
}

function createCacheKey(asset: FilmstripAsset, frameCount: number): string {
  return `${asset.id}:${asset.storagePath}:${Math.round(asset.duration ?? 0)}:${frameCount}`
}

function evictOldestEntries(): void {
  while (frameCache.size > MAX_CACHE_ENTRIES) {
    const oldestKey = frameCache.keys().next().value

    if (oldestKey === undefined) {
      break
    }

    frameCache.delete(oldestKey)
  }
}

function waitForMediaEvent(
  media: HTMLMediaElement,
  eventName: "loadedmetadata" | "loadeddata" | "seeked",
  timeoutMs: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    let settled = false

    const timer = window.setTimeout(() => {
      finish(new Error("Media event timed out."))
    }, timeoutMs)

    function finish(error: Error | null) {
      if (settled) {
        return
      }

      settled = true
      window.clearTimeout(timer)
      media.removeEventListener(eventName, onSuccess)
      media.removeEventListener("error", onError)

      if (error) {
        reject(error)
      } else {
        resolve()
      }
    }

    function onSuccess() {
      finish(null)
    }

    function onError() {
      finish(new Error("The video could not be decoded."))
    }

    media.addEventListener(eventName, onSuccess)
    media.addEventListener("error", onError)
  })
}

async function resolveFiniteDuration(
  video: HTMLVideoElement,
  fallbackDuration: number | null
): Promise<number | null> {
  if (Number.isFinite(video.duration) && video.duration > 0) {
    return video.duration
  }

  if (
    fallbackDuration !== null &&
    Number.isFinite(fallbackDuration) &&
    fallbackDuration > 0
  ) {
    return fallbackDuration
  }

  // Some self-recorded WebM files report an unknown duration until a seek
  // forces the browser to scan the clusters.
  try {
    const seeked = waitForMediaEvent(video, "seeked", FIRST_FRAME_TIMEOUT_MS)
    video.currentTime = 1e7
    await seeked

    if (Number.isFinite(video.duration) && video.duration > 0) {
      return video.duration
    }

    if (Number.isFinite(video.currentTime) && video.currentTime > 0) {
      return video.currentTime
    }
  } catch {
    // Fall through to the safe failure path.
  }

  return null
}

function drawCoverFrame(
  context: CanvasRenderingContext2D,
  video: HTMLVideoElement
): void {
  const sourceWidth = video.videoWidth
  const sourceHeight = video.videoHeight

  if (!sourceWidth || !sourceHeight) {
    context.drawImage(video, 0, 0, FRAME_WIDTH, FRAME_HEIGHT)
    return
  }

  const scale = Math.max(
    FRAME_WIDTH / sourceWidth,
    FRAME_HEIGHT / sourceHeight
  )
  const drawWidth = sourceWidth * scale
  const drawHeight = sourceHeight * scale

  context.drawImage(
    video,
    (FRAME_WIDTH - drawWidth) / 2,
    (FRAME_HEIGHT - drawHeight) / 2,
    drawWidth,
    drawHeight
  )
}

async function extractFrames(
  asset: FilmstripAsset,
  frameCount: number
): Promise<string[]> {
  if (typeof document === "undefined") {
    return []
  }

  const file = await readMediaFile(asset.storagePath)
  const objectUrl = URL.createObjectURL(file)
  const video = document.createElement("video")
  const canvas = document.createElement("canvas")
  const frames: string[] = []

  try {
    video.preload = "auto"
    video.muted = true
    video.playsInline = true
    video.disablePictureInPicture = true

    const metadataReady = waitForMediaEvent(
      video,
      "loadedmetadata",
      METADATA_TIMEOUT_MS
    )
    video.src = objectUrl

    try {
      video.load()
    } catch {
      // Calling load is not strictly required; continue with the URL.
    }

    await metadataReady

    const duration = await resolveFiniteDuration(video, asset.duration)

    if (!duration) {
      return []
    }

    if (video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA) {
      await waitForMediaEvent(video, "loadeddata", FIRST_FRAME_TIMEOUT_MS)
    }

    canvas.width = FRAME_WIDTH
    canvas.height = FRAME_HEIGHT
    const context = canvas.getContext("2d")

    if (!context) {
      return []
    }

    for (let index = 0; index < frameCount; index += 1) {
      const timeSeconds = Math.min(
        Math.max(duration * ((index + 0.5) / frameCount), 0),
        Math.max(0, duration - 0.05)
      )

      try {
        const seeked = waitForMediaEvent(video, "seeked", SEEK_TIMEOUT_MS)
        video.currentTime = timeSeconds
        await seeked
      } catch {
        // Keep the frames that already succeeded instead of failing the strip.
        break
      }

      try {
        drawCoverFrame(context, video)
        frames.push(canvas.toDataURL("image/jpeg", JPEG_QUALITY))
      } catch {
        break
      }
    }

    return frames
  } finally {
    video.pause()
    video.removeAttribute("src")

    try {
      video.load()
    } catch {
      // The element is being discarded; a failed reset is harmless.
    }

    URL.revokeObjectURL(objectUrl)
  }
}

/**
 * Resolves cached filmstrip frames for a video asset. Concurrent callers for the
 * same asset/frame count share one extraction, and the JPEG data URLs stay valid
 * for the lifetime of the cache, so no object URL can leak.
 */
export function getVideoFilmstrip(
  asset: FilmstripAsset,
  frameCount: number
): Promise<string[]> {
  const safeFrameCount = clampFilmstripFrameCount(frameCount)
  const cacheKey = createCacheKey(asset, safeFrameCount)
  const cachedFrames = frameCache.get(cacheKey)

  if (cachedFrames) {
    return Promise.resolve(cachedFrames)
  }

  const pending = inFlight.get(cacheKey)

  if (pending) {
    return pending
  }

  const task = enqueueExtraction(() => extractFrames(asset, safeFrameCount))
    .then((frames) => {
      if (frames.length > 0) {
        frameCache.set(cacheKey, frames)
        evictOldestEntries()
      }

      return frames
    })
    .finally(() => {
      inFlight.delete(cacheKey)
    })

  inFlight.set(cacheKey, task)
  return task
}
