import type {
  CharacterEffect,
  CharacterExpression,
  CharacterFacing,
  CharacterId,
  CharacterPose,
} from "@/lib/database/types"

export type BlockyHat =
  | "none"
  | "turban"
  | "turbanBig"
  | "turbanKid"
  | "turbanUlama"
  | "bork"
  | "helmet"
  | "fez"

export interface CharacterDefinition {
  id: CharacterId
  name: string
  role: string
  style: "stickman" | "rid-cartoon" | "blocky"
  hairStyle: "jambul" | "keriting" | "rapi" | "uban" | "botak" | "kuncir" | "bob" | "none"
  hairColor: string
  hijabColor: string | null
  hijabShadeColor: string | null
  peci: boolean
  glasses: boolean
  eyelashes: boolean
  mustache: boolean
  beard: boolean
  shirtColor: string
  tieColor: string | null
  bottomType: "pants" | "skirt"
  bottomColor: string
  skinColor: string
  scaleFactor: number
  /** Blocky-style avatar extras (RobMotion cast). */
  hat?: BlockyHat
  hatColor?: string
  hatTop?: string
  sleeveColor?: string
  robeColor?: string
  sashColor?: string
  trimColor?: string
  capeColor?: string
  shoeColor?: string
  beardColor?: string
}

export const CHARACTER_CAST: readonly CharacterDefinition[] = [
  {
    id: "raka",
    name: "Raka",
    role: "Host siswa bersemangat (jambul)",
    style: "stickman",
    hairStyle: "jambul",
    hairColor: "#18181f",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: "#2563eb",
    bottomType: "pants",
    bottomColor: "#18181f",
    skinColor: "#ffffff",
    scaleFactor: 1,
  },
  {
    id: "nadia",
    name: "Nadia",
    role: "Host siswi ceria (hijab pink)",
    style: "stickman",
    hairStyle: "none",
    hairColor: "#18181f",
    hijabColor: "#f48fb1",
    hijabShadeColor: "#d8648e",
    peci: false,
    glasses: false,
    eyelashes: true,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: "#e11d48",
    bottomType: "skirt",
    bottomColor: "#18181f",
    skinColor: "#ffffff",
    scaleFactor: 1,
  },
  {
    id: "ridwan",
    name: "Ridwan",
    role: "Edukator berpeci & baju koko",
    style: "rid-cartoon",
    hairStyle: "rapi",
    hairColor: "#1e1e26",
    hijabColor: null,
    hijabShadeColor: null,
    peci: true,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#fbfbfd",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#243468",
    skinColor: "#fad6b4",
    scaleFactor: 1.02,
  },
  {
    id: "bimo",
    name: "Bimo",
    role: "Teman ekspresif (rambut keriting)",
    style: "stickman",
    hairStyle: "keriting",
    hairColor: "#3e2822",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: "#2563eb",
    bottomType: "pants",
    bottomColor: "#18181f",
    skinColor: "#ffffff",
    scaleFactor: 1,
  },
  {
    id: "dimas",
    name: "Dimas",
    role: "Analis berkacamata",
    style: "stickman",
    hairStyle: "rapi",
    hairColor: "#18181f",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: true,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: "#2563eb",
    bottomType: "pants",
    bottomColor: "#18181f",
    skinColor: "#ffffff",
    scaleFactor: 1,
  },
  {
    id: "sari",
    name: "Sari",
    role: "Siswi tenang (hijab putih)",
    style: "stickman",
    hairStyle: "none",
    hairColor: "#18181f",
    hijabColor: "#f8fafc",
    hijabShadeColor: "#cbd5e1",
    peci: false,
    glasses: false,
    eyelashes: true,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: "#e11d48",
    bottomType: "skirt",
    bottomColor: "#18181f",
    skinColor: "#ffffff",
    scaleFactor: 1,
  },
  {
    id: "tika",
    name: "Tika",
    role: "Siswi lincah (rambut kuncir)",
    style: "stickman",
    hairStyle: "kuncir",
    hairColor: "#18181f",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: true,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: "#e11d48",
    bottomType: "skirt",
    bottomColor: "#18181f",
    skinColor: "#ffffff",
    scaleFactor: 1,
  },
  {
    id: "ayah",
    name: "Ayah",
    role: "Ayah berkumis & kemeja biru muda",
    style: "stickman",
    hairStyle: "rapi",
    hairColor: "#464650",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: true,
    beard: false,
    shirtColor: "#c8e0fa",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#243068",
    skinColor: "#ffffff",
    scaleFactor: 1.08,
  },
  {
    id: "ibu",
    name: "Ibu",
    role: "Ibu berhijab hijau",
    style: "stickman",
    hairStyle: "none",
    hairColor: "#18181f",
    hijabColor: "#60be6c",
    hijabShadeColor: "#388c50",
    peci: false,
    glasses: false,
    eyelashes: true,
    mustache: false,
    beard: false,
    shirtColor: "#faecd6",
    tieColor: null,
    bottomType: "skirt",
    bottomColor: "#784e30",
    skinColor: "#ffffff",
    scaleFactor: 1.04,
  },
  {
    id: "guru",
    name: "Pak Guru",
    role: "Guru uban berkacamata & berkumis",
    style: "stickman",
    hairStyle: "uban",
    hairColor: "#cdcdd4",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: true,
    eyelashes: false,
    mustache: true,
    beard: false,
    shirtColor: "#ece8d6",
    tieColor: "#a82434",
    bottomType: "pants",
    bottomColor: "#243068",
    skinColor: "#ffffff",
    scaleFactor: 1.06,
  },
  {
    id: "bu_guru",
    name: "Bu Guru",
    role: "Mentor / guru berhijab ungu",
    style: "stickman",
    hairStyle: "none",
    hairColor: "#18181f",
    hijabColor: "#8c78dc",
    hijabShadeColor: "#564696",
    peci: false,
    glasses: true,
    eyelashes: true,
    mustache: false,
    beard: false,
    shirtColor: "#f0e8fa",
    tieColor: null,
    bottomType: "skirt",
    bottomColor: "#564696",
    skinColor: "#ffffff",
    scaleFactor: 1.04,
  },
  {
    id: "kakek",
    name: "Kakek",
    role: "Kakek berpeci & berjenggot",
    style: "stickman",
    hairStyle: "botak",
    hairColor: "#cdcdd4",
    hijabColor: null,
    hijabShadeColor: null,
    peci: true,
    glasses: false,
    eyelashes: false,
    mustache: true,
    beard: true,
    shirtColor: "#fafafa",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#5a463c",
    skinColor: "#ffffff",
    scaleFactor: 0.98,
  },
  {
    id: "adik",
    name: "Adik",
    role: "Adik kecil (rambut bob)",
    style: "stickman",
    hairStyle: "bob",
    hairColor: "#18181f",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: true,
    mustache: false,
    beard: false,
    shirtColor: "#ffe278",
    tieColor: null,
    bottomType: "skirt",
    bottomColor: "#d6648c",
    skinColor: "#ffffff",
    scaleFactor: 0.8,
  },
  {
    id: "fatih",
    name: "Fatih",
    role: "Tokoh utama berjubah merah & sorban",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#b3141f",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#2a2f45",
    skinColor: "#d9a273",
    scaleFactor: 1,
    hat: "turbanBig",
    hatColor: "#f6f3ec",
    hatTop: "#b3141f",
    sleeveColor: "#b3141f",
    robeColor: "#b3141f",
    sashColor: "#e2b84d",
    trimColor: "#e2b84d",
    shoeColor: "#3a2616",
  },
  {
    id: "fatih_kid",
    name: "Fatih Kecil",
    role: "Versi muda Fatih (sorban kecil)",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#1f7a4d",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#e9dfc6",
    skinColor: "#dcaa7c",
    scaleFactor: 0.86,
    hat: "turbanKid",
    hatColor: "#f6f3ec",
    hatTop: "#1f7a4d",
    sashColor: "#e2b84d",
    shoeColor: "#5a3a1e",
  },
  {
    id: "fatih_old",
    name: "Fatih Tua",
    role: "Fatih sepuh berjenggot putih",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#d9d6cf",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: true,
    shirtColor: "#7a1520",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#2a2f45",
    skinColor: "#cf9a6c",
    scaleFactor: 1,
    hat: "turbanBig",
    hatColor: "#f6f3ec",
    hatTop: "#7a1520",
    robeColor: "#7a1520",
    sashColor: "#e2b84d",
    trimColor: "#e2b84d",
    shoeColor: "#3a2616",
    beardColor: "#d9d6cf",
  },
  {
    id: "baby",
    name: "Bayi",
    role: "Bayi sederhana berbaju putih",
    style: "blocky",
    hairStyle: "rapi",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#ffffff",
    skinColor: "#e3b38a",
    scaleFactor: 0.78,
    hat: "none",
  },
  {
    id: "murad",
    name: "Murad",
    role: "Panglima berjubah biru & sorban",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#2b1a10",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: true,
    shirtColor: "#1d4f8c",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#2a2f45",
    skinColor: "#c99063",
    scaleFactor: 1,
    hat: "turbanBig",
    hatColor: "#f6f3ec",
    hatTop: "#1d4f8c",
    robeColor: "#1d4f8c",
    sashColor: "#e2b84d",
    trimColor: "#e2b84d",
    shoeColor: "#3a2616",
    beardColor: "#2b1a10",
  },
  {
    id: "ulama",
    name: "Ulama",
    role: "Ulama berjubah krem & sorban putih",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#eeeeee",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: true,
    shirtColor: "#e9e2d0",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#e9e2d0",
    skinColor: "#c48a5c",
    scaleFactor: 1,
    hat: "turbanUlama",
    hatColor: "#ffffff",
    hatTop: "#2c6e49",
    robeColor: "#e9e2d0",
    sashColor: "#2c6e49",
    shoeColor: "#5a3a1e",
    beardColor: "#eeeeee",
  },
  {
    id: "vizier",
    name: "Vizier",
    role: "Wazir berjubah ungu & sorban",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: true,
    shirtColor: "#4d2a7a",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#2a2f45",
    skinColor: "#d39d6e",
    scaleFactor: 1,
    hat: "turban",
    hatColor: "#ffffff",
    hatTop: "#4d2a7a",
    robeColor: "#4d2a7a",
    sashColor: "#e2b84d",
    shoeColor: "#3a2616",
    beardColor: "#3a2414",
  },
  {
    id: "janissary",
    name: "Janissary",
    role: "Prajurit berbaret bork biru-merah",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#1f4fa3",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#c8102e",
    skinColor: "#d8a578",
    scaleFactor: 1,
    hat: "bork",
    hatColor: "#f4f1ea",
    sashColor: "#e2b84d",
    shoeColor: "#e2b84d",
  },
  {
    id: "janissary_2",
    name: "Janissary 2",
    role: "Prajurit berbaret bork merah-biru",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#c8102e",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#1f4fa3",
    skinColor: "#b9814f",
    scaleFactor: 1,
    hat: "bork",
    hatColor: "#f4f1ea",
    sashColor: "#e2b84d",
    shoeColor: "#e2b84d",
  },
  {
    id: "sailor",
    name: "Pelaut",
    role: "Pelaut berfez merah & kemeja putih",
    style: "blocky",
    hairStyle: "none",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#ffffff",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#1f4fa3",
    skinColor: "#c9925f",
    scaleFactor: 1,
    hat: "fez",
    hatTop: "#c8102e",
    sashColor: "#c8102e",
    shoeColor: "#3a2616",
  },
  {
    id: "guard",
    name: "Pengawal",
    role: "Pengawal berhelm & jubah ungu",
    style: "blocky",
    hairStyle: "rapi",
    hairColor: "#3a2414",
    hijabColor: null,
    hijabShadeColor: null,
    peci: false,
    glasses: false,
    eyelashes: false,
    mustache: false,
    beard: false,
    shirtColor: "#7d1e6e",
    tieColor: null,
    bottomType: "pants",
    bottomColor: "#4a4e57",
    skinColor: "#e2b48c",
    scaleFactor: 1,
    hat: "helmet",
    hatTop: "#7d1e6e",
    sleeveColor: "#7d1e6e",
    sashColor: "#e2b84d",
    capeColor: "#7d1e6e",
    shoeColor: "#3a2616",
  },
]

export const CHARACTER_BY_ID = new Map<CharacterId, CharacterDefinition>(
  CHARACTER_CAST.map((item) => [item.id, item])
)

export function getCharacterDefinition(id: CharacterId): CharacterDefinition {
  return CHARACTER_BY_ID.get(id) ?? CHARACTER_CAST[0]
}

export const CHARACTER_POSE_OPTIONS: ReadonlyArray<{
  value: CharacterPose
  label: string
}> = [
  { value: "diam", label: "Berdiri (Diam)" },
  { value: "lambai", label: "Melambai (Wave)" },
  { value: "tunjuk", label: "Menunjuk" },
  { value: "tunjuk_atas", label: "Tunjuk ke Atas" },
  { value: "ide", label: "Dapat Ide" },
  { value: "jempol", label: "Jempol (Mantap)" },
  { value: "sorak", label: "Bersorak" },
  { value: "mikir", label: "Berpikir" },
  { value: "kaget", label: "Kaget" },
  { value: "sedih", label: "Sedih" },
  { value: "marah", label: "Marah" },
  { value: "jalan", label: "Berjalan" },
  { value: "lari", label: "Berlari" },
  { value: "duduk", label: "Duduk" },
]

export const CHARACTER_EXPRESSION_OPTIONS: ReadonlyArray<{
  value: CharacterExpression
  label: string
}> = [
  { value: "senang", label: "Senang" },
  { value: "tenang", label: "Tenang / Senyum" },
  { value: "tertawa", label: "Tertawa" },
  { value: "semangat", label: "Semangat" },
  { value: "bangga", label: "Bangga" },
  { value: "mikir", label: "Berpikir" },
  { value: "kaget", label: "Kaget" },
  { value: "terpana", label: "Terpana" },
  { value: "jahil", label: "Jahil (Wink)" },
  { value: "malu", label: "Malu" },
  { value: "cemas", label: "Cemas" },
  { value: "panik", label: "Panik" },
  { value: "sedih", label: "Sedih" },
  { value: "marah", label: "Marah" },
]

export const CHARACTER_FACING_OPTIONS: ReadonlyArray<{
  value: CharacterFacing
  label: string
}> = [
  { value: "front", label: "Hadap Depan" },
  { value: "right", label: "Hadap Kanan" },
  { value: "left", label: "Hadap Kiri" },
]

export const CHARACTER_EFFECT_OPTIONS: ReadonlyArray<{
  value: CharacterEffect
  label: string
}> = [
  { value: "none", label: "Tanpa Efek" },
  { value: "bohlam", label: "Bohlam Ide" },
  { value: "tanda_seru", label: "Tanda Seru (!)" },
  { value: "tanya", label: "Tanda Tanya (?)" },
  { value: "kilau", label: "Kilau Senang" },
  { value: "hati", label: "Hati" },
  { value: "bintang", label: "Bintang Pusing" },
  { value: "keringat", label: "Keringat Cemas" },
  { value: "not", label: "Not Musik" },
  { value: "zzz", label: "Zzz (Ngantuk)" },
]

const characterIds = new Set<CharacterId>(CHARACTER_CAST.map((c) => c.id))
const characterPoses = new Set<CharacterPose>(
  CHARACTER_POSE_OPTIONS.map((p) => p.value)
)
const characterExpressions = new Set<CharacterExpression>(
  CHARACTER_EXPRESSION_OPTIONS.map((e) => e.value)
)
const characterFacings = new Set<CharacterFacing>(
  CHARACTER_FACING_OPTIONS.map((f) => f.value)
)
const characterEffects = new Set<CharacterEffect>(
  CHARACTER_EFFECT_OPTIONS.map((e) => e.value)
)

export function isCharacterId(value: string): value is CharacterId {
  return characterIds.has(value as CharacterId)
}

export function isCharacterPose(value: string): value is CharacterPose {
  return characterPoses.has(value as CharacterPose)
}

export function isCharacterExpression(
  value: string
): value is CharacterExpression {
  return characterExpressions.has(value as CharacterExpression)
}

export function isCharacterFacing(value: string): value is CharacterFacing {
  return characterFacings.has(value as CharacterFacing)
}

export function isCharacterEffect(value: string): value is CharacterEffect {
  return characterEffects.has(value as CharacterEffect)
}

export type ArmHandKind = "m" | "p" | "t" | "f"

export interface PoseRigState {
  leftArm: [number, number, ArmHandKind]
  rightArm: [number, number, ArmHandKind]
  legs: "stand" | "walk"
  sit: number
  lean: number
  tilt: number
  walkAmp: number
  walkPhase: number
  hopY: number
  breathScaleY: number
}

const BASE_POSE_RIG: Record<
  CharacterPose,
  {
    L: [number, number, ArmHandKind]
    R: [number, number, ArmHandKind]
    legs: "stand" | "walk"
    sit: number
    lean: number
    tilt: number
    wave?: "L" | "R" | "LR"
    swing?: number
  }
> = {
  diam: { L: [14, 10, "m"], R: [14, 10, "m"], legs: "stand", sit: 0, lean: 0, tilt: 0 },
  lambai: {
    L: [14, 10, "m"],
    R: [148, 22, "m"],
    legs: "stand",
    sit: 0,
    lean: -2,
    tilt: -2,
    wave: "R",
  },
  tunjuk: {
    L: [26, -80, "m"],
    R: [84, -6, "p"],
    legs: "stand",
    sit: 0,
    lean: 0,
    tilt: -2,
  },
  tunjuk_atas: {
    L: [26, -86, "m"],
    R: [164, 14, "p"],
    legs: "stand",
    sit: 0,
    lean: 0,
    tilt: -2,
  },
  ide: {
    L: [26, -86, "m"],
    R: [164, 18, "p"],
    legs: "stand",
    sit: 0,
    lean: 0,
    tilt: -3,
  },
  jempol: {
    L: [46, -112, "m"],
    R: [92, 42, "t"],
    legs: "stand",
    sit: 0,
    lean: 0,
    tilt: 0,
  },
  sorak: {
    L: [158, 18, "m"],
    R: [158, 18, "m"],
    legs: "stand",
    sit: 0,
    lean: -3,
    tilt: -2,
    wave: "LR",
  },
  mikir: {
    L: [24, -144, "m"],
    R: [54, -152, "m"],
    legs: "stand",
    sit: 0,
    lean: 0,
    tilt: 6,
  },
  kaget: {
    L: [104, 24, "m"],
    R: [104, 24, "m"],
    legs: "stand",
    sit: 0,
    lean: -5,
    tilt: 0,
  },
  sedih: {
    L: [6, 4, "m"],
    R: [6, 4, "m"],
    legs: "stand",
    sit: 0,
    lean: 4,
    tilt: 8,
  },
  marah: {
    L: [40, -108, "f"],
    R: [40, -108, "f"],
    legs: "stand",
    sit: 0,
    lean: 3,
    tilt: -3,
  },
  jalan: {
    L: [16, 12, "m"],
    R: [16, 12, "m"],
    legs: "walk",
    sit: 0,
    lean: 2,
    tilt: 0,
    swing: 1,
  },
  lari: {
    L: [42, -78, "m"],
    R: [42, -78, "m"],
    legs: "walk",
    sit: 0,
    lean: 9,
    tilt: 0,
    swing: 1.8,
  },
  duduk: {
    L: [26, -92, "m"],
    R: [26, -92, "m"],
    legs: "stand",
    sit: 1,
    lean: 0,
    tilt: 0,
  },
}

/** Deterministic blink curve (0..1), blinking once every ~3.3 seconds. */
export function evaluateCharacterBlink(timeSeconds: number, seed = 0): number {
  const cycle = (Math.max(0, timeSeconds) + seed * 1.13) % 3.3
  if (cycle > 3.14 && cycle < 3.3) {
    return Math.max(0, 1 - Math.abs(cycle - 3.22) / 0.08)
  }
  return 0
}

/** Deterministic mouth openness (0..1) simulating speech cadence when talking. */
export function evaluateCharacterTalkLevel(
  timeSeconds: number,
  talking: boolean
): number {
  if (!talking) {
    return 0
  }

  const t = Math.max(0, timeSeconds)
  const raw =
    0.5 +
    0.32 * Math.sin(t * 14.5) +
    0.18 * Math.sin(t * 23.1 + 0.8) +
    0.1 * Math.cos(t * 7.2)

  return Math.min(1, Math.max(0.08, raw))
}

/** Computes animated arm, leg, breathing, and hop transforms from `timeSeconds`. */
export function evaluateCharacterPoseRig(
  pose: CharacterPose,
  timeSeconds: number
): PoseRigState {
  const def = BASE_POSE_RIG[pose] ?? BASE_POSE_RIG.diam
  const t = Math.max(0, timeSeconds)
  const leftArm: [number, number, ArmHandKind] = [...def.L]
  const rightArm: [number, number, ArmHandKind] = [...def.R]
  let walkPhase = 0
  let walkAmp = 0
  let hopY = 0

  if (def.wave === "R" || def.wave === "LR") {
    rightArm[1] += 20 * Math.sin(t * 8.5)
    rightArm[0] += 4 * Math.sin(t * 4.25)
  }

  if (def.wave === "LR") {
    leftArm[1] += 20 * Math.sin(t * 8.5 + 1.1)
    hopY = -Math.abs(Math.sin(t * 5.2)) * 10
  }

  if (def.legs === "walk") {
    const speed = pose === "lari" ? 11 : 6.2
    walkPhase = t * speed
    walkAmp = def.swing ?? 1
    const armSwing = Math.sin(walkPhase) * 28 * walkAmp
    leftArm[0] += armSwing
    rightArm[0] -= armSwing
    hopY = -Math.abs(Math.sin(walkPhase)) * (pose === "lari" ? 14 : 6)
  }

  const breathScaleY = 1 + 0.012 * Math.sin(t * 2.6)

  return {
    leftArm,
    rightArm,
    legs: def.legs,
    sit: def.sit,
    lean: def.lean,
    tilt: def.tilt,
    walkAmp,
    walkPhase,
    hopY,
    breathScaleY,
  }
}

export interface ExpressionSpec {
  eyes: "oval" | "arc_up" | "arc_dn" | "half" | "wide" | "spark" | "wink" | "dot"
  mouth:
    | "open"
    | "smile"
    | "o"
    | "frown"
    | "flat"
    | "wave"
    | "smirk"
    | "grin"
    | "gigit"
    | "flat_miring"
    | "wave_o"
  openAmount: number
  blush: number
  brow?: [number, number, number]
  tear?: boolean
  sweat?: boolean
  vein?: boolean
  look?: [number, number]
}

export const CHARACTER_EXPRESSION_SPECS: Record<
  CharacterExpression,
  ExpressionSpec
> = {
  senang: { eyes: "oval", mouth: "open", openAmount: 0.62, blush: 0.55 },
  tenang: { eyes: "oval", mouth: "smile", openAmount: 0, blush: 0.35 },
  tertawa: { eyes: "arc_up", mouth: "grin", openAmount: 0.95, blush: 0.9 },
  kaget: {
    eyes: "wide",
    mouth: "o",
    openAmount: 0.7,
    blush: 0,
    brow: [12, 0, 0],
  },
  marah: {
    eyes: "oval",
    mouth: "gigit",
    openAmount: 0,
    blush: 0,
    brow: [-4, -1, -1],
    vein: true,
  },
  mikir: {
    eyes: "oval",
    mouth: "flat_miring",
    openAmount: 0,
    blush: 0,
    brow: [0, 0.2, 1.2],
    look: [0.35, -0.45],
  },
  sedih: {
    eyes: "oval",
    mouth: "frown",
    openAmount: 0,
    blush: 0,
    brow: [0, 0.9, 0.9],
    tear: true,
  },
  malu: {
    eyes: "arc_up",
    mouth: "wave",
    openAmount: 0,
    blush: 1,
    sweat: true,
  },
  semangat: { eyes: "spark", mouth: "grin", openAmount: 0.85, blush: 0.8 },
  panik: {
    eyes: "dot",
    mouth: "wave_o",
    openAmount: 0.5,
    blush: 0,
    brow: [8, 0.8, 0.8],
    sweat: true,
  },
  bangga: {
    eyes: "half",
    mouth: "smirk",
    openAmount: 0,
    blush: 0.4,
    brow: [0, -0.3, -0.3],
  },
  jahil: { eyes: "wink", mouth: "smirk", openAmount: 0, blush: 0.5 },
  cemas: {
    eyes: "oval",
    mouth: "wave",
    openAmount: 0,
    blush: 0,
    brow: [2, 0.9, 0.9],
    sweat: true,
  },
  terpana: {
    eyes: "spark",
    mouth: "o",
    openAmount: 0.65,
    blush: 0.6,
    brow: [10, 0, 0],
  },
}
