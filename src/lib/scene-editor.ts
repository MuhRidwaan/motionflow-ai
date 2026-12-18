import { getCharacterDefinition } from "@/lib/characters"
import type {
  Asset,
  CharacterEffect,
  CharacterExpression,
  CharacterFacing,
  CharacterId,
  CharacterPose,
  SceneAudioElement,
  SceneCharacterElement,
  SceneElement,
  SceneImageElement,
  SceneTextElement,
  SceneVideoElement,
} from "@/lib/database/types"

export const MIN_ELEMENT_SIZE = 0.02
export const MIN_FONT_SIZE_RATIO = 0.005
export const MAX_FONT_SIZE_RATIO = 0.5

/**
 * Default appearance window for a newly added text layer. Images follow the
 * whole scene instead, and both can still be retimed from the timeline or the
 * properties panel. Scene duration and element duration stay separate concepts.
 */
export const DEFAULT_TEXT_ELEMENT_DURATION_MS = 3000

function resolveDefaultElementTiming(
  elementType: "text" | "image" | "video" | "audio",
  sceneDurationMs: number,
  mediaDurationMs?: number
): { startTimeMs: number; endTimeMs: number } {
  const safeSceneDurationMs = Math.max(0, Math.round(sceneDurationMs))
  let endTimeMs = safeSceneDurationMs

  if (elementType === "text") {
    endTimeMs = Math.min(DEFAULT_TEXT_ELEMENT_DURATION_MS, safeSceneDurationMs)
  } else if (
    (elementType === "video" || elementType === "audio") &&
    mediaDurationMs !== undefined &&
    Number.isFinite(mediaDurationMs) &&
    mediaDurationMs > 0
  ) {
    // Media may be longer or shorter than the scene. Never let the new clip
    // grow past either the source duration or the scene duration.
    endTimeMs = Math.min(Math.round(mediaDurationMs), safeSceneDurationMs)
  }

  // Never produce a negative or inverted window, even for tiny scenes.
  return { startTimeMs: 0, endTimeMs: Math.max(0, endTimeMs) }
}

interface MediaElementBox {
  x: number
  y: number
  width: number
  height: number
}

/**
 * Fits a media asset inside the canvas while keeping its aspect ratio. Images
 * and videos share this so both start with a predictable centered size.
 */
function resolveMediaElementBox(
  asset: Asset,
  canvasWidth: number,
  canvasHeight: number
): MediaElementBox {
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
    x: (1 - width) / 2,
    y: (1 - height) / 2,
    width,
    height,
  }
}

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
  sceneDurationMs: number
}

export function createTextElement({
  projectId,
  sceneId,
  index,
  sceneDurationMs,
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
    textAlign: "left",
    backgroundColor: "#0f172a",
    backgroundEnabled: false,
    ...resolveDefaultElementTiming("text", sceneDurationMs),
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

export interface CreateCharacterElementInput {
  projectId: string
  sceneId: string
  sceneDurationMs: number
  characterId?: CharacterId
  pose?: CharacterPose
  expression?: CharacterExpression
  facing?: CharacterFacing
  effect?: CharacterEffect
  talking?: boolean
  speechBubble?: string
  x?: number
  y?: number
  width?: number
  height?: number
  startTimeMs?: number
  endTimeMs?: number
}

export function createCharacterElement({
  projectId,
  sceneId,
  sceneDurationMs,
  characterId = "raka",
  pose = "lambai",
  expression = "senang",
  facing = "front",
  effect = "none",
  talking = false,
  speechBubble,
  x = 0.34,
  y = 0.28,
  width = 0.32,
  height = 0.56,
  startTimeMs = 0,
  endTimeMs,
}: CreateCharacterElementInput): SceneCharacterElement {
  const now = new Date()
  const safeDuration = Math.max(0, Math.round(sceneDurationMs))
  const resolvedStart = clamp(Math.round(startTimeMs), 0, Math.max(0, safeDuration - 200))
  const resolvedEnd = clamp(
    Math.round(endTimeMs ?? safeDuration),
    Math.min(safeDuration, resolvedStart + 200),
    Math.max(200, safeDuration)
  )

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "character",
    characterId,
    pose,
    expression,
    facing,
    effect,
    talking,
    ...(speechBubble?.trim() ? { speechBubble: speechBubble.trim().slice(0, 140) } : {}),
    x,
    y,
    width,
    height,
    scale: 1,
    opacity: 1,
    rotation: 0,
    keyframes: [],
    startTimeMs: resolvedStart,
    endTimeMs: resolvedEnd,
    visible: true,
    locked: false,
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
  sceneDurationMs: number
}

export function createImageElement({
  projectId,
  sceneId,
  asset,
  canvasWidth,
  canvasHeight,
  sceneDurationMs,
}: CreateImageElementInput): SceneImageElement {
  const now = new Date()
  const box = resolveMediaElementBox(asset, canvasWidth, canvasHeight)

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "image",
    assetId: asset.id,
    ...box,
    ...resolveDefaultElementTiming("image", sceneDurationMs),
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

interface CreateVideoElementInput {
  projectId: string
  sceneId: string
  asset: Asset
  canvasWidth: number
  canvasHeight: number
  sceneDurationMs: number
}

export function createVideoElement({
  projectId,
  sceneId,
  asset,
  canvasWidth,
  canvasHeight,
  sceneDurationMs,
}: CreateVideoElementInput): SceneVideoElement {
  const now = new Date()
  const box = resolveMediaElementBox(asset, canvasWidth, canvasHeight)
  const mediaDurationMs =
    asset.duration !== null && asset.duration > 0
      ? Math.round(asset.duration * 1000)
      : undefined

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "video",
    assetId: asset.id,
    ...box,
    ...resolveDefaultElementTiming(
      "video",
      sceneDurationMs,
      mediaDurationMs
    ),
    volume: 1,
    muted: true,
    solo: false,
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

interface CreateAudioElementInput {
  projectId: string
  sceneId: string
  asset: Asset
  sceneDurationMs: number
}

export function createAudioElement({
  projectId,
  sceneId,
  asset,
  sceneDurationMs,
}: CreateAudioElementInput): SceneAudioElement {
  const now = new Date()
  const mediaDurationMs =
    asset.duration !== null && asset.duration > 0
      ? Math.round(asset.duration * 1000)
      : undefined

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "audio",
    assetId: asset.id,
    // Audio has no visual, so its box stays at the full frame. It is never
    // rendered on the canvas but still needs valid geometry to be persisted.
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    ...resolveDefaultElementTiming("audio", sceneDurationMs, mediaDurationMs),
    volume: 1,
    muted: false,
    solo: false,
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

export type LayerOrderDirection = "front" | "back" | "forward" | "backward"

/** Layer visibility defaults to true so older elements stay visible. */
export function isElementVisible(element: SceneElement): boolean {
  return element.visible !== false
}

/** Lock defaults to false so older elements stay editable. */
export function isElementLocked(element: SceneElement): boolean {
  return element.locked === true
}

/** Solo only applies to media layers that can make sound. */
export function isElementSolo(element: SceneElement): boolean {
  return (
    (element.type === "video" || element.type === "audio") &&
    element.solo === true
  )
}

/**
 * True when at least one visible media layer is soloed. Any soloed media layer
 * silences the other video/audio layers during preview playback.
 */
export function hasSoloedMedia(elements: readonly SceneElement[]): boolean {
  return elements.some(
    (element) => isElementVisible(element) && isElementSolo(element)
  )
}

/**
 * Resolves the effective mute state for preview playback. The element's own
 * mute always wins; otherwise, when another media layer is soloed, this layer
 * is muted unless it is one of the soloed layers.
 */
export function isMediaElementMuted(
  element: SceneVideoElement | SceneAudioElement,
  soloActive: boolean
): boolean {
  const baseMuted =
    element.type === "video" ? element.muted !== false : element.muted === true

  return baseMuted || (soloActive && !isElementSolo(element))
}

/**
 * Human friendly layer label. Text and caption layers use their content, and
 * media layers use the linked asset name, with safe fallbacks when data is
 * missing.
 */
export function getSceneElementLabel(
  element: SceneElement,
  assetsById: ReadonlyMap<string, Asset>
): string {
  if (element.type === "text" || element.type === "caption") {
    const text = element.text.trim().replace(/\s+/g, " ")
    return text
      ? text.slice(0, 40)
      : element.type === "caption"
        ? "Caption cue"
        : "Text layer"
  }

  if (element.type === "character") {
    const character = getCharacterDefinition(element.characterId)
    return `${character.name} (${element.pose})`
  }

  return (
    assetsById.get(element.assetId)?.name ??
    (element.type === "video"
      ? "Video layer"
      : element.type === "audio"
        ? "Audio layer"
        : "Image layer")
  )
}

function resolveElementZIndex(element: SceneElement, fallback: number): number {
  return Number.isFinite(element.zIndex) ? (element.zIndex as number) : fallback
}

/**
 * Returns elements ordered from back to front (index 0 is the back layer) and
 * assigns a contiguous `zIndex` to each one. Elements saved before layer
 * management existed keep their creation order.
 */
export function normalizeLayerStack(elements: SceneElement[]): SceneElement[] {
  const ordered = elements
    .map((element, index) => ({ element, index }))
    .sort((first, second) => {
      const firstZ = resolveElementZIndex(first.element, first.index)
      const secondZ = resolveElementZIndex(second.element, second.index)

      if (firstZ !== secondZ) {
        return firstZ - secondZ
      }

      return first.index - second.index
    })
    .map((entry) => entry.element)

  return ordered.map((element, index) =>
    element.zIndex === index ? element : { ...element, zIndex: index }
  )
}

/**
 * Moves one layer inside the back-to-front stack and re-normalizes z-index
 * values so the result can be persisted directly.
 */
export function moveLayer(
  elements: SceneElement[],
  id: string,
  direction: LayerOrderDirection
): SceneElement[] {
  const currentIndex = elements.findIndex((element) => element.id === id)

  if (currentIndex === -1) {
    return elements
  }

  const lastIndex = elements.length - 1
  let targetIndex = currentIndex

  if (direction === "front") {
    targetIndex = lastIndex
  } else if (direction === "back") {
    targetIndex = 0
  } else if (direction === "forward") {
    targetIndex = currentIndex + 1
  } else {
    targetIndex = currentIndex - 1
  }

  if (targetIndex === currentIndex || targetIndex < 0 || targetIndex > lastIndex) {
    return elements
  }

  const next = [...elements]
  const [moved] = next.splice(currentIndex, 1)
  next.splice(targetIndex, 0, moved)

  // Reassign by array position instead of re-sorting by the old z-index
  // values, which would undo the move.
  return next.map((element, index) =>
    element.zIndex === index ? element : { ...element, zIndex: index }
  )
}

/** Toggles visibility while keeping the stored layer data intact. */
export function toggleElementVisibility(element: SceneElement): SceneElement {
  return { ...element, visible: !isElementVisible(element) }
}

/** Toggles lock state while keeping the stored layer data intact. */
export function toggleElementLock(element: SceneElement): SceneElement {
  return { ...element, locked: !isElementLocked(element) }
}
