export type VideoRatio = "16:9" | "9:16" | "1:1";

export type ProjectStatus = "draft" | "completed";

export interface Project {
  id: string;
  name: string;
  description: string;
  videoRatio: VideoRatio;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
}

export type SceneBackgroundMode = "solid" | "preset" | "image";

export type SceneBackgroundPresetId =
  | "midnight"
  | "aurora"
  | "sunset"
  | "ocean"
  | "forest"
  | "twilight"
  | "candy"
  | "grid"
  | "dots"
  | "waves"
  | "city"
  | "classroom"
  | "space";

export type SceneCameraMotion =
  | "none"
  | "zoom-in"
  | "zoom-out"
  | "pan-left"
  | "pan-right"
  | "ken-burns";

export interface Scene {
  id: string;
  projectId: string;
  name: string;
  description: string;
  order: number;
  duration: number;
  backgroundColor: string;
  /** Background rendering mode. Older scenes fall back to solid color. */
  backgroundMode?: SceneBackgroundMode;
  /** Preset artwork used when backgroundMode is "preset". */
  backgroundPresetId?: SceneBackgroundPresetId;
  /** Image asset ID used when backgroundMode is "image". Never a blob. */
  backgroundAssetId?: string;
  /** Dark overlay strength over an image background (0..0.85). */
  backgroundOverlay?: number;
  /** Slow camera move applied to the whole frame during playback. */
  cameraMotion?: SceneCameraMotion;
  /** Logical canvas size. Older scenes fall back to the project ratio. */
  canvasWidth?: number;
  canvasHeight?: number;
  createdAt: Date;
  updatedAt: Date;
}

export type AssetType = "video" | "image" | "audio";

export interface Asset {
  id: string;
  projectId: string;
  name: string;
  originalName: string;
  type: AssetType;
  mimeType: string;
  extension: string;
  size: number;
  duration: number | null;
  width: number | null;
  height: number | null;
  storagePath: string;
  createdAt: Date;
  updatedAt: Date;
}

export type SceneElementType =
  | "text"
  | "caption"
  | "character"
  | "image"
  | "video"
  | "audio";

export type CaptionAnimationStyle =
  | "pop-up"
  | "karaoke"
  | "highlight"
  | "word-by-word";

export type CaptionTextAlign = "left" | "center" | "right";

export type KeyframeEasing =
  | "linear"
  | "ease-out"
  | "ease-in-out"
  | "back-out";

export type CharacterId =
  | "raka"
  | "nadia"
  | "ridwan"
  | "bimo"
  | "dimas"
  | "sari"
  | "tika"
  | "ayah"
  | "ibu"
  | "guru"
  | "bu_guru"
  | "kakek"
  | "adik"
  | "fatih"
  | "fatih_kid"
  | "fatih_old"
  | "baby"
  | "murad"
  | "ulama"
  | "vizier"
  | "janissary"
  | "janissary_2"
  | "sailor"
  | "guard";

export type CharacterPose =
  | "diam"
  | "lambai"
  | "tunjuk"
  | "tunjuk_atas"
  | "ide"
  | "jempol"
  | "sorak"
  | "mikir"
  | "kaget"
  | "sedih"
  | "marah"
  | "jalan"
  | "lari"
  | "duduk";

export type CharacterExpression =
  | "senang"
  | "tenang"
  | "tertawa"
  | "kaget"
  | "marah"
  | "mikir"
  | "sedih"
  | "malu"
  | "semangat"
  | "panik"
  | "bangga"
  | "jahil"
  | "cemas"
  | "terpana";

export type CharacterFacing = "front" | "left" | "right";

export type CharacterEffect =
  | "none"
  | "tanda_seru"
  | "tanya"
  | "bohlam"
  | "hati"
  | "kilau"
  | "zzz"
  | "keringat"
  | "bintang"
  | "not";

export interface SceneElementKeyframe {
  id: string;
  /** Time position along the scene timeline in milliseconds. */
  timeMs: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
  rotation: number;
  /** Interpolation curve to the next keyframe. Defaults to linear. */
  easing?: KeyframeEasing;
}

/**
 * Geometry is stored as fractions of the scene canvas (0..1 inside the frame,
 * or outside 0..1 for off-canvas entrance/exit animations). Font size is a
 * fraction of the canvas width. Image blobs are never stored here, only the
 * linked asset ID.
 */
export interface SceneElementBase {
  id: string;
  sceneId: string;
  projectId: string;
  type: SceneElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  scale?: number;
  opacity?: number;
  rotation?: number;
  /** Clip appearance window in milliseconds relative to the scene start. */
  startTimeMs?: number;
  endTimeMs?: number;
  keyframes?: SceneElementKeyframe[];
  /**
   * Layer order inside the scene. Higher values render in front of lower
   * values. Older elements without a value fall back to creation order.
   */
  zIndex?: number;
  /** When false the element stays stored but is not rendered. Defaults to true. */
  visible?: boolean;
  /** When true the element cannot be transformed or edited. Defaults to false. */
  locked?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface SceneTextElement extends SceneElementBase {
  type: "text";
  text: string;
  fontSize: number;
  fontWeight: number;
  color: string;
  textAlign?: CaptionTextAlign;
  backgroundColor?: string;
  backgroundEnabled?: boolean;
}

/**
 * Vector cartoon/stickman character layer driven deterministically by the
 * editor playhead (breathing, blinking, waving, walking, talking, and effects).
 */
export interface SceneCharacterElement extends SceneElementBase {
  type: "character";
  characterId: CharacterId;
  pose: CharacterPose;
  expression: CharacterExpression;
  facing: CharacterFacing;
  effect: CharacterEffect;
  talking: boolean;
  speechBubble?: string;
}

/**
 * A caption cue is a text layer specialized for subtitles. It stores no media
 * blobs and no per-word timings; word timing is derived deterministically from
 * the cue window so existing data stays small and compatible.
 */
export interface SceneCaptionElement extends SceneElementBase {
  type: "caption";
  text: string;
  /** Fraction of the canvas width, matching the text element convention. */
  fontSize: number;
  fontWeight: number;
  /** CSS font-family stack. */
  fontFamily: string;
  color: string;
  backgroundColor: string;
  highlightColor: string;
  backgroundEnabled: boolean;
  textAlign: CaptionTextAlign;
  animationStyle: CaptionAnimationStyle;
}

export interface SceneImageElement extends SceneElementBase {
  type: "image";
  assetId: string;
}

/**
 * A video layer only references its media by asset ID. The file itself stays in
 * OPFS and is exposed to the canvas through a temporary object URL.
 */
export interface SceneVideoElement extends SceneElementBase {
  type: "video";
  assetId: string;
  /** Playback volume from 0 to 1. Missing values fall back to full volume. */
  volume?: number;
  /** New videos start muted so adding one never surprises the user with audio. */
  muted?: boolean;
  /**
   * Optional timeline quick control. When any visible media element is soloed
   * the other media layers are muted during preview playback.
   */
  solo?: boolean;
}

/**
 * An audio layer has no canvas visual. It only references its media by asset ID
 * and is played in sync with the shared editor playhead.
 */
export interface SceneAudioElement extends SceneElementBase {
  type: "audio";
  assetId: string;
  /** Playback volume from 0 to 1. Missing values fall back to full volume. */
  volume?: number;
  /** Audio starts unmuted so adding one is audible right away. */
  muted?: boolean;
  /**
   * Optional timeline quick control. When any visible media element is soloed
   * the other media layers are muted during preview playback.
   */
  solo?: boolean;
}

export type SceneElement =
  | SceneTextElement
  | SceneCaptionElement
  | SceneCharacterElement
  | SceneImageElement
  | SceneVideoElement
  | SceneAudioElement;
