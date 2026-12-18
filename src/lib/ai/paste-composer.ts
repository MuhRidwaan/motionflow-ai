import { buildCaptionCuesFromTranscript } from "@/lib/captions"
import type { AnimationPresetId } from "@/lib/animation"
import type { CaptionAnimationStyle, CharacterId } from "@/lib/database/types"
import { DEFAULT_BACKGROUND_OVERLAY } from "@/lib/scene-backgrounds"
import { MAX_SCENE_DURATION } from "@/lib/scene-meta"

import {
  AI_GENERATION_MAX_ELEMENTS_PER_SCENE,
  AI_GENERATION_MAX_SCENES,
  AI_SCENE_PALETTE,
  aiGeneratedPlanSchema,
  buildAiCharacterForScene,
  detectNarrativeLanguage,
  limitText,
  resolveAiCameraMotionForScene,
  resolvePrimaryCharacterId,
  resolveTitleAnimationForTone,
  toSeconds,
  type AiGeneratedElement,
  type AiGeneratedPlan,
  type AiGeneratedScene,
  type AiGenerationTone,
  type NarrativeLanguage,
} from "./ai-generation"

/**
 * Paste composer: turns a pasted idea/script/article into a validated plan
 * entirely in the browser. No LLM call is made for this mode, so pasting
 * external content costs no tokens. The output reuses the exact plan schema
 * the prompt mode produces, so apply/voiceover/timeline paths are unchanged.
 *
 * Splitting rules are ported from the proven film pipeline skill scripts:
 * - one scene per idea (sentence groups), in order, with no sentence dropped
 *   or duplicated;
 * - bracket performance tags ([excited], [short pause]) are removed;
 * - speaker labels ("A:", "Rid:") are dropped while their text is kept;
 * - scene duration comes from word weight (word length + punctuation bonus,
 *   ~2.6 spoken words per second), not forced to be uniform.
 */

export const PASTE_COMPOSER_MAX_TEXT_CHARS = 8000
export const PASTE_COMPOSER_MIN_TEXT_CHARS = 40

/** Spoken pace reference: ~2.6 words/second at ~5 weight units per word. */
const WEIGHT_PER_SECOND = 13
/** Shortest sensible scene in seconds (schema floor is 0.5). */
const MIN_SCENE_SECONDS = 3
/** Pause breathing room kept at the end of each scene. */
const SCENE_TAIL_SECONDS = 0.4
/** Title display window before narration starts. */
const TITLE_WINDOW_RATIO = 0.35

const bracketTagPattern = /\[[^\]\n]*\]/g
const speakerLabelPattern = /^[A-Za-zÀ-ÿ0-9 '_-]{1,24}:\s*/
const abbreviationPattern =
  /\b(?:Mr|Mrs|Ms|Dr|Prof|dkk|dll|dsb|dst|dll\.|dll|No|vs|jl|Jl|H|Rd|Ir|St|Mag)\.$/

const captionStyles: CaptionAnimationStyle[] = [
  "pop-up",
  "karaoke",
  "highlight",
  "word-by-word",
]

export interface ComposePlanFromPastedTextInput {
  text: string
  /** Optional scene count override; defaults to "auto" from the text weight. */
  sceneCount?: number
  /** Optional per-scene duration override in seconds. */
  sceneDurationSeconds?: number
  includeCaptions: boolean
  includeVoiceover: boolean
  includeCharacter?: boolean
  characterId?: "auto" | CharacterId
  titleAnimation?: "auto" | AnimationPresetId
  tone?: AiGenerationTone
}

interface Sentence {
  text: string
  /** Spoken weight: word length sum + punctuation pauses. */
  weight: number
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

/** Removes bracket performance tags and speaker labels, normalizes spaces. */
export function cleanPastedText(raw: string): string {
  let text = raw
    .replace(/\r\n/g, "\n")
    .replace(bracketTagPattern, " ")
    .replace(/[ \t]+/g, " ")

  const lines: string[] = []

  for (const line of text.split("\n")) {
    const cleanedLine = line.replace(speakerLabelPattern, "").trim()
    lines.push(cleanedLine)
  }

  text = lines.join("\n")
  text = text.replace(/\n{2,}/g, "\n")
  text = text.replace(/\s+/g, " ").trim()

  return text
}

/** Splits cleaned text into sentences, keeping abbreviations intact. */
function splitSentences(text: string): string[] {
  const sentences: string[] = []
  const paragraphs = text.split(/\n+/)

  for (const paragraph of paragraphs.length
    ? paragraphs
    : [text]) {
    const chars = Array.from(paragraph)
    let buffer = ""

    const flush = () => {
      const value = buffer.trim()
      buffer = ""

      if (value) {
        sentences.push(value)
      }
    }

    for (let index = 0; index < chars.length; index += 1) {
      const char = chars[index]
      buffer += char

      if (char !== "." && char !== "?" && char !== "!" && char !== "…") {
        continue
      }

      const next = chars[index + 1]
      const endsSentence =
        next === undefined || next === " " || next === '"'

      if (
        char === "." &&
        (abbreviationPattern.test(buffer.trimEnd()) || !endsSentence)
      ) {
        continue
      }

      flush()
    }

    flush()
  }

  return sentences.filter((sentence) => sentence.length > 0)
}

function sentenceWeight(sentence: string): number {
  let weight = 0

  for (const word of sentence.split(/\s+/).filter(Boolean)) {
    weight += word.length + 1

    if (/[,;:]$/.test(word)) {
      weight += 3
    } else if (/[.?!…]$/.test(word)) {
      weight += 6
    }
  }

  return Math.max(8, weight)
}

function sentencesFromCleanedText(text: string): Sentence[] {
  return splitSentences(text).map((sentence) => ({
    text: sentence,
    weight: sentenceWeight(sentence),
  }))
}

/** Groups sentences into ordered scenes so the text is covered exactly once. */
function groupSentencesIntoScenes(
  sentences: Sentence[],
  sceneCount: number
): Sentence[][] {
  const target = clamp(Math.round(sceneCount), 1, AI_GENERATION_MAX_SCENES)
  const groups: Sentence[][] = Array.from({ length: target }, () => [])
  const totalWeight = sentences.reduce(
    (total, sentence) => total + sentence.weight,
    0
  )
  const idealSceneWeight = totalWeight / target
  let groupIndex = 0

  for (const sentence of sentences) {
    const remainingGroups = target - groupIndex
    const currentWeight = groups[groupIndex].reduce(
      (total, entry) => total + entry.weight,
      0
    )

    // Move to the next group when the current one is full and every remaining
    // group can still receive at least one sentence.
    const shouldAdvance =
      currentWeight >= idealSceneWeight * 0.72 &&
      remainingGroups > 1 &&
      sentences.length - groups.flat().length >= remainingGroups

    if (shouldAdvance) {
      groupIndex = Math.min(groupIndex + 1, target - 1)
    }

    groups[groupIndex].push(sentence)
  }

  // Fill any trailing empty groups by rebalancing from the fullest ones.
  for (let index = target - 1; index >= 0; index -= 1) {
    if (groups[index].length > 0) {
      continue
    }

    let donorIndex = index - 1

    while (donorIndex >= 0 && groups[donorIndex].length < 2) {
      donorIndex -= 1
    }

    if (donorIndex < 0) {
      donorIndex = groups.findIndex((group) => group.length > 1)
    }

    if (donorIndex >= 0 && donorIndex !== index) {
      const donor = groups[donorIndex]
      groups[index] = [donor.pop() as Sentence]
    }
  }

  return groups.filter((group) => group.length > 0)
}

/** Auto scene count from total spoken weight, clamped to the plan maximum. */
function autoSceneCount(totalWeight: number): number {
  const totalSeconds = totalWeight / WEIGHT_PER_SECOND

  return clamp(Math.round(totalSeconds / 8), 1, AI_GENERATION_MAX_SCENES)
}

function sceneDurationSeconds(weight: number): number {
  const seconds = weight / WEIGHT_PER_SECOND + SCENE_TAIL_SECONDS

  return clamp(
    Math.round(seconds * 10) / 10,
    MIN_SCENE_SECONDS,
    MAX_SCENE_DURATION
  )
}

function sentenceTitle(text: string): string {
  const compact = text.replace(/\s+/g, " ").trim()
  const withoutTerminalPunctuation = compact.replace(/[.!?…]+$/, "")

  return limitText(withoutTerminalPunctuation || compact, 120)
}

function buildSceneElements(input: {
  sceneTitle: string
  narrationText: string
  durationSeconds: number
  includeCaptions: boolean
  sceneIndex: number
}): AiGeneratedElement[] {
  const { durationSeconds } = input
  const durationMs = Math.round(durationSeconds * 1000)
  const titleEndSeconds = clamp(
    durationSeconds * TITLE_WINDOW_RATIO,
    0.2,
    Math.max(0.2, durationSeconds - 0.6)
  )
  const narrationStartSeconds = Math.min(
    titleEndSeconds + 0.1,
    Math.max(0.2, durationSeconds - 0.2)
  )
  const elements: AiGeneratedElement[] = [
    {
      type: "text",
      placement: "title",
      text: input.sceneTitle,
      startSeconds: 0,
      endSeconds: toSeconds(titleEndSeconds * 1000),
    },
  ]

  if (input.includeCaptions) {
    const cues = buildCaptionCuesFromTranscript(
      input.narrationText,
      Math.round(narrationStartSeconds * 1000),
      durationMs,
      durationMs
    )

    cues.forEach((cue, cueIndex) => {
      elements.push({
        type: "caption",
        placement: "caption",
        text: limitText(cue.text, 200),
        startSeconds: toSeconds(cue.startTimeMs),
        endSeconds: toSeconds(cue.endTimeMs),
        animationStyle:
          captionStyles[(input.sceneIndex + cueIndex) % captionStyles.length],
      })
    })
  } else {
    elements.push({
      type: "text",
      placement: "subtitle",
      text: limitText(input.narrationText, 200),
      startSeconds: toSeconds(narrationStartSeconds * 1000),
      endSeconds: toSeconds(durationMs),
    })
  }

  return elements.slice(0, AI_GENERATION_MAX_ELEMENTS_PER_SCENE * 2)
}

function narrationWindow(durationSeconds: number): {
  narrationStartSeconds: number
  narrationEndSeconds: number
} {
  const titleEndSeconds = clamp(
    durationSeconds * TITLE_WINDOW_RATIO,
    0.2,
    Math.max(0.2, durationSeconds - 0.6)
  )
  const narrationStartSeconds = Math.min(
    titleEndSeconds + 0.1,
    Math.max(0.2, durationSeconds - 0.2)
  )

  return {
    narrationStartSeconds: toSeconds(narrationStartSeconds * 1000),
    narrationEndSeconds: toSeconds(durationSeconds * 1000),
  }
}

interface ToneDescriptorInput {
  language: NarrativeLanguage
  tone?: AiGenerationTone
}

function toneDescriptor({ language, tone }: ToneDescriptorInput): string {
  const isIndonesian = language === "id"

  if (isIndonesian) {
    return tone === "energetic"
      ? "berenergi"
      : tone === "cinematic"
        ? "sinematik"
        : "jelas"
  }

  return tone === "energetic"
    ? "high-energy"
    : tone === "cinematic"
      ? "cinematic"
      : "clear"
}

function planTitle(language: NarrativeLanguage, subject: string): string {
  return limitText(
    language === "id"
      ? `${subject} — narasi dari naskah tempel`
      : `${subject} — narration from pasted text`,
    120
  )
}

function planSummary(
  language: NarrativeLanguage,
  subject: string,
  sceneCount: number,
  tone: ToneDescriptorInput["tone"]
): string {
  const descriptor = toneDescriptor({ language, tone })

  if (language === "id") {
    return limitText(
      `Draf ${descriptor} dari naskah yang ditempel, disusun menjadi ${sceneCount} adegan berurutan; teks asli dipertahankan sebagai narasi tanpa memanggil layanan AI.`,
      1000
    )
  }

  return limitText(
    `A ${descriptor} draft composed from pasted text as ${sceneCount} sequential scenes; the original text is preserved as narration without calling any AI service.`,
    1000
  )
}

export function composePlanFromPastedText(
  input: ComposePlanFromPastedTextInput
): AiGeneratedPlan {
  const cleaned = cleanPastedText(input.text)

  if (cleaned.length < PASTE_COMPOSER_MIN_TEXT_CHARS) {
    throw new Error(
      "Paste at least a few sentences so the composer can split the draft into scenes."
    )
  }

  const language: NarrativeLanguage = detectNarrativeLanguage(cleaned)
  const sentences = sentencesFromCleanedText(cleaned)

  if (sentences.length === 0) {
    throw new Error(
      "The pasted text could not be split into sentences. Try punctuation or paragraphs."
    )
  }

  const totalWeight = sentences.reduce(
    (total, sentence) => total + sentence.weight,
    0
  )
  const requestedScenes = clamp(
    input.sceneCount && input.sceneCount > 0
      ? Math.round(input.sceneCount)
      : autoSceneCount(totalWeight),
    1,
    AI_GENERATION_MAX_SCENES
  )
  const groups = groupSentencesIntoScenes(sentences, requestedScenes)
  const scenes: AiGeneratedScene[] = []
  const includeCharacter = input.includeCharacter !== false
  const tone = input.tone ?? "clear"
  const primaryCharacter = resolvePrimaryCharacterId(
    cleaned,
    input.characterId ?? "auto"
  )
  const titleAnimation = resolveTitleAnimationForTone(
    tone,
    input.titleAnimation ?? "auto"
  )

  for (const [index, group] of groups.entries()) {
    const narrationText = limitText(
      group.map((sentence) => sentence.text).join(" "),
      600
    )
    const groupWeight = group.reduce(
      (total, sentence) => total + sentence.weight,
      0
    )
    const durationSeconds = input.sceneDurationSeconds
      ? clamp(
          Math.round(input.sceneDurationSeconds * 10) / 10,
          0.5,
          MAX_SCENE_DURATION
        )
      : sceneDurationSeconds(groupWeight)
    const sceneTitle = sentenceTitle(group[0]?.text ?? narrationText)
    const paletteEntry = AI_SCENE_PALETTE[index % AI_SCENE_PALETTE.length]
    const window = narrationWindow(durationSeconds)

    scenes.push({
      title: sceneTitle,
      summary: limitText(narrationText, 600),
      durationSeconds,
      backgroundColor: paletteEntry.background,
      backgroundPresetId: paletteEntry.backgroundPresetId,
      backgroundOverlay: DEFAULT_BACKGROUND_OVERLAY,
      cameraMotion: resolveAiCameraMotionForScene(
        tone,
        index,
        groups.length
      ),
      narration: narrationText,
      narrationStartSeconds: window.narrationStartSeconds,
      narrationEndSeconds: window.narrationEndSeconds,
      titleAnimation,
      ...(includeCharacter
        ? {
            character: buildAiCharacterForScene({
              characterId: primaryCharacter,
              sceneIndex: index,
              totalScenes: groups.length,
              tone,
              talking: Boolean(narrationText.trim()),
            }),
          }
        : {}),
      elements: buildSceneElements({
        sceneTitle,
        narrationText,
        durationSeconds,
        includeCaptions: input.includeCaptions,
        sceneIndex: index,
      }),
    })
  }

  const subject = sentenceTitle(sentences[0]?.text ?? cleaned)

  return aiGeneratedPlanSchema.parse({
    title: planTitle(language, subject),
    summary: planSummary(
      language,
      subject,
      scenes.length,
      input.tone ?? "clear"
    ),
    scenes,
  })
}
