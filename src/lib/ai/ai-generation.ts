import { z } from "zod"

import {
  ANIMATION_PRESET_IDS,
  MIN_CLIP_DURATION_MS,
  buildPresetKeyframes,
  type AnimationPresetId,
} from "@/lib/animation"
import {
  buildCaptionCuesFromTranscript,
  createCaptionElement,
} from "@/lib/captions"
import type {
  Asset,
  CaptionAnimationStyle,
  CharacterEffect,
  CharacterExpression,
  CharacterFacing,
  CharacterId,
  CharacterPose,
  SceneAudioElement,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneCharacterElement,
  SceneElement,
  SceneTextElement,
} from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import {
  DEFAULT_BACKGROUND_OVERLAY,
  MAX_BACKGROUND_OVERLAY,
  SCENE_BACKGROUND_PRESET_IDS,
  SCENE_CAMERA_MOTION_IDS,
  getSceneBackgroundPreset,
} from "@/lib/scene-backgrounds"
import { MAX_SCENE_DURATION } from "@/lib/scene-meta"
import {
  clamp as clampNumber,
  createAudioElement,
  createCharacterElement,
  createTextElement,
} from "@/lib/scene-editor"

import {
  resolveAutoSceneTiming,
  resolveFixedSceneTiming,
} from "./scene-duration"

/**
 * AI Generation MVP.
 *
 * The generator never executes provider output. Remote results are parsed as
 * unknown JSON, validated with Zod, then mapped to normal editor elements. When
 * no provider is configured, or the provider fails validation, a deterministic
 * local draft engine produces a valid plan instead.
 */

export const AI_GENERATION_PROMPT_MAX = 2000
export const AI_GENERATION_MAX_SCENES = 5
export const AI_GENERATION_MAX_ELEMENTS_PER_SCENE = 12
export const AI_GENERATION_DEFAULT_DURATION_SECONDS = 5

const hexColorSchema = z
  .string()
  .trim()
  .regex(/^#[0-9a-f]{6}$/i, "Color must be a hex value like #0f172a.")

const placementSchema = z.enum(["title", "subtitle", "caption"])
type AiElementPlacement = z.infer<typeof placementSchema>
const captionAnimationStyleSchema = z.enum([
  "pop-up",
  "karaoke",
  "highlight",
  "word-by-word",
])
const titleAnimationSchema = z.enum(ANIMATION_PRESET_IDS)
const backgroundPresetIdSchema = z.enum(SCENE_BACKGROUND_PRESET_IDS)
const cameraMotionSchema = z.enum(SCENE_CAMERA_MOTION_IDS)
const characterIdSchema = z.enum([
  "raka",
  "nadia",
  "ridwan",
  "bimo",
  "dimas",
  "sari",
  "tika",
  "ayah",
  "ibu",
  "guru",
  "bu_guru",
  "kakek",
  "adik",
  "fatih",
  "fatih_kid",
  "fatih_old",
  "baby",
  "murad",
  "ulama",
  "vizier",
  "janissary",
  "janissary_2",
  "sailor",
  "guard",
])
const characterPoseSchema = z.enum([
  "diam",
  "lambai",
  "tunjuk",
  "tunjuk_atas",
  "ide",
  "jempol",
  "sorak",
  "mikir",
  "kaget",
  "sedih",
  "marah",
  "jalan",
  "lari",
  "duduk",
])
const characterExpressionSchema = z.enum([
  "senang",
  "tenang",
  "tertawa",
  "kaget",
  "marah",
  "mikir",
  "sedih",
  "malu",
  "semangat",
  "panik",
  "bangga",
  "jahil",
  "cemas",
  "terpana",
])
const characterFacingSchema = z.enum(["front", "left", "right"])
const characterEffectSchema = z.enum([
  "none",
  "tanda_seru",
  "tanya",
  "bohlam",
  "hati",
  "kilau",
  "zzz",
  "keringat",
  "bintang",
  "not",
])
export const aiGeneratedCharacterSchema = z
  .object({
    characterId: characterIdSchema,
    pose: characterPoseSchema,
    expression: characterExpressionSchema,
    facing: characterFacingSchema.default("front"),
    effect: characterEffectSchema.default("none"),
    talking: z.boolean().default(true),
    speechBubble: z.string().trim().max(140).optional(),
    /** Keyframe motion preset applied to the character layer. */
    animation: titleAnimationSchema.optional(),
  })
  .strict()
const toneSchema = z.enum(["clear", "energetic", "cinematic"])

export type AiGenerationTone = z.infer<typeof toneSchema>

export const AI_TONE_OPTIONS: ReadonlyArray<{
  value: AiGenerationTone
  label: string
  description: string
}> = [
  {
    value: "clear",
    label: "Clear & direct",
    description: "Short, explanatory lines for tutorials and product stories.",
  },
  {
    value: "energetic",
    label: "Energetic",
    description: "Punchy lines for promos, launches, and social clips.",
  },
  {
    value: "cinematic",
    label: "Cinematic",
    description: "Calm, atmospheric lines for teasers and openers.",
  },
]

export const aiGeneratedElementSchema = z
  .object({
    type: z.enum(["text", "caption"]),
    text: z.string().trim().min(1, "Element text is required.").max(2000),
    placement: placementSchema,
    startSeconds: z.number().finite().min(0),
    endSeconds: z.number().finite().min(0),
    animationStyle: captionAnimationStyleSchema.optional(),
  })
  .strict()
  .superRefine((element, ctx) => {
    if (element.endSeconds - element.startSeconds < 0.2 - 1e-6) {
      ctx.addIssue({
        code: "custom",
        message: "An element must stay visible for at least 0.2 seconds.",
        path: ["endSeconds"],
      })
    }
  })

export const aiGeneratedSceneSchema = z
  .object({
    title: z.string().trim().min(1, "Scene title is required.").max(120),
    summary: z.string().trim().max(600),
    durationSeconds: z
      .number()
      .finite()
      .min(0.5)
      .max(MAX_SCENE_DURATION),
    backgroundColor: hexColorSchema,
    /** Optional preset backdrop (gradient, pattern, or vector scene). */
    backgroundPresetId: backgroundPresetIdSchema.optional(),
    backgroundOverlay: z
      .number()
      .finite()
      .min(0)
      .max(MAX_BACKGROUND_OVERLAY)
      .optional(),
    /** Slow whole-frame camera move during playback. */
    cameraMotion: cameraMotionSchema.optional(),
    /** Narration used for the voiceover. Empty means "no voiceover". */
    narration: z.string().trim().max(600).default(""),
    /** Optional narration window; applied only when narration is present. */
    narrationStartSeconds: z.number().finite().min(0).optional(),
    narrationEndSeconds: z.number().finite().min(0).optional(),
    titleAnimation: titleAnimationSchema.optional(),
    character: aiGeneratedCharacterSchema.optional(),
    elements: z
      .array(aiGeneratedElementSchema)
      .min(1)
      .max(AI_GENERATION_MAX_ELEMENTS_PER_SCENE * 2),
  })
  .strict()
  .superRefine((scene, ctx) => {
    for (const [index, element] of scene.elements.entries()) {
      if (element.endSeconds > scene.durationSeconds + 0.001) {
        ctx.addIssue({
          code: "custom",
          message: "An element cannot end after its scene.",
          path: ["elements", index, "endSeconds"],
        })
      }
    }

    if (!scene.narration) {
      return
    }

    const start = scene.narrationStartSeconds ?? 0
    const end = scene.narrationEndSeconds ?? scene.durationSeconds

    if (start >= scene.durationSeconds) {
      ctx.addIssue({
        code: "custom",
        message: "A voiceover must start before its scene ends.",
        path: ["narrationStartSeconds"],
      })
    }

    if (end > scene.durationSeconds + 0.001) {
      ctx.addIssue({
        code: "custom",
        message: "A voiceover cannot end after its scene.",
        path: ["narrationEndSeconds"],
      })
    }

    if (end - start < 0.2 - 1e-6) {
      ctx.addIssue({
        code: "custom",
        message: "A voiceover must cover at least 0.2 seconds.",
        path: ["narrationEndSeconds"],
      })
    }
  })

export const aiGeneratedPlanSchema = z
  .object({
    title: z.string().trim().min(1, "Plan title is required.").max(120),
    summary: z.string().trim().max(1000),
    scenes: z.array(aiGeneratedSceneSchema).min(1).max(AI_GENERATION_MAX_SCENES),
  })
  .strict()

export const aiGenerationRequestSchema = z
  .object({
    prompt: z
      .string()
      .trim()
      .min(3, "Write at least a few words about your idea.")
      .max(AI_GENERATION_PROMPT_MAX),
    tone: toneSchema.default("clear"),
    sceneCount: z
      .number()
      .int()
      .min(1)
      .max(AI_GENERATION_MAX_SCENES)
      .default(1),
    /** Fixed duration per scene. Omit to size each scene from its narration. */
    sceneDurationSeconds: z
      .number()
      .finite()
      .min(0.5)
      .max(MAX_SCENE_DURATION)
      .optional(),
    includeCaptions: z.boolean().default(true),
    includeVoiceover: z.boolean().default(false),
    includeCharacter: z.boolean().default(true),
    characterId: z.union([z.literal("auto"), characterIdSchema]).default("auto"),
    titleAnimation: z
      .union([z.literal("auto"), titleAnimationSchema])
      .default("auto"),
  })
  .strict()

export type AiGeneratedCharacter = z.infer<typeof aiGeneratedCharacterSchema>

export type AiGeneratedElement = z.infer<typeof aiGeneratedElementSchema>
export type AiGeneratedScene = z.infer<typeof aiGeneratedSceneSchema>
export type AiGeneratedPlan = z.infer<typeof aiGeneratedPlanSchema>
export type AiGenerationRequest = z.input<typeof aiGenerationRequestSchema>

export interface AiGenerationResult {
  plan: AiGeneratedPlan
  mode: "local" | "remote"
  notice: string
}

export const AI_SCENE_PALETTE: ReadonlyArray<{
  background: string
  accent: string
  backgroundPresetId: SceneBackgroundPresetId
}> = [
  { background: "#0f172a", accent: "#facc15", backgroundPresetId: "midnight" },
  { background: "#1e1b4b", accent: "#a5b4fc", backgroundPresetId: "aurora" },
  { background: "#042f2e", accent: "#5eead4", backgroundPresetId: "ocean" },
  { background: "#3b0764", accent: "#f0abfc", backgroundPresetId: "twilight" },
  { background: "#431407", accent: "#fdba74", backgroundPresetId: "sunset" },
]

const durationTokenPattern =
  /\b\d+(?:[.,]\d+)?\s*(?:-|–)?\s*(?:seconds?|secs?|minutes?|mins?|detik|menit|s)\b/gi

const commandPrefixPatterns = [
  /^(?:please\s+)?(?:(?:can|could|would)\s+you\s+)?(?:help\s+me\s+)?(?:make|create|generate|build|write|produce|design|draft|turn)\s+(?:me\s+)?/i,
  /^(?:tolong\s+|mohon\s+)?(?:buatkan|buatlah|buat|bikinkan|bikinin|bikin|hasilkan|generate|susunkan|susun|tuliskan|tulis|rancangkan|rancang|berikan|kasih|carikan|jelaskan)\s+(?:saya|aku|gue|kami|kita|dong|ya)?\s*/i,
]

const mediaPrefixPatterns = [
  /^(?:(?:a|an|the)\s+)?(?:(?:short|quick|simple|animated|cinematic|engaging|educational|professional|fun|social)\s+)*(?:video|scene|story|reel|clip|explainer|presentation|ad|commercial|lesson|guide|overview)\s+(?:about|on|for|explaining|that explains|covering)\s+/i,
  /^(?:(?:sebuah|satu)\s+)?(?:(?:video|konten|cerita|adegan|klip|materi|penjelasan|panduan|tutorial|iklan|presentasi|reels?|ide|gagasan|konsep|naskah|skrip|dongeng)\s+)*(?:tentang|mengenai|soal|untuk|buat|yang\s+membahas)\s+/i,
]

const trailingRequestPatterns = [
  /\s+(?:with|including)\s+(?:captions?|voice\s?over|narration|music|sound)\b.*$/i,
  /\s+(?:dengan|serta|plus|pakai)\s+(?:caption|teks|narasi|suara|voice\s?over|musik|audio)\b.*$/i,
]

const englishSubjectClauseBreak =
  /\b(?:can|could|will|would|should|may|might|helps?|matters?|works?|makes?|means?|improves?|reduces?|boosts?|builds?|creates?|starts?|begins?|feels?|looks?|takes?|gives?|needs?|is|are|was|were|do|does|did|when|because|so that)\b/i

const indonesianSubjectClauseBreak =
  /\b(?:yang|agar|supaya|karena|sehingga|kalau|jika|bila|ketika|saat|dengan)\b/i

const indonesianMarkers =
  /\b(?:yang|dan|untuk|dengan|saya|aku|tidak|adalah|akan|dari|pada|kita|bisa|karena|agar|supaya|membuat|kenapa|mengapa|bagaimana|cara|tentang|mengenai|soal|detik|menit)\b/gi

const englishMarkers =
  /\b(?:the|this|that|these|those|a|an|is|are|was|were|be|been|being|have|has|had|do|does|did|why|how|what|when|where|which|who|whom|about|for|with|and|or|but|of|to|in|on|at|by|from|as|your|you|we|they|it|its|our|their|should|could|would|can|will|make|create|explain|guide|benefits|matters|matter|students|sleep|coffee)\b/gi

/** Local API route that proxies to the configured LLM provider. */
export const AI_PLAN_API_PATH = "/api/ai/plan"

const remoteEndpoint =
  process.env.NEXT_PUBLIC_AI_GENERATION_ENDPOINT?.trim() || AI_PLAN_API_PATH

export type NarrativeLanguage = "en" | "id"

type NarrativeIntent =
  | "why"
  | "howto"
  | "what"
  | "benefits"
  | "tips"
  | "guide"
  | "idea"

interface NarrativeBeat {
  title: string
  lines: string[]
}

const intentLabels: Record<NarrativeIntent, string> = {
  why: "why it matters",
  howto: "a practical guide",
  what: "a quick overview",
  benefits: "the benefits",
  tips: "practical tips",
  guide: "a short guide",
  idea: "a short explainer",
}

const intentLabelsById: Record<NarrativeIntent, string> = {
  why: "kenapa ini penting",
  howto: "panduan praktis",
  what: "penjelasan singkat",
  benefits: "manfaatnya",
  tips: "tips praktis",
  guide: "panduan singkat",
  idea: "penjelasan singkat",
}

function capitalize(value: string): string {
  if (!value) {
    return value
  }

  return value.charAt(0).toUpperCase() + value.slice(1)
}

/**
 * Language hint for prompts. "unknown" means the prompt has no reliable
 * signal ("kopi", "video masa depan"), so the planner must infer the language
 * from the prompt itself instead of being told the wrong one.
 */
export type PromptLanguageHint = NarrativeLanguage | "unknown"

export function detectPromptLanguage(text: string): PromptLanguageHint {
  const indonesianMatches = text.match(indonesianMarkers)?.length ?? 0
  const englishMatches = text.match(englishMarkers)?.length ?? 0

  if (indonesianMatches === 0 && englishMatches === 0) {
    return "unknown"
  }

  if (indonesianMatches >= englishMatches) {
    return "id"
  }

  return "en"
}

/**
 * Local fallback engine language. Indonesian wins ties and unknown prompts
 * because this editor is Indonesian-first; explicit English signals still win.
 */
export function detectNarrativeLanguage(text: string): NarrativeLanguage {
  return detectPromptLanguage(text) === "en" ? "en" : "id"
}

function stripPromptScaffolding(prompt: string): string {
  let text = prompt.trim().replace(/\s+/g, " ").trim()
  text = text.replace(durationTokenPattern, " ").replace(/\s+/g, " ").trim()

  for (let pass = 0; pass < 3; pass += 1) {
    let stripped = text

    for (const pattern of commandPrefixPatterns) {
      stripped = stripped.replace(pattern, " ").trim()
    }

    if (stripped === text) {
      break
    }

    text = stripped
  }

  for (const pattern of mediaPrefixPatterns) {
    text = text.replace(pattern, " ").trim()
  }

  for (const pattern of trailingRequestPatterns) {
    text = text.replace(pattern, " ").trim()
  }

  text = text.replace(/^[\s,;:.-]+|[\s,;:.-]+$/g, "").trim()

  return text
}

function detectNarrativeIntent(text: string): NarrativeIntent {
  const lower = text.toLowerCase().trim()

  if (/^(?:why|mengapa|kenapa|alasan)\b/i.test(lower)) {
    return "why"
  }

  if (/^(?:how|howto|cara|bagaimana|gimana)\b/i.test(lower)) {
    return "howto"
  }

  if (/^(?:what|apa\s+(?:itu|yang)|pengertian)\b/i.test(lower)) {
    return "what"
  }

  if (/^(?:(?:the\s+)?benefits?\b|manfaat|keuntungan|kegunaan)/i.test(lower)) {
    return "benefits"
  }

  if (
    /^(?:(?:a|an|the)\s+)?(?:(?:quick|practical|simple|useful|short|best)\s+)?(?:\d+\s+)?(?:tips?|kiat)\b/i.test(
      lower
    )
  ) {
    return "tips"
  }

  if (
    /^(?:(?:a|an|the)\s+)?(?:(?:quick|practical|simple|useful|short|beginner'?s?)\s+)?(?:guide|panduan)\b/i.test(
      lower
    )
  ) {
    return "guide"
  }

  return "idea"
}

/**
 * Reduces a prompt to the subject the draft should talk about. Command verbs,
 * media descriptions, time requests, and explanation scaffolding are removed so
 * the generated narration never just repeats the raw prompt.
 */
function extractNarrativeSubject(
  text: string,
  intent: NarrativeIntent,
  language: NarrativeLanguage
): string {
  let subject = text.trim()

  subject = subject
    .replace(/^(?:why|mengapa|kenapa|alasan)\s+/i, "")
    .replace(
      /^(?:how|howto)\s+(?:to|do|can|could|should|would|might)(?:\s+(?:i|we|you))?\s+/i,
      ""
    )
    .replace(/^(?:cara|bagaimana|gimana)\s+(?:untuk\s+)?/i, "")
    .replace(/^what\s+(?:is|are|does|do|was|were)\s+/i, "")
    .replace(/^apa\s+(?:itu|yang)\s+/i, "")
    .replace(/^pengertian\s+(?:dari\s+)?/i, "")
    .replace(/^(?:the\s+)?benefits?\s+(?:of|to|for)\s+/i, "")
    .replace(/^(?:manfaat|keuntungan|kegunaan)\s+(?:dari|untuk)\s+/i, "")
    .replace(
      /^(?:(?:a|an|the)\s+)?(?:(?:quick|practical|simple|useful|short|best)\s+)?(?:\d+\s+)?tips?\s+(?:for|on|to|about)\s+/i,
      ""
    )
    .replace(/^(?:tips|kiat)(?:\s+\w+)?\s+(?:untuk|tentang|soal)\s+/i, "")
    .replace(
      /^(?:(?:a|an|the)\s+)?(?:(?:quick|practical|simple|useful|short|beginner'?s?)\s+)?guide\s+(?:to|for|on)\s+/i,
      ""
    )
    .replace(/^panduan\s+(?:untuk|tentang|soal)\s+/i, "")
    .trim()

  const clause =
    language === "id"
      ? indonesianSubjectClauseBreak.exec(subject)
      : englishSubjectClauseBreak.exec(subject)

  if (clause && clause.index > 2) {
    subject = subject.slice(0, clause.index).trim()
  }

  subject = subject.replace(/[.,;:!?]+$/g, "").trim()

  return limitText(subject || text || "your idea", 60)
}

/**
 * Builds a five-beat narrative for the local engine. Beats are selected based on
 * the requested scene count so a short video still keeps an opening, a core
 * idea, and a takeaway instead of repeating one prompt sentence.
 */
function buildEnglishNarrativeBeats(
  intent: NarrativeIntent,
  subject: string
): NarrativeBeat[] {
  const topic = lowerFirst(subject)

  if (intent === "howto") {
    return [
      {
        title: "Start here",
        lines: [
          `Here is a simple way to ${topic}.`,
          "The trick is to begin with one clear action.",
        ],
      },
      {
        title: "First move",
        lines: [
          "Decide what the smallest useful version looks like.",
          "Then do it once today, before adding anything else.",
        ],
      },
      {
        title: "Build the rhythm",
        lines: [
          "Attach the new action to something you already do.",
          "A steady cue matters more than a perfect plan.",
        ],
      },
      {
        title: "Stay on track",
        lines: [
          "Check your progress in seconds, not minutes.",
          "Keep what helps and drop what adds friction.",
        ],
      },
      {
        title: "Keep going",
        lines: [
          "Repeat the step until it feels normal.",
          "Then raise the challenge just enough to stay interested.",
        ],
      },
    ]
  }

  if (intent === "what") {
    return [
      {
        title: "The short answer",
        lines: [
          `Let's break down ${topic} into a few clear parts.`,
          "The basics are easier to grasp than the jargon suggests.",
        ],
      },
      {
        title: "Why it matters",
        lines: [
          "The details shape how it works in everyday life.",
          "That is where the practical value comes from.",
        ],
      },
      {
        title: "A useful example",
        lines: [
          "Think of it as a system with inputs, choices, and results.",
          "Change one input and the outcome often shifts with it.",
        ],
      },
      {
        title: "What to watch for",
        lines: [
          "The biggest mistake is treating it like a one-time fix.",
          "Context matters, so keep adjusting as you learn.",
        ],
      },
      {
        title: "In practice",
        lines: [
          "Use the idea as a tool, not a rigid rule.",
          "Test it, notice what changes, and refine the next attempt.",
        ],
      },
    ]
  }

  if (intent === "benefits") {
    return [
      {
        title: "The payoff",
        lines: [
          `The value of ${topic} shows up when it is consistent.`,
          "Small improvements can compound over time.",
        ],
      },
      {
        title: "Less friction",
        lines: [
          "The first benefit is a clearer, calmer starting point.",
          "Less guessing means more energy for the work itself.",
        ],
      },
      {
        title: "More momentum",
        lines: [
          "Small wins make it easier to keep going on busy days.",
          "Momentum grows when progress is visible.",
        ],
      },
      {
        title: "Better decisions",
        lines: [
          "A repeatable process frees up attention for what matters.",
          "You spend less time deciding and more time doing.",
        ],
      },
      {
        title: "The takeaway",
        lines: [
          "Choose the benefit you care about most.",
          "Then build the smallest routine that protects it.",
        ],
      },
    ]
  }

  if (intent === "tips") {
    return [
      {
        title: "Start small",
        lines: [
          "The best first tip is to lower the barrier to starting.",
          "Make the first version almost too easy.",
        ],
      },
      {
        title: "Keep it visible",
        lines: [
          "Put the reminder where you will see it before you need it.",
          "Out of sight usually means out of mind.",
        ],
      },
      {
        title: "Make it repeatable",
        lines: [
          "A simple checklist beats a perfect plan that never gets used.",
          "Write down only the steps that truly matter.",
        ],
      },
      {
        title: "Review and adjust",
        lines: [
          "At the end of the week, keep what worked and drop the rest.",
          "Tiny adjustments are easier to sustain than big overhauls.",
        ],
      },
      {
        title: "The next step",
        lines: [
          "Pick one tip and test it for seven days.",
          "Let the results tell you what to keep.",
        ],
      },
    ]
  }

  if (intent === "guide") {
    return [
      {
        title: "The starting point",
        lines: [
          `A good guide to ${topic} begins with the goal.`,
          "Know what success should look like before you add details.",
        ],
      },
      {
        title: "The essentials",
        lines: [
          "Focus on the few parts that carry most of the value.",
          "Everything else can wait until the foundation is stable.",
        ],
      },
      {
        title: "A simple process",
        lines: [
          "Move from a rough version to a clearer one.",
          "Each pass should make the next decision easier.",
        ],
      },
      {
        title: "Common traps",
        lines: [
          "Watch for scope that grows faster than your time.",
          "Simple is usually more useful than impressive.",
        ],
      },
      {
        title: "The takeaway",
        lines: [
          "Start with the goal, keep the process light, and review often.",
          "That is how a good guide becomes a habit.",
        ],
      },
    ]
  }

  if (intent === "why") {
    return [
      {
        title: "The big question",
        lines: [
          `Let's take a closer look at ${topic}.`,
          "The answer is more practical than it sounds.",
        ],
      },
      {
        title: "What gets in the way",
        lines: [
          "Most people lose momentum when the first step is unclear.",
          "A busy day leaves little room for guesswork.",
        ],
      },
      {
        title: "A better approach",
        lines: [
          "Make the starting point small enough to repeat.",
          "A simple cue can turn intention into action.",
        ],
      },
      {
        title: "What changes",
        lines: [
          "Once the start feels easy, consistency becomes realistic.",
          "Progress shows up in small, steady wins.",
        ],
      },
      {
        title: "The takeaway",
        lines: [
          `Keep ${topic} simple, visible, and easy to begin.`,
          "That is the part worth remembering.",
        ],
      },
    ]
  }

  return [
    {
      title: "A closer look",
      lines: [
        `Let's take a closer look at ${topic}.`,
        "The goal is to make the idea clear and useful.",
      ],
    },
    {
      title: "Why it matters",
      lines: [
        "The topic matters because it shapes real decisions.",
        "A little context makes the details easier to follow.",
      ],
    },
    {
      title: "The core idea",
      lines: [
        "Break the idea into a beginning, a middle, and a result.",
        "Keep each part focused on one job.",
      ],
    },
    {
      title: "What to try",
      lines: [
        "Test the smallest useful version first.",
        "Then improve the parts that create the most friction.",
      ],
    },
    {
      title: "The takeaway",
      lines: [
        "Keep what works, remove what distracts, and stay simple.",
        "That is the version people will remember.",
      ],
    },
  ]
}

/**
 * Indonesian narrative beats. Same five-act shape as the English set, but the
 * lines are written in Indonesian so local drafts stop mixing languages.
 */
function buildIndonesianNarrativeBeats(
  intent: NarrativeIntent,
  subject: string
): NarrativeBeat[] {
  const topic = lowerFirst(subject)

  if (intent === "howto") {
    return [
      {
        title: "Mulai dari sini",
        lines: [
          `Ini cara sederhana untuk ${topic}.`,
          "Kuncinya adalah satu langkah jelas di awal.",
        ],
      },
      {
        title: "Langkah pertama",
        lines: [
          "Tentukan versi paling kecil yang tetap berguna.",
          "Lakukan sekali hari ini sebelum menambah hal lain.",
        ],
      },
      {
        title: "Bangun ritme",
        lines: [
          "Tempelkan kebiasaan baru pada rutinitas yang sudah ada.",
          "Isyarat yang tetap lebih penting daripada rencana sempurna.",
        ],
      },
      {
        title: "Jaga konsistensi",
        lines: [
          "Cek kemajuan dalam hitungan detik, bukan menit.",
          "Pertahankan yang membantu dan buang yang menghambat.",
        ],
      },
      {
        title: "Lanjutkan",
        lines: [
          "Ulangi langkahnya sampai terasa biasa.",
          "Setelah itu, naikkan tantangannya sedikit demi sedikit.",
        ],
      },
    ]
  }

  if (intent === "what") {
    return [
      {
        title: "Jawaban singkat",
        lines: [
          `Mari kita uraikan ${topic} menjadi beberapa bagian.`,
          "Dasarnya tidak sesulit istilahnya terdengar.",
        ],
      },
      {
        title: "Kenapa penting",
        lines: [
          "Detailnya menentukan cara kerja di kehidupan nyata.",
          "Di situlah nilai praktisnya muncul.",
        ],
      },
      {
        title: "Contoh sederhana",
        lines: [
          "Bayangkan ini sebagai sistem dengan masukan dan hasil.",
          "Ubah satu bagian, hasilnya ikut bergeser.",
        ],
      },
      {
        title: "Yang perlu diperhatikan",
        lines: [
          "Kesalahan terbesar adalah menganggapnya solusi sekali jadi.",
          "Konteks berubah, jadi terus sesuaikan.",
        ],
      },
      {
        title: "Dalam praktik",
        lines: [
          "Gunakan ide ini sebagai alat, bukan aturan kaku.",
          "Coba, amati hasilnya, lalu perbaiki.",
        ],
      },
    ]
  }

  if (intent === "benefits") {
    return [
      {
        title: "Hasilnya",
        lines: [
          `Manfaat ${topic} terasa saat dilakukan konsisten.`,
          "Perbaikan kecil bisa menumpuk seiring waktu.",
        ],
      },
      {
        title: "Lebih ringan",
        lines: [
          "Manfaat pertama adalah titik awal yang lebih jelas.",
          "Sedikit menebak berarti lebih banyak energi untuk bekerja.",
        ],
      },
      {
        title: "Lebih termotivasi",
        lines: [
          "Kemenangan kecil membuat semangat lebih bertahan.",
          "Momentum tumbuh saat kemajuan terlihat.",
        ],
      },
      {
        title: "Keputusan lebih baik",
        lines: [
          "Proses yang jelas membebaskan perhatian.",
          "Anda lebih sedikit memilih, lebih banyak bertindak.",
        ],
      },
      {
        title: "Kesimpulan",
        lines: [
          "Pilih manfaat yang paling Anda butuhkan.",
          "Lalu bangun rutinitas kecil untuk menjaganya.",
        ],
      },
    ]
  }

  if (intent === "tips") {
    return [
      {
        title: "Mulai kecil",
        lines: [
          "Tips pertama: turunkan hambatan untuk memulai.",
          "Buat versi pertamanya semudah mungkin.",
        ],
      },
      {
        title: "Buat terlihat",
        lines: [
          "Letakkan pengingat di tempat yang mudah dilihat.",
          "Yang tidak terlihat biasanya cepat terlupakan.",
        ],
      },
      {
        title: "Buat berulang",
        lines: [
          "Daftar periksa sederhana mengalahkan rencana sempurna.",
          "Tulis hanya langkah yang benar-benar penting.",
        ],
      },
      {
        title: "Tinjau dan sesuaikan",
        lines: [
          "Di akhir pekan, pertahankan yang berhasil.",
          "Perubahan kecil lebih mudah dijaga.",
        ],
      },
      {
        title: "Langkah berikutnya",
        lines: [
          "Pilih satu tips dan coba selama tujuh hari.",
          "Biarkan hasilnya yang menentukan.",
        ],
      },
    ]
  }

  if (intent === "guide") {
    return [
      {
        title: "Titik awal",
        lines: [
          `Panduan ${topic} yang baik dimulai dari tujuan.`,
          "Tentukan dulu seperti apa hasil yang diinginkan.",
        ],
      },
      {
        title: "Yang penting",
        lines: [
          "Fokus pada bagian yang memberi nilai terbesar.",
          "Sisanya bisa menunggu sampai dasar stabil.",
        ],
      },
      {
        title: "Proses sederhana",
        lines: [
          "Bergerak dari versi kasar ke versi lebih jelas.",
          "Setiap putaran memudahkan keputusan berikutnya.",
        ],
      },
      {
        title: "Jebakan umum",
        lines: [
          "Waspadai cakupan yang tumbuh lebih cepat dari waktu Anda.",
          "Sederhana biasanya lebih berguna daripada mengesankan.",
        ],
      },
      {
        title: "Kesimpulan",
        lines: [
          "Mulai dari tujuan, jaga proses tetap ringan, dan tinjau sering.",
          "Itu cara panduan yang baik menjadi kebiasaan.",
        ],
      },
    ]
  }

  if (intent === "why") {
    return [
      {
        title: "Pertanyaannya",
        lines: [
          `Mari kita lihat lebih dekat ${topic}.`,
          "Jawabannya lebih praktis daripada yang dibayangkan.",
        ],
      },
      {
        title: "Apa yang sering terjadi",
        lines: [
          "Masalah muncul saat penyebabnya tidak jelas.",
          "Tanpa pemahaman, keputusan jadi menebak-nebak.",
        ],
      },
      {
        title: "Cara berpikir yang lebih baik",
        lines: [
          "Mulai dari penyebab yang paling mungkin.",
          "Lalu uji dengan langkah kecil yang aman.",
        ],
      },
      {
        title: "Yang berubah",
        lines: [
          "Pemahaman yang jelas membuat tindakan lebih tepat.",
          "Hasilnya terasa lebih terukur.",
        ],
      },
      {
        title: "Kesimpulan",
        lines: [
          `Pahami ${topic} lebih dulu, baru bertindak.`,
          "Itulah bagian yang paling penting.",
        ],
      },
    ]
  }

  return [
    {
      title: "Gambaran besar",
      lines: [
        `Mari kita bahas ${topic} dengan sederhana.`,
        "Satu ide, dijelaskan selangkah demi selangkah.",
      ],
    },
    {
      title: "Kenapa ini penting",
      lines: [
        "Topik ini dekat dengan kehidupan sehari-hari.",
        "Konteksnya membantu kita melihat masalah dengan jelas.",
      ],
    },
    {
      title: "Inti idenya",
      lines: [
        "Pecah ide ini menjadi awal, tengah, dan hasil.",
        "Setiap bagian cukup menangani satu peran.",
      ],
    },
    {
      title: "Apa yang bisa dicoba",
      lines: [
        "Mulai dari langkah kecil yang paling masuk akal.",
        "Lalu perbaiki bagian yang paling sering menghambat.",
      ],
    },
    {
      title: "Kesimpulan",
      lines: [
        "Jaga ide tetap sederhana dan mudah dipahami.",
        "Itu yang akan paling diingat orang.",
      ],
    },
  ]
}

function buildNarrativeBeats(
  intent: NarrativeIntent,
  subject: string,
  language: NarrativeLanguage
): NarrativeBeat[] {
  return language === "id"
    ? buildIndonesianNarrativeBeats(intent, subject)
    : buildEnglishNarrativeBeats(intent, subject)
}

function selectBeatIndices(sceneCount: number): number[] {
  if (sceneCount <= 1) {
    return [0]
  }

  if (sceneCount === 2) {
    return [0, 4]
  }

  if (sceneCount === 3) {
    return [0, 2, 4]
  }

  if (sceneCount === 4) {
    return [0, 1, 3, 4]
  }

  return [0, 1, 2, 3, 4]
}

/**
 * Keeps narration at a comfortable speaking pace for short scenes. Long scenes
 * get both beat lines; short scenes keep the strongest line instead of rushing.
 */
function selectNarrationLines(
  lines: string[],
  durationSeconds: number
): string[] {
  if (lines.length <= 1) {
    return lines
  }

  const wordCount = lines.join(" ").split(/\s+/).filter(Boolean).length
  const targetWords = Math.max(6, Math.round(durationSeconds * 2.2))

  if (wordCount <= targetWords) {
    return lines
  }

  return [lines[0]]
}

export function limitText(value: string, maxLength: number): string {
  const normalized = value.trim().replace(/\s+/g, " ")

  if (normalized.length <= maxLength) {
    return normalized
  }

  return `${normalized.slice(0, Math.max(1, maxLength - 1)).trimEnd()}…`
}

function lowerFirst(value: string): string {
  if (!value) {
    return value
  }

  return value.charAt(0).toLowerCase() + value.slice(1)
}

export function toSeconds(ms: number): number {
  return Math.round(ms / 10) / 100
}

function dedupe(values: string[]): string[] {
  const seen = new Set<string>()
  const result: string[] = []

  for (const value of values) {
    const key = value.trim().toLowerCase()

    if (!key || seen.has(key)) {
      continue
    }

    seen.add(key)
    result.push(value.trim())
  }

  return result
}

export function resolveTitleAnimationForTone(
  tone: AiGenerationTone,
  requested: "auto" | AnimationPresetId = "auto"
): AnimationPresetId {
  if (requested !== "auto") {
    return requested
  }

  if (tone === "energetic") {
    return "pop-bounce"
  }

  if (tone === "cinematic") {
    return "zoom-in"
  }

  return "slide-up"
}

export function resolvePrimaryCharacterId(
  prompt: string,
  requested: "auto" | CharacterId = "auto"
): CharacterId {
  if (requested !== "auto") {
    return requested
  }

  const lower = prompt.toLowerCase()

  if (/\b(?:nadia|hijab|muslimah|perempuan|wanita|cewek|ibu)\b/.test(lower)) {
    return "nadia"
  }

  if (/\b(?:ridwan|peci|ustadz|islami|keuangan|edukasi|inflasi|sejarah)\b/.test(lower)) {
    return "ridwan"
  }

  if (/\b(?:dimas|kacamata|sains|teknologi|coding|ai|belajar)\b/.test(lower)) {
    return "dimas"
  }

  return "raka"
}

const characterAnimationPools: Record<
  AiGenerationTone,
  ReadonlyArray<AnimationPresetId>
> = {
  clear: [
    "zoom-in-out",
    "float",
    "pan-left",
    "zoom-out",
    "pan-right",
    "pop-bounce",
  ],
  energetic: [
    "pop-bounce",
    "zoom-in-out",
    "pan-right",
    "zoom-out",
    "float",
    "pan-left",
  ],
  cinematic: [
    "zoom-in-out",
    "float",
    "zoom-out",
    "zoom-in",
    "pan-left",
    "pan-right",
  ],
}

export function resolveAiCameraMotionForScene(
  tone: AiGenerationTone,
  sceneIndex: number,
  totalScenes: number
): SceneCameraMotion {
  if (tone === "cinematic") {
    return sceneIndex % 2 === 0 ? "ken-burns" : "zoom-in"
  }

  if (tone === "energetic") {
    const motions: ReadonlyArray<SceneCameraMotion> = [
      "pan-right",
      "zoom-in",
      "pan-left",
      "zoom-out",
    ]
    return motions[sceneIndex % motions.length]
  }

  if (totalScenes === 1) {
    return "zoom-in"
  }

  const motions: ReadonlyArray<SceneCameraMotion> = [
    "zoom-in",
    "ken-burns",
    "pan-left",
    "pan-right",
    "zoom-out",
  ]
  return motions[sceneIndex % motions.length]
}

export function buildAiCharacterForScene(input: {
  characterId: CharacterId
  sceneIndex: number
  totalScenes: number
  intent?: NarrativeIntent
  tone?: AiGenerationTone
  talking: boolean
}): AiGeneratedCharacter {
  const { characterId, sceneIndex, totalScenes, intent, tone, talking } = input
  const isFirst = sceneIndex === 0
  const isLast = totalScenes > 1 && sceneIndex === totalScenes - 1
  const animationPool = characterAnimationPools[tone ?? "clear"]
  const animation =
    animationPool[(sceneIndex + (isLast ? 1 : 0)) % animationPool.length] ??
    "pop-bounce"

  let pose: CharacterPose = "lambai"
  let expression: CharacterExpression = "senang"
  let effect: CharacterEffect = "kilau"
  let facing: CharacterFacing = "front"

  if (isFirst) {
    if (intent === "why" || intent === "what") {
      pose = "mikir"
      expression = "mikir"
      effect = "tanya"
    } else if (intent === "benefits") {
      pose = "jempol"
      expression = "semangat"
      effect = "kilau"
    } else {
      pose = "lambai"
      expression = tone === "energetic" ? "semangat" : "senang"
      effect = "kilau"
    }
  } else if (isLast) {
    pose = tone === "cinematic" ? "jempol" : "sorak"
    expression = tone === "cinematic" ? "bangga" : "tertawa"
    effect = "hati"
  } else {
    const cycle = sceneIndex % 3
    if (cycle === 1) {
      pose = "ide"
      expression = "semangat"
      effect = "bohlam"
      facing = "right"
    } else if (cycle === 2) {
      pose = "tunjuk_atas"
      expression = "terpana"
      effect = "tanda_seru"
      facing = "left"
    } else {
      pose = "tunjuk"
      expression = "senang"
      effect = "none"
      facing = "front"
    }
  }

  return {
    characterId,
    pose,
    expression,
    facing,
    effect,
    talking,
    animation,
  }
}

/**
 * Deterministic, offline plan builder. It turns the prompt into a subject and a
 * short narrative arc, then maps that arc to normal text and caption elements.
 * The raw prompt is never copied into the draft line by line.
 */
export function createLocalAiPlan(
  input: AiGenerationRequest
): AiGeneratedPlan {
  const request = aiGenerationRequestSchema.parse(input)
  const sourcePrompt = request.prompt
  const language = detectNarrativeLanguage(sourcePrompt)
  const cleanedPrompt = stripPromptScaffolding(sourcePrompt)
  const intent = detectNarrativeIntent(cleanedPrompt || sourcePrompt)
  const subject = capitalize(
    extractNarrativeSubject(cleanedPrompt || sourcePrompt, intent, language)
  )
  const lowerSubject = lowerFirst(subject)
  const beats = buildNarrativeBeats(intent, subject, language)
  const sceneCount = clampNumber(
    Math.round(request.sceneCount),
    1,
    AI_GENERATION_MAX_SCENES
  )
  const fixedDuration =
    request.sceneDurationSeconds !== undefined
      ? clampNumber(request.sceneDurationSeconds, 0.5, MAX_SCENE_DURATION)
      : null
  const beatIndices = selectBeatIndices(sceneCount)
  const isIndonesian = language === "id"
  const primaryCharacter = resolvePrimaryCharacterId(
    sourcePrompt,
    request.characterId
  )
  const titleAnimation = resolveTitleAnimationForTone(
    request.tone,
    request.titleAnimation
  )
  const toneDescriptor = isIndonesian
    ? request.tone === "energetic"
      ? "berenergi"
      : request.tone === "cinematic"
        ? "sinematik"
        : "jelas"
    : request.tone === "energetic"
      ? "high-energy"
      : request.tone === "cinematic"
        ? "cinematic"
        : "clear"
  const scenes: AiGeneratedScene[] = []

  for (let index = 0; index < sceneCount; index += 1) {
    const beat = beats[beatIndices[index] ?? 0]
    const paletteEntry = AI_SCENE_PALETTE[index % AI_SCENE_PALETTE.length]
    const sceneTitle =
      sceneCount === 1
        ? subject
        : limitText(`${beat.title} · ${subject}`, 120)
    const narrationLines = dedupe(
      fixedDuration !== null
        ? selectNarrationLines(beat.lines, fixedDuration)
        : beat.lines
    )
    const narrationText = limitText(narrationLines.join(" "), 600)
    const timing =
      fixedDuration !== null
        ? resolveFixedSceneTiming(fixedDuration)
        : resolveAutoSceneTiming(narrationText, MAX_SCENE_DURATION)
    const durationSeconds = timing.durationSeconds
    const durationMs = Math.round(durationSeconds * 1000)
    const titleEndSeconds = timing.titleEndSeconds
    const narrationStartSeconds = timing.narrationStartSeconds
    const narrationEndSeconds = timing.narrationEndSeconds
    const elements: AiGeneratedElement[] = [
      {
        type: "text",
        placement: "title",
        text: limitText(sceneTitle || subject, 120),
        startSeconds: 0,
        endSeconds: toSeconds(titleEndSeconds * 1000),
      },
    ]

    if (request.includeCaptions) {
      const cues = buildCaptionCuesFromTranscript(
        narrationText,
        Math.round(narrationStartSeconds * 1000),
        Math.round(narrationEndSeconds * 1000),
        durationMs
      )
      const styles: CaptionAnimationStyle[] = [
        "pop-up",
        "karaoke",
        "highlight",
        "word-by-word",
      ]

      cues.forEach((cue, cueIndex) => {
        elements.push({
          type: "caption",
          placement: "caption",
          text: limitText(cue.text, 200),
          startSeconds: toSeconds(cue.startTimeMs),
          endSeconds: toSeconds(cue.endTimeMs),
          animationStyle: styles[(index + cueIndex) % styles.length],
        })
      })
    } else {
      const availableMs = Math.max(
        MIN_CLIP_DURATION_MS,
        Math.round((narrationEndSeconds - narrationStartSeconds) * 1000)
      )
      const fittingLines = narrationLines.slice(
        0,
        Math.max(1, Math.floor(availableMs / MIN_CLIP_DURATION_MS))
      )
      const lineDurationMs = Math.max(
        MIN_CLIP_DURATION_MS,
        Math.floor(availableMs / Math.max(1, fittingLines.length))
      )
      let cursor = Math.round(narrationStartSeconds * 1000)

      fittingLines.forEach((line, lineIndex) => {
        const isLast = lineIndex === fittingLines.length - 1
        const endMs = isLast
          ? Math.round(narrationEndSeconds * 1000)
          : Math.min(
              Math.round(narrationEndSeconds * 1000),
              cursor + lineDurationMs
            )

        elements.push({
          type: "text",
          placement: "subtitle",
          text: limitText(line, 200),
          startSeconds: toSeconds(cursor),
          endSeconds: toSeconds(Math.max(endMs, cursor + MIN_CLIP_DURATION_MS)),
        })
        cursor = endMs
      })
    }

    scenes.push({
      title: limitText(sceneTitle || subject, 120),
      summary: narrationText,
      durationSeconds,
      backgroundColor: paletteEntry.background,
      backgroundPresetId: paletteEntry.backgroundPresetId,
      backgroundOverlay: DEFAULT_BACKGROUND_OVERLAY,
      cameraMotion: resolveAiCameraMotionForScene(
        request.tone,
        index,
        sceneCount
      ),
      narration: narrationText,
      narrationStartSeconds: toSeconds(narrationStartSeconds * 1000),
      narrationEndSeconds: toSeconds(narrationEndSeconds * 1000),
      titleAnimation,
      ...(request.includeCharacter
        ? {
            character: buildAiCharacterForScene({
              characterId: primaryCharacter,
              sceneIndex: index,
              totalScenes: sceneCount,
              intent,
              tone: request.tone,
              talking: narrationLines.length > 0,
            }),
          }
        : {}),
      elements: elements.slice(0, AI_GENERATION_MAX_ELEMENTS_PER_SCENE * 2),
    })
  }

  const plan = {
    title: limitText(
      `${subject} — ${
        isIndonesian ? intentLabelsById[intent] : intentLabels[intent]
      }`,
      120
    ),
    summary: isIndonesian
      ? limitText(
          `Draf ${toneDescriptor} tentang ${lowerSubject}, disusun menjadi ${
            scenes.length
          } adegan yang bisa diedit lengkap dengan caption dan voiceover opsional.`,
          1000
        )
      : limitText(
          `A ${toneDescriptor} draft about ${lowerSubject}, built as ${
            scenes.length
          } ${
            scenes.length === 1 ? "editable scene" : "editable scenes"
          } with captions and optional voiceover.`,
          1000
        ),
    scenes,
  }

  return aiGeneratedPlanSchema.parse(plan)
}

export interface AiPlanEngineStatus {
  configured: boolean
  provider: string | null
  model: string | null
}

/**
 * Reads the plan engine capability from the server route. The route reports
 * whether a provider key is present; keys themselves never reach the browser.
 */
export async function fetchAiPlanEngineStatus(): Promise<AiPlanEngineStatus> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 4000)

  try {
    const response = await fetch(remoteEndpoint, {
      method: "GET",
      cache: "no-store",
      signal: controller.signal,
    })

    if (!response.ok) {
      return { configured: false, provider: null, model: null }
    }

    const payload = (await response.json()) as {
      configured?: unknown
      provider?: unknown
      model?: unknown
    }

    return {
      configured: payload.configured === true,
      provider: typeof payload.provider === "string" ? payload.provider : null,
      model: typeof payload.model === "string" ? payload.model : null,
    }
  } catch {
    return { configured: false, provider: null, model: null }
  } finally {
    clearTimeout(timeout)
  }
}

let engineStatusPromise: Promise<AiPlanEngineStatus> | null = null

/**
 * The capability probe is cached for the session so the form does not ask the
 * server on every keystroke or regenerate.
 */
export function getAiPlanEngineStatus(): Promise<AiPlanEngineStatus> {
  if (!engineStatusPromise) {
    engineStatusPromise = fetchAiPlanEngineStatus()
  }

  return engineStatusPromise
}

/**
 * Clears the session cache after provider settings change so the next form
 * render probes the newly selected provider.
 */
export function invalidateAiPlanEngineStatus(): void {
  engineStatusPromise = null
}

interface RemoteAiPlanResult {
  plan: AiGeneratedPlan
  provider: string | null
  model: string | null
}

async function requestRemotePlan(
  request: AiGenerationRequest
): Promise<RemoteAiPlanResult> {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 90000)

  try {
    const response = await fetch(remoteEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
      signal: controller.signal,
    })

    if (!response.ok) {
      const detail = await response
        .json()
        .then((body: unknown) =>
          typeof body === "object" && body !== null && "error" in body
            ? String((body as { error: unknown }).error)
            : ""
        )
        .catch(() => "")

      throw new Error(
        detail || `AI service responded with ${response.status}.`
      )
    }

    const payload: unknown = await response.json()
    const record =
      typeof payload === "object" && payload !== null
        ? (payload as Record<string, unknown>)
        : null
    const candidate =
      record && "plan" in record && !("scenes" in record)
        ? record.plan
        : payload
    const parsed = aiGeneratedPlanSchema.safeParse(candidate)

    if (!parsed.success) {
      throw new Error(
        `AI service returned an invalid plan (${parsed.error.issues[0]?.message ?? "schema mismatch"}).`
      )
    }

    return {
      plan: parsed.data,
      provider: typeof record?.provider === "string" ? record.provider : null,
      model: typeof record?.model === "string" ? record.model : null,
    }
  } finally {
    clearTimeout(timeout)
  }
}

/**
 * Generates a validated plan. When a provider key is configured on the server,
 * the plan comes from the LLM route. Any network, timeout, or schema failure
 * falls back to the deterministic local engine so generation never breaks the
 * editor.
 */
export async function generateAiPlan(
  input: AiGenerationRequest
): Promise<AiGenerationResult> {
  const request = aiGenerationRequestSchema.parse(input)
  const status = await getAiPlanEngineStatus()

  if (status.configured) {
    try {
      const result = await requestRemotePlan(request)
      const actualEngine = result.provider
        ? result.model
          ? `${result.provider} (${result.model})`
          : result.provider
        : describeEngine(status)

      return {
        plan: result.plan,
        mode: "remote",
        notice: `Generated by ${actualEngine}. The result was schema-validated before it was applied.`,
      }
    } catch (error) {
      const plan = createLocalAiPlan(request)

      return {
        plan,
        mode: "local",
        notice: `Remote AI was unavailable (${getErrorMessage(
          error,
          "request failed"
        )}). The local draft engine was used instead.`,
      }
    }
  }

  return {
    plan: createLocalAiPlan(request),
    mode: "local",
    notice:
      "Generated with the built-in local draft engine. Add OPENROUTER_API_KEY on the server to enable the LLM planner.",
  }
}

function describeEngine(status: AiPlanEngineStatus | null): string {
  if (!status?.configured) {
    return "Local draft engine (offline)"
  }

  const provider = status.provider ?? "Remote AI"

  return status.model ? `${provider} (${status.model})` : provider
}

export function getAiGenerationEngineLabel(
  status?: AiPlanEngineStatus | null
): string {
  return describeEngine(status ?? null)
}

interface TextPlacementBox {
  x: number
  y: number
  width: number
  height: number
  fontSize: number
  fontWeight: number
}

function resolveTextPlacement(
  placement: AiElementPlacement,
  hasCharacter: boolean
): TextPlacementBox {
  if (placement === "title") {
    return {
      x: 0.08,
      y: hasCharacter ? 0.06 : 0.12,
      width: 0.84,
      height: 0.18,
      fontSize: 0.068,
      fontWeight: 700,
    }
  }

  return {
    x: 0.1,
    y: hasCharacter ? 0.72 : 0.58,
    width: 0.8,
    height: 0.16,
    fontSize: 0.048,
    fontWeight: 600,
  }
}

function relativeLuminance(color: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(color.trim())

  if (!match) {
    return 0
  }

  const value = Number.parseInt(match[1], 16)
  const channels = [
    (value >> 16) & 255,
    (value >> 8) & 255,
    value & 255,
  ].map((channel) => {
    const normalized = channel / 255
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4
  })

  return (
    0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2]
  )
}

export function resolveAiTextColor(backgroundColor: string): string {
  return relativeLuminance(backgroundColor) > 0.55 ? "#111827" : "#f8fafc"
}

export interface BuildAiSceneElementsInput {
  projectId: string
  sceneId: string
  sceneDurationMs: number
  scene: AiGeneratedScene
  /** Target canvas background, used to keep generated text readable. */
  backgroundColor?: string
}

/**
 * Maps one validated generated scene to regular editor elements. The result is
 * not persisted here: the editor appends it through its history store (so undo
 * works) and the project service writes it inside a Dexie transaction.
 */
export function buildAiSceneElements({
  projectId,
  sceneId,
  sceneDurationMs,
  scene,
  backgroundColor,
}: BuildAiSceneElementsInput): SceneElement[] {
  const parsedScene = aiGeneratedSceneSchema.parse(scene)
  const safeSceneDurationMs = Math.max(
    MIN_CLIP_DURATION_MS,
    Math.round(sceneDurationMs)
  )
  const effectiveBackground = backgroundColor ?? parsedScene.backgroundColor
  const backgroundPreset = parsedScene.backgroundPresetId
    ? getSceneBackgroundPreset(parsedScene.backgroundPresetId)
    : null
  const textColor = resolveAiTextColor(
    backgroundPreset ? backgroundPreset.baseColor : effectiveBackground
  )
  const hasCharacter = Boolean(parsedScene.character)
  const titlePreset: AnimationPresetId =
    parsedScene.titleAnimation ?? "pop-bounce"
  const characterPreset: AnimationPresetId =
    parsedScene.character?.animation ?? "pop-bounce"
  const elements: SceneElement[] = []

  if (parsedScene.character) {
    const baseCharacter: SceneCharacterElement = createCharacterElement({
      projectId,
      sceneId,
      sceneDurationMs: safeSceneDurationMs,
      characterId: parsedScene.character.characterId,
      pose: parsedScene.character.pose,
      expression: parsedScene.character.expression,
      facing: parsedScene.character.facing,
      effect: parsedScene.character.effect,
      talking: parsedScene.character.talking,
      speechBubble: parsedScene.character.speechBubble,
      x: 0.31,
      y: 0.25,
      width: 0.38,
      height: 0.46,
      startTimeMs: 0,
      endTimeMs: safeSceneDurationMs,
    })

    elements.push({
      ...baseCharacter,
      keyframes: buildPresetKeyframes(
        baseCharacter,
        characterPreset,
        safeSceneDurationMs,
        {
          startTimeMs: 0,
          endTimeMs: safeSceneDurationMs,
          holdAtEnd: true,
        }
      ),
      zIndex: 0,
    })
  }

  for (const generated of parsedScene.elements) {
    const startMs = clampNumber(
      Math.round(generated.startSeconds * 1000),
      0,
      Math.max(0, safeSceneDurationMs - MIN_CLIP_DURATION_MS)
    )
    const endMs = clampNumber(
      Math.round(generated.endSeconds * 1000),
      startMs + MIN_CLIP_DURATION_MS,
      safeSceneDurationMs
    )
    const zIndex = elements.length

    if (generated.type === "caption") {
      const caption = createCaptionElement({
        projectId,
        sceneId,
        sceneDurationMs: safeSceneDurationMs,
        text: generated.text,
        startTimeMs: startMs,
        endTimeMs: endMs,
        animationStyle: generated.animationStyle ?? "pop-up",
      })

      elements.push({
        ...caption,
        zIndex,
      })
      continue
    }

    const placement = resolveTextPlacement(generated.placement, hasCharacter)
    const isTitle = generated.placement === "title"
    const baseTextElement: SceneTextElement = {
      ...createTextElement({
        projectId,
        sceneId,
        index: zIndex,
        sceneDurationMs: safeSceneDurationMs,
      }),
      ...placement,
      text: generated.text,
      color: isTitle ? "#f8fafc" : textColor,
      textAlign: "center",
      backgroundColor: "#0f172a",
      backgroundEnabled: isTitle,
      startTimeMs: startMs,
      endTimeMs: endMs,
      zIndex,
    }
    const presetForText: AnimationPresetId = isTitle
      ? titlePreset
      : "slide-up"
    const keyframes = buildPresetKeyframes(
      baseTextElement,
      presetForText,
      safeSceneDurationMs,
      {
        startTimeMs: startMs,
        endTimeMs: endMs,
      }
    )

    elements.push({
      ...baseTextElement,
      keyframes,
    })
  }

  return elements
}

export interface AiNarrationWindow {
  startMs: number
  endMs: number
}

/**
 * Resolves the voiceover window for a scene. Remote plans may omit the window
 * fields, in which case the narration is assumed to cover the whole scene.
 */
export function resolveAiNarrationWindow(
  scene: AiGeneratedScene,
  sceneDurationMs: number
): AiNarrationWindow | null {
  const parsedScene = aiGeneratedSceneSchema.parse(scene)

  if (!parsedScene.narration) {
    return null
  }

  const safeDurationMs = Math.max(
    MIN_CLIP_DURATION_MS,
    Math.round(sceneDurationMs)
  )
  const startMs = clampNumber(
    Math.round((parsedScene.narrationStartSeconds ?? 0) * 1000),
    0,
    Math.max(0, safeDurationMs - MIN_CLIP_DURATION_MS)
  )
  const endMs = clampNumber(
    Math.round(
      (parsedScene.narrationEndSeconds ?? safeDurationMs / 1000) * 1000
    ),
    startMs + MIN_CLIP_DURATION_MS,
    safeDurationMs
  )

  return { startMs, endMs }
}

export interface BuildAiAudioElementInput {
  projectId: string
  sceneId: string
  scene: AiGeneratedScene
  sceneDurationMs: number
  asset: Asset
  zIndex?: number
}

/**
 * Maps a synthesized voiceover asset onto a normal audio layer. The clip is
 * timed to the narration window so it lines up with the generated captions.
 */
export function buildAiAudioElement({
  projectId,
  sceneId,
  scene,
  sceneDurationMs,
  asset,
  zIndex = 0,
}: BuildAiAudioElementInput): SceneAudioElement | null {
  const window = resolveAiNarrationWindow(scene, sceneDurationMs)

  if (!window) {
    return null
  }

  const element = createAudioElement({
    projectId,
    sceneId,
    asset,
    sceneDurationMs: Math.max(MIN_CLIP_DURATION_MS, Math.round(sceneDurationMs)),
  })

  return {
    ...element,
    startTimeMs: window.startMs,
    endTimeMs: window.endMs,
    volume: 1,
    muted: false,
    zIndex,
  }
}

export interface FitAiSceneToVoiceoverResult {
  scene: AiGeneratedScene
  sceneDurationMs: number
}

/**
 * Extends a generated scene when the synthesized voiceover clip is longer than
 * the planned narration window (for example Piper speaking slightly slower
 * than the text estimate). Caption/subtitle cues inside the narration window
 * are stretched proportionally so they still match the audio.
 */
export function fitAiSceneToVoiceover(
  scene: AiGeneratedScene,
  sceneDurationMs: number,
  voiceoverDurationSeconds: number | null | undefined
): FitAiSceneToVoiceoverResult {
  const parsedScene = aiGeneratedSceneSchema.parse(scene)
  const safeSceneDurationMs = Math.max(
    MIN_CLIP_DURATION_MS,
    Math.round(sceneDurationMs)
  )
  const voiceoverSeconds = Number(voiceoverDurationSeconds)

  if (
    !Number.isFinite(voiceoverSeconds) ||
    voiceoverSeconds <= 0 ||
    !parsedScene.narration
  ) {
    return { scene: parsedScene, sceneDurationMs: safeSceneDurationMs }
  }

  const window = resolveAiNarrationWindow(parsedScene, safeSceneDurationMs)

  if (!window) {
    return { scene: parsedScene, sceneDurationMs: safeSceneDurationMs }
  }

  const audioEndMs = window.startMs + Math.round(voiceoverSeconds * 1000)

  if (audioEndMs <= window.endMs + 50) {
    return { scene: parsedScene, sceneDurationMs: safeSceneDurationMs }
  }

  const maxSceneMs = MAX_SCENE_DURATION * 1000
  const nextSceneDurationMs = Math.min(
    maxSceneMs,
    Math.max(
      safeSceneDurationMs,
      Math.ceil((audioEndMs + 150) / 100) * 100
    )
  )
  const nextNarrationEndMs = Math.min(audioEndMs, nextSceneDurationMs)
  const oldWindowMs = Math.max(1, window.endMs - window.startMs)
  const newWindowMs = Math.max(1, nextNarrationEndMs - window.startMs)
  const scale = newWindowMs / oldWindowMs
  const elements = parsedScene.elements.map((element) => {
    const startMs = Math.round(element.startSeconds * 1000)
    const endMs = Math.round(element.endSeconds * 1000)
    const isNarrationCue =
      element.type === "caption" || element.placement === "subtitle"

    if (!isNarrationCue || startMs < window.startMs - 20) {
      return element
    }

    const scaledStartMs = clampNumber(
      window.startMs + (startMs - window.startMs) * scale,
      window.startMs,
      Math.max(window.startMs, nextSceneDurationMs - MIN_CLIP_DURATION_MS)
    )
    const roundedStartMs = Math.round(scaledStartMs)
    const roundedEndMs = Math.min(
      nextSceneDurationMs,
      Math.max(
        roundedStartMs + MIN_CLIP_DURATION_MS,
        Math.round(window.startMs + (endMs - window.startMs) * scale)
      )
    )

    return {
      ...element,
      startSeconds: toSeconds(roundedStartMs),
      endSeconds: toSeconds(roundedEndMs),
    }
  })

  const nextScene = aiGeneratedSceneSchema.parse({
    ...parsedScene,
    durationSeconds: toSeconds(nextSceneDurationMs),
    narrationEndSeconds: toSeconds(nextNarrationEndMs),
    elements,
  })

  return {
    scene: nextScene,
    sceneDurationMs: nextSceneDurationMs,
  }
}
