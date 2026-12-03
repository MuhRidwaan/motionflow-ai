import type {
  Asset,
  SceneImageElement,
  SceneTextElement,
} from "@/lib/database/types"

export const MIN_ELEMENT_SIZE = 0.02
export const MIN_FONT_SIZE_RATIO = 0.005
export const MAX_FONT_SIZE_RATIO = 0.5

export const FONT_WEIGHT_OPTIONS = [
  { value: 400, label: "Regular" },
  { value: 600, label: "Semibold" },
  { value: 700, label: "Bold" },
] as const

export function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) {
    return min
  }

  return Math.min(Math.max(value, min), max)
}

export function fractionToPx(fraction: number, canvasSize: number): number {
  return Math.round(fraction * canvasSize)
}

export function pxToFraction(px: number, canvasSize: number): number {
  if (!Number.isFinite(px) || canvasSize <= 0) {
    return 0
  }

  return px / canvasSize
}

interface CreateTextElementInput {
  projectId: string
  sceneId: string
  index: number
}

export function createTextElement({
  projectId,
  sceneId,
  index,
}: CreateTextElementInput): SceneTextElement {
  const now = new Date()
  const offset = (index % 4) * 0.06
  const width = 0.84 - offset

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "text",
    text: "Your text here",
    x: 0.08 + offset,
    y: 0.4 + offset,
    width,
    height: 0.14,
    fontSize: 0.07,
    fontWeight: 600,
    color: "#111827",
    createdAt: now,
    updatedAt: now,
  }
}

interface CreateImageElementInput {
  projectId: string
  sceneId: string
  asset: Asset
  canvasWidth: number
  canvasHeight: number
}

export function createImageElement({
  projectId,
  sceneId,
  asset,
  canvasWidth,
  canvasHeight,
}: CreateImageElementInput): SceneImageElement {
  const now = new Date()
  const assetAspect =
    asset.width && asset.height && asset.width > 0 && asset.height > 0
      ? asset.width / asset.height
      : canvasWidth / canvasHeight

  let width = 0.6
  let height = (width * canvasWidth) / assetAspect / canvasHeight

  if (height > 0.6) {
    height = 0.6
    width = (height * canvasHeight * assetAspect) / canvasWidth
  }

  width = clamp(width, 0.05, 0.9)
  height = clamp(height, 0.05, 0.9)

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "image",
    assetId: asset.id,
    x: (1 - width) / 2,
    y: (1 - height) / 2,
    width,
    height,
    createdAt: now,
    updatedAt: now,
  }
}
