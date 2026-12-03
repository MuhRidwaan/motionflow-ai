export const DEFAULT_SCENE_DURATION = 5
export const DEFAULT_SCENE_BACKGROUND = "#ffffff"
export const MAX_SCENE_DURATION = 3600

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
