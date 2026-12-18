"use client"

import { renderOverheadEffect } from "@/components/dashboard/character-effects"
import {
  CHARACTER_EXPRESSION_SPECS,
  evaluateCharacterBlink,
  evaluateCharacterPoseRig,
  evaluateCharacterTalkLevel,
  getCharacterDefinition,
  type CharacterDefinition,
  type ExpressionSpec,
} from "@/lib/characters"
import type {
  CharacterEffect,
  CharacterExpression,
  CharacterFacing,
  CharacterId,
  CharacterPose,
} from "@/lib/database/types"

const INK = "#18181f"
const MOUTH_RED = "#b02838"
const TONGUE_PINK = "#f47478"
const BLUSH_PINK = "#f48fb1"

export interface CanvasBlockyCharacterProps {
  characterId: CharacterId
  pose: CharacterPose
  expression: CharacterExpression
  facing: CharacterFacing
  effect: CharacterEffect
  talking: boolean
  speechBubble?: string
  playheadMs: number
  opacity?: number
  seed?: number
}

function renderBlockyEyes(
  spec: ExpressionSpec,
  blink: number,
  lookX: number,
  lookY: number
) {
  const fx = lookX * 9
  const fy = lookY * 5
  const eyeY = -4 + fy
  const centers = [-22 + fx, 22 + fx]
  const ew = 8.5
  const eh = 13.5

  return (
    <g>
      {centers.map((ex, idx) => {
        const isWinkRight = spec.eyes === "wink" && idx === 1
        if (spec.eyes === "arc_up" || isWinkRight) {
          return (
            <path
              key={idx}
              d={`M ${ex - 10} ${eyeY + 5} Q ${ex} ${eyeY - 9} ${ex + 10} ${eyeY + 5}`}
              fill="none"
              stroke={INK}
              strokeWidth={4.4}
              strokeLinecap="round"
            />
          )
        }
        if (spec.eyes === "arc_dn") {
          return (
            <path
              key={idx}
              d={`M ${ex - 10} ${eyeY - 3} Q ${ex} ${eyeY + 8} ${ex + 10} ${eyeY - 3}`}
              fill="none"
              stroke={INK}
              strokeWidth={4.4}
              strokeLinecap="round"
            />
          )
        }
        const sc = spec.eyes === "wide" ? 1.25 : 1
        const rawH = spec.eyes === "half" ? eh * 0.52 : eh * sc
        const hh = Math.max(1.5, rawH * (1 - 0.9 * blink))

        if (spec.eyes === "dot") {
          return (
            <g key={idx}>
              <circle
                cx={ex}
                cy={eyeY}
                r={9.5}
                fill="#ffffff"
                stroke={INK}
                strokeWidth={3.4}
              />
              <circle cx={ex + lookX * 3} cy={eyeY} r={3.6} fill={INK} />
            </g>
          )
        }

        return (
          <g key={idx}>
            <ellipse cx={ex} cy={eyeY} rx={ew * sc} ry={hh} fill={INK} />
            {hh > 4.5 ? (
              <circle
                cx={ex - 2.5}
                cy={eyeY - hh * 0.35}
                r={3.4}
                fill="#ffffff"
              />
            ) : null}
            {spec.eyes === "spark" && hh > 4.5 ? (
              <circle cx={ex + 3} cy={eyeY + 4} r={2.6} fill="#ffffff" />
            ) : null}
            {spec.eyes === "half" ? (
              <line
                x1={ex - ew - 2}
                y1={eyeY - hh * 0.45}
                x2={ex + ew + 2}
                y2={eyeY - hh * 0.45}
                stroke={INK}
                strokeWidth={3.8}
                strokeLinecap="round"
              />
            ) : null}
          </g>
        )
      })}

      {spec.brow ? (
        <g>
          {[
            { cx: centers[0], tv: spec.brow[1], sgn: -1 },
            { cx: centers[1], tv: spec.brow[2], sgn: 1 },
          ].map((b, idx) => {
            const by = eyeY - 24 - spec.brow![0]
            return (
              <line
                key={`brow-${idx}`}
                x1={b.cx - b.sgn * 11}
                y1={by - b.tv * 7}
                x2={b.cx + b.sgn * 11}
                y2={by + b.tv * 7}
                stroke={INK}
                strokeWidth={3.8}
                strokeLinecap="round"
              />
            )
          })}
        </g>
      ) : null}

      {spec.blush > 0 ? (
        <g opacity={spec.blush * 0.65}>
          <ellipse cx={-38 + fx * 0.5} cy={16} rx={10} ry={6} fill={BLUSH_PINK} />
          <ellipse cx={38 + fx * 0.5} cy={16} rx={10} ry={6} fill={BLUSH_PINK} />
        </g>
      ) : null}

      {spec.tear ? (
        <path
          d={`M ${centers[1] + 5} ${eyeY + 11} C ${centers[1] + 10} ${eyeY + 22}, ${centers[1]} ${eyeY + 27}, ${centers[1] - 3} ${eyeY + 19} Z`}
          fill="#60a5fa"
          stroke={INK}
          strokeWidth={2.2}
        />
      ) : null}

      {spec.sweat ? (
        <path
          d="M 52 -26 C 60 -14, 58 -3, 50 -3 C 42 -3, 42 -14, 52 -26 Z"
          fill="#7dd3fc"
          stroke={INK}
          strokeWidth={2.6}
        />
      ) : null}

      {spec.vein ? (
        <path
          d="M 42 -40 L 36 -33 M 48 -34 L 40 -28 M 36 -40 L 42 -34"
          stroke="#ef4444"
          strokeWidth={3.2}
          strokeLinecap="round"
        />
      ) : null}
    </g>
  )
}

function renderBlockyMouth(
  spec: ExpressionSpec,
  talkLevel: number,
  talking: boolean,
  lookX: number,
  lookY: number
) {
  const mx = lookX * 6
  const my = 28 + lookY * 2.5
  const kind = talking ? (spec.mouth === "o" ? "o" : "open") : spec.mouth
  const openAmt = talking ? 0.14 + 0.86 * talkLevel : spec.openAmount

  if (kind === "open" || kind === "grin") {
    const w = kind === "grin" ? 20 : 15
    const d = kind === "grin" ? 9 + 19 * openAmt : 4 + 17 * openAmt
    return (
      <g>
        <path
          d={`M ${mx - w} ${my} Q ${mx} ${my - 3} ${mx + w} ${my} A ${w} ${d} 0 0 1 ${mx - w} ${my} Z`}
          fill={MOUTH_RED}
          stroke={INK}
          strokeWidth={3.4}
          strokeLinejoin="round"
        />
        {d > 9 ? (
          <ellipse
            cx={mx}
            cy={my + d * 0.62}
            rx={w * 0.46}
            ry={d * 0.28}
            fill={TONGUE_PINK}
          />
        ) : null}
      </g>
    )
  }

  if (kind === "o" || kind === "wave_o") {
    const rx = 8 + (talking ? talkLevel * 3 : 0)
    const ry = 10 + (talking ? talkLevel * 4 : 0)
    return (
      <ellipse
        cx={mx}
        cy={my + 4}
        rx={rx}
        ry={ry}
        fill={MOUTH_RED}
        stroke={INK}
        strokeWidth={3.4}
      />
    )
  }

  if (kind === "smile") {
    return (
      <path
        d={`M ${mx - 15} ${my - 1} Q ${mx} ${my + 13} ${mx + 15} ${my - 1}`}
        fill="none"
        stroke={INK}
        strokeWidth={4}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "frown") {
    return (
      <path
        d={`M ${mx - 13} ${my + 10} Q ${mx} ${my - 3} ${mx + 13} ${my + 10}`}
        fill="none"
        stroke={INK}
        strokeWidth={4}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "smirk") {
    return (
      <path
        d={`M ${mx - 13} ${my + 1} Q ${mx + 3} ${my + 8} ${mx + 16} ${my - 5}`}
        fill="none"
        stroke={INK}
        strokeWidth={4}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "gigit") {
    return (
      <g>
        <rect
          x={mx - 17}
          y={my}
          width={34}
          height={12}
          rx={4}
          fill="#ffffff"
          stroke={INK}
          strokeWidth={3.2}
        />
        <line x1={mx - 7} y1={my} x2={mx - 7} y2={my + 12} stroke={INK} strokeWidth={2} />
        <line x1={mx} y1={my} x2={mx} y2={my + 12} stroke={INK} strokeWidth={2} />
        <line x1={mx + 7} y1={my} x2={mx + 7} y2={my + 12} stroke={INK} strokeWidth={2} />
      </g>
    )
  }

  if (kind === "wave") {
    return (
      <path
        d={`M ${mx - 15} ${my + 3} Q ${mx - 7} ${my - 3} ${mx} ${my + 3} T ${mx + 15} ${my + 3}`}
        fill="none"
        stroke={INK}
        strokeWidth={3.8}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "flat_miring") {
    return (
      <line
        x1={mx - 11}
        y1={my + 5}
        x2={mx + 12}
        y2={my}
        stroke={INK}
        strokeWidth={4}
        strokeLinecap="round"
      />
    )
  }

  return (
    <line
      x1={mx - 11}
      y1={my + 3}
      x2={mx + 11}
      y2={my + 3}
      stroke={INK}
      strokeWidth={4}
      strokeLinecap="round"
    />
  )
}

function renderBlockyHair(character: CharacterDefinition) {
  if (character.hat && character.hat !== "none") {
    return null
  }
  if (character.hairStyle === "none") {
    return null
  }

  return (
    <path
      d="M -56 -10 C -56 -52, -30 -64, 0 -64 C 30 -64, 56 -52, 56 -10 C 40 -30, 22 -38, 6 -30 C -12 -40, -34 -32, -56 -10 Z"
      fill={character.hairColor}
      stroke={INK}
      strokeWidth={4}
      strokeLinejoin="round"
    />
  )
}

function renderBlockyHat(character: CharacterDefinition) {
  const hat = character.hat ?? "none"
  if (hat === "none") {
    return null
  }

  const c = character.hatColor ?? "#f4f1ea"
  const top = character.hatTop ?? "#c4262e"

  if (hat === "turbanBig") {
    return (
      <g>
        <ellipse cx={0} cy={-62} rx={58} ry={40} fill={c} stroke={INK} strokeWidth={4.4} />
        <rect x={-62} y={-46} width={124} height={22} rx={11} fill={c} stroke={INK} strokeWidth={4.4} />
        <rect x={-13} y={-106} width={26} height={30} rx={7} fill={top} stroke={INK} strokeWidth={4} />
        <circle cx={0} cy={-40} r={6.5} fill="#e8c35a" stroke={INK} strokeWidth={3} />
        <line x1={0} y1={-84} x2={0} y2={-44} stroke="#ffffff" strokeWidth={4} strokeLinecap="round" />
      </g>
    )
  }

  if (hat === "turban") {
    return (
      <g>
        <ellipse cx={0} cy={-58} rx={50} ry={34} fill={c} stroke={INK} strokeWidth={4.4} />
        <rect x={-54} y={-46} width={108} height={20} rx={10} fill={c} stroke={INK} strokeWidth={4.4} />
        <rect x={-10} y={-92} width={20} height={24} rx={6} fill={top} stroke={INK} strokeWidth={4} />
        <circle cx={0} cy={-38} r={6} fill="#e8c35a" stroke={INK} strokeWidth={3} />
      </g>
    )
  }

  if (hat === "turbanKid") {
    return (
      <g>
        <ellipse cx={0} cy={-58} rx={44} ry={26} fill={c} stroke={INK} strokeWidth={4.2} />
        <rect x={-48} y={-46} width={96} height={18} rx={9} fill={c} stroke={INK} strokeWidth={4.2} />
        <rect x={-9} y={-80} width={18} height={20} rx={5} fill={top} stroke={INK} strokeWidth={3.6} />
      </g>
    )
  }

  if (hat === "turbanUlama") {
    return (
      <g>
        <rect x={-58} y={-62} width={116} height={34} rx={14} fill={c} stroke={INK} strokeWidth={4.4} />
        <rect x={-60} y={-44} width={120} height={16} rx={8} fill={c} stroke={INK} strokeWidth={4.2} />
        <path
          d="M -38 -58 Q 0 -86 38 -58 Z"
          fill={top}
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      </g>
    )
  }

  if (hat === "bork") {
    return (
      <g>
        <rect x={-46} y={-56} width={92} height={24} rx={8} fill={c} stroke={INK} strokeWidth={4.4} />
        <rect x={-38} y={-108} width={76} height={62} rx={10} fill={c} stroke={INK} strokeWidth={4.4} />
        <line x1={-20} y1={-98} x2={-20} y2={-54} stroke="#cbd5e1" strokeWidth={3} strokeLinecap="round" />
        <rect x={-13} y={-68} width={26} height={34} rx={5} fill="#e2b84d" stroke={INK} strokeWidth={3.6} />
      </g>
    )
  }

  if (hat === "helmet") {
    return (
      <g>
        <path
          d="M -44 -44 C -44 -76, -24 -94, 0 -94 C 24 -94, 44 -76, 44 -44 Z"
          fill="#a8adb3"
          stroke={INK}
          strokeWidth={4.4}
          strokeLinejoin="round"
        />
        <rect x={-58} y={-52} width={116} height={16} rx={8} fill="#8d9297" stroke={INK} strokeWidth={4.2} />
        <rect x={-5} y={-110} width={10} height={22} rx={4} fill="#a8adb3" stroke={INK} strokeWidth={3.4} />
        <rect x={-8} y={-106} width={16} height={32} rx={6} fill={top} stroke={INK} strokeWidth={3.4} />
      </g>
    )
  }

  if (hat === "fez") {
    return (
      <g>
        <path
          d="M -32 -34 L -38 -80 Q 0 -88 38 -80 L 32 -34 Z"
          fill={top}
          stroke={INK}
          strokeWidth={4.4}
          strokeLinejoin="round"
        />
        <line x1={0} y1={-84} x2={4} y2={-100} stroke={INK} strokeWidth={4} strokeLinecap="round" />
        <circle cx={5} cy={-102} r={5} fill={top} stroke={INK} strokeWidth={3} />
      </g>
    )
  }

  return null
}

function renderBlockyBeard(character: CharacterDefinition) {
  if (!character.beard) {
    return null
  }

  return (
    <path
      d="M -46 34 Q -32 68 0 74 Q 32 68 46 34 Q 22 44 0 44 Q -22 44 -46 34 Z"
      fill={character.beardColor ?? "#e0e0e4"}
      stroke={INK}
      strokeWidth={4}
      strokeLinejoin="round"
    />
  )
}

/**
 * 2D vector "blocky game avatar" renderer (RobMotion cast) driven purely by
 * `playheadMs` so scrubbing, playback, and preview stay deterministic.
 */
export function CanvasBlockyCharacter({
  characterId,
  pose,
  expression,
  facing,
  effect,
  talking,
  speechBubble,
  playheadMs,
  opacity = 1,
  seed = 0,
}: CanvasBlockyCharacterProps) {
  const character = getCharacterDefinition(characterId)
  const timeSeconds = Math.max(0, playheadMs) / 1000
  const rig = evaluateCharacterPoseRig(pose, timeSeconds)
  const blink = evaluateCharacterBlink(timeSeconds, seed)
  const talkLevel = evaluateCharacterTalkLevel(timeSeconds, talking)
  const exprSpec =
    CHARACTER_EXPRESSION_SPECS[expression] ?? CHARACTER_EXPRESSION_SPECS.senang

  const flip = facing === "left" ? -1 : 1
  const lookX =
    exprSpec.look?.[0] ?? (facing === "right" || facing === "left" ? 0.55 : 0)
  const lookY = exprSpec.look?.[1] ?? 0

  const sitDrop = rig.sit * 46
  const hipY = -44 + sitDrop
  const shoulderY = -132 + sitDrop
  const headY = -210 + sitDrop
  const sleeve = character.sleeveColor ?? character.shirtColor
  const shoe = character.shoeColor ?? character.bottomColor

  const legAngle = (side: -1 | 1) => {
    if (rig.sit > 0.5) {
      return 72
    }
    if (rig.legs === "walk" && rig.walkAmp > 0) {
      const q = rig.walkPhase + (side < 0 ? 0 : Math.PI)
      return Math.sin(q) * 26 * Math.min(1.3, rig.walkAmp)
    }
    return 0
  }

  const renderArm = (side: -1 | 1, arm: [number, number, "m" | "p" | "t" | "f"]) => {
    const angle = arm[0]
    return (
      <g
        transform={`translate(${side * 56}, ${shoulderY}) rotate(${-side * angle})`}
      >
        <rect
          x={-14}
          y={0}
          width={28}
          height={84}
          rx={7}
          fill={sleeve}
          stroke={INK}
          strokeWidth={4.4}
        />
      </g>
    )
  }

  return (
    <div
      className="relative flex size-full items-center justify-center select-none"
      style={{ opacity }}
    >
      {speechBubble?.trim() ? (
        <div className="pointer-events-none absolute -top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 -translate-y-full rounded-xl border-2 border-slate-900 bg-white px-2.5 py-1 text-center text-[11px] leading-tight font-bold text-slate-900 shadow-sm">
          {speechBubble.trim()}
          <span className="absolute -bottom-1.5 left-1/2 size-2.5 -translate-x-1/2 rotate-45 border-r-2 border-b-2 border-slate-900 bg-white" />
        </div>
      ) : null}

      <svg
        viewBox="-180 -410 360 475"
        className="size-full overflow-visible"
        aria-hidden="true"
      >
        <g
          transform={`translate(0, ${rig.hopY}) scale(${flip * character.scaleFactor}, ${character.scaleFactor * rig.breathScaleY}) rotate(${rig.lean})`}
        >
          {/* Ground shadow */}
          <ellipse
            cx={0}
            cy={50}
            rx={rig.sit > 0.5 ? 62 : 52}
            ry={11}
            fill="rgba(15, 23, 42, 0.16)"
          />

          {/* Cape behind body */}
          {character.capeColor ? (
            <path
              d={`M -42 ${shoulderY + 4} L 42 ${shoulderY + 4} L 50 ${hipY + 54} L -50 ${hipY + 54} Z`}
              fill={character.capeColor}
              stroke={INK}
              strokeWidth={4.4}
              strokeLinejoin="round"
            />
          ) : null}

          {/* Legs & shoes */}
          {([-1, 1] as const).map((side) => (
            <g
              key={`leg-${side}`}
              transform={`translate(${side * 17}, ${hipY}) rotate(${legAngle(side)})`}
            >
              <rect
                x={-15}
                y={0}
                width={30}
                height={80}
                rx={5}
                fill={character.bottomColor}
                stroke={INK}
                strokeWidth={4.4}
              />
              <rect
                x={-17}
                y={76}
                width={34}
                height={16}
                rx={5}
                fill={shoe}
                stroke={INK}
                strokeWidth={4.2}
              />
            </g>
          ))}

          {/* Torso */}
          <rect
            x={-43}
            y={shoulderY - 14}
            width={86}
            height={108}
            rx={10}
            fill={character.shirtColor}
            stroke={INK}
            strokeWidth={4.6}
          />

          {/* Trim (front stripe) */}
          {character.trimColor ? (
            <rect
              x={-8}
              y={shoulderY - 12}
              width={16}
              height={104}
              fill={character.trimColor}
            />
          ) : null}

          {/* Robe / kaftan over lower body */}
          {character.robeColor ? (
            <g>
              <rect
                x={-47}
                y={hipY - 8}
                width={94}
                height={72}
                rx={10}
                fill={character.robeColor}
                stroke={INK}
                strokeWidth={4.4}
              />
              {character.trimColor ? (
                <rect
                  x={-8}
                  y={hipY - 6}
                  width={16}
                  height={68}
                  fill={character.trimColor}
                />
              ) : null}
            </g>
          ) : null}

          {/* Sash */}
          {character.sashColor ? (
            <rect
              x={-45}
              y={hipY - 22}
              width={90}
              height={18}
              rx={4}
              fill={character.sashColor}
              stroke={INK}
              strokeWidth={4}
            />
          ) : null}

          {/* Arms */}
          {renderArm(-1, rig.leftArm)}
          {renderArm(1, rig.rightArm)}

          {/* Neck */}
          <rect
            x={-16}
            y={shoulderY - 26}
            width={32}
            height={18}
            fill={character.skinColor}
            stroke={INK}
            strokeWidth={4}
          />

          {/* Head */}
          <g transform={`translate(0, ${headY}) rotate(${rig.tilt})`}>
            <rect
              x={-56}
              y={-58}
              width={112}
              height={116}
              rx={30}
              fill={character.skinColor}
              stroke={INK}
              strokeWidth={5}
            />
            {renderBlockyHair(character)}
            {renderBlockyEyes(exprSpec, blink, lookX, lookY)}
            {renderBlockyMouth(exprSpec, talkLevel, talking, lookX, lookY)}
            {renderBlockyBeard(character)}
            {renderBlockyHat(character)}
          </g>
        </g>

        {/* Overhead comic effect (not flipped when facing left) */}
        <g transform={`translate(0, ${rig.hopY + sitDrop - 58})`}>
          {renderOverheadEffect(effect, timeSeconds)}
        </g>
      </svg>
    </div>
  )
}
