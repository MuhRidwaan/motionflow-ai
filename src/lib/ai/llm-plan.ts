import {
  AI_GENERATION_MAX_ELEMENTS_PER_SCENE,
  AI_GENERATION_MAX_SCENES,
  AI_SCENE_PALETTE,
  aiGeneratedCharacterSchema,
  aiGeneratedPlanSchema,
  aiGenerationRequestSchema,
  buildAiCharacterForScene,
  detectPromptLanguage,
  resolveAiCameraMotionForScene,
  resolvePrimaryCharacterId,
  resolveTitleAnimationForTone,
  type AiGeneratedPlan,
} from "@/lib/ai/ai-generation"
import { isAnimationPresetId } from "@/lib/animation"
import {
  DEFAULT_BACKGROUND_OVERLAY,
  MAX_BACKGROUND_OVERLAY,
  isSceneBackgroundPresetId,
  isSceneCameraMotion,
} from "@/lib/scene-backgrounds"
import {
  isCharacterEffect,
  isCharacterExpression,
  isCharacterFacing,
  isCharacterId,
  isCharacterPose,
} from "@/lib/characters"
import {
  AI_PROVIDER_DEFINITIONS,
  getProviderDefinition,
  maskApiKey,
  resolveAiProvider,
  type AiProviderId,
  type ResolvedAiProvider,
} from "@/lib/ai/provider-store"
import { MAX_SCENE_DURATION } from "@/lib/scene-meta"

import {
  estimateSpeechSeconds,
  resolveAutoSceneTiming,
} from "./scene-duration"

/**
 * Server-only LLM planner.
 *
 * Supports OpenRouter, Google Gemini, and direct DeepSeek. The active provider
 * and its key pool are resolved on the server from the provider store, so keys
 * never reach the browser. Model output is parsed as unknown JSON, normalised
 * into the exact plan shape, then validated with Zod before it is returned to
 * the browser. No model output is ever executed.
 */

const MIN_ELEMENT_SECONDS = 0.2
const REQUEST_TIMEOUT_MS = 60000
const TEST_TIMEOUT_MS = 15000

const fallbackBackgrounds = [
  "#0f172a",
  "#1e1b4b",
  "#042f2e",
  "#3b0764",
  "#431407",
] as const

const animationStyles = [
  "pop-up",
  "karaoke",
  "highlight",
  "word-by-word",
] as const

export interface AiPlanProviderStatus {
  configured: boolean
  provider: string
  model: string
}

export class AiPlanError extends Error {
  readonly status: number

  constructor(message: string, status = 502) {
    super(message)
    this.name = "AiPlanError"
    this.status = status
  }
}

/**
 * Reports the provider that would currently be used, without exposing keys.
 */
export async function getAiPlanProviderStatus(): Promise<AiPlanProviderStatus> {
  const provider = await resolveAiProvider()

  if (!provider) {
    return { configured: false, provider: "None", model: "" }
  }

  return {
    configured: true,
    provider: provider.label,
    model: provider.model,
  }
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function roundSeconds(value: number): number {
  return Math.round(value * 1000) / 1000
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null
}

function readString(value: unknown, maxLength: number): string {
  if (typeof value !== "string") {
    return ""
  }

  const normalized = value.trim().replace(/\s+/g, " ")

  return normalized.length <= maxLength
    ? normalized
    : `${normalized.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`
}

function readFiniteNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value
  }

  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value)

    return Number.isFinite(parsed) ? parsed : null
  }

  return null
}

function buildSystemPrompt(): string {
  return [
    "You are the video planner for MotionFlow AI, a short-form animated video editor.",
    "You turn a short user prompt into a structured JSON plan that the editor maps to text, caption, and voiceover layers.",
    "",
    "Hard rules:",
    "1. Reply with ONE JSON object and nothing else. No markdown, no code fences, no commentary.",
    "2. Write every user-facing string (title, summary, scene titles, scene summaries, narration, element text) in the SAME language as the user's prompt. Indonesian prompt means Indonesian output.",
    "3. Never repeat the raw prompt word for word. Rewrite it into natural, specific narration about the topic.",
    "4. Respect the requested scene count and caption/voiceover flags. If a fixed scene duration is requested, keep every scene exactly that long. If scene duration is automatic, choose each scene's durationSeconds so the narration can be spoken completely at a comfortable pace without cutting it off.",
    "5. Each scene has exactly one title text element (placement \"title\") at the start, plus 2 to 4 caption elements (type \"caption\", placement \"caption\") when captions are enabled. When captions are disabled, use text elements with placement \"subtitle\" instead.",
    "6. All element times are seconds relative to the scene, startSeconds >= 0, endSeconds <= the scene durationSeconds, every element visible for at least 0.2 seconds, captions sequential without overlap.",
    "7. narration is the spoken line for the scene, at most 240 characters. narrationStartSeconds and narrationEndSeconds must sit inside the scene and cover at least 0.5 seconds, and the narration window must be long enough for the full narration to be spoken.",
    "8. backgroundColor must be a 6-digit hex color like \"#0f172a\". Also include backgroundPresetId chosen from \"midnight\", \"aurora\", \"sunset\", \"ocean\", \"forest\", \"twilight\", \"candy\", \"grid\", \"dots\", \"waves\", \"city\", \"classroom\", \"space\" so the scene has a real backdrop. Dark presets (midnight, aurora, sunset, ocean, forest, twilight, grid, dots, waves, city, space) keep light text readable.",
    "9. Include titleAnimation (one of \"none\", \"pop-bounce\", \"slide-up\", \"slide-left\", \"slide-right\", \"zoom-in\", \"zoom-out\", \"zoom-in-out\", \"pan-left\", \"pan-right\", \"float\", \"fade\") so the scene title enters and exits with motion. Also include cameraMotion (one of \"none\", \"zoom-in\", \"zoom-out\", \"pan-left\", \"pan-right\", \"ken-burns\") for a slow whole-frame camera move.",
    "10. When Character is enabled, include a character object with characterId (raka, nadia, ridwan, bimo, dimas, sari, tika, ayah, ibu, guru, bu_guru, kakek, adik, fatih, fatih_kid, fatih_old, baby, murad, ulama, vizier, janissary, janissary_2, sailor, guard), pose (diam, lambai, tunjuk, tunjuk_atas, ide, jempol, sorak, mikir, kaget, sedih, marah, jalan, lari, duduk), expression (senang, tenang, tertawa, kaget, marah, mikir, sedih, malu, semangat, panik, bangga, jahil, cemas, terpana), facing (front, left, right), effect (none, tanda_seru, tanya, bohlam, hati, kilau, zzz, keringat, bintang, not), animation (one of the titleAnimation values, e.g. \"zoom-in-out\", \"float\", \"pan-left\", \"zoom-out\", \"pop-bounce\"), and talking (boolean).",
    `11. At most ${AI_GENERATION_MAX_SCENES} scenes and at most ${AI_GENERATION_MAX_ELEMENTS_PER_SCENE} elements per scene.`,
    "",
    "JSON shape:",
    JSON.stringify(
      {
        title: "Plan title",
        summary: "One short sentence describing the plan",
        scenes: [
          {
            title: "Scene title",
            summary: "One short sentence",
            durationSeconds: 5,
            backgroundColor: "#0f172a",
            backgroundPresetId: "midnight",
            backgroundOverlay: 0.35,
            cameraMotion: "ken-burns",
            narration: "Spoken narration for this scene.",
            narrationStartSeconds: 1.5,
            narrationEndSeconds: 5,
            titleAnimation: "pop-bounce",
            character: {
              characterId: "raka",
              pose: "lambai",
              expression: "senang",
              facing: "front",
              effect: "kilau",
              talking: true,
              animation: "zoom-in-out",
            },
            elements: [
              {
                type: "text",
                placement: "title",
                text: "Short on-screen title",
                startSeconds: 0,
                endSeconds: 1.5,
              },
              {
                type: "caption",
                placement: "caption",
                text: "Caption cue matching the narration.",
                startSeconds: 1.5,
                endSeconds: 5,
                animationStyle: "pop-up",
              },
            ],
          },
        ],
      },
      null,
      2
    ),
  ].join("\n")
}

function buildUserPrompt(
  request: ReturnType<typeof aiGenerationRequestSchema.parse>
): string {
  const language = detectPromptLanguage(request.prompt)

  return [
    `Prompt: ${request.prompt}`,
    ...(language === "unknown"
      ? [
          "Prompt language: infer it from the prompt wording and reply in that language.",
        ]
      : [`Prompt language: ${language === "id" ? "Indonesian" : "English"}`]),
    `Scene count: ${request.sceneCount}`,
    request.sceneDurationSeconds !== undefined
      ? `Seconds per scene: ${request.sceneDurationSeconds} (fixed; fit every cue and narration inside)`
      : "Seconds per scene: automatic — choose durationSeconds for each scene so the narration fits comfortably without being cut off.",
    `Tone: ${request.tone}`,
    `Captions: ${request.includeCaptions ? "enabled" : "disabled"}`,
    `Voiceover: ${request.includeVoiceover ? "enabled" : "disabled"}`,
    `Character: ${request.includeCharacter ? `enabled (${request.characterId})` : "disabled"}`,
    `Title motion: ${request.titleAnimation}`,
    "Return only the JSON plan.",
  ].join("\n")
}

function extractMessageContent(payload: unknown): string {
  const root = asRecord(payload)
  const choices = root?.choices

  if (!Array.isArray(choices) || choices.length === 0) {
    throw new AiPlanError("The AI provider returned no choices.")
  }

  const message = asRecord(asRecord(choices[0])?.message)
  const content = message?.content

  if (typeof content !== "string" || !content.trim()) {
    throw new AiPlanError("The AI provider returned an empty message.")
  }

  return content
}

function stripCodeFences(value: string): string {
  const trimmed = value.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed)

  return fenced ? fenced[1].trim() : trimmed
}

function parseModelJson(content: string): unknown {
  try {
    return JSON.parse(stripCodeFences(content))
  } catch {
    const firstBrace = content.indexOf("{")
    const lastBrace = content.lastIndexOf("}")

    if (firstBrace >= 0 && lastBrace > firstBrace) {
      try {
        return JSON.parse(content.slice(firstBrace, lastBrace + 1))
      } catch {
        // Fall through to the shared error below.
      }
    }

    throw new AiPlanError("The AI provider returned malformed JSON.")
  }
}

function normalizeElement(
  raw: unknown,
  sceneDuration: number
): Record<string, unknown> | null {
  const element = asRecord(raw)

  if (!element) {
    return null
  }

  const text = readString(element.text, 2000)

  if (!text) {
    return null
  }

  const type = element.type === "caption" ? "caption" : "text"
  const rawPlacement = element.placement
  const placement =
    rawPlacement === "title" ||
    rawPlacement === "subtitle" ||
    rawPlacement === "caption"
      ? rawPlacement
      : type === "caption"
        ? "caption"
        : "subtitle"

  const latestStart = Math.max(0, sceneDuration - MIN_ELEMENT_SECONDS)
  const rawStart = readFiniteNumber(element.startSeconds) ?? 0
  const start = roundSeconds(clampNumber(rawStart, 0, latestStart))
  const rawEnd = readFiniteNumber(element.endSeconds) ?? sceneDuration
  const end = roundSeconds(
    clampNumber(rawEnd, start + MIN_ELEMENT_SECONDS, sceneDuration)
  )

  const normalized: Record<string, unknown> = {
    type,
    text,
    placement,
    startSeconds: start,
    endSeconds: end,
  }

  if (
    typeof element.animationStyle === "string" &&
    (animationStyles as readonly string[]).includes(element.animationStyle)
  ) {
    normalized.animationStyle = element.animationStyle
  }

  return normalized
}

/**
 * The model is asked for a strict shape, but real responses still drift: extra
 * keys, out-of-range times, or a slightly wrong scene count. Normalising first
 * keeps valid content instead of throwing the whole draft away.
 */
function normalizePlanCandidate(
  raw: unknown,
  request: ReturnType<typeof aiGenerationRequestSchema.parse>
): unknown {
  const candidate = asRecord(raw)

  if (!candidate) {
    throw new AiPlanError("The AI provider did not return a JSON object.")
  }

  const rawScenes = Array.isArray(candidate.scenes) ? candidate.scenes : []
  const sceneCount = clampNumber(
    Math.round(request.sceneCount),
    1,
    AI_GENERATION_MAX_SCENES
  )
  const primaryCharacter = resolvePrimaryCharacterId(
    request.prompt,
    request.characterId
  )
  const fallbackTitleAnimation = resolveTitleAnimationForTone(
    request.tone,
    request.titleAnimation
  )
  const fixedSceneDuration =
    request.sceneDurationSeconds !== undefined
      ? roundSeconds(
          clampNumber(
            request.sceneDurationSeconds,
            0.5,
            MAX_SCENE_DURATION
          )
        )
      : null
  const scenes: Record<string, unknown>[] = []

  rawScenes.slice(0, sceneCount).forEach((rawScene, index) => {
    const scene = asRecord(rawScene)

    if (!scene) {
      return
    }

    const title =
      readString(scene.title, 120) ||
      readString(candidate.title, 120) ||
      `Scene ${index + 1}`
    const narration = readString(scene.narration, 600)
    const rawElements = Array.isArray(scene.elements) ? scene.elements : []
    const rawSceneDuration = readFiniteNumber(scene.durationSeconds)
    const rawElementEnds = rawElements
      .slice(0, AI_GENERATION_MAX_ELEMENTS_PER_SCENE)
      .map((element) => readFiniteNumber(asRecord(element)?.endSeconds))
      .filter((value): value is number => value !== null)
    const maxRawElementEnd =
      rawElementEnds.length > 0 ? Math.max(...rawElementEnds) : 0
    let sceneDuration: number
    let elementTimeScale = 1

    if (fixedSceneDuration !== null) {
      sceneDuration = fixedSceneDuration
    } else {
      const autoNarrationTiming = narration
        ? resolveAutoSceneTiming(narration, MAX_SCENE_DURATION)
        : null
      const baseDuration = Math.max(
        rawSceneDuration !== null && rawSceneDuration >= 0.5
          ? rawSceneDuration
          : 0,
        maxRawElementEnd,
        0.5
      )
      sceneDuration = roundSeconds(
        clampNumber(
          Math.max(baseDuration, autoNarrationTiming?.durationSeconds ?? 0),
          0.5,
          MAX_SCENE_DURATION
        )
      )

      if (sceneDuration > baseDuration + 0.05) {
        elementTimeScale = sceneDuration / baseDuration
      }
    }

    const scaleTime = (value: number | null): number | null =>
      value === null
        ? null
        : elementTimeScale === 1
          ? value
          : roundSeconds(value * elementTimeScale)
    const rawNarrationStart = scaleTime(
      readFiniteNumber(scene.narrationStartSeconds)
    )
    const rawNarrationEnd = scaleTime(
      readFiniteNumber(scene.narrationEndSeconds)
    )
    const preparedRawElements = rawElements
      .slice(0, AI_GENERATION_MAX_ELEMENTS_PER_SCENE)
      .map((element) => {
        if (elementTimeScale === 1) {
          return element
        }

        const record = asRecord(element)

        if (!record) {
          return element
        }

        const scaled: Record<string, unknown> = { ...record }
        const startSeconds = readFiniteNumber(record.startSeconds)
        const endSeconds = readFiniteNumber(record.endSeconds)

        if (startSeconds !== null) {
          scaled.startSeconds = roundSeconds(startSeconds * elementTimeScale)
        }

        if (endSeconds !== null) {
          scaled.endSeconds = roundSeconds(endSeconds * elementTimeScale)
        }

        return scaled
      })
    const elements = preparedRawElements
      .map((element) => normalizeElement(element, sceneDuration))
      .filter((element): element is Record<string, unknown> => element !== null)

    if (elements.length === 0) {
      elements.push({
        type: "text",
        text: title,
        placement: "title",
        startSeconds: 0,
        endSeconds: roundSeconds(
          Math.min(
            Math.max(MIN_ELEMENT_SECONDS, sceneDuration * 0.35),
            sceneDuration
          )
        ),
      })
    }

    const backgroundColor =
      typeof scene.backgroundColor === "string" &&
      /^#[0-9a-f]{6}$/i.test(scene.backgroundColor.trim())
        ? scene.backgroundColor.trim()
        : fallbackBackgrounds[index % fallbackBackgrounds.length]
    const fallbackPaletteEntry =
      AI_SCENE_PALETTE[index % AI_SCENE_PALETTE.length]
    const fallbackBackgroundPresetId =
      AI_SCENE_PALETTE.find(
        (entry) => entry.background === backgroundColor.toLowerCase()
      )?.backgroundPresetId ?? fallbackPaletteEntry.backgroundPresetId
    const normalizedBackgroundPresetId =
      typeof scene.backgroundPresetId === "string" &&
      isSceneBackgroundPresetId(scene.backgroundPresetId)
        ? scene.backgroundPresetId
        : fallbackBackgroundPresetId
    const rawOverlay = readFiniteNumber(scene.backgroundOverlay)
    const normalizedBackgroundOverlay =
      rawOverlay === null
        ? DEFAULT_BACKGROUND_OVERLAY
        : clampNumber(rawOverlay, 0, MAX_BACKGROUND_OVERLAY)
    const fallbackCameraMotion = resolveAiCameraMotionForScene(
      request.tone,
      index,
      Math.min(rawScenes.length, sceneCount) || 1
    )
    const normalizedCameraMotion =
      typeof scene.cameraMotion === "string" &&
      isSceneCameraMotion(scene.cameraMotion)
        ? scene.cameraMotion
        : fallbackCameraMotion

    const normalizedTitleAnimation =
      request.titleAnimation !== "auto"
        ? request.titleAnimation
        : typeof scene.titleAnimation === "string" &&
            isAnimationPresetId(scene.titleAnimation)
          ? scene.titleAnimation
          : fallbackTitleAnimation

    const normalized: Record<string, unknown> = {
      title,
      summary: readString(scene.summary, 600) || narration || title,
      durationSeconds: sceneDuration,
      backgroundColor,
      backgroundPresetId: normalizedBackgroundPresetId,
      backgroundOverlay: normalizedBackgroundOverlay,
      cameraMotion: normalizedCameraMotion,
      narration,
      titleAnimation: normalizedTitleAnimation,
      elements,
    }

    if (request.includeCharacter) {
      const rawChar = asRecord(scene.character)
      const fallbackChar = buildAiCharacterForScene({
        characterId: primaryCharacter,
        sceneIndex: index,
        totalScenes: Math.min(rawScenes.length, sceneCount) || 1,
        tone: request.tone,
        talking: Boolean(narration),
      })
      const chosenId =
        request.characterId !== "auto"
          ? request.characterId
          : typeof rawChar?.characterId === "string" &&
              isCharacterId(rawChar.characterId)
            ? rawChar.characterId
            : fallbackChar.characterId
      const candidateChar = {
        characterId: chosenId,
        pose:
          typeof rawChar?.pose === "string" && isCharacterPose(rawChar.pose)
            ? rawChar.pose
            : fallbackChar.pose,
        expression:
          typeof rawChar?.expression === "string" &&
          isCharacterExpression(rawChar.expression)
            ? rawChar.expression
            : fallbackChar.expression,
        facing:
          typeof rawChar?.facing === "string" &&
          isCharacterFacing(rawChar.facing)
            ? rawChar.facing
            : fallbackChar.facing,
        effect:
          typeof rawChar?.effect === "string" &&
          isCharacterEffect(rawChar.effect)
            ? rawChar.effect
            : fallbackChar.effect,
        talking:
          typeof rawChar?.talking === "boolean"
            ? rawChar.talking
            : fallbackChar.talking,
        animation:
          typeof rawChar?.animation === "string" &&
          isAnimationPresetId(rawChar.animation)
            ? rawChar.animation
            : fallbackChar.animation,
        ...(typeof rawChar?.speechBubble === "string" &&
        rawChar.speechBubble.trim()
          ? { speechBubble: readString(rawChar.speechBubble, 140) }
          : {}),
      }
      normalized.character = aiGeneratedCharacterSchema.parse(candidateChar)
    }

    if (narration) {
      // Prefer the caption window so the voiceover lines up with what is on
      // screen, even when the model returns nonsense narration times.
      const captionElements = elements.filter(
        (element) => element.type === "caption"
      )
      const captionStarts = captionElements
        .map((element) => readFiniteNumber(element.startSeconds))
        .filter((value): value is number => value !== null)
      const captionEnds = captionElements
        .map((element) => readFiniteNumber(element.endSeconds))
        .filter((value): value is number => value !== null)

      let start: number
      let end: number

      if (captionStarts.length > 0 && captionEnds.length > 0) {
        start = Math.min(...captionStarts)
        end = Math.max(...captionEnds)
      } else {
        const defaultStart = Math.min(
          roundSeconds(sceneDuration * 0.3),
          Math.max(0, sceneDuration - 0.5)
        )
        const rawStart = rawNarrationStart ?? defaultStart
        const rawEnd = rawNarrationEnd ?? sceneDuration

        start = clampNumber(rawStart, 0, Math.max(0, sceneDuration - 0.5))
        end = clampNumber(rawEnd, start, sceneDuration)
      }

      start = roundSeconds(clampNumber(start, 0, Math.max(0, sceneDuration - 0.5)))
      end = roundSeconds(clampNumber(end, start, sceneDuration))

      if (end - start < 0.5) {
        start = roundSeconds(
          clampNumber(sceneDuration - Math.max(1, sceneDuration * 0.3), 0, sceneDuration - 0.5)
        )
        end = sceneDuration
      }

      if (fixedSceneDuration === null) {
        // Auto duration: guarantee the narration window can hold the full
        // speech estimate so captions and voiceover are not cut off.
        const speechSeconds = estimateSpeechSeconds(narration)
        const desiredEnd = roundSeconds(start + speechSeconds + 0.15)

        if (desiredEnd > sceneDuration + 0.05) {
          sceneDuration = roundSeconds(
            clampNumber(desiredEnd + 0.25, 0.5, MAX_SCENE_DURATION)
          )
          normalized.durationSeconds = sceneDuration
        }

        const coveredEnd = roundSeconds(
          Math.min(sceneDuration, Math.max(end, desiredEnd))
        )

        if (coveredEnd > end) {
          end = coveredEnd
          const latestCaption = captionElements.reduce<Record<
            string,
            unknown
          > | null>((latest, element) => {
            if (!latest) {
              return element
            }

            return (readFiniteNumber(element.endSeconds) ?? 0) >
              (readFiniteNumber(latest.endSeconds) ?? 0)
              ? element
              : latest
          }, null)

          if (
            latestCaption &&
            (readFiniteNumber(latestCaption.endSeconds) ?? 0) < end
          ) {
            latestCaption.endSeconds = end
          }
        }
      }

      normalized.narrationStartSeconds = start
      normalized.narrationEndSeconds = end
    }

    scenes.push(normalized)
  })

  if (scenes.length === 0) {
    throw new AiPlanError("The AI provider returned no usable scenes.")
  }

  return {
    title:
      readString(candidate.title, 120) ||
      `${scenes[0]?.title ?? "AI"} draft`,
    summary: readString(candidate.summary, 1000),
    scenes,
  }
}

function extractGeminiText(payload: unknown): string {
  const root = asRecord(payload)
  const feedback = asRecord(root?.promptFeedback)
  const blockReason = feedback?.blockReason

  if (typeof blockReason === "string" && blockReason) {
    throw new AiPlanError(
      `Gemini blocked the request (${blockReason}).`,
      422
    )
  }

  const candidates = root?.candidates

  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new AiPlanError("Gemini returned no candidates.")
  }

  const content = asRecord(asRecord(candidates[0])?.content)
  const parts = content?.parts

  if (!Array.isArray(parts)) {
    throw new AiPlanError("Gemini returned an empty response.")
  }

  const text = parts
    .map((part) => asRecord(part))
    .filter((part): part is Record<string, unknown> => part !== null)
    .filter((part) => part.thought !== true)
    .map((part) => (typeof part.text === "string" ? part.text : ""))
    .join("")
    .trim()

  if (!text) {
    throw new AiPlanError("Gemini returned an empty response.")
  }

  return text
}

type PlanRequest = ReturnType<typeof aiGenerationRequestSchema.parse>

async function requestPlanFromKey(
  provider: ResolvedAiProvider,
  key: ResolvedAiProvider["keys"][number],
  request: PlanRequest
): Promise<AiGeneratedPlan> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const isGemini = provider.api === "gemini"
  const endpoint = isGemini
    ? `${provider.baseUrl}/models/${encodeURIComponent(provider.model)}:generateContent`
    : `${provider.baseUrl}/chat/completions`

  const send = (disableThinking: boolean): Promise<Response> =>
    fetch(endpoint, {
      method: "POST",
      headers: isGemini
        ? {
            "Content-Type": "application/json",
            "x-goog-api-key": key.apiKey,
          }
        : {
            "Content-Type": "application/json",
            Authorization: `Bearer ${key.apiKey}`,
            ...provider.extraHeaders,
          },
      body: JSON.stringify(
        isGemini
          ? {
              systemInstruction: {
                parts: [{ text: buildSystemPrompt() }],
              },
              contents: [
                {
                  role: "user",
                  parts: [{ text: buildUserPrompt(request) }],
                },
              ],
              generationConfig: {
                responseMimeType: "application/json",
                temperature: 0.7,
                maxOutputTokens: 4096,
                // Structured JSON needs no long reasoning, and thinking tokens
                // count against the response budget and latency.
                ...(disableThinking
                  ? {}
                  : { thinkingConfig: { thinkingBudget: 0 } }),
              },
            }
          : {
              model: provider.model,
              messages: [
                { role: "system", content: buildSystemPrompt() },
                { role: "user", content: buildUserPrompt(request) },
              ],
              response_format: { type: "json_object" },
              temperature: 0.7,
              max_tokens: 4000,
              stream: false,
            }
      ),
      signal: controller.signal,
    })

  try {
    let response = await send(false)
    let detail = ""

    if (!response.ok) {
      detail = await response.text().catch(() => "")

      // Newer Gemini models may reject thinkingBudget; retry without it.
      if (isGemini && response.status === 400 && /thinking/i.test(detail)) {
        response = await send(true)
        detail = response.ok ? "" : await response.text().catch(() => "")
      }
    }

    if (!response.ok) {
      throw new AiPlanError(
        `${provider.label} request failed with ${response.status} (key ${key.hint})${
          detail ? `: ${detail.slice(0, 200)}` : ""
        }.`,
        response.status === 401 || response.status === 403 ? 401 : 502
      )
    }

    const payload: unknown = await response.json()
    const content = isGemini
      ? extractGeminiText(payload)
      : extractMessageContent(payload)
    const rawPlan = parseModelJson(content)
    const normalized = normalizePlanCandidate(rawPlan, request)

    return aiGeneratedPlanSchema.parse(normalized)
  } catch (error) {
    if (error instanceof AiPlanError) {
      throw error
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new AiPlanError(
        `${provider.label} request timed out (key ${key.hint}).`
      )
    }

    throw new AiPlanError(
      error instanceof Error
        ? error.message
        : `${provider.label} request failed.`
    )
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * A key can fail because its free quota is exhausted, so retryable failures
 * (quota, auth, or provider outage) move on to the next stored key.
 */
function isRetryableProviderError(error: AiPlanError): boolean {
  return (
    error.status === 401 ||
    error.status === 402 ||
    error.status === 403 ||
    error.status === 429 ||
    error.status >= 500
  )
}

async function requestWithProvider(
  provider: ResolvedAiProvider,
  request: PlanRequest
): Promise<AiGeneratedPlan> {
  let lastError: AiPlanError | null = null

  for (let index = 0; index < provider.keys.length; index += 1) {
    const key = provider.keys[index]

    try {
      return await requestPlanFromKey(provider, key, request)
    } catch (error) {
      const planError =
        error instanceof AiPlanError
          ? error
          : new AiPlanError(
              error instanceof Error
                ? error.message
                : `${provider.label} request failed.`
            )

      lastError = planError

      if (
        !isRetryableProviderError(planError) ||
        index === provider.keys.length - 1
      ) {
        break
      }
    }
  }

  throw lastError ?? new AiPlanError(`${provider.label} request failed.`)
}

export async function requestAiPlan(
  input: unknown,
  providerId?: AiProviderId
): Promise<{
  plan: AiGeneratedPlan
  model: string
  provider: string
  providerId: AiProviderId
}> {
  const request = aiGenerationRequestSchema.parse(input)
  const primary = await resolveAiProvider(providerId)

  if (!primary) {
    throw new AiPlanError(
      "No AI provider is configured. Add a key in Settings, or set OPENROUTER_API_KEY / GEMINI_API_KEY on the server.",
      503
    )
  }

  const candidates: ResolvedAiProvider[] = [primary]

  // Provider outage (for example Gemini 503 "high demand") should not drop the
  // user to the generic local template while another configured provider can
  // still write the story.
  if (!providerId) {
    for (const definition of AI_PROVIDER_DEFINITIONS) {
      if (definition.id === primary.id) {
        continue
      }

      const alternative = await resolveAiProvider(definition.id)

      if (alternative) {
        candidates.push(alternative)
      }
    }
  }

  let lastError: AiPlanError | null = null

  for (const provider of candidates) {
    try {
      const plan = await requestWithProvider(provider, request)

      return {
        plan,
        model: provider.model,
        provider: provider.label,
        providerId: provider.id,
      }
    } catch (error) {
      const planError =
        error instanceof AiPlanError
          ? error
          : new AiPlanError(
              error instanceof Error
                ? error.message
                : `${provider.label} request failed.`
            )

      lastError = planError

      // A malformed request will fail everywhere; everything else may be a
      // provider-specific problem.
      if (planError.status === 400) {
        break
      }
    }
  }

  throw lastError ?? new AiPlanError("All AI providers failed.")
}

export interface AiProviderTestKeyResult {
  keyId: string
  hint: string
  source: "settings" | "env"
  ok: boolean
  message: string
}

export interface AiProviderTestResult {
  ok: boolean
  model: string
  results: AiProviderTestKeyResult[]
}

/**
 * Validates keys against the provider's model listing endpoint. This is much
 * cheaper than a completion and never consumes generation quota.
 */
export async function testAiProvider(input: {
  provider: AiProviderId
  apiKey?: string
  model?: string
}): Promise<AiProviderTestResult> {
  const provider = await resolveAiProvider(input.provider)
  const manualKey = input.apiKey?.trim()
  const keys = manualKey
    ? [
        {
          id: "manual",
          apiKey: manualKey,
          hint: maskApiKey(manualKey),
          source: "settings" as const,
        },
      ]
    : (provider?.keys ?? [])

  if (keys.length === 0) {
    throw new AiPlanError("Add a key first, then test it.", 400)
  }

  const definition = getProviderDefinition(input.provider)

  if (!definition) {
    throw new AiPlanError("Unknown provider.", 400)
  }

  const baseUrl = (
    provider?.baseUrl ||
    process.env[definition.baseUrlEnv]?.trim() ||
    definition.defaultBaseUrl
  ).replace(/\/+$/, "")
  const model =
    input.model?.trim() || provider?.model || definition.defaultModel
  const isGemini = definition.api === "gemini"
  const results: AiProviderTestKeyResult[] = []

  for (const key of keys) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), TEST_TIMEOUT_MS)

    try {
      const response = await fetch(`${baseUrl}/models`, {
        method: "GET",
        headers: isGemini
          ? { "x-goog-api-key": key.apiKey }
          : {
              Authorization: `Bearer ${key.apiKey}`,
              ...(provider?.extraHeaders ?? {}),
            },
        signal: controller.signal,
      })

      if (response.ok) {
        results.push({
          keyId: key.id,
          hint: key.hint,
          source: key.source,
          ok: true,
          message: "Key accepted.",
        })
      } else {
        const detail = await response.text().catch(() => "")

        results.push({
          keyId: key.id,
          hint: key.hint,
          source: key.source,
          ok: false,
          message: `Rejected with ${response.status}${
            detail ? `: ${detail.slice(0, 160)}` : ""
          }.`,
        })
      }
    } catch (error) {
      results.push({
        keyId: key.id,
        hint: key.hint,
        source: key.source,
        ok: false,
        message:
          error instanceof DOMException && error.name === "AbortError"
            ? "Timed out."
            : error instanceof Error
              ? error.message
              : "Request failed.",
      })
    } finally {
      clearTimeout(timeout)
    }
  }

  return {
    ok: results.some((result) => result.ok),
    model,
    results,
  }
}
