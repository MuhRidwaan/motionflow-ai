import gsap from "gsap"

import type {
  SceneElement,
  SceneElementKeyframe,
} from "@/lib/database/types"
import { clamp } from "@/lib/scene-editor"
import { DEFAULT_SCENE_DURATION } from "@/lib/scene-meta"

export const MIN_POSITION_FRACTION = -2
export const MAX_POSITION_FRACTION = 3
export const MIN_ELEMENT_SCALE = 0.05
export const MAX_ELEMENT_SCALE = 10
export const MIN_ELEMENT_OPACITY = 0
export const MAX_ELEMENT_OPACITY = 1
export const MIN_ELEMENT_ROTATION = -3600
export const MAX_ELEMENT_ROTATION = 3600
export const MIN_CLIP_DURATION_MS = 200
export const KEYFRAME_SNAP_MS = 10

export interface ElementTransform {
  x: number
  y: number
  scale: number
  opacity: number
  rotation: number
}

export interface EvaluatedElementState extends ElementTransform {
  visible: boolean
  startTimeMs: number
  endTimeMs: number
}

export function resolveSceneDurationMs(durationSeconds: number): number {
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0) {
    return DEFAULT_SCENE_DURATION * 1000
  }

  return Math.max(MIN_CLIP_DURATION_MS, Math.round(durationSeconds * 1000))
}

export function resolveElementTiming(
  element: Pick<SceneElement, "startTimeMs" | "endTimeMs">,
  sceneDurationMs: number
): { startTimeMs: number; endTimeMs: number } {
  const safeDuration = Math.max(MIN_CLIP_DURATION_MS, Math.round(sceneDurationMs))
  const rawEnd = element.endTimeMs ?? safeDuration
  const endTimeMs = clamp(
    Math.round(rawEnd),
    MIN_CLIP_DURATION_MS,
    safeDuration
  )
  const rawStart = element.startTimeMs ?? 0
  const startTimeMs = clamp(
    Math.round(rawStart),
    0,
    Math.max(0, endTimeMs - MIN_CLIP_DURATION_MS)
  )

  return {
    startTimeMs,
    endTimeMs: Math.max(startTimeMs + MIN_CLIP_DURATION_MS, endTimeMs),
  }
}

export function getBaseTransform(element: SceneElement): ElementTransform {
  return {
    x: element.x,
    y: element.y,
    scale: clamp(element.scale ?? 1, MIN_ELEMENT_SCALE, MAX_ELEMENT_SCALE),
    opacity: clamp(
      element.opacity ?? 1,
      MIN_ELEMENT_OPACITY,
      MAX_ELEMENT_OPACITY
    ),
    rotation: clamp(
      element.rotation ?? 0,
      MIN_ELEMENT_ROTATION,
      MAX_ELEMENT_ROTATION
    ),
  }
}

export function sortKeyframes(
  keyframes: ReadonlyArray<SceneElementKeyframe> | undefined
): SceneElementKeyframe[] {
  if (!keyframes || keyframes.length === 0) {
    return []
  }

  return [...keyframes].sort((first, second) => first.timeMs - second.timeMs)
}

export function normalizeTimeMs(
  timeMs: number,
  sceneDurationMs: number
): number {
  const rounded = Math.round(timeMs / KEYFRAME_SNAP_MS) * KEYFRAME_SNAP_MS
  return clamp(rounded, 0, Math.max(0, Math.round(sceneDurationMs)))
}

export function findKeyframeAtTime(
  keyframes: ReadonlyArray<SceneElementKeyframe> | undefined,
  timeMs: number,
  toleranceMs = KEYFRAME_SNAP_MS / 2
): SceneElementKeyframe | null {
  if (!keyframes || keyframes.length === 0) {
    return null
  }

  let match: SceneElementKeyframe | null = null
  let bestDistance = Infinity

  for (const keyframe of keyframes) {
    const distance = Math.abs(keyframe.timeMs - timeMs)
    if (distance <= toleranceMs && distance < bestDistance) {
      match = keyframe
      bestDistance = distance
    }
  }

  return match
}

export function isElementVisibleAtTime(
  startTimeMs: number,
  endTimeMs: number,
  timeMs: number,
  sceneDurationMs: number
): boolean {
  if (timeMs < startTimeMs) {
    return false
  }

  if (endTimeMs >= sceneDurationMs) {
    return timeMs <= endTimeMs
  }

  return timeMs < endTimeMs
}

/**
 * Computes the deterministic animated state of an element at a given timestamp.
 * Both manual timeline scrubbing and playback use this exact evaluator so the
 * canvas preview never diverges from playback.
 */
export function evaluateElementAtTime(
  element: SceneElement,
  timeMs: number,
  sceneDurationMs: number
): EvaluatedElementState {
  const { startTimeMs, endTimeMs } = resolveElementTiming(
    element,
    sceneDurationMs
  )
  const visible = isElementVisibleAtTime(
    startTimeMs,
    endTimeMs,
    timeMs,
    sceneDurationMs
  )
  const base = getBaseTransform(element)
  const keyframes = sortKeyframes(element.keyframes)

  if (keyframes.length === 0) {
    return { ...base, visible, startTimeMs, endTimeMs }
  }

  if (timeMs <= keyframes[0].timeMs) {
    const first = keyframes[0]
    return {
      x: first.x,
      y: first.y,
      scale: first.scale,
      opacity: first.opacity,
      rotation: first.rotation,
      visible,
      startTimeMs,
      endTimeMs,
    }
  }

  const last = keyframes[keyframes.length - 1]
  if (timeMs >= last.timeMs) {
    return {
      x: last.x,
      y: last.y,
      scale: last.scale,
      opacity: last.opacity,
      rotation: last.rotation,
      visible,
      startTimeMs,
      endTimeMs,
    }
  }

  for (let index = 0; index < keyframes.length - 1; index += 1) {
    const current = keyframes[index]
    const next = keyframes[index + 1]

    if (timeMs >= current.timeMs && timeMs <= next.timeMs) {
      const span = next.timeMs - current.timeMs

      if (span <= 0) {
        return {
          x: next.x,
          y: next.y,
          scale: next.scale,
          opacity: next.opacity,
          rotation: next.rotation,
          visible,
          startTimeMs,
          endTimeMs,
        }
      }

      const progress = clamp((timeMs - current.timeMs) / span, 0, 1)

      return {
        x: gsap.utils.interpolate(current.x, next.x, progress),
        y: gsap.utils.interpolate(current.y, next.y, progress),
        scale: gsap.utils.interpolate(current.scale, next.scale, progress),
        opacity: gsap.utils.interpolate(current.opacity, next.opacity, progress),
        rotation: gsap.utils.interpolate(
          current.rotation,
          next.rotation,
          progress
        ),
        visible,
        startTimeMs,
        endTimeMs,
      }
    }
  }

  return { ...base, visible, startTimeMs, endTimeMs }
}

function clampTransform(transform: ElementTransform): ElementTransform {
  return {
    x: clamp(transform.x, MIN_POSITION_FRACTION, MAX_POSITION_FRACTION),
    y: clamp(transform.y, MIN_POSITION_FRACTION, MAX_POSITION_FRACTION),
    scale: clamp(transform.scale, MIN_ELEMENT_SCALE, MAX_ELEMENT_SCALE),
    opacity: clamp(transform.opacity, MIN_ELEMENT_OPACITY, MAX_ELEMENT_OPACITY),
    rotation: clamp(
      transform.rotation,
      MIN_ELEMENT_ROTATION,
      MAX_ELEMENT_ROTATION
    ),
  }
}

export function upsertKeyframeAtTime(
  element: SceneElement,
  timeMs: number,
  sceneDurationMs: number,
  patch: Partial<ElementTransform> = {}
): { element: SceneElement; keyframe: SceneElementKeyframe } {
  const snappedTimeMs = normalizeTimeMs(timeMs, sceneDurationMs)
  const existingKeyframes = sortKeyframes(element.keyframes)
  const existing = findKeyframeAtTime(existingKeyframes, snappedTimeMs)
  const evaluated = evaluateElementAtTime(element, snappedTimeMs, sceneDurationMs)
  const merged = clampTransform({
    x: patch.x ?? evaluated.x,
    y: patch.y ?? evaluated.y,
    scale: patch.scale ?? evaluated.scale,
    opacity: patch.opacity ?? evaluated.opacity,
    rotation: patch.rotation ?? evaluated.rotation,
  })

  if (existing) {
    const updatedKeyframe: SceneElementKeyframe = {
      ...existing,
      ...merged,
    }
    const nextKeyframes = existingKeyframes.map((item) =>
      item.id === existing.id ? updatedKeyframe : item
    )

    return {
      element: { ...element, keyframes: nextKeyframes },
      keyframe: updatedKeyframe,
    }
  }

  const createdKeyframe: SceneElementKeyframe = {
    id: crypto.randomUUID(),
    timeMs: snappedTimeMs,
    ...merged,
  }

  return {
    element: {
      ...element,
      keyframes: sortKeyframes([...existingKeyframes, createdKeyframe]),
    },
    keyframe: createdKeyframe,
  }
}

/**
 * Updates static properties when the element has no keyframes, or upserts a
 * keyframe at `timeMs` when animation keyframes exist.
 */
export function updateElementTransformAtTime(
  element: SceneElement,
  timeMs: number,
  sceneDurationMs: number,
  patch: Partial<ElementTransform>
): SceneElement {
  const keyframes = sortKeyframes(element.keyframes)

  if (keyframes.length === 0) {
    const merged = clampTransform({
      ...getBaseTransform(element),
      ...patch,
    })

    return {
      ...element,
      ...merged,
    }
  }

  return upsertKeyframeAtTime(element, timeMs, sceneDurationMs, patch).element
}

export function removeKeyframeFromElement(
  element: SceneElement,
  keyframeId: string
): SceneElement {
  const existingKeyframes = sortKeyframes(element.keyframes)
  const target = existingKeyframes.find((item) => item.id === keyframeId)

  if (!target) {
    return element
  }

  const remaining = existingKeyframes.filter((item) => item.id !== keyframeId)

  return {
    ...element,
    keyframes: remaining,
  }
}

export function moveKeyframeInElement(
  element: SceneElement,
  keyframeId: string,
  nextTimeMs: number,
  sceneDurationMs: number,
  snapEnabled = true
): SceneElement {
  const existingKeyframes = sortKeyframes(element.keyframes)
  const target = existingKeyframes.find((item) => item.id === keyframeId)

  if (!target) {
    return element
  }

  let candidateTimeMs = snapEnabled
    ? normalizeTimeMs(nextTimeMs, sceneDurationMs)
    : clamp(
        Math.round(nextTimeMs),
        0,
        Math.max(0, Math.round(sceneDurationMs))
      )
  const occupied = new Set(
    existingKeyframes
      .filter((item) => item.id !== keyframeId)
      .map((item) => item.timeMs)
  )

  if (occupied.has(candidateTimeMs)) {
    const direction = candidateTimeMs >= target.timeMs ? 1 : -1
    let offset = KEYFRAME_SNAP_MS

    while (offset <= sceneDurationMs) {
      const forward = clamp(
        candidateTimeMs + direction * offset,
        0,
        sceneDurationMs
      )
      if (!occupied.has(forward)) {
        candidateTimeMs = forward
        break
      }

      const backward = clamp(
        candidateTimeMs - direction * offset,
        0,
        sceneDurationMs
      )
      if (!occupied.has(backward)) {
        candidateTimeMs = backward
        break
      }

      offset += KEYFRAME_SNAP_MS
    }

    if (occupied.has(candidateTimeMs)) {
      return element
    }
  }

  const nextKeyframes = sortKeyframes(
    existingKeyframes.map((item) =>
      item.id === keyframeId ? { ...item, timeMs: candidateTimeMs } : item
    )
  )

  return {
    ...element,
    keyframes: nextKeyframes,
  }
}

export function clampElementTimingForDuration(
  element: SceneElement,
  nextDurationMs: number
): SceneElement {
  const safeDuration = Math.max(MIN_CLIP_DURATION_MS, Math.round(nextDurationMs))
  const timing = resolveElementTiming(element, safeDuration)
  const existingKeyframes = sortKeyframes(element.keyframes)

  let nextKeyframes = existingKeyframes
  if (existingKeyframes.length > 0) {
    const byTime = new Map<number, SceneElementKeyframe>()
    for (const keyframe of existingKeyframes) {
      const clampedTime = clamp(Math.round(keyframe.timeMs), 0, safeDuration)
      byTime.set(clampedTime, { ...keyframe, timeMs: clampedTime })
    }
    nextKeyframes = sortKeyframes(Array.from(byTime.values()))
  }

  return {
    ...element,
    startTimeMs: timing.startTimeMs,
    endTimeMs: timing.endTimeMs,
    keyframes: nextKeyframes,
  }
}

export function formatTimelineSeconds(timeMs: number): string {
  const seconds = Math.max(0, timeMs) / 1000
  return `${seconds.toFixed(2)}s`
}
