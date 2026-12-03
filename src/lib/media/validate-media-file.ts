import type { AssetType } from "@/lib/database/types"
import {
  findFormatByExtension,
  findFormatByMimeType,
  getMediaSizeLimit,
  supportedMediaSummary,
  type MediaFamily,
  type SupportedMediaFormat,
} from "@/lib/media/media-config"
import {
  formatFileSize,
  getFileExtension,
  stripFileExtension,
} from "@/lib/media/media-format"

const HEADER_BYTES = 512

const unsupportedIsobmffBrands = new Set([
  "avif",
  "avis",
  "heic",
  "heif",
  "heim",
  "heis",
  "heix",
  "hevc",
  "mif1",
  "msf1",
])

export type MediaValidationErrorCode =
  | "empty"
  | "too-large"
  | "missing-extension"
  | "unsupported-extension"
  | "unsupported-mime"
  | "mime-extension-mismatch"
  | "unreadable"
  | "content-mismatch"

export class MediaValidationError extends Error {
  readonly code: MediaValidationErrorCode

  constructor(message: string, code: MediaValidationErrorCode) {
    super(message)
    this.name = "MediaValidationError"
    this.code = code
  }
}

export interface ValidatedMediaFile {
  file: File
  type: AssetType
  format: SupportedMediaFormat
  extension: string
  mimeType: string
  size: number
}

function ascii(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) {
    return ""
  }

  let value = ""

  for (let index = offset; index < offset + length; index += 1) {
    value += String.fromCharCode(bytes[index])
  }

  return value
}

function startsWithBytes(
  bytes: Uint8Array,
  signature: number[],
  offset = 0
): boolean {
  if (bytes.length < offset + signature.length) {
    return false
  }

  return signature.every((byte, index) => bytes[offset + index] === byte)
}

/**
 * Content signatures are checked before an upload is accepted. Extensions and
 * MIME types are never trusted on their own.
 */
export function detectMediaFamily(header: Uint8Array): MediaFamily | null {
  if (
    startsWithBytes(header, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])
  ) {
    return "png"
  }

  if (startsWithBytes(header, [0xff, 0xd8, 0xff])) {
    return "jpeg"
  }

  if (ascii(header, 0, 6) === "GIF87a" || ascii(header, 0, 6) === "GIF89a") {
    return "gif"
  }

  if (startsWithBytes(header, [0x1a, 0x45, 0xdf, 0xa3])) {
    return "webm"
  }

  if (ascii(header, 0, 4) === "OggS") {
    return "ogg"
  }

  if (ascii(header, 0, 4) === "RIFF") {
    const riffType = ascii(header, 8, 4)

    if (riffType === "WEBP") {
      return "webp"
    }

    if (riffType === "WAVE") {
      return "wav"
    }
  }

  if (ascii(header, 4, 4) === "ftyp") {
    return "isobmff"
  }

  if (ascii(header, 0, 3) === "ID3") {
    return "mpeg-audio"
  }

  if (header.length >= 2 && header[0] === 0xff && (header[1] & 0xe0) === 0xe0) {
    const version = (header[1] >> 3) & 0x03
    const layer = (header[1] >> 1) & 0x03

    if (version !== 1 && layer !== 0) {
      return "mpeg-audio"
    }
  }

  return null
}

export function getIsobmffBrand(header: Uint8Array): string {
  return ascii(header, 8, 4).trim().toLowerCase()
}

async function readFileHeader(file: File): Promise<Uint8Array> {
  try {
    const header = file.slice(0, Math.min(HEADER_BYTES, file.size))
    return new Uint8Array(await header.arrayBuffer())
  } catch {
    throw new MediaValidationError(
      "This file could not be read. Try selecting it again.",
      "unreadable"
    )
  }
}

function normalizeMimeType(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? ""
}

export async function validateMediaFile(
  file: File
): Promise<ValidatedMediaFile> {
  if (!file.name.trim()) {
    throw new MediaValidationError(
      "This file has no name. Rename it and try again.",
      "unreadable"
    )
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    throw new MediaValidationError(
      "This file is empty. Choose a file that contains media data.",
      "empty"
    )
  }

  const extension = getFileExtension(file.name)

  if (!extension) {
    throw new MediaValidationError(
      "This file has no recognizable extension. Upload a supported media file.",
      "missing-extension"
    )
  }

  const format = findFormatByExtension(extension)

  if (!format) {
    throw new MediaValidationError(
      `".${extension}" files are not supported. Supported formats are ${supportedMediaSummary}.`,
      "unsupported-extension"
    )
  }

  const limit = getMediaSizeLimit(format.type)

  if (file.size > limit) {
    throw new MediaValidationError(
      `"${stripFileExtension(
        file.name
      )}" is ${formatFileSize(file.size)}, which exceeds the ${formatFileSize(
        limit
      )} limit for ${format.type} files.`,
      "too-large"
    )
  }

  const declaredMimeType = normalizeMimeType(file.type)
  const hasUnknownMimeType =
    !declaredMimeType || declaredMimeType === "application/octet-stream"

  if (!hasUnknownMimeType && !format.mimeTypes.includes(declaredMimeType)) {
    const otherFormat = findFormatByMimeType(declaredMimeType)

    if (otherFormat) {
      throw new MediaValidationError(
        `This file is labeled as ${declaredMimeType}, which does not match the .${extension} extension.`,
        "mime-extension-mismatch"
      )
    }

    throw new MediaValidationError(
      `${declaredMimeType} is not a supported MIME type for .${extension} files.`,
      "unsupported-mime"
    )
  }

  const header = await readFileHeader(file)
  const detectedFamily = detectMediaFamily(header)

  if (!detectedFamily) {
    throw new MediaValidationError(
      `The contents of "${file.name}" do not look like a valid ${format.label}.`,
      "content-mismatch"
    )
  }

  if (!format.families.includes(detectedFamily)) {
    throw new MediaValidationError(
      `The contents of "${file.name}" do not match its .${extension} extension.`,
      "content-mismatch"
    )
  }

  if (
    detectedFamily === "isobmff" &&
    unsupportedIsobmffBrands.has(getIsobmffBrand(header))
  ) {
    throw new MediaValidationError(
      `The contents of "${file.name}" are not a supported video or audio container.`,
      "content-mismatch"
    )
  }

  return {
    file,
    type: format.type,
    format,
    extension,
    mimeType: hasUnknownMimeType
      ? format.mimeTypes[0]
      : declaredMimeType,
    size: file.size,
  }
}
