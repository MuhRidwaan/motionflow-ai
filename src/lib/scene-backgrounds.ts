import type {
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
} from "@/lib/database/types"
import { clamp } from "@/lib/scene-editor"

/**
 * Scene background presets and camera motion helpers.
 *
 * Everything here is pure data/math so the canvas, the editor panel, the scene
 * list, and AI planning all resolve the same background and camera values.
 * Background images only ever reference an asset ID; blobs stay in OPFS.
 */

export interface SceneBackgroundStyle {
  backgroundColor: string
  backgroundImage?: string
  backgroundSize?: string
  backgroundPosition?: string
  backgroundRepeat?: string
}

export const SCENE_BACKGROUND_PRESET_IDS = [
  "midnight",
  "aurora",
  "sunset",
  "ocean",
  "forest",
  "twilight",
  "candy",
  "grid",
  "dots",
  "waves",
  "city",
  "classroom",
  "space",
] as const satisfies ReadonlyArray<SceneBackgroundPresetId>

export const SCENE_CAMERA_MOTION_IDS = [
  "none",
  "zoom-in",
  "zoom-out",
  "pan-left",
  "pan-right",
  "ken-burns",
] as const satisfies ReadonlyArray<SceneCameraMotion>

export interface SceneBackgroundPreset {
  id: SceneBackgroundPresetId
  label: string
  description: string
  category: "gradient" | "pattern" | "scene"
  /** Base color used for fallbacks and text contrast checks. */
  baseColor: string
  /** Inline style that paints the preset over the full stage. */
  backgroundStyle: SceneBackgroundStyle
}

function svgDataUri(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(
    svg.replace(/\s+/g, " ").trim()
  )}")`
}

const citySvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#0b1120"/>
      <stop offset="0.6" stop-color="#1e293b"/>
      <stop offset="1" stop-color="#334155"/>
    </linearGradient>
    <linearGradient id="glow" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fbbf24" stop-opacity="0.35"/>
      <stop offset="1" stop-color="#fbbf24" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  <circle cx="1260" cy="190" r="86" fill="#fde68a" opacity="0.9"/>
  <circle cx="1260" cy="190" r="150" fill="#fde68a" opacity="0.12"/>
  <g fill="#f8fafc" opacity="0.7">
    <circle cx="180" cy="120" r="3"/><circle cx="340" cy="200" r="2"/>
    <circle cx="520" cy="90" r="2.5"/><circle cx="760" cy="160" r="2"/>
    <circle cx="980" cy="110" r="3"/><circle cx="1450" cy="120" r="2"/>
  </g>
  <rect y="640" width="1600" height="260" fill="url(#glow)"/>
  <g fill="#0f172a">
    <rect x="40" y="430" width="150" height="470"/>
    <rect x="210" y="520" width="120" height="380"/>
    <rect x="350" y="360" width="170" height="540"/>
    <rect x="540" y="470" width="130" height="430"/>
    <rect x="690" y="300" width="190" height="600"/>
    <rect x="900" y="450" width="140" height="450"/>
    <rect x="1060" y="380" width="160" height="520"/>
    <rect x="1240" y="500" width="120" height="400"/>
    <rect x="1380" y="330" width="180" height="570"/>
  </g>
  <g fill="#fbbf24" opacity="0.75">
    <rect x="70" y="470" width="22" height="28"/><rect x="120" y="530" width="22" height="28"/>
    <rect x="240" y="560" width="20" height="26"/><rect x="390" y="410" width="24" height="30"/>
    <rect x="440" y="500" width="24" height="30"/><rect x="580" y="520" width="20" height="26"/>
    <rect x="730" y="350" width="26" height="32"/><rect x="800" y="440" width="26" height="32"/>
    <rect x="940" y="500" width="22" height="28"/><rect x="1100" y="430" width="24" height="30"/>
    <rect x="1160" y="530" width="24" height="30"/><rect x="1280" y="550" width="20" height="26"/>
    <rect x="1430" y="390" width="26" height="32"/><rect x="1490" y="480" width="26" height="32"/>
  </g>
</svg>
`

const classroomSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <linearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f8fafc"/>
      <stop offset="1" stop-color="#e2e8f0"/>
    </linearGradient>
  </defs>
  <rect width="1600" height="900" fill="url(#wall)"/>
  <rect y="640" width="1600" height="260" fill="#cbd5e1"/>
  <rect x="230" y="110" width="1140" height="430" rx="18" fill="#78350f"/>
  <rect x="260" y="140" width="1080" height="370" rx="10" fill="#14532d"/>
  <g stroke="#dcfce7" stroke-width="7" stroke-linecap="round" opacity="0.55">
    <line x1="340" y1="230" x2="780" y2="230"/>
    <line x1="340" y1="300" x2="1030" y2="300"/>
    <line x1="340" y1="370" x2="900" y2="370"/>
    <line x1="340" y1="440" x2="700" y2="440"/>
  </g>
  <rect x="90" y="690" width="420" height="34" rx="8" fill="#92400e"/>
  <rect x="130" y="724" width="30" height="176" fill="#78350f"/>
  <rect x="440" y="724" width="30" height="176" fill="#78350f"/>
  <rect x="1090" y="690" width="420" height="34" rx="8" fill="#92400e"/>
  <rect x="1130" y="724" width="30" height="176" fill="#78350f"/>
  <rect x="1440" y="724" width="30" height="176" fill="#78350f"/>
  <rect x="60" y="120" width="90" height="140" rx="10" fill="#bfdbfe" stroke="#93c5fd" stroke-width="6"/>
  <line x1="105" y1="120" x2="105" y2="260" stroke="#93c5fd" stroke-width="6"/>
  <line x1="60" y1="190" x2="150" y2="190" stroke="#93c5fd" stroke-width="6"/>
</svg>
`

const spaceSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice">
  <defs>
    <radialGradient id="nebula" cx="0.3" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#4338ca" stop-opacity="0.55"/>
      <stop offset="0.55" stop-color="#1e1b4b" stop-opacity="0.3"/>
      <stop offset="1" stop-color="#020617" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="planet" cx="0.35" cy="0.3" r="0.8">
      <stop offset="0" stop-color="#fdba74"/>
      <stop offset="0.55" stop-color="#ea580c"/>
      <stop offset="1" stop-color="#7c2d12"/>
    </radialGradient>
  </defs>
  <rect width="1600" height="900" fill="#020617"/>
  <rect width="1600" height="900" fill="url(#nebula)"/>
  <g fill="#e0e7ff">
    <circle cx="140" cy="120" r="3"/><circle cx="310" cy="260" r="2"/>
    <circle cx="470" cy="100" r="2.5"/><circle cx="620" cy="330" r="2"/>
    <circle cx="760" cy="160" r="3"/><circle cx="910" cy="90" r="2"/>
    <circle cx="1080" cy="250" r="2.5"/><circle cx="1230" cy="120" r="2"/>
    <circle cx="1380" cy="300" r="3"/><circle cx="1490" cy="140" r="2"/>
    <circle cx="220" cy="520" r="2"/><circle cx="540" cy="640" r="2.5"/>
    <circle cx="860" cy="560" r="2"/><circle cx="1180" cy="680" r="2.5"/>
    <circle cx="1420" cy="540" r="2"/><circle cx="1500" cy="760" r="2.5"/>
  </g>
  <circle cx="1240" cy="620" r="230" fill="url(#planet)"/>
  <ellipse cx="1240" cy="620" rx="360" ry="78" fill="none" stroke="#fdba74" stroke-width="18" opacity="0.55" transform="rotate(-16 1240 620)"/>
</svg>
`

const gradientPreset = (
  id: SceneBackgroundPresetId,
  label: string,
  description: string,
  baseColor: string,
  backgroundImage: string
): SceneBackgroundPreset => ({
  id,
  label,
  description,
  category: "gradient",
  baseColor,
  backgroundStyle: { backgroundColor: baseColor, backgroundImage },
})

const patternPreset = (
  id: SceneBackgroundPresetId,
  label: string,
  description: string,
  baseColor: string,
  backgroundImage: string,
  backgroundSize: string
): SceneBackgroundPreset => ({
  id,
  label,
  description,
  category: "pattern",
  baseColor,
  backgroundStyle: {
    backgroundColor: baseColor,
    backgroundImage,
    backgroundSize,
    backgroundRepeat: "repeat",
  },
})

const scenePreset = (
  id: SceneBackgroundPresetId,
  label: string,
  description: string,
  baseColor: string,
  svg: string
): SceneBackgroundPreset => ({
  id,
  label,
  description,
  category: "scene",
  baseColor,
  backgroundStyle: {
    backgroundColor: baseColor,
    backgroundImage: svgDataUri(svg),
    backgroundSize: "cover",
    backgroundPosition: "center",
    backgroundRepeat: "no-repeat",
  },
})

export const SCENE_BACKGROUND_PRESETS: ReadonlyArray<SceneBackgroundPreset> =
  [
    gradientPreset(
      "midnight",
      "Midnight",
      "Deep indigo night gradient.",
      "#0f172a",
      "linear-gradient(150deg, #0f172a 0%, #1e1b4b 55%, #312e81 100%)"
    ),
    gradientPreset(
      "aurora",
      "Aurora",
      "Teal and violet glow on a dark sky.",
      "#0f172a",
      "radial-gradient(circle at 20% 25%, rgba(34, 211, 238, 0.4), transparent 42%), radial-gradient(circle at 82% 22%, rgba(167, 139, 250, 0.45), transparent 48%), linear-gradient(160deg, #0f172a 0%, #1e1b4b 100%)"
    ),
    gradientPreset(
      "sunset",
      "Sunset",
      "Warm orange and amber horizon.",
      "#431407",
      "linear-gradient(160deg, #431407 0%, #9a3412 48%, #f59e0b 100%)"
    ),
    gradientPreset(
      "ocean",
      "Ocean",
      "Cool teal to deep blue water.",
      "#042f2e",
      "linear-gradient(160deg, #042f2e 0%, #0e7490 55%, #1d4ed8 100%)"
    ),
    gradientPreset(
      "forest",
      "Forest",
      "Calm green canopy tones.",
      "#052e16",
      "linear-gradient(160deg, #052e16 0%, #166534 55%, #65a30d 100%)"
    ),
    gradientPreset(
      "twilight",
      "Twilight",
      "Purple dusk gradient.",
      "#2e1065",
      "linear-gradient(160deg, #2e1065 0%, #6d28d9 55%, #c084fc 100%)"
    ),
    gradientPreset(
      "candy",
      "Candy",
      "Soft pastel pink and lavender.",
      "#fdf2f8",
      "linear-gradient(160deg, #fdf2f8 0%, #fce7f3 45%, #ede9fe 100%)"
    ),
    patternPreset(
      "grid",
      "Blueprint grid",
      "Dark blueprint grid lines.",
      "#0f172a",
      "linear-gradient(rgba(148, 163, 184, 0.18) 1px, transparent 1px), linear-gradient(90deg, rgba(148, 163, 184, 0.18) 1px, transparent 1px)",
      "48px 48px"
    ),
    patternPreset(
      "dots",
      "Dotted stage",
      "Playful polka dots on slate.",
      "#1e293b",
      "radial-gradient(rgba(226, 232, 240, 0.28) 2px, transparent 2.5px)",
      "34px 34px"
    ),
    patternPreset(
      "waves",
      "Warm waves",
      "Soft diagonal stripe waves.",
      "#7c2d12",
      "repeating-linear-gradient(135deg, rgba(253, 186, 116, 0.2) 0 18px, transparent 18px 44px)",
      "auto"
    ),
    scenePreset(
      "city",
      "Night city",
      "City skyline with lit windows and a moon.",
      "#0b1120",
      citySvg
    ),
    scenePreset(
      "classroom",
      "Classroom",
      "Chalkboard classroom backdrop.",
      "#e2e8f0",
      classroomSvg
    ),
    scenePreset(
      "space",
      "Outer space",
      "Stars, nebula, and a ringed planet.",
      "#020617",
      spaceSvg
    ),
  ]

const presetById = new Map<string, SceneBackgroundPreset>(
  SCENE_BACKGROUND_PRESETS.map((preset) => [preset.id, preset])
)

export const DEFAULT_SCENE_BACKGROUND_PRESET_ID: SceneBackgroundPresetId =
  "aurora"

export const DEFAULT_BACKGROUND_OVERLAY = 0.35
export const MAX_BACKGROUND_OVERLAY = 0.85

export function isSceneBackgroundPresetId(
  value: unknown
): value is SceneBackgroundPresetId {
  return typeof value === "string" && presetById.has(value)
}

export function getSceneBackgroundPreset(
  id: SceneBackgroundPresetId | string | undefined
): SceneBackgroundPreset | null {
  if (typeof id !== "string") {
    return null
  }

  return presetById.get(id) ?? null
}

export function isSceneBackgroundMode(
  value: unknown
): value is SceneBackgroundMode {
  return value === "solid" || value === "preset" || value === "image"
}

export const SCENE_BACKGROUND_MODES: ReadonlyArray<{
  value: SceneBackgroundMode
  label: string
  description: string
}> = [
  {
    value: "solid",
    label: "Solid",
    description: "One flat color behind the scene.",
  },
  {
    value: "preset",
    label: "Preset",
    description: "Gradient, pattern, or illustrated scene backdrop.",
  },
  {
    value: "image",
    label: "Image",
    description: "Use an image from this project's media library.",
  },
]

export interface SceneBackgroundInput {
  backgroundColor: string
  backgroundMode?: SceneBackgroundMode
  backgroundPresetId?: SceneBackgroundPresetId
  backgroundAssetId?: string
  backgroundOverlay?: number
  cameraMotion?: SceneCameraMotion
}

export interface SceneBackgroundSettings {
  mode: SceneBackgroundMode
  backgroundColor: string
  presetId: SceneBackgroundPresetId | null
  imageAssetId: string | null
  overlay: number
  cameraMotion: SceneCameraMotion
}

export function clampBackgroundOverlay(value: number): number {
  if (!Number.isFinite(value)) {
    return DEFAULT_BACKGROUND_OVERLAY
  }

  return clamp(value, 0, MAX_BACKGROUND_OVERLAY)
}

export function resolveSceneBackgroundSettings(
  input: SceneBackgroundInput
): SceneBackgroundSettings {
  const mode = isSceneBackgroundMode(input.backgroundMode)
    ? input.backgroundMode
    : "solid"
  const preset =
    mode === "preset"
      ? (getSceneBackgroundPreset(input.backgroundPresetId) ??
        getSceneBackgroundPreset(DEFAULT_SCENE_BACKGROUND_PRESET_ID))
      : null
  const imageAssetId =
    mode === "image" && typeof input.backgroundAssetId === "string" &&
    input.backgroundAssetId.trim()
      ? input.backgroundAssetId.trim()
      : null

  return {
    mode,
    backgroundColor: input.backgroundColor,
    presetId: preset ? preset.id : null,
    imageAssetId,
    overlay:
      input.backgroundOverlay === undefined
        ? DEFAULT_BACKGROUND_OVERLAY
        : clampBackgroundOverlay(input.backgroundOverlay),
    cameraMotion: isSceneCameraMotion(input.cameraMotion)
      ? input.cameraMotion
      : "none",
  }
}

/**
 * Compact CSS style for small previews (scene list swatches). Preset artwork
 * is used when available; image mode falls back to the scene base color.
 */
export function resolveSceneBackgroundPreviewStyle(
  input: SceneBackgroundInput
): SceneBackgroundStyle {
  const settings = resolveSceneBackgroundSettings(input)
  const preset = settings.presetId
    ? getSceneBackgroundPreset(settings.presetId)
    : null

  if (settings.mode === "preset" && preset) {
    return preset.backgroundStyle
  }

  return { backgroundColor: settings.backgroundColor }
}

export function describeSceneBackground(input: SceneBackgroundInput): string {
  const settings = resolveSceneBackgroundSettings(input)
  const preset = settings.presetId
    ? getSceneBackgroundPreset(settings.presetId)
    : null

  if (settings.mode === "preset" && preset) {
    return preset.label
  }

  if (settings.mode === "image") {
    return settings.imageAssetId ? "Image background" : "Image (no file)"
  }

  return settings.backgroundColor
}

export const SCENE_CAMERA_MOTIONS: ReadonlyArray<{
  value: SceneCameraMotion
  label: string
  description: string
}> = [
  {
    value: "none",
    label: "None (static)",
    description: "No camera movement.",
  },
  {
    value: "zoom-in",
    label: "Slow zoom in",
    description: "The whole frame slowly pushes in.",
  },
  {
    value: "zoom-out",
    label: "Slow zoom out",
    description: "The whole frame slowly pulls back.",
  },
  {
    value: "pan-left",
    label: "Pan left",
    description: "The frame drifts gently to the left.",
  },
  {
    value: "pan-right",
    label: "Pan right",
    description: "The frame drifts gently to the right.",
  },
  {
    value: "ken-burns",
    label: "Ken Burns (zoom + pan)",
    description: "Classic slow zoom with a diagonal drift.",
  },
]

const cameraMotionSet = new Set<SceneCameraMotion>(
  SCENE_CAMERA_MOTIONS.map((item) => item.value)
)

export function isSceneCameraMotion(
  value: unknown
): value is SceneCameraMotion {
  return typeof value === "string" && cameraMotionSet.has(value as SceneCameraMotion)
}

export interface EvaluatedCameraState {
  scale: number
  translateXPercent: number
  translateYPercent: number
}

function smoothProgress(progress: number): number {
  const clamped = clamp(progress, 0, 1)
  return clamped * clamped * (3 - 2 * clamped)
}

/**
 * Deterministic camera transform for a scene at `timeMs`. The same evaluator
 * drives editor scrubbing, playback, and project preview.
 */
export function evaluateCameraAtTime(
  motion: SceneCameraMotion | undefined,
  timeMs: number,
  sceneDurationMs: number
): EvaluatedCameraState {
  const staticState: EvaluatedCameraState = {
    scale: 1,
    translateXPercent: 0,
    translateYPercent: 0,
  }

  if (!motion || motion === "none") {
    return staticState
  }

  const safeDuration = Math.max(1, sceneDurationMs)
  const progress = smoothProgress(timeMs / safeDuration)

  if (motion === "zoom-in") {
    return {
      scale: 1 + 0.14 * progress,
      translateXPercent: 0,
      translateYPercent: 0,
    }
  }

  if (motion === "zoom-out") {
    return {
      scale: 1.14 - 0.14 * progress,
      translateXPercent: 0,
      translateYPercent: 0,
    }
  }

  if (motion === "pan-left") {
    return {
      scale: 1.12,
      translateXPercent: 4 - 8 * progress,
      translateYPercent: 0,
    }
  }

  if (motion === "pan-right") {
    return {
      scale: 1.12,
      translateXPercent: -4 + 8 * progress,
      translateYPercent: 0,
    }
  }

  // Ken Burns: slow push-in with a diagonal drift.
  return {
    scale: 1.06 + 0.12 * progress,
    translateXPercent: 1.5 - 3 * progress,
    translateYPercent: -1 + 2 * progress,
  }
}
