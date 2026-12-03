import type { VideoRatio } from "@/lib/database/types"

export const DEFAULT_SCENE_DURATION = 5
export const DEFAULT_SCENE_BACKGROUND = "#ffffff"
export const MAX_SCENE_DURATION = 3600

export const MIN_CANVAS_SIZE = 320
export const MAX_CANVAS_SIZE = 4096

export interface CanvasSize {
  width: number
  height: number
}

export const CANVAS_PRESETS: ReadonlyArray<{
  label: string
  width: number
  height: number
}> = [
  { label: "Landscape · 16:9", width: 1920, height: 1080 },
  { label: "Portrait · 9:16", width: 1080, height: 1920 },
  { label: "Square · 1:1", width: 1080, height: 1080 },
]

const ratioCanvasSizes: Record<VideoRatio, CanvasSize> = {
  "16:9": { width: 1920, height: 1080 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
}

export function getDefaultCanvasSize(videoRatio: VideoRatio): CanvasSize {
  return ratioCanvasSizes[videoRatio] ?? ratioCanvasSizes["16:9"]
}

export function isValidCanvasDimension(value: number): boolean {
  return (
    Number.isInteger(value) &&
    value >= MIN_CANVAS_SIZE &&
    value <= MAX_CANVAS_SIZE
  )
}

/** Uses the scene's stored canvas size, or the project ratio as a fallback. */
export function resolveSceneCanvasSize(
  scene: { canvasWidth?: number; canvasHeight?: number },
  videoRatio: VideoRatio
): CanvasSize {
  if (
    isValidCanvasDimension(scene.canvasWidth ?? Number.NaN) &&
    isValidCanvasDimension(scene.canvasHeight ?? Number.NaN)
  ) {
    return {
      width: scene.canvasWidth as number,
      height: scene.canvasHeight as number,
    }
  }

  return getDefaultCanvasSize(videoRatio)
}

export function findCanvasPreset(
  width: number,
  height: number
): (typeof CANVAS_PRESETS)[number] | null {
  return (
    CANVAS_PRESETS.find(
      (preset) => preset.width === width && preset.height === height
    ) ?? null
  )
}

const durationFormatter = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 1,
})

export function formatSceneDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) {
    return "—"
  }

  return `${durationFormatter.format(seconds)}s`
}

export function formatTotalDuration(seconds: number): string {
  const totalSeconds = Math.max(0, Math.round(seconds))
  const minutes = Math.floor(totalSeconds / 60)
  const remainder = totalSeconds % 60

  return `${minutes}:${remainder.toString().padStart(2, "0")}`
}
