import type { AssetType } from "@/lib/database/types"

export const MEGABYTE = 1024 * 1024

export type MediaFamily =
  | "isobmff"
  | "webm"
  | "jpeg"
  | "png"
  | "webp"
  | "gif"
  | "mpeg-audio"
  | "wav"
  | "ogg"

export interface SupportedMediaFormat {
  type: AssetType
  extension: string
  aliases: string[]
  mimeTypes: string[]
  families: MediaFamily[]
  label: string
}

export const supportedMediaFormats: SupportedMediaFormat[] = [
  {
    type: "video",
    extension: "mp4",
    aliases: [],
    mimeTypes: ["video/mp4", "application/mp4", "video/x-m4v"],
    families: ["isobmff"],
    label: "MP4 video",
  },
  {
    type: "video",
    extension: "webm",
    aliases: [],
    mimeTypes: ["video/webm"],
    families: ["webm"],
    label: "WebM video",
  },
  {
    type: "video",
    extension: "mov",
    aliases: [],
    mimeTypes: ["video/quicktime", "video/mov", "video/x-quicktime"],
    families: ["isobmff"],
    label: "MOV video",
  },
  {
    type: "image",
    extension: "jpg",
    aliases: ["jpeg"],
    mimeTypes: ["image/jpeg", "image/jpg", "image/pjpeg"],
    families: ["jpeg"],
    label: "JPEG image",
  },
  {
    type: "image",
    extension: "png",
    aliases: [],
    mimeTypes: ["image/png", "image/x-png"],
    families: ["png"],
    label: "PNG image",
  },
  {
    type: "image",
    extension: "webp",
    aliases: [],
    mimeTypes: ["image/webp", "image/x-webp"],
    families: ["webp"],
    label: "WebP image",
  },
  {
    type: "image",
    extension: "gif",
    aliases: [],
    mimeTypes: ["image/gif"],
    families: ["gif"],
    label: "GIF image",
  },
  {
    type: "audio",
    extension: "mp3",
    aliases: [],
    mimeTypes: [
      "audio/mpeg",
      "audio/mp3",
      "audio/x-mp3",
      "audio/mpeg3",
      "audio/x-mpeg-3",
    ],
    families: ["mpeg-audio"],
    label: "MP3 audio",
  },
  {
    type: "audio",
    extension: "wav",
    aliases: [],
    mimeTypes: [
      "audio/wav",
      "audio/x-wav",
      "audio/wave",
      "audio/vnd.wave",
    ],
    families: ["wav"],
    label: "WAV audio",
  },
  {
    type: "audio",
    extension: "ogg",
    aliases: [],
    mimeTypes: ["audio/ogg", "application/ogg", "audio/x-ogg"],
    families: ["ogg"],
    label: "OGG audio",
  },
  {
    type: "audio",
    extension: "m4a",
    aliases: [],
    mimeTypes: [
      "audio/mp4",
      "audio/x-m4a",
      "audio/m4a",
      "audio/aac",
      "audio/x-mp4a",
      "audio/mp4a-latm",
    ],
    families: ["isobmff"],
    label: "M4A audio",
  },
]

/**
 * Per-type limits. Keep these in one place so they can be tuned later without
 * touching the upload pipeline or the UI.
 */
export const mediaSizeLimits: Record<AssetType, number> = {
  video: 250 * MEGABYTE,
  image: 20 * MEGABYTE,
  audio: 50 * MEGABYTE,
}

export const assetTypeLabels: Record<AssetType, string> = {
  video: "Video",
  image: "Image",
  audio: "Audio",
}

export const supportedMediaSummary =
  "MP4, WebM, MOV, JPG, PNG, WebP, GIF, MP3, WAV, OGG, M4A"

const allExtensions = Array.from(
  new Set(
    supportedMediaFormats.flatMap((format) => [
      format.extension,
      ...format.aliases,
    ])
  )
)

const allMimeTypes = Array.from(
  new Set(supportedMediaFormats.flatMap((format) => format.mimeTypes))
)

export const mediaAcceptAttribute = [
  ...allExtensions.map((extension) => `.${extension}`),
  ...allMimeTypes,
].join(",")

const imageFormats = supportedMediaFormats.filter(
  (format) => format.type === "image"
)

export const imageAcceptAttribute = [
  ...Array.from(
    new Set(
      imageFormats.flatMap((format) => [
        `.${format.extension}`,
        ...format.aliases.map((alias) => `.${alias}`),
      ])
    )
  ),
  ...Array.from(new Set(imageFormats.flatMap((format) => format.mimeTypes))),
].join(",")

const visualFormats = supportedMediaFormats.filter(
  (format) => format.type === "image" || format.type === "video"
)

/**
 * Upload filter for surfaces that accept visual media only (Scene Editor).
 * Audio formats stay excluded until an audio element exists.
 */
export const imageVideoAcceptAttribute = [
  ...Array.from(
    new Set(
      visualFormats.flatMap((format) => [
        `.${format.extension}`,
        ...format.aliases.map((alias) => `.${alias}`),
      ])
    )
  ),
  ...Array.from(new Set(visualFormats.flatMap((format) => format.mimeTypes))),
].join(",")

export function findFormatByExtension(
  extension: string
): SupportedMediaFormat | undefined {
  const normalized = extension.replace(/^\./, "").toLowerCase()

  return supportedMediaFormats.find(
    (format) =>
      format.extension === normalized || format.aliases.includes(normalized)
  )
}

export function findFormatByMimeType(
  mimeType: string
): SupportedMediaFormat | undefined {
  const normalized = mimeType.toLowerCase()

  return supportedMediaFormats.find((format) =>
    format.mimeTypes.includes(normalized)
  )
}

export function getMediaSizeLimit(type: AssetType): number {
  return mediaSizeLimits[type]
}
