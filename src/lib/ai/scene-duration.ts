/**
 * Pure scene-duration helpers shared by the AI planners.
 *
 * The spoken pace reference (~2.6 words/second at ~5 weight units per word)
 * is ported from the film pipeline timing script. Auto timing reserves a short
 * title intro plus a tail pause around the narration, so captions and
 * voiceover are never squeezed into a shorter clip.
 */

export interface SceneTiming {
  durationSeconds: number
  titleEndSeconds: number
  narrationStartSeconds: number
  narrationEndSeconds: number
}

/** Spoken pace reference: ~2.6 words/second at ~5 weight units per word. */
export const SPEECH_WEIGHT_PER_SECOND = 13
/** Shortest sensible auto-sized scene in seconds (schema floor is 0.5). */
export const MIN_AUTO_SCENE_SECONDS = 3
/** Pause breathing room kept at the end of each auto-sized scene. */
export const AUTO_SCENE_TAIL_SECONDS = 0.4

const AUTO_TITLE_RATIO = 0.25
const AUTO_TITLE_MIN_SECONDS = 0.8
const AUTO_TITLE_MAX_SECONDS = 2
const MIN_CLIP_SECONDS = 0.2

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function roundToTenth(value: number): number {
  return Math.round(value * 10) / 10
}

/** Spoken weight: word length sum plus punctuation pauses. */
export function estimateSpeechWeight(text: string): number {
  let weight = 0

  for (const word of text.trim().split(/\s+/).filter(Boolean)) {
    weight += word.length + 1

    if (/[,;:]$/.test(word)) {
      weight += 3
    } else if (/[.?!…]$/.test(word)) {
      weight += 6
    }
  }

  return Math.max(8, weight)
}

/** Estimated seconds needed to speak the text at a comfortable pace. */
export function estimateSpeechSeconds(text: string): number {
  if (!text.trim()) {
    return 0
  }

  return estimateSpeechWeight(text) / SPEECH_WEIGHT_PER_SECOND
}

/**
 * Auto scene timing: title intro, then enough narration window for the full
 * speech estimate, plus a short tail. Returned values are rounded to 0.1s.
 */
export function resolveAutoSceneTiming(
  narrationText: string,
  maxSceneSeconds = Number.POSITIVE_INFINITY
): SceneTiming {
  const speechSeconds = estimateSpeechSeconds(narrationText)
  const hasNarration = speechSeconds > 0
  const introSeconds = hasNarration
    ? clamp(
        roundToTenth(speechSeconds * AUTO_TITLE_RATIO),
        AUTO_TITLE_MIN_SECONDS,
        AUTO_TITLE_MAX_SECONDS
      )
    : 1
  const narrationStartSeconds = hasNarration
    ? roundToTenth(introSeconds + 0.1)
    : introSeconds
  const durationSeconds = clamp(
    roundToTenth(narrationStartSeconds + speechSeconds + AUTO_SCENE_TAIL_SECONDS),
    MIN_AUTO_SCENE_SECONDS,
    Math.max(MIN_AUTO_SCENE_SECONDS, maxSceneSeconds)
  )
  const titleEndSeconds = Math.min(
    introSeconds,
    Math.max(MIN_CLIP_SECONDS, durationSeconds - 0.6)
  )
  const safeNarrationStart = Math.min(
    narrationStartSeconds,
    Math.max(MIN_CLIP_SECONDS, durationSeconds - MIN_CLIP_SECONDS)
  )

  return {
    durationSeconds,
    titleEndSeconds,
    narrationStartSeconds: safeNarrationStart,
    narrationEndSeconds: durationSeconds,
  }
}

/** Manual/fixed scene timing: cues are fitted inside the requested duration. */
export function resolveFixedSceneTiming(durationSeconds: number): SceneTiming {
  const duration = Math.max(0.5, durationSeconds)
  const titleEndSeconds = clamp(
    duration * 0.35,
    0.2,
    Math.max(0.2, duration - 0.6)
  )
  const narrationStartSeconds = Math.min(
    titleEndSeconds + 0.1,
    Math.max(0.2, duration - 0.2)
  )

  return {
    durationSeconds: duration,
    titleEndSeconds,
    narrationStartSeconds,
    narrationEndSeconds: duration,
  }
}
