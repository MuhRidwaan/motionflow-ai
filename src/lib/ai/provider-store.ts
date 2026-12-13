import { randomUUID } from "node:crypto"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"

/**
 * Server-only AI provider registry and key store.
 *
 * Keys are persisted to a JSON file on the machine running the app (default
 * `.data/ai-providers.json`, git-ignored). Keys are never returned to the
 * browser: the client only receives masked hints. Environment variables still
 * work and are listed after the keys saved from the Settings page.
 */

export type AiProviderId = "openrouter" | "gemini" | "deepseek"

export type AiProviderApi = "openai" | "gemini"

export interface AiProviderDefinition {
  id: AiProviderId
  label: string
  description: string
  docsUrl: string
  envVar: string
  baseUrlEnv: string
  modelEnv: string
  defaultBaseUrl: string
  defaultModel: string
  api: AiProviderApi
}

export const AI_PROVIDER_DEFINITIONS: readonly AiProviderDefinition[] = [
  {
    id: "openrouter",
    label: "OpenRouter",
    description:
      "Satu key untuk banyak model (DeepSeek, Llama, Qwen, dan model gratis lain).",
    docsUrl: "https://openrouter.ai/keys",
    envVar: "OPENROUTER_API_KEY",
    baseUrlEnv: "OPENROUTER_BASE_URL",
    modelEnv: "OPENROUTER_MODEL",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "deepseek/deepseek-chat",
    api: "openai",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    description:
      "Kuota gratis dari Google AI Studio, berguna untuk rotasi saat kuota provider lain habis.",
    docsUrl: "https://aistudio.google.com/apikey",
    envVar: "GEMINI_API_KEY",
    baseUrlEnv: "GEMINI_BASE_URL",
    modelEnv: "GEMINI_MODEL",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta",
    defaultModel: "gemini-flash-latest",
    api: "gemini",
  },
  {
    id: "deepseek",
    label: "DeepSeek",
    description: "Endpoint resmi DeepSeek yang kompatibel dengan format OpenAI.",
    docsUrl: "https://platform.deepseek.com/api_keys",
    envVar: "DEEPSEEK_API_KEY",
    baseUrlEnv: "DEEPSEEK_BASE_URL",
    modelEnv: "DEEPSEEK_MODEL",
    defaultBaseUrl: "https://api.deepseek.com",
    defaultModel: "deepseek-chat",
    api: "openai",
  },
] as const

const STORE_VERSION = 1
export const AI_PROVIDER_MAX_KEYS = 6

export class AiProviderStoreError extends Error {
  readonly status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "AiProviderStoreError"
    this.status = status
  }
}

interface StoredKey {
  id: string
  apiKey: string
  label: string
  createdAt: number
}

interface StoredProvider {
  keys: StoredKey[]
  model: string | null
}

interface ProviderStoreFile {
  version: number
  active: AiProviderId | null
  providers: Partial<Record<AiProviderId, StoredProvider>>
}

export interface AiProviderKeyView {
  id: string
  label: string
  hint: string
  source: "settings" | "env"
}

export interface AiProviderView {
  id: AiProviderId
  label: string
  description: string
  docsUrl: string
  defaultModel: string
  model: string
  configured: boolean
  active: boolean
  envConfigured: boolean
  keys: AiProviderKeyView[]
}

export interface AiProviderList {
  providers: AiProviderView[]
  activeProvider: AiProviderId | null
}

export interface ResolvedProviderKey {
  id: string
  apiKey: string
  hint: string
  source: "settings" | "env"
}

export interface ResolvedAiProvider {
  id: AiProviderId
  label: string
  api: AiProviderApi
  baseUrl: string
  model: string
  keys: ResolvedProviderKey[]
  extraHeaders: Record<string, string>
}

function isProviderId(value: unknown): value is AiProviderId {
  return AI_PROVIDER_DEFINITIONS.some((definition) => definition.id === value)
}

export function getProviderDefinition(
  id: string
): AiProviderDefinition | null {
  return (
    AI_PROVIDER_DEFINITIONS.find((definition) => definition.id === id) ?? null
  )
}

export function maskApiKey(apiKey: string): string {
  const trimmed = apiKey.trim()

  return trimmed.length <= 4 ? "••••" : `••••${trimmed.slice(-4)}`
}

function storeFilePath(): string {
  return path.join(process.cwd(), ".data", "ai-providers.json")
}

function emptyStore(): ProviderStoreFile {
  return { version: STORE_VERSION, active: null, providers: {} }
}

function readEnvValue(name: string): string {
  return process.env[name]?.trim() || ""
}

function trimBaseUrl(value: string): string {
  return value.replace(/\/+$/, "")
}

function sanitizeKey(raw: unknown): StoredKey | null {
  if (typeof raw !== "object" || raw === null) {
    return null
  }

  const record = raw as Record<string, unknown>
  const apiKey = typeof record.apiKey === "string" ? record.apiKey.trim() : ""

  if (apiKey.length < 8) {
    return null
  }

  return {
    id: typeof record.id === "string" && record.id ? record.id : randomUUID(),
    apiKey,
    label:
      typeof record.label === "string" && record.label.trim()
        ? record.label.trim().slice(0, 40)
        : "Key",
    createdAt:
      typeof record.createdAt === "number" && Number.isFinite(record.createdAt)
        ? record.createdAt
        : Date.now(),
  }
}

function sanitizeStore(raw: unknown): ProviderStoreFile {
  if (typeof raw !== "object" || raw === null) {
    return emptyStore()
  }

  const record = raw as Record<string, unknown>
  const store = emptyStore()

  store.active = isProviderId(record.active) ? record.active : null

  const providers =
    typeof record.providers === "object" && record.providers !== null
      ? (record.providers as Record<string, unknown>)
      : {}

  for (const definition of AI_PROVIDER_DEFINITIONS) {
    const entry = providers[definition.id]

    if (typeof entry !== "object" || entry === null) {
      continue
    }

    const providerRecord = entry as Record<string, unknown>
    const rawKeys = Array.isArray(providerRecord.keys) ? providerRecord.keys : []
    const keys = rawKeys
      .map(sanitizeKey)
      .filter((key): key is StoredKey => key !== null)

    store.providers[definition.id] = {
      keys,
      model:
        typeof providerRecord.model === "string" && providerRecord.model.trim()
          ? providerRecord.model.trim().slice(0, 120)
          : null,
    }
  }

  return store
}

let storeQueue: Promise<unknown> = Promise.resolve()

/** Serialises read-modify-write cycles so two quick saves cannot clobber. */
function withStoreLock<T>(task: () => Promise<T>): Promise<T> {
  const run = storeQueue.then(task, task)
  storeQueue = run.then(
    () => undefined,
    () => undefined
  )

  return run
}

async function readStoreFile(): Promise<ProviderStoreFile> {
  try {
    const raw = await readFile(storeFilePath(), "utf8")

    return sanitizeStore(JSON.parse(raw))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return emptyStore()
    }

    if (error instanceof SyntaxError) {
      return emptyStore()
    }

    throw error
  }
}

async function writeStoreFile(store: ProviderStoreFile): Promise<void> {
  const target = storeFilePath()
  await mkdir(path.dirname(target), { recursive: true })

  const temporary = `${target}.${process.pid}.${Date.now()}.tmp`
  await writeFile(temporary, `${JSON.stringify(store, null, 2)}\n`, "utf8")
  await rename(temporary, target)
}

function providerKeys(
  store: ProviderStoreFile,
  id: AiProviderId
): StoredKey[] {
  return store.providers[id]?.keys ?? []
}

function providerModel(
  store: ProviderStoreFile,
  definition: AiProviderDefinition
): string {
  return (
    store.providers[definition.id]?.model ||
    readEnvValue(definition.modelEnv) ||
    definition.defaultModel
  )
}

function envKey(definition: AiProviderDefinition): string {
  return readEnvValue(definition.envVar)
}

function hasAnyKey(store: ProviderStoreFile, id: AiProviderId): boolean {
  const definition = getProviderDefinition(id)

  if (!definition) {
    return false
  }

  return providerKeys(store, id).length > 0 || Boolean(envKey(definition))
}

function activeProviderId(store: ProviderStoreFile): AiProviderId | null {
  if (store.active && hasAnyKey(store, store.active)) {
    return store.active
  }

  for (const definition of AI_PROVIDER_DEFINITIONS) {
    if (hasAnyKey(store, definition.id)) {
      return definition.id
    }
  }

  return null
}

export async function getAiProviderList(): Promise<AiProviderList> {
  const store = await readStoreFile()
  const active = activeProviderId(store)

  const providers = AI_PROVIDER_DEFINITIONS.map((definition) => {
    const fromEnv = envKey(definition)
    const keys: AiProviderKeyView[] = [
      ...providerKeys(store, definition.id).map((key) => ({
        id: key.id,
        label: key.label,
        hint: maskApiKey(key.apiKey),
        source: "settings" as const,
      })),
      ...(fromEnv
        ? [
            {
              id: "env",
              label: `From ${definition.envVar}`,
              hint: maskApiKey(fromEnv),
              source: "env" as const,
            },
          ]
        : []),
    ]

    return {
      id: definition.id,
      label: definition.label,
      description: definition.description,
      docsUrl: definition.docsUrl,
      defaultModel: definition.defaultModel,
      model: providerModel(store, definition),
      configured: keys.length > 0,
      active: active === definition.id,
      envConfigured: Boolean(fromEnv),
      keys,
    }
  })

  return { providers, activeProvider: active }
}

export async function resolveAiProvider(
  providerId?: AiProviderId
): Promise<ResolvedAiProvider | null> {
  const store = await readStoreFile()
  const id = providerId ?? activeProviderId(store)

  if (!id) {
    return null
  }

  const definition = getProviderDefinition(id)

  if (!definition) {
    return null
  }

  const seen = new Set<string>()
  const keys: ResolvedProviderKey[] = []

  for (const key of providerKeys(store, id)) {
    if (seen.has(key.apiKey)) {
      continue
    }

    seen.add(key.apiKey)
    keys.push({
      id: key.id,
      apiKey: key.apiKey,
      hint: maskApiKey(key.apiKey),
      source: "settings",
    })
  }

  const fromEnv = envKey(definition)

  if (fromEnv && !seen.has(fromEnv)) {
    keys.push({
      id: "env",
      apiKey: fromEnv,
      hint: maskApiKey(fromEnv),
      source: "env",
    })
  }

  if (keys.length === 0) {
    return null
  }

  return {
    id,
    label: definition.label,
    api: definition.api,
    baseUrl: trimBaseUrl(
      readEnvValue(definition.baseUrlEnv) || definition.defaultBaseUrl
    ),
    model: providerModel(store, definition),
    keys,
    extraHeaders:
      id === "openrouter"
        ? {
            "HTTP-Referer":
              readEnvValue("OPENROUTER_SITE_URL") || "http://localhost:3000",
            "X-Title": "MotionFlow AI",
          }
        : {},
  }
}

export async function saveAiProvider(input: {
  provider: AiProviderId
  apiKey?: string
  model?: string
  label?: string
}): Promise<void> {
  await withStoreLock(async () => {
    const store = await readStoreFile()
    const provider = (store.providers[input.provider] ??= {
      keys: [],
      model: null,
    })

    if (input.model) {
      provider.model = input.model
    }

    const apiKey = input.apiKey?.trim()

    if (apiKey) {
      const duplicate = provider.keys.find((key) => key.apiKey === apiKey)

      if (duplicate) {
        if (input.label) {
          duplicate.label = input.label
        }
      } else {
        if (provider.keys.length >= AI_PROVIDER_MAX_KEYS) {
          throw new AiProviderStoreError(
            `This provider already has ${AI_PROVIDER_MAX_KEYS} keys. Remove one before adding another.`
          )
        }

        provider.keys.push({
          id: randomUUID(),
          apiKey,
          label:
            input.label?.trim().slice(0, 40) ||
            `Key ${provider.keys.length + 1}`,
          createdAt: Date.now(),
        })
      }
    }

    if (!store.active) {
      store.active = input.provider
    }

    await writeStoreFile(store)
  })
}

export async function removeAiProviderKey(
  provider: AiProviderId,
  keyId: string
): Promise<void> {
  await withStoreLock(async () => {
    const store = await readStoreFile()
    const entry = store.providers[provider]

    if (!entry || entry.keys.length === 0) {
      throw new AiProviderStoreError("No saved key to remove.", 404)
    }

    if (keyId === "env") {
      throw new AiProviderStoreError(
        "Keys loaded from .env cannot be removed here. Edit .env.local instead."
      )
    }

    const nextKeys = entry.keys.filter((key) => key.id !== keyId)

    if (nextKeys.length === entry.keys.length) {
      throw new AiProviderStoreError("Key not found.", 404)
    }

    entry.keys = nextKeys

    if (!hasAnyKey(store, provider) && store.active === provider) {
      store.active = null
    }

    await writeStoreFile(store)
  })
}

export async function setActiveAiProvider(
  provider: AiProviderId
): Promise<void> {
  await withStoreLock(async () => {
    const store = await readStoreFile()

    if (!hasAnyKey(store, provider)) {
      throw new AiProviderStoreError(
        "Add a key for this provider before selecting it."
      )
    }

    store.active = provider
    await writeStoreFile(store)
  })
}
