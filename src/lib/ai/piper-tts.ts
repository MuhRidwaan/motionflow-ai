"use client"

/**
 * Neural TTS engine (Piper) running fully in the browser via WASM + ONNX
 * Runtime Web. No API key, no server call, no token cost: the only network
 * traffic is the one-time download of the MIT-licensed voice model from the
 * official rhasspy/piper-voices repository, which is then cached in OPFS so
 * later sessions synthesize offline.
 *
 * The engine is loaded lazily and only when a voiceover is actually requested,
 * so the main editor bundle never pays for the WASM/TTS code up front.
 */

import { readMediaMetadata } from "@/lib/media/media-metadata"

export const PIPER_ASSET_BASE = "/piper-tts"
export const PIPER_ONNX_BASE = `${PIPER_ASSET_BASE}/onnx/`
export const PIPER_PHONEMIZE_BASE = `${PIPER_ASSET_BASE}/piper/`

/**
 * Official Piper voice repository on Hugging Face (MIT licensed models).
 * The Indonesian voice is id_ID-news_tts-medium (~63 MB onnx).
 */
export const PIPER_VOICE_BASE_URL =
  "https://huggingface.co/rhasspy/piper-voices/resolve/main/"

export const PIPER_DEFAULT_VOICE_ID = "id_ID-news_tts-medium"
export const PIPER_DEFAULT_VOICE_LABEL = "Indonesian · id_ID news_tts (medium)"

/** OPFS directory that caches downloaded voice model files. */
const VOICE_CACHE_DIR = "piper-voices"
const VOICE_CACHE_MARKER = "cache-v1"

/** Iterates OPFS entry names without relying on TS FileSystemDirectoryHandle iteration typings. */
async function opfsEntryNames(dir: FileSystemDirectoryHandle): Promise<string[]> {
  const handle = dir as unknown as {
    keys?: () => AsyncIterable<string>
  }
  const names: string[] = []

  if (typeof handle.keys !== "function") {
    return names
  }

  for await (const name of handle.keys()) {
    names.push(name)
  }

  return names
}

interface PiperRuntimeModule {
  PiperWebEngine: new (options: {
    onnxRuntime?: unknown
    phonemizeRuntime?: unknown
    voiceProvider?: unknown
  }) => PiperEngineInstance
  OnnxWebRuntime: new (options: { ort?: unknown; basePath?: string; numThreads?: number }) => unknown
  PhonemizeWebRuntime: new (options: { provider?: unknown; basePath?: string }) => unknown
  RemoteVoiceProvider: new (options: {
    provider?: unknown
    baseUrl?: string
    separator?: string
  }) => unknown
}

interface PiperEngineInstance {
  generate(text: string, voice: string, speaker?: number): Promise<{
    file: Blob
    duration: number
    phonemeData?: unknown
  }>
  destroy(): void
}

interface CachedFile {
  url: string
  blobUrl?: string
  json?: unknown
}

/**
 * Explicit blob MIME types. `WebAssembly.instantiateStreaming` rejects blob
 * URLs that lack `application/wasm`, so every blob we hand to the runtimes
 * must carry the right content type.
 */
function blobTypeFor(url: string): string | undefined {
  if (url.endsWith(".wasm")) {
    return "application/wasm"
  }

  if (url.endsWith(".onnx") || url.endsWith(".data")) {
    return "application/octet-stream"
  }

  return undefined
}

/** Same-origin static runtime assets are served by Next with correct MIME types. */
function isLocalRuntimeAsset(url: string): boolean {
  return url.startsWith("/")
}

/** Voice provider fetch layer with an OPFS-backed cache for model files. */
class OpfsVoiceFetchProvider {
  private readonly memory = new Map<string, CachedFile>()
  private readonly pending = new Map<string, Promise<CachedFile>>()

  destroy(): void {
    for (const entry of this.memory.values()) {
      if (entry.blobUrl) {
        URL.revokeObjectURL(entry.blobUrl)
      }
    }

    this.memory.clear()
  }

  private cacheKeyFor(url: string): string {
    return `voice-${hashUrl(url).toString(36)}-${VOICE_CACHE_MARKER}`
  }

  private async persistToOpfs(url: string, data: ArrayBuffer, json?: unknown): Promise<void> {
    if (!url.startsWith(PIPER_VOICE_BASE_URL)) {
      return
    }

    const cacheKey = this.cacheKeyFor(url)

    try {
      const root = await navigator.storage.getDirectory()
      const dir = await root.getDirectoryHandle(VOICE_CACHE_DIR, { create: true })
      const handle = await dir.getFileHandle(`${cacheKey}.bin`, { create: true })
      const writable = await handle.createWritable()

      await writable.write(data)
      await writable.close()

      const metaHandle = await dir.getFileHandle(`${cacheKey}.meta`, { create: true })
      const metaWritable = await metaHandle.createWritable()

      await metaWritable.write(
        new Blob([JSON.stringify({ url, json: json ?? null })])
      )
      await metaWritable.close()
    } catch {
      // Caching is best effort; synthesis still works without it.
    }
  }

  private async readPersisted(url: string): Promise<CachedFile | null> {
    // Only downloaded voice model files are cached across sessions; the WASM
    // assets are same-origin static files and are already cached by the browser.
    if (!url.startsWith(PIPER_VOICE_BASE_URL)) {
      return null
    }

    const cacheKey = this.cacheKeyFor(url)

    try {
      const root = await navigator.storage.getDirectory()
      const dir = await root
        .getDirectoryHandle(VOICE_CACHE_DIR, { create: false })
        .catch(() => null)

      if (!dir) {
        return null
      }

      const binHandle = await dir
        .getFileHandle(`${cacheKey}.bin`, { create: false })
        .catch(() => null)

      if (!binHandle) {
        return null
      }

      const metaHandle = await dir
        .getFileHandle(`${cacheKey}.meta`, { create: false })
        .catch(() => null)

      if (!metaHandle) {
        return null
      }

      const binFile = await binHandle.getFile()
      const metaFile = await metaHandle.getFile()
      const meta = JSON.parse(await metaFile.text()) as CachedFile

      if (meta.url !== url) {
        return null
      }

      const bytes = await binFile.arrayBuffer()

      return {
        url,
        json: meta.json,
        blobUrl: URL.createObjectURL(
          new Blob([bytes], { type: blobTypeFor(url) })
        ),
      }
    } catch {
      return null
    }
  }

  async fetch(url: string): Promise<unknown> {
    const memoized = this.memory.get(url)

    if (memoized) {
      return url.endsWith(".json") ? memoized.json : memoized.blobUrl
    }

    const inFlight = this.pending.get(url)

    if (inFlight) {
      const entry = await inFlight

      return url.endsWith(".json") ? entry.json : entry.blobUrl
    }

    const task = (async (): Promise<CachedFile> => {
      // Local runtime assets (phonemizer wasm/data) must keep their original
      // URL: the dev server and the static export serve them with the exact
      // `application/wasm` MIME that streaming WASM compilation requires.
      if (isLocalRuntimeAsset(url) && !url.endsWith(".json")) {
        const entry: CachedFile = { url, blobUrl: url }

        this.memory.set(url, entry)
        return entry
      }

      const persisted = await this.readPersisted(url)

      if (persisted) {
        this.memory.set(url, persisted)
        return persisted
      }

      const response = await fetch(url)

      if (!response.ok) {
        throw new Error("Could not fetch: " + url)
      }

      if (url.endsWith(".json")) {
        const json: unknown = await response.json()
        const entry: CachedFile = { url, json }

        this.memory.set(url, entry)
        return entry
      }

      const bytes = await response.arrayBuffer()
      const entry: CachedFile = {
        url,
        blobUrl: URL.createObjectURL(
          new Blob([bytes], { type: blobTypeFor(url) })
        ),
      }

      this.memory.set(url, entry)
      await this.persistToOpfs(url, bytes)
      return entry
    })()

    this.pending.set(url, task)

    try {
      return await task.then((entry) =>
        url.endsWith(".json") ? entry.json : entry.blobUrl
      )
    } finally {
      this.pending.delete(url)
    }
  }
}

let enginePromise: Promise<PiperEngineInstance> | null = null

async function loadPiperModule(): Promise<PiperRuntimeModule> {
  const imported = (await import("piper-tts-web")) as unknown as PiperRuntimeModule

  return imported
}

/**
 * Creates (once) the browser Piper engine wired to our public WASM assets and
 * the OPFS-cached voice provider. The first generate() call downloads the
 * Indonesian voice model (~63 MB) unless it is already cached.
 */
export function getPiperEngine(): Promise<PiperEngineInstance> {
  if (!enginePromise) {
    enginePromise = (async () => {
      const runtime = await loadPiperModule()
      const fetchProvider = new OpfsVoiceFetchProvider()

      const voiceProvider = new runtime.RemoteVoiceProvider({
        provider: fetchProvider,
        baseUrl: PIPER_VOICE_BASE_URL,
        separator: "-",
      })

      const onnxRuntime = new runtime.OnnxWebRuntime({
        basePath: PIPER_ONNX_BASE,
        // The app is served without cross-origin isolation headers, so the
        // threaded WASM path cannot rely on SharedArrayBuffer.
        numThreads: 1,
      })

      const phonemizeRuntime = new runtime.PhonemizeWebRuntime({
        provider: fetchProvider,
        basePath: PIPER_PHONEMIZE_BASE,
      })

      const engine = new runtime.PiperWebEngine({
        onnxRuntime,
        phonemizeRuntime,
        voiceProvider,
      })

      return engine
    })().catch((error: unknown) => {
      enginePromise = null
      throw error
    })
  }

  return enginePromise
}

export interface PiperSpeechResult {
  file: File
  durationSeconds: number
}

/**
 * Reports whether the Indonesian neural voice model is already cached in
 * OPFS, so settings can show download state without synthesizing anything.
 */
export async function getPiperEngineStatus(): Promise<{
  cached: boolean
  voiceId: string
}> {
  const cached = await isPiperVoiceCached(PIPER_DEFAULT_VOICE_ID)

  return { cached, voiceId: PIPER_DEFAULT_VOICE_ID }
}

/**
 * Synthesizes a short preview sentence and returns an object URL that the
 * caller can play. The first call downloads the voice model (~63 MB).
 */
export async function synthesizePiperPreview(text: string): Promise<string> {
  const speech = await synthesizePiperSpeech({ text })

  return URL.createObjectURL(speech.file)
}

/**
 * Removes cached voice model files from OPFS. Returns true when at least one
 * file was deleted. Runtime WASM assets are browser-cached static files and are
 * not touched.
 */
export async function deletePiperVoiceCache(voiceId = PIPER_DEFAULT_VOICE_ID): Promise<boolean> {
  let removed = false

  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root
      .getDirectoryHandle(VOICE_CACHE_DIR, { create: false })
      .catch(() => null)

    if (!dir) {
      return false
    }

    const suffixes = voiceCacheKeySuffixes(voiceId)

    for (const name of await opfsEntryNames(dir)) {
      if (!suffixes.some((suffix) => name.startsWith(suffix))) {
        continue
      }

      await dir.removeEntry(name).catch(() => null)
      removed = true
    }
  } catch {
    return removed
  }

  return removed
}

/**
 * Whether both model files (.onnx and .onnx.json) for a voice are cached.
 */
async function isPiperVoiceCached(voiceId: string): Promise<boolean> {
  const suffixes = voiceCacheKeySuffixes(voiceId)
  const present = new Set<string>()

  try {
    const root = await navigator.storage.getDirectory()
    const dir = await root
      .getDirectoryHandle(VOICE_CACHE_DIR, { create: false })
      .catch(() => null)

    if (!dir) {
      return false
    }

    for (const name of await opfsEntryNames(dir)) {
      for (const suffix of suffixes) {
        if (name.startsWith(suffix)) {
          present.add(suffix)
        }
      }
    }
  } catch {
    return false
  }

  return suffixes.every((suffix) => present.has(suffix))
}

/**
 * Deterministic cache-file prefixes for one voice's model files. The provider
 * hashes full URLs, so the prefixes are derived from the same hash inputs.
 */
function voiceCacheKeySuffixes(voiceId: string): string[] {
  return voiceModelUrls(voiceId).map((url) => `voice-${hashUrl(url).toString(36)}-`)
}

function hashUrl(url: string): number {
  let hash = 0

  for (let index = 0; index < url.length; index += 1) {
    hash = (hash * 31 + url.charCodeAt(index)) | 0
  }

  return Math.abs(hash)
}

function voiceModelUrls(voiceId: string): string[] {
  const parts = voiceId.split("-")
  const language = parts[0] ?? voiceId
  const directory = [
    language.split("_")[0],
    language,
    parts.slice(1, -1).join("-"),
    parts[parts.length - 1],
  ]
    .filter(Boolean)
    .join("/")

  return [`${PIPER_VOICE_BASE_URL}${directory}/${voiceId}.onnx.json`, `${PIPER_VOICE_BASE_URL}${directory}/${voiceId}.onnx`]
}

/**
 * Synthesizes speech with the neural Piper voice. Returns a WAV File plus its
 * measured duration, ready to be written straight into OPFS media storage.
 */
export async function synthesizePiperSpeech(input: {
  text: string
  voiceId?: string
}): Promise<PiperSpeechResult> {
  const engine = await getPiperEngine()
  const voice = input.voiceId?.trim() || PIPER_DEFAULT_VOICE_ID
  const generated = await engine.generate(input.text, voice)

  const wav = generated.file
  const file = new File([wav], "ai-voiceover.wav", { type: "audio/wav" })
  const metadata = await readMediaMetadata(file, "audio")
  const durationSeconds =
    metadata.duration && metadata.duration > 0
      ? metadata.duration
      : Math.max(0.2, generated.duration / 1000)

  return { file, durationSeconds }
}
