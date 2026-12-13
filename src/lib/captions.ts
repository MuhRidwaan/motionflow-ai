import {
  MIN_CLIP_DURATION_MS,
  resolveElementTiming,
} from "@/lib/animation"
import type {
  CaptionAnimationStyle,
  CaptionTextAlign,
  SceneCaptionElement,
} from "@/lib/database/types"
import {
  clamp,
  MAX_FONT_SIZE_RATIO,
  MIN_FONT_SIZE_RATIO,
} from "@/lib/scene-editor"

/**
 * Caption Studio keeps captions inside the normal scene-element union. A cue
 * only stores text, style, and its start/end window; word timing is derived
 * from that window on every render so no second playback loop or per-word
 * schema is needed.
 */
export const DEFAULT_CAPTION_TEXT = "Your caption here"
export const DEFAULT_CAPTION_DURATION_MS = 3000
export const DEFAULT_CAPTION_ANIMATION_STYLE: CaptionAnimationStyle = "pop-up"
export const DEFAULT_CAPTION_FONT_FAMILY = "Inter, system-ui, sans-serif"
export const DEFAULT_CAPTION_TEXT_COLOR = "#ffffff"
export const DEFAULT_CAPTION_BACKGROUND_COLOR = "#0f172a"
export const DEFAULT_CAPTION_HIGHLIGHT_COLOR = "#facc15"
export const MAX_CAPTION_TEXT_LENGTH = 2000

export interface CaptionStyleOption {
  value: CaptionAnimationStyle
  label: string
  description: string
}

export const CAPTION_ANIMATION_STYLES: readonly CaptionStyleOption[] = [
  {
    value: "pop-up",
    label: "Pop-up",
    description: "The whole cue scales and fades in at the start.",
  },
  {
    value: "karaoke",
    label: "Karaoke",
    description: "Words light up one by one as the cue plays.",
  },
  {
    value: "highlight",
    label: "Highlight",
    description: "The active word gets a highlighted background.",
  },
  {
    value: "word-by-word",
    label: "Word by word",
    description: "Words appear progressively while the cue is visible.",
  },
]

export interface CaptionFontOption {
  value: string
  label: string
}

export const CAPTION_FONT_OPTIONS: readonly CaptionFontOption[] = [
  { value: "Inter, system-ui, sans-serif", label: "Inter / Sans" },
  { value: "Georgia, 'Times New Roman', serif", label: "Georgia / Serif" },
  { value: "'Courier New', monospace", label: "Courier / Mono" },
  { value: "Impact, 'Arial Black', sans-serif", label: "Impact / Display" },
]

export const CAPTION_TEXT_ALIGN_OPTIONS: ReadonlyArray<{
  value: CaptionTextAlign
  label: string
}> = [
  { value: "left", label: "Left" },
  { value: "center", label: "Center" },
  { value: "right", label: "Right" },
]

const captionAnimationStyles = new Set<CaptionAnimationStyle>(
  CAPTION_ANIMATION_STYLES.map((option) => option.value)
)
const captionTextAligns = new Set<CaptionTextAlign>(
  CAPTION_TEXT_ALIGN_OPTIONS.map((option) => option.value)
)

export function isCaptionAnimationStyle(
  value: string
): value is CaptionAnimationStyle {
  return captionAnimationStyles.has(value as CaptionAnimationStyle)
}

export function isCaptionTextAlign(value: string): value is CaptionTextAlign {
  return captionTextAligns.has(value as CaptionTextAlign)
}

export interface CaptionCueDraft {
  text: string
  startTimeMs: number
  endTimeMs: number
}

export interface CreateCaptionElementInput {
  projectId: string
  sceneId: string
  sceneDurationMs: number
  index?: number
  text?: string
  startTimeMs?: number
  endTimeMs?: number
  animationStyle?: CaptionAnimationStyle
}

function resolveCueWindow(
  sceneDurationMs: number,
  startTimeMs?: number,
  endTimeMs?: number
): { startTimeMs: number; endTimeMs: number } {
  const safeSceneDurationMs = Math.max(
    MIN_CLIP_DURATION_MS,
    Math.round(sceneDurationMs)
  )
  const latestStartMs = Math.max(0, safeSceneDurationMs - MIN_CLIP_DURATION_MS)
  const start = clamp(
    Math.round(startTimeMs ?? 0),
    0,
    latestStartMs
  )
  const requestedEnd = endTimeMs ?? start + DEFAULT_CAPTION_DURATION_MS
  const end = clamp(
    Math.round(requestedEnd),
    start + MIN_CLIP_DURATION_MS,
    safeSceneDurationMs
  )

  return { startTimeMs: start, endTimeMs: end }
}

/**
 * Creates one bottom-centered caption cue. The window is always valid for the
 * current scene duration, so adding a cue while the playhead is at the very end
 * still produces a minimum-length clip instead of an inverted timing range.
 */
export function createCaptionElement({
  projectId,
  sceneId,
  sceneDurationMs,
  text,
  startTimeMs,
  endTimeMs,
  animationStyle = DEFAULT_CAPTION_ANIMATION_STYLE,
}: CreateCaptionElementInput): SceneCaptionElement {
  const now = new Date()
  const timing = resolveCueWindow(sceneDurationMs, startTimeMs, endTimeMs)

  return {
    id: crypto.randomUUID(),
    sceneId,
    projectId,
    type: "caption",
    text: text?.trim() || DEFAULT_CAPTION_TEXT,
    x: 0.08,
    y: 0.72,
    width: 0.84,
    height: 0.16,
    fontSize: 0.055,
    fontWeight: 700,
    fontFamily: DEFAULT_CAPTION_FONT_FAMILY,
    color: DEFAULT_CAPTION_TEXT_COLOR,
    backgroundColor: DEFAULT_CAPTION_BACKGROUND_COLOR,
    highlightColor: DEFAULT_CAPTION_HIGHLIGHT_COLOR,
    backgroundEnabled: true,
    textAlign: "center",
    animationStyle,
    ...timing,
    scale: 1,
    opacity: 1,
    rotation: 0,
    keyframes: [],
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

export function normalizeCaptionFontSize(value: number): number {
  return clamp(value, MIN_FONT_SIZE_RATIO, MAX_FONT_SIZE_RATIO)
}

function normalizeCueDraft(
  cue: CaptionCueDraft,
  sceneDurationMs: number
): CaptionCueDraft | null {
  const text = cue.text.trim().replace(/\s+/g, " ")

  if (!text) {
    return null
  }

  return {
    text: text.slice(0, MAX_CAPTION_TEXT_LENGTH),
    ...resolveCueWindow(
      sceneDurationMs,
      cue.startTimeMs,
      cue.endTimeMs
    ),
  }
}

/**
 * Builds caption cue drafts from a plain transcript. Sentences are grouped into
 * readable chunks and the chosen time range is distributed by character weight.
 * This is the browser-safe fallback when no speech model or audio is available.
 */
export function buildCaptionCuesFromTranscript(
  transcript: string,
  rangeStartMs: number,
  rangeEndMs: number,
  sceneDurationMs: number
): CaptionCueDraft[] {
  const normalized = transcript.trim().replace(/\s+/g, " ")

  if (!normalized) {
    return []
  }

  const window = resolveCueWindow(sceneDurationMs, rangeStartMs, rangeEndMs)
  const totalDurationMs = window.endTimeMs - window.startTimeMs
  const maxCues = Math.max(
    1,
    Math.floor(totalDurationMs / MIN_CLIP_DURATION_MS)
  )
  const chunks = splitTranscriptIntoCueTexts(normalized, maxCues)

  if (chunks.length === 0) {
    return []
  }

  const weights = chunks.map((chunk) =>
    Math.max(1, chunk.replace(/\s/g, "").length)
  )
  const totalWeight = weights.reduce((total, weight) => total + weight, 0)
  let remainingWeight = totalWeight
  let cursor = window.startTimeMs
  const cues: CaptionCueDraft[] = []

  chunks.forEach((text, index) => {
    const isLast = index === chunks.length - 1
    const minForRest = (chunks.length - index - 1) * MIN_CLIP_DURATION_MS
    const weight = weights[index]
    const idealDuration =
      remainingWeight > 0
        ? Math.round((weight / remainingWeight) * (window.endTimeMs - cursor))
        : MIN_CLIP_DURATION_MS

    const endTimeMs = isLast
      ? window.endTimeMs
      : clamp(
          cursor + idealDuration,
          cursor + MIN_CLIP_DURATION_MS,
          Math.max(
            cursor + MIN_CLIP_DURATION_MS,
            window.endTimeMs - minForRest
          )
        )

    cues.push({ text, startTimeMs: cursor, endTimeMs })
    cursor = endTimeMs
    remainingWeight -= weight
  })

  return cues
    .map((cue) => normalizeCueDraft(cue, sceneDurationMs))
    .filter((cue): cue is CaptionCueDraft => cue !== null)
}

/**
 * Splits a transcript into caption-sized chunks. Short sentences merge with the
 * previous cue, while long sentences break at word boundaries. `maxCues` keeps
 * every generated cue at least as long as the timeline minimum clip.
 */
export function splitTranscriptIntoCueTexts(
  transcript: string,
  maxCues = Number.POSITIVE_INFINITY,
  maxChars = 84
): string[] {
  const sentences = transcript
    .trim()
    .replace(/\s+/g, " ")
    .match(/[^.!?…]+[.!?…]*/g)

  if (!sentences) {
    return []
  }

  const chunks: string[] = []

  for (const rawSentence of sentences) {
    let remaining = rawSentence.trim()

    while (remaining.length > 0) {
      if (remaining.length <= maxChars) {
        const previous = chunks[chunks.length - 1]
        const merged = previous ? `${previous} ${remaining}` : remaining

        if (previous && merged.length <= maxChars) {
          chunks[chunks.length - 1] = merged
        } else {
          chunks.push(remaining)
        }

        break
      }

      let breakAt = remaining.lastIndexOf(" ", maxChars)

      if (breakAt <= 0) {
        breakAt = maxChars
      }

      chunks.push(remaining.slice(0, breakAt).trim())
      remaining = remaining.slice(breakAt).trim()
    }
  }

  return mergeChunksToLimit(chunks, maxCues)
}

function mergeChunksToLimit(chunks: string[], maxCount: number): string[] {
  if (!Number.isFinite(maxCount) || chunks.length <= maxCount) {
    return chunks
  }

  const merged = [...chunks]

  while (merged.length > maxCount) {
    let smallestIndex = 0
    let smallestLength = Number.POSITIVE_INFINITY

    for (let index = 0; index < merged.length - 1; index += 1) {
      const combinedLength = merged[index].length + merged[index + 1].length

      if (combinedLength < smallestLength) {
        smallestLength = combinedLength
        smallestIndex = index
      }
    }

    merged.splice(
      smallestIndex,
      2,
      `${merged[smallestIndex]} ${merged[smallestIndex + 1]}`
    )
  }

  return merged
}

export interface CaptionWordTiming {
  index: number
  word: string
  startTimeMs: number
  endTimeMs: number
}

export function splitCaptionWords(text: string): string[] {
  return text.trim().split(/\s+/).filter(Boolean)
}

/**
 * Deterministically derives per-word timings inside a cue. Longer words get a
 * proportionally larger share of the cue, which reads naturally for both
 * karaoke and word-by-word styles without storing extra data.
 */
export function buildCaptionWordTimings(
  text: string,
  startTimeMs: number,
  endTimeMs: number
): CaptionWordTiming[] {
  const words = splitCaptionWords(text)

  if (words.length === 0) {
    return []
  }

  const safeStartMs = Math.max(0, Math.round(startTimeMs))
  const safeEndMs = Math.max(safeStartMs + words.length, Math.round(endTimeMs))
  const weights = words.map((word) =>
    Math.max(1, word.replace(/[^\p{L}\p{N}]/gu, "").length)
  )
  const totalWeight = weights.reduce((total, weight) => total + weight, 0)
  let remainingWeight = totalWeight
  let cursor = safeStartMs

  return words.map((word, index) => {
    const isLast = index === words.length - 1
    const weight = weights[index]
    const idealDuration =
      remainingWeight > 0
        ? Math.round((weight / remainingWeight) * (safeEndMs - cursor))
        : 1
    const end = isLast
      ? safeEndMs
      : Math.min(
          safeEndMs - (words.length - index - 1),
          Math.max(cursor + 1, cursor + idealDuration)
        )
    const timing = {
      index,
      word,
      startTimeMs: cursor,
      endTimeMs: end,
    }

    cursor = end
    remainingWeight -= weight

    return timing
  })
}

export function getActiveCaptionWordIndex(
  timings: readonly CaptionWordTiming[],
  playheadMs: number
): number {
  let activeIndex = -1

  for (const timing of timings) {
    if (playheadMs >= timing.startTimeMs) {
      activeIndex = timing.index
    } else {
      break
    }
  }

  return activeIndex
}

export function hexToRgba(color: string, alpha: number): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim())

  if (!match) {
    return `rgba(15, 23, 42, ${alpha})`
  }

  const value = Number.parseInt(match[1], 16)
  const red = (value >> 16) & 255
  const green = (value >> 8) & 255
  const blue = value & 255

  return `rgba(${red}, ${green}, ${blue}, ${alpha})`
}

export interface CaptionCueTiming {
  startTimeMs: number
  endTimeMs: number
}

/** Returns the cue window used by the canvas renderer and timeline. */
export function resolveCaptionCueTiming(
  element: SceneCaptionElement,
  sceneDurationMs: number
): CaptionCueTiming {
  const timing = resolveElementTiming(element, sceneDurationMs)

  return {
    startTimeMs: timing.startTimeMs,
    endTimeMs: timing.endTimeMs,
  }
}

/* -------------------------------------------------------------------------- */
/* Browser speech recognition (optional, no model download)                    */
/* -------------------------------------------------------------------------- */

interface SpeechRecognitionAlternativeLike {
  transcript: string
  confidence: number
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean
  readonly length: number
  [index: number]: SpeechRecognitionAlternativeLike
}

interface SpeechRecognitionResultListLike {
  readonly length: number
  [index: number]: SpeechRecognitionResultLike
}

interface SpeechRecognitionEventLike {
  resultIndex: number
  results: SpeechRecognitionResultListLike
}

interface SpeechRecognitionErrorEventLike {
  error: string
  message?: string
}

interface SpeechRecognitionLike {
  continuous: boolean
  interimResults: boolean
  lang: string
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike

export interface CaptionSpeechSession {
  start: () => void
  stop: () => void
  abort: () => void
}

export interface CreateCaptionSpeechSessionOptions {
  lang?: string
  continuous?: boolean
  interimResults?: boolean
  onResult: (text: string, isFinal: boolean) => void
  onError: (message: string) => void
  onEnd: () => void
}

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") {
    return null
  }

  const scope = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }

  return scope.SpeechRecognition ?? scope.webkitSpeechRecognition ?? null
}

export function isCaptionSpeechSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null
}

export function describeCaptionSpeechError(error: string): string {
  switch (error) {
    case "not-allowed":
    case "service-not-allowed":
      return "Microphone permission was denied. Allow microphone access and try again."
    case "audio-capture":
      return "No microphone was found. Check your browser/OS input device."
    case "network":
      return "Browser speech recognition needs a network connection for its speech service. Type the transcript manually instead."
    case "no-speech":
      return "No speech was detected. Try again or type the transcript manually."
    case "aborted":
      return "Speech recognition was stopped."
    default:
      return "Browser speech recognition is unavailable right now. Type the transcript manually instead."
  }
}

/**
 * Wraps the browser SpeechRecognition API behind a small, typed session.
 * Unsupported browsers or microphone failures return a friendly error instead
 * of throwing, so the transcript fallback path always remains usable.
 */
export function createCaptionSpeechSession(
  options: CreateCaptionSpeechSessionOptions
): CaptionSpeechSession | null {
  const Recognition = getSpeechRecognitionConstructor()

  if (!Recognition) {
    return null
  }

  const recognition = new Recognition()
  recognition.continuous = options.continuous ?? true
  recognition.interimResults = options.interimResults ?? true
  recognition.lang = options.lang ?? "en-US"

  recognition.onresult = (event) => {
    let interimTranscript = ""
    let finalTranscript = ""

    for (
      let index = event.resultIndex;
      index < event.results.length;
      index += 1
    ) {
      const result = event.results[index]

      if (!result || result.length === 0) {
        continue
      }

      const alternative = result[0]

      if (!alternative) {
        continue
      }

      if (result.isFinal) {
        finalTranscript += alternative.transcript
      } else {
        interimTranscript += alternative.transcript
      }
    }

    if (finalTranscript) {
      options.onResult(finalTranscript.trim(), true)
    }

    if (interimTranscript) {
      options.onResult(interimTranscript.trim(), false)
    }
  }

  recognition.onerror = (event) => {
    options.onError(describeCaptionSpeechError(event.error))
  }

  recognition.onend = () => {
    options.onEnd()
  }

  return {
    start: () => {
      try {
        recognition.start()
      } catch {
        options.onError(
          "Speech recognition is already running. Stop it before starting again."
        )
      }
    },
    stop: () => {
      try {
        recognition.stop()
      } catch {
        // Stop can throw when recognition already ended; nothing to do.
      }
    },
    abort: () => {
      try {
        recognition.abort()
      } catch {
        // Abort is best-effort cleanup.
      }
    },
  }
}
