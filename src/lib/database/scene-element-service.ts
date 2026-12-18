import {
  MAX_ELEMENT_OPACITY,
  MAX_ELEMENT_ROTATION,
  MAX_ELEMENT_SCALE,
  MAX_POSITION_FRACTION,
  MIN_CLIP_DURATION_MS,
  MIN_ELEMENT_OPACITY,
  MIN_ELEMENT_ROTATION,
  MIN_ELEMENT_SCALE,
  MIN_POSITION_FRACTION,
  isKeyframeEasing,
  resolveElementTiming,
  resolveSceneDurationMs,
  sortKeyframes,
} from "../animation"
import {
  isCharacterEffect,
  isCharacterExpression,
  isCharacterFacing,
  isCharacterId,
  isCharacterPose,
} from "../characters"
import { mediaFileExists } from "../media/opfs-storage"
import {
  isCaptionAnimationStyle,
  isCaptionTextAlign,
} from "../captions"
import {
  DEFAULT_BACKGROUND_OVERLAY,
  DEFAULT_SCENE_BACKGROUND_PRESET_ID,
  clampBackgroundOverlay,
  isSceneBackgroundMode,
  isSceneBackgroundPresetId,
  isSceneCameraMotion,
} from "../scene-backgrounds"
import { createAudioElement, createImageElement, createVideoElement, normalizeLayerStack } from "../scene-editor"
import {
  MAX_CANVAS_SIZE,
  MAX_SCENE_DURATION,
  MIN_CANVAS_SIZE,
  resolveSceneCanvasSize,
} from "../scene-meta"
import { db } from "./db"
import type {
  Asset,
  Scene,
  SceneAudioElement,
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneElement,
  SceneElementKeyframe,
  SceneImageElement,
  SceneVideoElement,
} from "./types"

const hexColorPattern = /^#[0-9a-f]{6}$/i
const allowedFontWeights = new Set([400, 500, 600, 700])
export const MAX_ELEMENTS = 100
const MAX_TEXT_LENGTH = 2000

export interface SaveSceneEditorInput {
  projectId: string
  sceneId: string
  backgroundColor: string
  backgroundMode?: SceneBackgroundMode
  backgroundPresetId?: SceneBackgroundPresetId | null
  backgroundAssetId?: string | null
  backgroundOverlay?: number
  cameraMotion?: SceneCameraMotion
  canvasWidth: number
  canvasHeight: number
  duration?: number
  elements: SceneElement[]
}

export interface SaveSceneEditorResult {
  scene: Scene
  elements: SceneElement[]
}

function requireNumber(value: number, label: string): number {
  if (!Number.isFinite(value)) {
    throw new Error(`${label} must be a valid number.`)
  }

  return value
}

function normalizeRange(
  value: number,
  min: number,
  max: number,
  label: string
): number {
  const number = requireNumber(value, label)

  if (number < min || number > max) {
    throw new Error(`${label} must be between ${min} and ${max}.`)
  }

  return number
}

function normalizeSceneDuration(duration: number): number {
  const value = requireNumber(duration, "Scene duration")

  if (value <= 0) {
    throw new Error("Scene duration must be greater than 0 seconds.")
  }

  if (value > MAX_SCENE_DURATION) {
    throw new Error(
      `Scene duration must be ${MAX_SCENE_DURATION} seconds or less.`
    )
  }

  return value
}

function normalizeElementFraction(value: number, label: string): number {
  const number = requireNumber(value, label)

  if (number <= 0 || number > 1) {
    throw new Error(`${label} must be greater than 0 and at most 1.`)
  }

  return number
}

function normalizeCanvasDimension(value: number, label: string): number {
  const number = Math.round(requireNumber(value, label))

  if (number < MIN_CANVAS_SIZE || number > MAX_CANVAS_SIZE) {
    throw new Error(
      `${label} must be between ${MIN_CANVAS_SIZE} and ${MAX_CANVAS_SIZE} pixels.`
    )
  }

  return number
}

function normalizeBackgroundColor(color: string): string {
  const value = color.trim().toLowerCase()

  if (!hexColorPattern.test(value)) {
    throw new Error("Background color must be a hex value like #ffffff.")
  }

  return value
}

function normalizeBackgroundMode(
  mode: SceneBackgroundMode
): SceneBackgroundMode {
  if (!isSceneBackgroundMode(mode)) {
    throw new Error("Background mode is not supported.")
  }

  return mode
}

interface NormalizeContext {
  sceneId: string
  projectId: string
  sceneDurationMs: number
  now: Date
  assetsById: Map<string, Asset>
  existingById: Map<string, SceneElement>
}

function normalizeKeyframes(
  keyframes: SceneElementKeyframe[] | undefined,
  sceneDurationMs: number
): SceneElementKeyframe[] {
  if (!keyframes || keyframes.length === 0) {
    return []
  }

  const normalizedByTime = new Map<number, SceneElementKeyframe>()

  for (const keyframe of keyframes) {
    const id = keyframe.id?.trim() || crypto.randomUUID()
    const timeMs = Math.round(
      normalizeRange(keyframe.timeMs, 0, sceneDurationMs, "Keyframe time")
    )

    normalizedByTime.set(timeMs, {
      id,
      timeMs,
      x: normalizeRange(
        keyframe.x,
        MIN_POSITION_FRACTION,
        MAX_POSITION_FRACTION,
        "Keyframe X"
      ),
      y: normalizeRange(
        keyframe.y,
        MIN_POSITION_FRACTION,
        MAX_POSITION_FRACTION,
        "Keyframe Y"
      ),
      scale: normalizeRange(
        keyframe.scale,
        MIN_ELEMENT_SCALE,
        MAX_ELEMENT_SCALE,
        "Keyframe scale"
      ),
      opacity: normalizeRange(
        keyframe.opacity,
        MIN_ELEMENT_OPACITY,
        MAX_ELEMENT_OPACITY,
        "Keyframe opacity"
      ),
      rotation: normalizeRange(
        keyframe.rotation,
        MIN_ELEMENT_ROTATION,
        MAX_ELEMENT_ROTATION,
        "Keyframe rotation"
      ),
      ...(keyframe.easing && isKeyframeEasing(keyframe.easing)
        ? { easing: keyframe.easing }
        : {}),
    })
  }

  return sortKeyframes(Array.from(normalizedByTime.values()))
}

function normalizeElement(
  element: SceneElement,
  index: number,
  context: NormalizeContext
): SceneElement {
  const id = element.id?.trim()

  if (!id) {
    throw new Error("Every canvas element needs an ID.")
  }

  const x = normalizeRange(
    element.x,
    MIN_POSITION_FRACTION,
    MAX_POSITION_FRACTION,
    "Element X"
  )
  const y = normalizeRange(
    element.y,
    MIN_POSITION_FRACTION,
    MAX_POSITION_FRACTION,
    "Element Y"
  )
  const width = normalizeElementFraction(element.width, "Element width")
  const height = normalizeElementFraction(element.height, "Element height")
  const scale = normalizeRange(
    element.scale ?? 1,
    MIN_ELEMENT_SCALE,
    MAX_ELEMENT_SCALE,
    "Element scale"
  )
  const opacity = normalizeRange(
    element.opacity ?? 1,
    MIN_ELEMENT_OPACITY,
    MAX_ELEMENT_OPACITY,
    "Element opacity"
  )
  const rotation = normalizeRange(
    element.rotation ?? 0,
    MIN_ELEMENT_ROTATION,
    MAX_ELEMENT_ROTATION,
    "Element rotation"
  )
  const timing = resolveElementTiming(
    {
      startTimeMs: element.startTimeMs,
      endTimeMs: element.endTimeMs,
    },
    Math.max(MIN_CLIP_DURATION_MS, context.sceneDurationMs)
  )
  const keyframes = normalizeKeyframes(
    element.keyframes,
    context.sceneDurationMs
  )
  const existing = context.existingById.get(id)
  const base = {
    id,
    sceneId: context.sceneId,
    projectId: context.projectId,
    x,
    y,
    width,
    height,
    scale,
    opacity,
    rotation,
    startTimeMs: timing.startTimeMs,
    endTimeMs: timing.endTimeMs,
    keyframes,
    zIndex: index,
    visible: element.visible !== false,
    locked: element.locked === true,
    createdAt: existing?.createdAt ?? new Date(context.now.getTime() + index),
    updatedAt: context.now,
  }

  if (element.type === "text") {
    const text = element.text.trim()

    if (!text) {
      throw new Error("Text elements cannot be empty.")
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(
        `Text elements must be ${MAX_TEXT_LENGTH} characters or fewer.`
      )
    }

    const fontSize = requireNumber(element.fontSize, "Font size")

    if (fontSize <= 0 || fontSize > 0.5) {
      throw new Error("Font size must be a fraction of the canvas width.")
    }

    if (!allowedFontWeights.has(element.fontWeight)) {
      throw new Error("Unsupported font weight.")
    }

    const color = element.color.trim().toLowerCase()

    if (!hexColorPattern.test(color)) {
      throw new Error("Text color must be a hex value like #111827.")
    }

    const textAlign =
      element.textAlign && isCaptionTextAlign(element.textAlign)
        ? element.textAlign
        : "left"
    const backgroundColor =
      element.backgroundColor &&
      hexColorPattern.test(element.backgroundColor.trim().toLowerCase())
        ? element.backgroundColor.trim().toLowerCase()
        : "#0f172a"

    return {
      ...base,
      type: "text",
      text,
      fontSize,
      fontWeight: element.fontWeight,
      color,
      textAlign,
      backgroundColor,
      backgroundEnabled: element.backgroundEnabled === true,
    }
  }

  if (element.type === "character") {
    const characterId = isCharacterId(element.characterId)
      ? element.characterId
      : "raka"
    const pose = isCharacterPose(element.pose) ? element.pose : "diam"
    const expression = isCharacterExpression(element.expression)
      ? element.expression
      : "senang"
    const facing = isCharacterFacing(element.facing) ? element.facing : "front"
    const effect = isCharacterEffect(element.effect) ? element.effect : "none"
    const speechBubble = element.speechBubble?.trim().slice(0, 140)

    return {
      ...base,
      type: "character",
      characterId,
      pose,
      expression,
      facing,
      effect,
      talking: element.talking === true,
      ...(speechBubble ? { speechBubble } : {}),
    }
  }

  if (element.type === "caption") {
    const text = element.text.trim()

    if (!text) {
      throw new Error("Caption cues cannot be empty.")
    }

    if (text.length > MAX_TEXT_LENGTH) {
      throw new Error(
        `Caption cues must be ${MAX_TEXT_LENGTH} characters or fewer.`
      )
    }

    const fontSize = requireNumber(element.fontSize, "Caption font size")

    if (fontSize <= 0 || fontSize > 0.5) {
      throw new Error("Caption font size must be a fraction of the canvas width.")
    }

    if (!allowedFontWeights.has(element.fontWeight)) {
      throw new Error("Unsupported caption font weight.")
    }

    const fontFamily = element.fontFamily.trim()

    if (!fontFamily || fontFamily.length > 160) {
      throw new Error("Caption font family is invalid.")
    }

    const color = element.color.trim().toLowerCase()
    const backgroundColor = element.backgroundColor.trim().toLowerCase()
    const highlightColor = element.highlightColor.trim().toLowerCase()

    if (!hexColorPattern.test(color)) {
      throw new Error("Caption text color must be a hex value like #ffffff.")
    }

    if (!hexColorPattern.test(backgroundColor)) {
      throw new Error(
        "Caption background color must be a hex value like #0f172a."
      )
    }

    if (!hexColorPattern.test(highlightColor)) {
      throw new Error(
        "Caption highlight color must be a hex value like #facc15."
      )
    }

    if (!isCaptionAnimationStyle(element.animationStyle)) {
      throw new Error("Unsupported caption animation style.")
    }

    if (!isCaptionTextAlign(element.textAlign)) {
      throw new Error("Unsupported caption text alignment.")
    }

    return {
      ...base,
      type: "caption",
      text,
      fontSize,
      fontWeight: element.fontWeight,
      fontFamily,
      color,
      backgroundColor,
      highlightColor,
      backgroundEnabled: element.backgroundEnabled !== false,
      textAlign: element.textAlign,
      animationStyle: element.animationStyle,
    }
  }

  const asset = context.assetsById.get(element.assetId)

  if (element.type === "video") {
    if (
      !asset ||
      asset.type !== "video" ||
      asset.projectId !== context.projectId
    ) {
      throw new Error(
        "A video element references media that is not available in this project."
      )
    }

    return {
      ...base,
      type: "video",
      assetId: asset.id,
      volume: normalizeRange(
        element.volume ?? 1,
        0,
        1,
        "Video volume"
      ),
      // Missing/legacy values are treated as muted, matching the factory.
      muted: element.muted !== false,
      solo: element.solo === true,
    }
  }

  if (element.type === "audio") {
    if (
      !asset ||
      asset.type !== "audio" ||
      asset.projectId !== context.projectId
    ) {
      throw new Error(
        "An audio element references media that is not available in this project."
      )
    }

    return {
      ...base,
      type: "audio",
      assetId: asset.id,
      volume: normalizeRange(
        element.volume ?? 1,
        0,
        1,
        "Audio volume"
      ),
      // Missing/legacy values are treated as unmuted, matching the factory.
      muted: element.muted === true,
      solo: element.solo === true,
    }
  }

  if (!asset || asset.type !== "image" || asset.projectId !== context.projectId) {
    throw new Error(
      "An image element references media that is not available in this project."
    )
  }

  return {
    ...base,
    type: "image",
    assetId: asset.id,
  }
}

export async function getSceneElements(
  sceneId: string
): Promise<SceneElement[]> {
  const elements = await db.sceneElements
    .where("sceneId")
    .equals(sceneId)
    .toArray()

  return normalizeLayerStack(elements)
}

async function verifyMediaAssetAvailable(
  projectId: string,
  assetId: string
): Promise<Asset> {
  const asset = await db.assets.get(assetId)

  if (!asset || asset.projectId !== projectId) {
    throw new Error("The selected media could not be found in this project.")
  }

  const fileExists = await mediaFileExists(asset.storagePath)

  if (!fileExists) {
    throw new Error(
      `"${asset.name}" is missing from local browser storage (OPFS). Upload it again to use it in a scene.`
    )
  }

  return asset
}

/**
 * Confirms an image asset exists in Dexie for the given project and that its
 * backing file is still readable in OPFS.
 */
export async function verifyImageAssetAvailable(
  projectId: string,
  assetId: string
): Promise<Asset> {
  const asset = await verifyMediaAssetAvailable(projectId, assetId)

  if (asset.type !== "image") {
    throw new Error("The selected media is not an image file.")
  }

  return asset
}

/**
 * Confirms a video asset exists in Dexie for the given project and that its
 * backing OPFS file is still readable before it becomes a canvas layer.
 */
export async function verifyVideoAssetAvailable(
  projectId: string,
  assetId: string
): Promise<Asset> {
  const asset = await verifyMediaAssetAvailable(projectId, assetId)

  if (asset.type !== "video") {
    throw new Error("The selected media is not a video file.")
  }

  return asset
}

/**
 * Confirms an audio asset exists in Dexie for the given project and that its
 * backing OPFS file is still readable before it becomes an audio layer.
 */
export async function verifyAudioAssetAvailable(
  projectId: string,
  assetId: string
): Promise<Asset> {
  const asset = await verifyMediaAssetAvailable(projectId, assetId)

  if (asset.type !== "audio") {
    throw new Error("The selected media is not an audio file.")
  }

  return asset
}

/**
 * Appends selected project media (images, videos, and audio) directly into a
 * saved scene so picking files from the project Media Library works end-to-end
 * without leaving orphaned metadata behind.
 */
export async function addMediaAssetsToScene(
  projectId: string,
  sceneId: string,
  assetIds: string[]
): Promise<Array<SceneImageElement | SceneVideoElement | SceneAudioElement>> {
  const uniqueAssetIds = Array.from(new Set(assetIds))

  if (uniqueAssetIds.length === 0) {
    throw new Error("Select at least one media file to add to the scene.")
  }

  const [project, scene] = await Promise.all([
    db.projects.get(projectId),
    db.scenes.get(sceneId),
  ])

  if (!project || !scene || scene.projectId !== projectId) {
    throw new Error("Scene not found in this project.")
  }

  const verifiedAssets = await Promise.all(
    uniqueAssetIds.map((assetId) =>
      verifyMediaAssetAvailable(projectId, assetId)
    )
  )
  const canvas = resolveSceneCanvasSize(scene, project.videoRatio)

  return db.transaction(
    "rw",
    db.projects,
    db.scenes,
    db.sceneElements,
    async () => {
      const currentScene = await db.scenes.get(sceneId)

      if (!currentScene || currentScene.projectId !== projectId) {
        throw new Error("Scene not found in this project.")
      }

      const existingElements = await db.sceneElements
        .where("sceneId")
        .equals(sceneId)
        .toArray()

      if (existingElements.length + verifiedAssets.length > MAX_ELEMENTS) {
        throw new Error(
          `A scene can contain at most ${MAX_ELEMENTS} canvas elements.`
        )
      }

      const maxCreatedAt = existingElements.reduce(
        (latest, element) => Math.max(latest, element.createdAt.getTime()),
        0
      )
      const baseTime = Math.max(Date.now(), maxCreatedAt + 1)

      const newElements = verifiedAssets.map((asset, index) => {
        const sceneDurationMs = resolveSceneDurationMs(currentScene.duration)
        const element =
          asset.type === "video"
            ? createVideoElement({
                projectId,
                sceneId,
                asset,
                canvasWidth: canvas.width,
                canvasHeight: canvas.height,
                sceneDurationMs,
              })
            : asset.type === "audio"
              ? createAudioElement({
                  projectId,
                  sceneId,
                  asset,
                  sceneDurationMs,
                })
              : createImageElement({
                  projectId,
                  sceneId,
                  asset,
                  canvasWidth: canvas.width,
                  canvasHeight: canvas.height,
                  sceneDurationMs,
                })
        const timestamp = new Date(baseTime + index)

        return {
          ...element,
          zIndex: existingElements.length + index,
          createdAt: timestamp,
          updatedAt: timestamp,
        }
      })

      const now = new Date()

      await db.sceneElements.bulkAdd(newElements)
      await db.scenes.update(sceneId, { updatedAt: now })
      await db.projects.update(projectId, { updatedAt: now })

      return newElements
    }
  )
}

/**
 * Persists the whole editor document for one scene in a single transaction:
 * scene canvas settings, plus a diff of the element rows. Images are validated
 * against the asset table and the project boundary, so an element can never
 * point at another project's media.
 */
export async function saveSceneEditor({
  projectId,
  sceneId,
  backgroundColor,
  backgroundMode,
  backgroundPresetId,
  backgroundAssetId,
  backgroundOverlay,
  cameraMotion,
  canvasWidth,
  canvasHeight,
  duration,
  elements,
}: SaveSceneEditorInput): Promise<SaveSceneEditorResult> {
  if (elements.length > MAX_ELEMENTS) {
    throw new Error(
      `A scene can contain at most ${MAX_ELEMENTS} canvas elements.`
    )
  }

  const ids = new Set<string>()

  for (const element of elements) {
    if (ids.has(element.id)) {
      throw new Error("Duplicate canvas elements are not allowed.")
    }

    ids.add(element.id)
  }

  const color = normalizeBackgroundColor(backgroundColor)
  const width = normalizeCanvasDimension(canvasWidth, "Canvas width")
  const height = normalizeCanvasDimension(canvasHeight, "Canvas height")
  const normalizedDuration =
    duration !== undefined ? normalizeSceneDuration(duration) : undefined

  const sceneSnapshot = await db.scenes.get(sceneId)

  if (!sceneSnapshot || sceneSnapshot.projectId !== projectId) {
    throw new Error("Scene not found in this project.")
  }

  const nextBackgroundMode =
    backgroundMode !== undefined
      ? normalizeBackgroundMode(backgroundMode)
      : isSceneBackgroundMode(sceneSnapshot.backgroundMode)
        ? sceneSnapshot.backgroundMode
        : "solid"

  let nextBackgroundPresetId: SceneBackgroundPresetId | undefined
  if (nextBackgroundMode === "preset") {
    const candidate =
      backgroundPresetId === undefined
        ? sceneSnapshot.backgroundPresetId
        : backgroundPresetId

    if (candidate === null || candidate === undefined) {
      nextBackgroundPresetId = DEFAULT_SCENE_BACKGROUND_PRESET_ID
    } else if (isSceneBackgroundPresetId(candidate)) {
      nextBackgroundPresetId = candidate
    } else {
      throw new Error("Background preset is not supported.")
    }
  }

  const requestedBackgroundAssetId =
    backgroundAssetId === undefined
      ? undefined
      : backgroundAssetId === null
        ? null
        : backgroundAssetId.trim() || null
  let nextBackgroundAssetId: string | undefined

  if (nextBackgroundMode === "image") {
    const candidate =
      requestedBackgroundAssetId === undefined
        ? (sceneSnapshot.backgroundAssetId ?? null)
        : requestedBackgroundAssetId

    if (!candidate) {
      throw new Error(
        "Choose an image from the project media library for the background."
      )
    }

    // Validated outside the Dexie transaction because OPFS reads must not
    // interleave with an open transaction.
    await verifyImageAssetAvailable(projectId, candidate)
    nextBackgroundAssetId = candidate
  }

  const nextBackgroundOverlay =
    backgroundOverlay === undefined
      ? typeof sceneSnapshot.backgroundOverlay === "number"
        ? clampBackgroundOverlay(sceneSnapshot.backgroundOverlay)
        : DEFAULT_BACKGROUND_OVERLAY
      : clampBackgroundOverlay(backgroundOverlay)

  let nextCameraMotion: SceneCameraMotion = isSceneCameraMotion(
    sceneSnapshot.cameraMotion
  )
    ? sceneSnapshot.cameraMotion
    : "none"

  if (cameraMotion !== undefined) {
    if (!isSceneCameraMotion(cameraMotion)) {
      throw new Error("Camera motion is not supported.")
    }

    nextCameraMotion = cameraMotion
  }

  const now = new Date()

  return db.transaction(
    "rw",
    db.projects,
    db.scenes,
    db.sceneElements,
    db.assets,
    async () => {
      const scene = await db.scenes.get(sceneId)

      if (!scene || scene.projectId !== projectId) {
        throw new Error("Scene not found in this project.")
      }

      const nextDuration = normalizedDuration ?? scene.duration
      const sceneDurationMs = resolveSceneDurationMs(nextDuration)

      const existingElements = await db.sceneElements
        .where("sceneId")
        .equals(sceneId)
        .toArray()
      const existingById = new Map(
        existingElements.map((element) => [element.id, element])
      )

      const storedElements = await db.sceneElements.bulkGet(
        elements.map((element) => element.id)
      )

      for (const stored of storedElements) {
        if (stored && stored.sceneId !== sceneId) {
          throw new Error("A canvas element belongs to another scene.")
        }
      }

      const assetIds = Array.from(
        new Set([
          ...elements
            .filter(
              (
                element
              ): element is
                | SceneImageElement
                | SceneVideoElement
                | SceneAudioElement =>
                element.type === "image" ||
                element.type === "video" ||
                element.type === "audio"
            )
            .map((element) => element.assetId),
          ...(nextBackgroundAssetId ? [nextBackgroundAssetId] : []),
        ])
      )
      const assets = await db.assets.bulkGet(assetIds)
      const assetsById = new Map<string, Asset>()

      for (const asset of assets) {
        if (asset) {
          assetsById.set(asset.id, asset)
        }
      }

      if (nextBackgroundAssetId) {
        const backgroundAsset = assetsById.get(nextBackgroundAssetId)

        if (
          !backgroundAsset ||
          backgroundAsset.type !== "image" ||
          backgroundAsset.projectId !== projectId
        ) {
          throw new Error(
            "The background image is not available in this project."
          )
        }
      }

      const prepared = elements.map((element, index) =>
        normalizeElement(element, index, {
          sceneId,
          projectId,
          sceneDurationMs,
          now,
          assetsById,
          existingById,
        })
      )

      const removedIds = existingElements
        .filter((element) => !ids.has(element.id))
        .map((element) => element.id)

      if (removedIds.length > 0) {
        await db.sceneElements.bulkDelete(removedIds)
      }

      if (prepared.length > 0) {
        await db.sceneElements.bulkPut(prepared)
      }

      await db.scenes.update(sceneId, {
        backgroundColor: color,
        backgroundMode: nextBackgroundMode,
        backgroundPresetId: nextBackgroundPresetId,
        backgroundAssetId: nextBackgroundAssetId,
        backgroundOverlay: nextBackgroundOverlay,
        cameraMotion: nextCameraMotion,
        canvasWidth: width,
        canvasHeight: height,
        duration: nextDuration,
        updatedAt: now,
      })
      await db.projects.update(projectId, { updatedAt: now })

      return {
        scene: {
          ...scene,
          backgroundColor: color,
          backgroundMode: nextBackgroundMode,
          backgroundPresetId: nextBackgroundPresetId,
          backgroundAssetId: nextBackgroundAssetId,
          backgroundOverlay: nextBackgroundOverlay,
          cameraMotion: nextCameraMotion,
          canvasWidth: width,
          canvasHeight: height,
          duration: nextDuration,
          updatedAt: now,
        },
        elements: prepared,
      }
    }
  )
}
