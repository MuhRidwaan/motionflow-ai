import gsap from "gsap"

import type {
  KeyframeEasing,
  SceneElement,
  SceneElementKeyframe,
} from "@/lib/database/types"
import { clamp } from "@/lib/scene-editor"
import { DEFAULT_SCENE_DURATION } from "@/lib/scene-meta"

export const KEYFRAME_EASINGS: ReadonlyArray<{
  value: KeyframeEasing
  label: string
}> = [
  { value: "linear", label: "Linear" },
  { value: "ease-out", label: "Ease out" },
  { value: "ease-in-out", label: "Ease in-out" },
  { value: "back-out", label: "Pop / Back out" },
]

const keyframeEasingSet = new Set<KeyframeEasing>(
  KEYFRAME_EASINGS.map((item) => item.value)
)

export function isKeyframeEasing(value: string): value is KeyframeEasing {
  return keyframeEasingSet.has(value as KeyframeEasing)
}

const easeCache = new Map<KeyframeEasing, (value: number) => number>([
  ["linear", (value) => value],
  ["ease-out", gsap.parseEase("power3.out")],
  ["ease-in-out", gsap.parseEase("power2.inOut")],
  ["back-out", gsap.parseEase("back.out(1.45)")],
])

function resolveEasedProgress(
  progress: number,
  easing: KeyframeEasing | undefined
): number {
  const fn = (easing && easeCache.get(easing)) || easeCache.get("linear")!
  return fn(clamp(progress, 0, 1))
}

export const ANIMATION_PRESET_IDS = [
  "none",
  "pop-bounce",
  "slide-up",
  "slide-left",
  "slide-right",
  "zoom-in",
  "zoom-out",
  "zoom-in-out",
  "pan-left",
  "pan-right",
  "float",
  "fade",
] as const

export type AnimationPresetId = (typeof ANIMATION_PRESET_IDS)[number]

const animationPresetIdSet = new Set<string>(ANIMATION_PRESET_IDS)

export function isAnimationPresetId(
  value: unknown
): value is AnimationPresetId {
  return typeof value === "string" && animationPresetIdSet.has(value)
}

export const ANIMATION_PRESETS: ReadonlyArray<{
  value: AnimationPresetId
  label: string
  description: string
}> = [
  { value: "none", label: "None (static)", description: "Remove keyframes." },
  {
    value: "pop-bounce",
    label: "Pop bounce",
    description: "Snappy overshoot pop-in and smooth exit.",
  },
  {
    value: "slide-up",
    label: "Slide up",
    description: "Rises into frame with ease-out.",
  },
  {
    value: "slide-right",
    label: "Slide from left",
    description: "Enters from the left into position.",
  },
  {
    value: "slide-left",
    label: "Slide from right",
    description: "Enters from the right into position.",
  },
  {
    value: "zoom-in",
    label: "Zoom in",
    description: "Smooth scale-in with subtle drift.",
  },
  {
    value: "zoom-out",
    label: "Zoom out",
    description: "Starts large and settles back to normal size.",
  },
  {
    value: "zoom-in-out",
    label: "Zoom pulse (in-out)",
    description: "Keeps pulsing gently between normal and enlarged.",
  },
  {
    value: "pan-left",
    label: "Pan left",
    description: "Drifts smoothly across the frame to the left.",
  },
  {
    value: "pan-right",
    label: "Pan right",
    description: "Drifts smoothly across the frame to the right.",
  },
  {
    value: "float",
    label: "Float",
    description: "Gentle floating bob for lively characters.",
  },
  {
    value: "fade",
    label: "Fade",
    description: "Clean opacity fade in and out.",
  },
]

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

      const rawProgress = clamp((timeMs - current.timeMs) / span, 0, 1)
      const progress = resolveEasedProgress(rawProgress, current.easing)

      return {
        x: gsap.utils.interpolate(current.x, next.x, progress),
        y: gsap.utils.interpolate(current.y, next.y, progress),
        scale: clamp(
          gsap.utils.interpolate(current.scale, next.scale, progress),
          MIN_ELEMENT_SCALE,
          MAX_ELEMENT_SCALE
        ),
        opacity: clamp(
          gsap.utils.interpolate(current.opacity, next.opacity, progress),
          MIN_ELEMENT_OPACITY,
          MAX_ELEMENT_OPACITY
        ),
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

export interface BuildPresetKeyframesOptions {
  /** Override clip start in ms (defaults to element timing). */
  startTimeMs?: number
  /** Override clip end in ms (defaults to element timing). */
  endTimeMs?: number
  /** Keep visible at the end of the clip instead of fading out (useful for hosts). */
  holdAtEnd?: boolean
}

function makeKeyframe(
  timeMs: number,
  sceneDurationMs: number,
  transform: ElementTransform,
  easing?: KeyframeEasing
): SceneElementKeyframe {
  return {
    id: crypto.randomUUID(),
    timeMs: normalizeTimeMs(timeMs, sceneDurationMs),
    ...clampTransform(transform),
    ...(easing ? { easing } : {}),
  }
}

/**
 * Builds a deterministic entrance + settle + optional exit keyframe sequence
 * for any element based on its resting base transform.
 */
export function buildPresetKeyframes(
  element: SceneElement,
  preset: AnimationPresetId,
  sceneDurationMs: number,
  options: BuildPresetKeyframesOptions = {}
): SceneElementKeyframe[] {
  if (preset === "none") {
    return []
  }

  const timing = resolveElementTiming(element, sceneDurationMs)
  const startMs = clamp(
    Math.round(options.startTimeMs ?? timing.startTimeMs),
    0,
    Math.max(0, sceneDurationMs - MIN_CLIP_DURATION_MS)
  )
  const endMs = clamp(
    Math.round(options.endTimeMs ?? timing.endTimeMs),
    startMs + MIN_CLIP_DURATION_MS,
    Math.max(MIN_CLIP_DURATION_MS, Math.round(sceneDurationMs))
  )
  const clipDuration = Math.max(MIN_CLIP_DURATION_MS, endMs - startMs)
  const rest = getBaseTransform(element)
  const holdAtEnd = options.holdAtEnd === true

  const dedupeKeyframes = (
    frames: SceneElementKeyframe[]
  ): SceneElementKeyframe[] => {
    const byTime = new Map<number, SceneElementKeyframe>()
    for (const keyframe of frames) {
      byTime.set(keyframe.timeMs, keyframe)
    }
    return sortKeyframes(Array.from(byTime.values()))
  }

  if (
    preset === "zoom-in-out" ||
    preset === "pan-left" ||
    preset === "pan-right" ||
    preset === "float"
  ) {
    const at = (fraction: number) => startMs + clipDuration * fraction
    const frames: SceneElementKeyframe[] = []

    if (preset === "zoom-in-out") {
      frames.push(
        makeKeyframe(
          startMs,
          sceneDurationMs,
          { ...rest, scale: rest.scale * 0.94, opacity: 0 },
          "back-out"
        ),
        makeKeyframe(at(0.18), sceneDurationMs, rest, "ease-in-out"),
        makeKeyframe(
          at(0.38),
          sceneDurationMs,
          { ...rest, scale: rest.scale * 1.12 },
          "ease-in-out"
        ),
        makeKeyframe(at(0.58), sceneDurationMs, rest, "ease-in-out"),
        makeKeyframe(
          at(0.78),
          sceneDurationMs,
          { ...rest, scale: rest.scale * 1.08 },
          "ease-in-out"
        )
      )

      if (holdAtEnd) {
        frames.push(makeKeyframe(endMs, sceneDurationMs, rest))
      } else {
        frames.push(
          makeKeyframe(at(0.9), sceneDurationMs, rest, "ease-in-out"),
          makeKeyframe(endMs, sceneDurationMs, { ...rest, opacity: 0 })
        )
      }
    } else if (preset === "pan-left" || preset === "pan-right") {
      const direction = preset === "pan-left" ? 1 : -1
      const startX = rest.x + 0.05 * direction
      const endX = rest.x - 0.05 * direction
      const lerpX = (fraction: number) => startX + (endX - startX) * fraction

      frames.push(
        makeKeyframe(
          startMs,
          sceneDurationMs,
          { ...rest, x: startX, opacity: 0 },
          "ease-out"
        ),
        makeKeyframe(
          at(0.18),
          sceneDurationMs,
          { ...rest, x: lerpX(0.12), opacity: 1 },
          "linear"
        ),
        makeKeyframe(
          at(0.88),
          sceneDurationMs,
          { ...rest, x: lerpX(0.86), opacity: 1 },
          "ease-in-out"
        ),
        makeKeyframe(endMs, sceneDurationMs, {
          ...rest,
          x: endX,
          opacity: holdAtEnd ? 1 : 0,
        })
      )
    } else {
      frames.push(
        makeKeyframe(
          startMs,
          sceneDurationMs,
          { ...rest, y: rest.y + 0.01, opacity: 0 },
          "ease-out"
        ),
        makeKeyframe(
          at(0.16),
          sceneDurationMs,
          { ...rest, y: rest.y - 0.005, opacity: 1 },
          "ease-in-out"
        ),
        makeKeyframe(
          at(0.42),
          sceneDurationMs,
          { ...rest, y: rest.y - 0.03 },
          "ease-in-out"
        ),
        makeKeyframe(
          at(0.68),
          sceneDurationMs,
          { ...rest, y: rest.y + 0.02 },
          "ease-in-out"
        ),
        makeKeyframe(
          at(0.88),
          sceneDurationMs,
          { ...rest, y: rest.y - 0.01, opacity: 1 },
          "ease-in-out"
        )
      )
      frames.push(
        holdAtEnd
          ? makeKeyframe(endMs, sceneDurationMs, rest)
          : makeKeyframe(endMs, sceneDurationMs, { ...rest, opacity: 0 })
      )
    }

    return dedupeKeyframes(frames)
  }

  const enterDuration = Math.min(
    preset === "zoom-in" || preset === "zoom-out" ? 500 : 400,
    Math.max(120, Math.round(clipDuration * 0.38))
  )
  const enterEndMs = startMs + enterDuration
  const exitDuration =
    !options.holdAtEnd && clipDuration >= 750
      ? Math.min(260, Math.round(clipDuration * 0.22))
      : 0
  const exitStartMs = endMs - exitDuration

  let entryTransform: ElementTransform = { ...rest, opacity: 0 }
  let entryEasing: KeyframeEasing = "ease-out"
  let exitTransform: ElementTransform = { ...rest, opacity: 0 }

  if (preset === "pop-bounce") {
    entryTransform = {
      ...rest,
      y: rest.y + 0.04,
      scale: Math.max(0.6, rest.scale * 0.68),
      opacity: 0,
      rotation: rest.rotation - 2,
    }
    entryEasing = "back-out"
    exitTransform = {
      ...rest,
      y: rest.y - 0.025,
      scale: Math.max(0.75, rest.scale * 0.92),
      opacity: 0,
    }
  } else if (preset === "slide-up") {
    entryTransform = {
      ...rest,
      y: rest.y + 0.08,
      scale: Math.max(0.85, rest.scale * 0.95),
      opacity: 0,
    }
    entryEasing = "ease-out"
    exitTransform = {
      ...rest,
      y: rest.y - 0.04,
      opacity: 0,
    }
  } else if (preset === "slide-left") {
    entryTransform = {
      ...rest,
      x: rest.x + 0.14,
      opacity: 0,
    }
    entryEasing = "ease-out"
    exitTransform = {
      ...rest,
      x: rest.x - 0.06,
      opacity: 0,
    }
  } else if (preset === "slide-right") {
    entryTransform = {
      ...rest,
      x: rest.x - 0.14,
      opacity: 0,
    }
    entryEasing = "ease-out"
    exitTransform = {
      ...rest,
      x: rest.x + 0.06,
      opacity: 0,
    }
  } else if (preset === "zoom-in") {
    entryTransform = {
      ...rest,
      scale: Math.max(0.65, rest.scale * 0.8),
      opacity: 0,
    }
    entryEasing = "ease-out"
    exitTransform = {
      ...rest,
      scale: rest.scale * 1.04,
      opacity: 0,
    }
  } else if (preset === "zoom-out") {
    entryTransform = {
      ...rest,
      scale: rest.scale * 1.32,
      opacity: 0,
    }
    entryEasing = "ease-out"
    exitTransform = {
      ...rest,
      scale: rest.scale * 0.92,
      opacity: 0,
    }
  } else {
    entryTransform = { ...rest, opacity: 0 }
    entryEasing = "ease-in-out"
    exitTransform = { ...rest, opacity: 0 }
  }

  const keyframes: SceneElementKeyframe[] = [
    makeKeyframe(startMs, sceneDurationMs, entryTransform, entryEasing),
    makeKeyframe(
      enterEndMs,
      sceneDurationMs,
      rest,
      exitDuration > 0 ? "linear" : undefined
    ),
  ]

  if (exitDuration > 0 && exitStartMs > enterEndMs + KEYFRAME_SNAP_MS) {
    keyframes.push(
      makeKeyframe(exitStartMs, sceneDurationMs, rest, "ease-in-out"),
      makeKeyframe(endMs, sceneDurationMs, exitTransform)
    )
  }

  // Deduplicate identical snapped timestamps while keeping order.
  return dedupeKeyframes(keyframes)
}
