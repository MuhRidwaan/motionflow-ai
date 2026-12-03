import type { VideoRatio } from "@/lib/database/types"

export interface VideoRatioOption {
  value: VideoRatio
  label: string
  description: string
}

export const videoRatioOptions: VideoRatioOption[] = [
  { value: "16:9", label: "16:9", description: "Landscape" },
  { value: "9:16", label: "9:16", description: "Portrait" },
  { value: "1:1", label: "1:1", description: "Square" },
]

export const videoRatioThumbnail: Record<VideoRatio, string> = {
  "16:9": "from-sky-400 to-blue-600",
  "9:16": "from-violet-500 to-indigo-600",
  "1:1": "from-amber-400 to-orange-500",
}

const projectDateFormatter = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
})

export function formatProjectDate(value: Date): string {
  if (Number.isNaN(value.getTime())) {
    return "—"
  }

  return projectDateFormatter.format(value)
}
