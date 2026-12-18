import { readMediaMetadata } from "@/lib/media/media-metadata"
import { getErrorMessage } from "@/lib/errors"

import type { AiGenerationTone } from "./ai-generation"
import { synthesizePiperSpeech } from "./piper-tts"

/**
 * Voiceover generation for the AI studio.
 *
 * Engine priority: neural Piper voice in the browser (free, offline after the
 * one-time model download) → optional remote TTS endpoint → deterministic
 * formant synth fallback. Nothing is ever sent to a server unless the endpoint
 * is configured, and provider responses are validated as audio before they
 * reach OPFS/Dexie.
 */

export const MAX_VOICEOVER_SECONDS = 120
export const MAX_REMOTE_VOICEOVER_BYTES = 20 * 1024 * 1024

const SAMPLE_RATE = 22050
const MIN_VOICEOVER_SECONDS = 0.2

const remoteVoiceEndpoint =
  process.env.NEXT_PUBLIC_AI_VOICE_ENDPOINT?.trim() ?? ""

export type VoiceoverEngine = "local" | "remote" | "piper"

export interface VoiceoverClip {
  file: File
  extension: string
  mimeType: string
  durationSeconds: number
  engine: VoiceoverEngine
  notice: string
}

export interface GenerateVoiceoverInput {
  text: string
  durationSeconds: number
  tone: AiGenerationTone
}

interface AudioFormat {
  extension: string
  mimeType: string
}

const remoteAudioFormats: Record<string, AudioFormat> = {
  "audio/wav": { extension: "wav", mimeType: "audio/wav" },
  "audio/wave": { extension: "wav", mimeType: "audio/wav" },
  "audio/x-wav": { extension: "wav", mimeType: "audio/wav" },
  "audio/mpeg": { extension: "mp3", mimeType: "audio/mpeg" },
  "audio/mp3": { extension: "mp3", mimeType: "audio/mpeg" },
  "audio/ogg": { extension: "ogg", mimeType: "audio/ogg" },
  "audio/webm": { extension: "webm", mimeType: "audio/webm" },
  "audio/mp4": { extension: "m4a", mimeType: "audio/mp4" },
  "audio/x-m4a": { extension: "m4a", mimeType: "audio/mp4" },
}

export function getAiVoiceEngineLabel(): string {
  if (remoteVoiceEndpoint) {
    return "Remote TTS configured"
  }

  return "Piper neural voice (free, offline)"
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

type VowelKey = "a" | "e" | "i" | "o" | "u" | "x"
type OnsetType = "none" | "plosive" | "fricative" | "nasal" | "liquid"

interface Syllable {
  vowel: VowelKey
  onset: OnsetType
  weight: number
  gapAfterMs: number
}

interface VowelFormants {
  f1: number
  f2: number
  f3: number
}

const vowelFormants: Record<VowelKey, VowelFormants> = {
  a: { f1: 730, f2: 1090, f3: 2440 },
  e: { f1: 530, f2: 1840, f3: 2480 },
  i: { f1: 270, f2: 2290, f3: 3010 },
  o: { f1: 570, f2: 840, f3: 2410 },
  u: { f1: 300, f2: 870, f3: 2240 },
  x: { f1: 500, f2: 1500, f3: 2500 },
}

const vowelLetters = new Set(["a", "e", "i", "o", "u", "y", "x"])
const plosiveLetters = new Set(["p", "t", "k", "b", "d", "g", "q"])
const fricativeLetters = new Set(["s", "z", "f", "v", "h", "x", "c", "j"])
const nasalLetters = new Set(["m", "n"])
const liquidLetters = new Set(["l", "r", "w"])

function classifyOnset(letter: string): OnsetType {
  if (!letter) {
    return "none"
  }

  if (plosiveLetters.has(letter)) {
    return "plosive"
  }

  if (fricativeLetters.has(letter)) {
    return "fricative"
  }

  if (nasalLetters.has(letter)) {
    return "nasal"
  }

  if (liquidLetters.has(letter)) {
    return "liquid"
  }

  return "none"
}

function mapVowel(letter: string): VowelKey {
  if (letter === "y") {
    return "i"
  }

  if (letter === "a" || letter === "e" || letter === "i" || letter === "o" || letter === "u") {
    return letter
  }

  return "x"
}

function punctuationPause(token: string): number {
  if (token === "." || token === "?" || token === "!") {
    return 150
  }

  if (token === "," || token === ";" || token === ":") {
    return 90
  }

  return 0
}

/**
 * Coarse grapheme-to-syllable conversion. It is intentionally small: the local
 * engine is a deterministic placeholder voice for offline use, not a full TTS
 * model. The resulting cadence still follows the narration text.
 */
function buildSyllables(text: string): Syllable[] {
  const tokens = text.toLowerCase().match(/[a-z]+(?:'[a-z]+)?|[.,!?;:]/g) ?? []

  if (tokens.length === 0) {
    return [
      {
        vowel: "x",
        onset: "none",
        weight: 1,
        gapAfterMs: 40,
      },
    ]
  }

  const syllables: Syllable[] = []
  let lastWordEnded = false

  for (const token of tokens) {
    if (!/^[a-z]/.test(token)) {
      const pause = punctuationPause(token)

      if (pause > 0) {
        const last = syllables[syllables.length - 1]

        if (last) {
          last.gapAfterMs = Math.max(last.gapAfterMs, pause)
        }
      }

      continue
    }

    const letters = token.replace(/[^a-z]/g, "")

    if (!letters) {
      continue
    }

    const groups: Array<{ index: number; length: number; letter: string }> = []
    let cursor = 0

    while (cursor < letters.length) {
      if (!vowelLetters.has(letters[cursor])) {
        cursor += 1
        continue
      }

      let end = cursor

      while (end < letters.length && vowelLetters.has(letters[end])) {
        end += 1
      }

      groups.push({
        index: cursor,
        length: end - cursor,
        letter: letters[cursor],
      })
      cursor = end
    }

    if (groups.length === 0) {
      syllables.push({
        vowel: "x",
        onset: classifyOnset(letters[0]),
        weight: Math.max(0.8, letters.length / 3),
        gapAfterMs: 35,
      })
      lastWordEnded = true
      continue
    }

    groups.forEach((group, index) => {
      const onsetLetter = group.index > 0 ? letters[group.index - 1] : ""
      const isLastInWord = index === groups.length - 1

      syllables.push({
        vowel: mapVowel(group.letter),
        onset: onsetLetter ? classifyOnset(onsetLetter) : "none",
        weight:
          1 +
          (group.length > 1 ? 0.35 : 0) +
          (index === 0 ? 0.2 : 0) +
          (isLastInWord ? 0.1 : 0),
        gapAfterMs: isLastInWord ? 40 : 6,
      })
    })

    lastWordEnded = true
  }

  if (!lastWordEnded && syllables.length === 0) {
    syllables.push({
      vowel: "x",
      onset: "none",
      weight: 1,
      gapAfterMs: 40,
    })
  }

  return syllables
}

function attackReleaseEnvelope(
  index: number,
  count: number,
  attackSeconds: number,
  releaseSeconds: number
): number {
  const attackSamples = Math.max(1, Math.min(count * 0.4, attackSeconds * SAMPLE_RATE))
  const releaseSamples = Math.max(1, Math.min(count * 0.5, releaseSeconds * SAMPLE_RATE))
  let gain = 1

  if (index < attackSamples) {
    gain = index / attackSamples
  }

  const remaining = count - 1 - index

  if (remaining < releaseSamples) {
    gain = Math.min(gain, remaining / releaseSamples)
  }

  return Math.max(0, gain)
}

function resonate(
  source: Float32Array,
  frequency: number,
  bandwidth: number
): Float32Array {
  const output = new Float32Array(source.length)
  const r = Math.exp((-Math.PI * bandwidth) / SAMPLE_RATE)
  const theta = (2 * Math.PI * frequency) / SAMPLE_RATE
  const a1 = 2 * r * Math.cos(theta)
  const a2 = -r * r
  const normalization =
    (1 - r) *
    Math.sqrt(1 - 2 * r * Math.cos(2 * theta) + r * r)
  let y1 = 0
  let y2 = 0

  for (let index = 0; index < source.length; index += 1) {
    const value = normalization * source[index] + a1 * y1 + a2 * y2
    y2 = y1
    y1 = value
    output[index] = value
  }

  return output
}

function renderVowel(
  output: Float32Array,
  startSample: number,
  sampleCount: number,
  vowel: VowelKey,
  pitch: number,
  gain: number
): void {
  if (sampleCount <= 0) {
    return
  }

  const count = Math.min(sampleCount, output.length - startSample)

  if (count <= 0) {
    return
  }

  const formants = vowelFormants[vowel]
  const source = new Float32Array(count)
  let phase = Math.random()

  for (let index = 0; index < count; index += 1) {
    const time = index / SAMPLE_RATE
    const vibrato = 1 + 0.02 * Math.sin(time * 2 * Math.PI * 5.5)
    phase += (pitch * vibrato) / SAMPLE_RATE

    if (phase >= 1) {
      phase -= 1
    }

    // A glottal pulse train made almost no audible vowel energy between
    // pulses: the narrow formant filters decayed to silence within a few
    // milliseconds, so the noise bursts were the only audible part ("cek
    // cek" clicks). A sawtooth keeps exciting the formants for the whole
    // syllable, which is what makes the synth sound like a voice.
    source[index] = 2 * phase - 1
  }

  const formant1 = resonate(source, formants.f1, 80)
  const formant2 = resonate(source, formants.f2, 100)
  const formant3 = resonate(source, formants.f3, 140)

  for (let index = 0; index < count; index += 1) {
    const envelope = attackReleaseEnvelope(index, count, 0.012, 0.03)
    const value =
      formant1[index] * 0.9 +
      formant2[index] * 0.55 +
      formant3[index] * 0.25

    output[startSample + index] += value * envelope * gain
  }
}

function renderNoise(
  output: Float32Array,
  startSample: number,
  sampleCount: number,
  gain: number,
  highPass: boolean
): void {
  const count = Math.min(sampleCount, output.length - startSample)

  if (count <= 0) {
    return
  }

  let previous = 0

  for (let index = 0; index < count; index += 1) {
    const white = Math.random() * 2 - 1
    const value = highPass ? white - previous : white
    previous = white
    const envelope = attackReleaseEnvelope(index, count, 0.004, 0.02)
    output[startSample + index] += value * envelope * gain
  }
}

function renderOnset(
  output: Float32Array,
  startSample: number,
  onset: OnsetType,
  pitch: number
): number {
  if (onset === "plosive") {
    const silence = Math.round(0.008 * SAMPLE_RATE)
    renderNoise(output, startSample + silence, Math.round(0.014 * SAMPLE_RATE), 0.1, true)
    return silence + Math.round(0.014 * SAMPLE_RATE)
  }

  if (onset === "fricative") {
    const count = Math.round(0.04 * SAMPLE_RATE)
    renderNoise(output, startSample, count, 0.06, true)
    return count
  }

  if (onset === "nasal" || onset === "liquid") {
    const count = Math.round((onset === "nasal" ? 0.035 : 0.028) * SAMPLE_RATE)
    renderVowel(
      output,
      startSample,
      count,
      onset === "nasal" ? "x" : "u",
      pitch * 0.92,
      0.2
    )
    return count
  }

  const count = Math.round(0.006 * SAMPLE_RATE)
  return Math.min(count, Math.max(0, output.length - startSample))
}

function encodeWav(
  samples: Float32Array,
  sampleRate: number
): Uint8Array<ArrayBuffer> {
  const bytesPerSample = 2
  const dataSize = samples.length * bytesPerSample
  const buffer = new ArrayBuffer(44 + dataSize)
  const view = new DataView(buffer)

  function writeString(offset: number, value: string): void {
    for (let index = 0; index < value.length; index += 1) {
      view.setUint8(offset + index, value.charCodeAt(index))
    }
  }

  writeString(0, "RIFF")
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, "WAVE")
  writeString(12, "fmt ")
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true)
  view.setUint16(22, 1, true)
  view.setUint32(24, sampleRate, true)
  view.setUint32(28, sampleRate * bytesPerSample, true)
  view.setUint16(32, bytesPerSample, true)
  view.setUint16(34, 16, true)
  writeString(36, "data")
  view.setUint32(40, dataSize, true)

  let offset = 44

  for (let index = 0; index < samples.length; index += 1) {
    const clamped = Math.max(-1, Math.min(1, samples[index]))
    view.setInt16(
      offset,
      clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff,
      true
    )
    offset += bytesPerSample
  }

  return new Uint8Array(buffer)
}

function resolvePitch(tone: AiGenerationTone): number {
  if (tone === "energetic") {
    return 158
  }

  if (tone === "cinematic") {
    return 104
  }

  return 132
}

function synthesizeLocalVoiceover(
  text: string,
  durationSeconds: number,
  tone: AiGenerationTone
): VoiceoverClip {
  const totalSamples = Math.max(
    1,
    Math.round(durationSeconds * SAMPLE_RATE)
  )
  const samples = new Float32Array(totalSamples)
  const syllables = buildSyllables(text)
  const totalWeight = syllables.reduce(
    (total, syllable) => total + syllable.weight,
    0
  )
  const speechBudgetMs = Math.max(120, durationSeconds * 1000 * 0.94)
  const scale = speechBudgetMs / Math.max(0.1, totalWeight)
  const pitch = resolvePitch(tone)
  let cursor = 0

  for (const [index, syllable] of syllables.entries()) {
    const syllableMs = clamp(syllable.weight * scale, 70, 320)
    const vowelMs = Math.max(
      45,
      syllableMs -
        (syllable.onset === "fricative"
          ? 40
          : syllable.onset === "plosive"
            ? 22
            : syllable.onset === "none"
              ? 6
              : 30)
    )

    cursor += renderOnset(samples, cursor, syllable.onset, pitch)
    renderVowel(
      samples,
      cursor,
      Math.round((vowelMs / 1000) * SAMPLE_RATE),
      syllable.vowel,
      pitch * (1 + 0.035 * Math.sin(index * 0.8)),
      0.5
    )
    cursor += Math.round((vowelMs / 1000) * SAMPLE_RATE)
    cursor += Math.round((syllable.gapAfterMs / 1000) * SAMPLE_RATE)

    if (cursor >= totalSamples) {
      break
    }
  }

  // A short global fade keeps the clip from clicking on start/stop.
  const fadeSamples = Math.min(
    Math.round(0.02 * SAMPLE_RATE),
    Math.floor(totalSamples / 2)
  )

  for (let index = 0; index < fadeSamples; index += 1) {
    const gain = index / fadeSamples
    samples[index] *= gain
    samples[totalSamples - 1 - index] *= gain
  }

  let peak = 0

  for (let index = 0; index < samples.length; index += 1) {
    peak = Math.max(peak, Math.abs(samples[index]))
  }

  // Normalize in both directions. The formant filters were quiet enough that
  // an under-normalized clip sounded like faint clicks on small speakers.
  if (peak > 0.02) {
    const gain = 0.9 / peak

    for (let index = 0; index < samples.length; index += 1) {
      samples[index] *= gain
    }
  }

  const wav = encodeWav(samples, SAMPLE_RATE)
  const file = new File([wav], "ai-voiceover.wav", { type: "audio/wav" })

  return {
    file,
    extension: "wav",
    mimeType: "audio/wav",
    durationSeconds: totalSamples / SAMPLE_RATE,
    engine: "local",
    notice:
      "Generated with the built-in local synthetic voice. No external TTS service is required.",
  }
}

async function requestRemoteVoiceover(
  input: GenerateVoiceoverInput
): Promise<VoiceoverClip> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 20000)

  try {
    const response = await fetch(remoteVoiceEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: input.text,
        durationSeconds: input.durationSeconds,
        tone: input.tone,
      }),
      signal: controller.signal,
    })

    if (!response.ok) {
      throw new Error(`Voice service responded with ${response.status}.`)
    }

    const contentType = (response.headers.get("content-type") ?? "")
      .split(";")[0]
      .trim()
      .toLowerCase()
    const format = remoteAudioFormats[contentType]

    if (!format) {
      throw new Error(
        `Voice service returned an unsupported audio type (${contentType || "unknown"}).`
      )
    }

    const blob = await response.blob()

    if (blob.size <= 0) {
      throw new Error("Voice service returned an empty audio file.")
    }

    if (blob.size > MAX_REMOTE_VOICEOVER_BYTES) {
      throw new Error("Voice service returned an audio file that is too large.")
    }

    const file = new File([blob], `ai-voiceover.${format.extension}`, {
      type: format.mimeType,
    })
    const metadata = await readMediaMetadata(file, "audio")

    return {
      file,
      extension: format.extension,
      mimeType: format.mimeType,
      durationSeconds:
        metadata.duration && metadata.duration > 0
          ? metadata.duration
          : input.durationSeconds,
      engine: "remote",
      notice: "Generated by the configured remote TTS service.",
    }
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Returns a validated audio clip that can be written straight to OPFS.
 * Engine failures never block the flow: each tier falls back to the next one,
 * ending at the deterministic formant synth.
 */
export async function generateVoiceoverClip(
  input: GenerateVoiceoverInput
): Promise<VoiceoverClip> {
  const text = input.text.trim()

  if (!text) {
    throw new Error("Narration text is required to generate a voiceover.")
  }

  const durationSeconds = clamp(
    Number.isFinite(input.durationSeconds)
      ? input.durationSeconds
      : MIN_VOICEOVER_SECONDS,
    MIN_VOICEOVER_SECONDS,
    MAX_VOICEOVER_SECONDS
  )

  try {
    const neural = await synthesizePiperSpeech({ text })

    return {
      file: neural.file,
      extension: "wav",
      mimeType: "audio/wav",
      durationSeconds: neural.durationSeconds,
      engine: "piper",
      notice:
        "Generated with the offline Piper neural voice (Indonesian). No API key or tokens were used.",
    }
  } catch (piperError) {
    if (remoteVoiceEndpoint) {
      try {
        return await requestRemoteVoiceover({
          text,
          durationSeconds,
          tone: input.tone,
        })
      } catch (error) {
        const local = synthesizeLocalVoiceover(text, durationSeconds, input.tone)

        return {
          ...local,
          notice: `Remote voice was unavailable (${getErrorMessage(
            error,
            "request failed"
          )}). A local synthetic voice was used instead.`,
        }
      }
    }

    const local = synthesizeLocalVoiceover(text, durationSeconds, input.tone)

    return {
      ...local,
      notice: `Piper neural voice was unavailable (${getErrorMessage(
        piperError,
        "engine failed"
      )}). A local synthetic voice was used instead.`,
    }
  }
}
