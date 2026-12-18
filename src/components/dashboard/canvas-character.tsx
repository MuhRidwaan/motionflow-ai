"use client"

import {
  CHARACTER_EXPRESSION_SPECS,
  evaluateCharacterBlink,
  evaluateCharacterPoseRig,
  evaluateCharacterTalkLevel,
  getCharacterDefinition,
  type ArmHandKind,
  type CharacterDefinition,
  type ExpressionSpec,
} from "@/lib/characters"
import { CanvasBlockyCharacter } from "@/components/dashboard/canvas-blocky-character"
import { renderOverheadEffect } from "@/components/dashboard/character-effects"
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

interface Point {
  x: number
  y: number
}

function degToRad(deg: number): number {
  return (deg * Math.PI) / 180
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t
}

function renderEyes(
  spec: ExpressionSpec,
  character: CharacterDefinition,
  blink: number,
  lookX: number,
  lookY: number
) {
  const isHijab = Boolean(character.hijabColor)
  const fs = isHijab ? 0.92 : 1
  const fx0 = lookX * 12
  const fy0 = lookY * 7
  const eyeY = -4 * fs + fy0
  const eyeCenters = [-32 * fs + fx0, 32 * fs + fx0]
  const ew = 10.5
  const eh = 16 * (isHijab || character.eyelashes ? 1.12 : 1)

  return (
    <g>
      {eyeCenters.map((ex, idx) => {
        const isWinkRight = spec.eyes === "wink" && idx === 1
        const sgn = idx === 0 ? -1 : 1

        if (spec.eyes === "arc_up" || isWinkRight) {
          return (
            <path
              key={idx}
              d={`M ${ex - 14} ${eyeY + 6} Q ${ex} ${eyeY - 12} ${ex + 14} ${eyeY + 6}`}
              fill="none"
              stroke={INK}
              strokeWidth={5.2}
              strokeLinecap="round"
            />
          )
        }

        if (spec.eyes === "arc_dn") {
          return (
            <path
              key={idx}
              d={`M ${ex - 14} ${eyeY - 4} Q ${ex} ${eyeY + 11} ${ex + 14} ${eyeY - 4}`}
              fill="none"
              stroke={INK}
              strokeWidth={5.2}
              strokeLinecap="round"
            />
          )
        }

        const sc = spec.eyes === "wide" ? 1.26 : 1
        const rawH = spec.eyes === "half" ? eh * 0.52 : eh * sc
        const hh = Math.max(1.5, rawH * (1 - 0.9 * blink))

        if (spec.eyes === "dot") {
          return (
            <g key={idx}>
              <circle
                cx={ex}
                cy={eyeY}
                r={12}
                fill="#ffffff"
                stroke={INK}
                strokeWidth={4}
              />
              <circle cx={ex + lookX * 3} cy={eyeY} r={4.5} fill={INK} />
            </g>
          )
        }

        return (
          <g key={idx}>
            <ellipse cx={ex} cy={eyeY} rx={ew * sc} ry={hh} fill={INK} />
            {hh > 5 ? (
              <circle
                cx={ex - 3}
                cy={eyeY - hh * 0.35}
                r={4.2}
                fill="#ffffff"
              />
            ) : null}
            {spec.eyes === "spark" && hh > 5 ? (
              <circle cx={ex + 3.8} cy={eyeY + 5} r={3.2} fill="#ffffff" />
            ) : null}
            {spec.eyes === "half" ? (
              <line
                x1={ex - ew - 3}
                y1={eyeY - hh * 0.45}
                x2={ex + ew + 3}
                y2={eyeY - hh * 0.45}
                stroke={INK}
                strokeWidth={4.8}
                strokeLinecap="round"
              />
            ) : null}
            {character.eyelashes ? (
              <g>
                <line
                  x1={ex + sgn * 10}
                  y1={eyeY - 9}
                  x2={ex + sgn * 18}
                  y2={eyeY - 16}
                  stroke={INK}
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
                <line
                  x1={ex + sgn * 11}
                  y1={eyeY - 2}
                  x2={ex + sgn * 19}
                  y2={eyeY - 8}
                  stroke={INK}
                  strokeWidth={3.4}
                  strokeLinecap="round"
                />
              </g>
            ) : null}
          </g>
        )
      })}

      {character.glasses ? (
        <g>
          {eyeCenters.map((ex, idx) => (
            <circle
              key={`g-${idx}`}
              cx={ex}
              cy={eyeY}
              r={27}
              fill="rgba(255,255,255,0.22)"
              stroke={INK}
              strokeWidth={4.2}
            />
          ))}
          <line
            x1={eyeCenters[0] + 27}
            y1={eyeY - 3}
            x2={eyeCenters[1] - 27}
            y2={eyeY - 3}
            stroke={INK}
            strokeWidth={4}
          />
        </g>
      ) : null}

      {spec.brow ? (
        <g>
          {[
            { cx: eyeCenters[0], tv: spec.brow[1], sgn: -1 },
            { cx: eyeCenters[1], tv: spec.brow[2], sgn: 1 },
          ].map((b, idx) => {
            const by = eyeY - 30 * fs - spec.brow![0]
            return (
              <line
                key={`brow-${idx}`}
                x1={b.cx - b.sgn * 15}
                y1={by - b.tv * 9}
                x2={b.cx + b.sgn * 15}
                y2={by + b.tv * 9}
                stroke={INK}
                strokeWidth={4.6}
                strokeLinecap="round"
              />
            )
          })}
        </g>
      ) : null}

      {spec.blush > 0 ? (
        <g opacity={spec.blush * 0.65}>
          <ellipse cx={-52 * fs + fx0 * 0.5} cy={18 * fs} rx={14} ry={8} fill={BLUSH_PINK} />
          <ellipse cx={52 * fs + fx0 * 0.5} cy={18 * fs} rx={14} ry={8} fill={BLUSH_PINK} />
        </g>
      ) : null}

      {spec.tear ? (
        <path
          d={`M ${eyeCenters[1] + 6} ${eyeY + 14} C ${eyeCenters[1] + 12} ${eyeY + 28}, ${eyeCenters[1]} ${eyeY + 34}, ${eyeCenters[1] - 4} ${eyeY + 24} Z`}
          fill="#60a5fa"
          stroke={INK}
          strokeWidth={2.5}
        />
      ) : null}

      {spec.sweat ? (
        <path
          d="M 68 -36 C 78 -20, 76 -6, 66 -6 C 56 -6, 56 -20, 68 -36 Z"
          fill="#7dd3fc"
          stroke={INK}
          strokeWidth={3}
        />
      ) : null}

      {spec.vein ? (
        <path
          d="M 54 -56 L 46 -46 M 62 -48 L 52 -40 M 46 -56 L 54 -48"
          stroke="#ef4444"
          strokeWidth={4}
          strokeLinecap="round"
        />
      ) : null}
    </g>
  )
}

function renderMouth(
  spec: ExpressionSpec,
  character: CharacterDefinition,
  talkLevel: number,
  talking: boolean,
  lookX: number,
  lookY: number
) {
  const fs = character.hijabColor ? 0.92 : 1
  const mx = lookX * 8
  const my = 40 * fs + lookY * 3
  const kind = talking
    ? spec.mouth === "o"
      ? "o"
      : "open"
    : spec.mouth
  const openAmt = talking ? 0.14 + 0.86 * talkLevel : spec.openAmount

  if (kind === "open" || kind === "grin") {
    const w = kind === "grin" ? 29 : 22
    const d = kind === "grin" ? lerp(12, 34, openAmt) : lerp(5, 28, openAmt)
    return (
      <g>
        <path
          d={`M ${mx - w} ${my} Q ${mx} ${my - 4} ${mx + w} ${my} A ${w} ${d} 0 0 1 ${mx - w} ${my} Z`}
          fill={MOUTH_RED}
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
        {d > 12 ? (
          <ellipse
            cx={mx}
            cy={my + d * 0.62}
            rx={w * 0.48}
            ry={d * 0.3}
            fill={TONGUE_PINK}
          />
        ) : null}
      </g>
    )
  }

  if (kind === "o" || kind === "wave_o") {
    const rx = 11 + (talking ? talkLevel * 4 : 0)
    const ry = 13 + (talking ? talkLevel * 6 : 0)
    return (
      <ellipse
        cx={mx}
        cy={my + 6}
        rx={rx}
        ry={ry}
        fill={MOUTH_RED}
        stroke={INK}
        strokeWidth={4}
      />
    )
  }

  if (kind === "smile") {
    return (
      <path
        d={`M ${mx - 20} ${my - 2} Q ${mx} ${my + 18} ${mx + 20} ${my - 2}`}
        fill="none"
        stroke={INK}
        strokeWidth={4.8}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "frown") {
    return (
      <path
        d={`M ${mx - 18} ${my + 14} Q ${mx} ${my - 4} ${mx + 18} ${my + 14}`}
        fill="none"
        stroke={INK}
        strokeWidth={4.8}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "smirk") {
    return (
      <path
        d={`M ${mx - 18} ${my + 2} Q ${mx + 4} ${my + 10} ${mx + 22} ${my - 7}`}
        fill="none"
        stroke={INK}
        strokeWidth={4.8}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "gigit") {
    return (
      <g>
        <rect
          x={mx - 24}
          y={my}
          width={48}
          height={16}
          rx={5}
          fill="#ffffff"
          stroke={INK}
          strokeWidth={4}
        />
        <line x1={mx - 10} y1={my} x2={mx - 10} y2={my + 16} stroke={INK} strokeWidth={2.5} />
        <line x1={mx} y1={my} x2={mx} y2={my + 16} stroke={INK} strokeWidth={2.5} />
        <line x1={mx + 10} y1={my} x2={mx + 10} y2={my + 16} stroke={INK} strokeWidth={2.5} />
      </g>
    )
  }

  if (kind === "wave") {
    return (
      <path
        d={`M ${mx - 20} ${my + 4} Q ${mx - 10} ${my - 4} ${mx} ${my + 4} T ${mx + 20} ${my + 4}`}
        fill="none"
        stroke={INK}
        strokeWidth={4.5}
        strokeLinecap="round"
      />
    )
  }

  if (kind === "flat_miring") {
    return (
      <line
        x1={mx - 14}
        y1={my + 6}
        x2={mx + 16}
        y2={my}
        stroke={INK}
        strokeWidth={4.8}
        strokeLinecap="round"
      />
    )
  }

  return (
    <line
      x1={mx - 14}
      y1={my + 4}
      x2={mx + 14}
      y2={my + 4}
      stroke={INK}
      strokeWidth={4.8}
      strokeLinecap="round"
    />
  )
}

function renderFacialHair(character: CharacterDefinition) {
  if (!character.mustache && !character.beard) {
    return null
  }

  const mustacheColor =
    character.hairStyle === "botak" ? "#dcdce0" : character.hairColor

  return (
    <g>
      {character.beard ? (
        <path
          d="M -60 52 C -44 82, -24 98, 0 100 C 24 98, 44 82, 60 52 C 42 66, 22 74, 0 76 C -22 74, -42 66, -60 52 Z"
          fill="#e0e0e4"
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}
      {character.mustache ? (
        <path
          d="M -40 28 Q -18 20 0 24 Q 18 20 40 28 Q 20 36 0 30 Q -20 36 -40 28 Z"
          fill={mustacheColor}
          stroke={INK}
          strokeWidth={3.6}
          strokeLinejoin="round"
        />
      ) : null}
    </g>
  )
}

function renderHairAndHeadgear(character: CharacterDefinition) {
  if (character.hijabColor) {
    return null
  }

  const hc = character.hairColor

  return (
    <g>
      {character.hairStyle === "jambul" ? (
        <path
          d="M -94 -12 C -98 -84, -44 -112, 0 -106 C 30 -122, 66 -110, 86 -72 C 96 -52, 96 -26, 92 -12 C 66 -54, 34 -42, 8 -58 C -16 -38, -56 -56, -94 -12 Z"
          fill={hc}
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}

      {character.hairStyle === "rapi" || character.hairStyle === "uban" ? (
        <path
          d="M -96 -14 C -94 -82, -48 -106, 0 -106 C 48 -106, 94 -82, 96 -14 C 72 -52, 38 -62, 10 -48 C -18 -60, -48 -46, -96 -14 Z"
          fill={hc}
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}

      {character.hairStyle === "bob" ? (
        <path
          d="M -100 2 C -102 -84, -52 -112, 0 -110 C 52 -112, 102 -84, 100 2 C 94 -14, 88 -30, 80 -44 C 58 -58, 32 -62, 12 -48 C -12 -64, -44 -56, -78 -40 C -88 -24, -96 -10, -100 2 Z"
          fill={hc}
          stroke={INK}
          strokeWidth={4}
          strokeLinejoin="round"
        />
      ) : null}

      {character.hairStyle === "kuncir" ? (
        <g>
          <path
            d="M -96 -14 C -94 -82, -48 -106, 0 -106 C 48 -106, 94 -82, 96 -14 C 70 -48, 42 -62, 12 -48 C -14 -64, -46 -48, -96 -14 Z"
            fill={hc}
            stroke={INK}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <circle cx={0} cy={-118} r={22} fill={hc} stroke={INK} strokeWidth={4} />
        </g>
      ) : null}

      {character.hairStyle === "keriting" ? (
        <g>
          {[-72, -48, -22, 6, 34, 60, 78].map((px, i) => (
            <circle
              key={px}
              cx={px}
              cy={-82 + Math.abs(px) * 0.25 + (i % 2 === 0 ? -5 : 2)}
              r={24}
              fill={hc}
              stroke={INK}
              strokeWidth={3.8}
            />
          ))}
        </g>
      ) : null}

      {character.peci ? (
        <g>
          <path
            d="M -68 -70 L -60 -116 Q 0 -128 60 -116 L 68 -70 Q 0 -58 -68 -70 Z"
            fill="#1a1a20"
            stroke={INK}
            strokeWidth={4.5}
            strokeLinejoin="round"
          />
          <path
            d="M -46 -108 Q 0 -116 46 -108"
            fill="none"
            stroke="#464854"
            strokeWidth={3}
            strokeLinecap="round"
          />
        </g>
      ) : null}
    </g>
  )
}

function renderArm(
  side: -1 | 1,
  arm: [number, number, ArmHandKind],
  shirtColor: string,
  skinColor: string,
  sitDrop: number
) {
  const [a, e, handKind] = arm
  const ar = degToRad(a)
  const br = degToRad(a + e)
  const sh: Point = { x: side * 38, y: -158 + sitDrop }
  const el: Point = {
    x: sh.x + side * Math.sin(ar) * 62,
    y: sh.y + Math.cos(ar) * 62,
  }
  const hd: Point = {
    x: el.x + side * Math.sin(br) * 58,
    y: el.y + Math.cos(br) * 58,
  }
  const ang = Math.atan2(hd.y - el.y, hd.x - el.x)
  const sleeveEnd: Point = {
    x: sh.x + (el.x - sh.x) * 0.48,
    y: sh.y + (el.y - sh.y) * 0.48,
  }
  const handR = handKind === "f" ? 14.5 : 16

  return (
    <g>
      <path
        d={`M ${sh.x} ${sh.y} L ${el.x} ${el.y} L ${hd.x} ${hd.y}`}
        fill="none"
        stroke={INK}
        strokeWidth={7}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1={sh.x}
        y1={sh.y}
        x2={sleeveEnd.x}
        y2={sleeveEnd.y}
        stroke={shirtColor}
        strokeWidth={22}
        strokeLinecap="round"
      />
      <line
        x1={sh.x}
        y1={sh.y}
        x2={sleeveEnd.x}
        y2={sleeveEnd.y}
        stroke={INK}
        strokeWidth={28}
        strokeLinecap="round"
        opacity={0.14}
      />
      {handKind === "p" ? (
        <line
          x1={hd.x}
          y1={hd.y}
          x2={hd.x + Math.cos(ang) * 26}
          y2={hd.y + Math.sin(ang) * 26}
          stroke={skinColor}
          strokeWidth={11}
          strokeLinecap="round"
        />
      ) : null}
      {handKind === "p" ? (
        <line
          x1={hd.x}
          y1={hd.y}
          x2={hd.x + Math.cos(ang) * 26}
          y2={hd.y + Math.sin(ang) * 26}
          stroke={INK}
          strokeWidth={4}
          strokeLinecap="round"
        />
      ) : null}
      {handKind === "t" ? (
        <line
          x1={hd.x}
          y1={hd.y - 4}
          x2={hd.x + side * 2}
          y2={hd.y - 24}
          stroke={INK}
          strokeWidth={10}
          strokeLinecap="round"
        />
      ) : null}
      {handKind === "t" ? (
        <line
          x1={hd.x}
          y1={hd.y - 4}
          x2={hd.x + side * 2}
          y2={hd.y - 24}
          stroke={skinColor}
          strokeWidth={5.5}
          strokeLinecap="round"
        />
      ) : null}
      <circle
        cx={hd.x}
        cy={hd.y}
        r={handR}
        fill={skinColor}
        stroke={INK}
        strokeWidth={4.5}
      />
    </g>
  )
}

export interface CanvasCharacterProps {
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

/**
 * Deterministic vector cartoon/stickman character renderer driven purely by
 * `playheadMs` so scrubbing, timeline playback, and full-project preview
 * always render identical frames.
 */
export function CanvasCharacter({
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
}: CanvasCharacterProps) {
  const character = getCharacterDefinition(characterId)
  if (character.style === "blocky") {
    return (
      <CanvasBlockyCharacter
        characterId={characterId}
        pose={pose}
        expression={expression}
        facing={facing}
        effect={effect}
        talking={talking}
        speechBubble={speechBubble}
        playheadMs={playheadMs}
        opacity={opacity}
        seed={seed}
      />
    )
  }

  const timeSeconds = Math.max(0, playheadMs) / 1000
  const rig = evaluateCharacterPoseRig(pose, timeSeconds)
  const blink = evaluateCharacterBlink(timeSeconds, seed)
  const talkLevel = evaluateCharacterTalkLevel(timeSeconds, talking)
  const exprSpec = CHARACTER_EXPRESSION_SPECS[expression] ?? CHARACTER_EXPRESSION_SPECS.senang

  const flip = facing === "left" ? -1 : 1
  const lookX =
    exprSpec.look?.[0] ?? (facing === "right" ? 0.55 : facing === "left" ? 0.55 : 0)
  const lookY = exprSpec.look?.[1] ?? 0

  const sitDrop = rig.sit * 44
  const hipY = -72 + sitDrop
  const shoulderY = -162 + sitDrop
  const headY = -258 + sitDrop

  const legs = [-1, 1].map((sgn) => {
    let hx = sgn * 18
    let fx = sgn * 24
    let fy = 40

    if (rig.legs === "walk" && rig.walkAmp > 0) {
      const q = rig.walkPhase + (sgn < 0 ? 0 : Math.PI)
      hx = sgn * 12
      fx = hx + Math.sin(q) * 44 * Math.min(1.3, rig.walkAmp)
      fy = 40 - Math.max(0, -Math.cos(q)) * 16
    }

    if (rig.sit > 0.5) {
      fx = hx + 70
      fy = 36
    }

    return { hx, fx, fy, hipY }
  })

  return (
    <div
      className="relative flex size-full items-center justify-center select-none"
      style={{ opacity }}
    >
      {speechBubble?.trim() ? (
        <div
          className="pointer-events-none absolute -top-2 left-1/2 z-10 max-w-[92%] -translate-x-1/2 -translate-y-full rounded-xl border-2 border-slate-900 bg-white px-2.5 py-1 text-center text-[11px] leading-tight font-bold text-slate-900 shadow-sm"
        >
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
            cy={46}
            rx={rig.sit > 0.5 ? 58 : 48}
            ry={11}
            fill="rgba(15, 23, 42, 0.16)"
          />

          {/* Legs & shoes */}
          {legs.map((leg, idx) => (
            <g key={`leg-${idx}`}>
              <line
                x1={leg.hx}
                y1={leg.hipY}
                x2={leg.fx}
                y2={leg.fy - 6}
                stroke={INK}
                strokeWidth={7.5}
                strokeLinecap="round"
              />
              <ellipse
                cx={leg.fx + 8}
                cy={leg.fy - 3}
                rx={16}
                ry={8.5}
                fill={INK}
              />
            </g>
          ))}

          {/* Back hair (kuncir/keriting) or Hijab outer silhouette */}
          {character.hijabColor ? (
            <path
              d={`M -104 ${headY - 10} C -112 ${headY - 122}, 112 ${headY - 122}, 104 ${headY - 10} C 110 ${headY + 56}, 76 ${headY + 114}, 0 ${headY + 124} C -76 ${headY + 114}, -110 ${headY + 56}, -104 ${headY - 10} Z`}
              fill={character.hijabColor}
              stroke={INK}
              strokeWidth={5.2}
              strokeLinejoin="round"
            />
          ) : null}

          {!character.hijabColor && character.hairStyle === "kuncir" ? (
            <g transform={`translate(0, ${headY})`}>
              <circle cx={-86} cy={-54} r={26} fill={character.hairColor} stroke={INK} strokeWidth={4.5} />
              <circle cx={86} cy={-54} r={26} fill={character.hairColor} stroke={INK} strokeWidth={4.5} />
            </g>
          ) : null}

          {/* Torso */}
          <path
            d={`M -34 ${shoulderY} L 34 ${shoulderY} L 40 ${hipY} L -40 ${hipY} Z`}
            fill={character.shirtColor}
            stroke={INK}
            strokeWidth={5}
            strokeLinejoin="round"
          />

          {/* Shirt collar / tie / koko placket */}
          {character.style === "rid-cartoon" ? (
            <g>
              <line
                x1={0}
                y1={shoulderY + 4}
                x2={0}
                y2={hipY - 14}
                stroke="#cbd5e1"
                strokeWidth={3.5}
                strokeLinecap="round"
              />
              {[-18, 0, 18].map((dy, i) => (
                <circle
                  key={i}
                  cx={0}
                  cy={shoulderY + 38 + dy}
                  r={3.2}
                  fill="#94a3b8"
                />
              ))}
            </g>
          ) : character.tieColor ? (
            <polygon
              points={`-7,${shoulderY + 4} 7,${shoulderY + 4} 10,${shoulderY + 58} 0,${shoulderY + 72} -10,${shoulderY + 58}`}
              fill={character.tieColor}
              stroke={INK}
              strokeWidth={3.4}
              strokeLinejoin="round"
            />
          ) : null}

          {/* Bottom (pants / skirt) */}
          {character.bottomType === "skirt" ? (
            <path
              d={`M -40 ${hipY - 2} L 40 ${hipY - 2} L 54 ${hipY + 42} L -54 ${hipY + 42} Z`}
              fill={character.bottomColor}
              stroke={INK}
              strokeWidth={4.8}
              strokeLinejoin="round"
            />
          ) : (
            <path
              d={`M -40 ${hipY - 2} L 40 ${hipY - 2} L 40 ${hipY + 26} L 6 ${hipY + 26} L 0 ${hipY + 12} L -6 ${hipY + 26} L -40 ${hipY + 26} Z`}
              fill={character.bottomColor}
              stroke={INK}
              strokeWidth={4.8}
              strokeLinejoin="round"
            />
          )}

          {/* Hijab front drape */}
          {character.hijabColor ? (
            <g>
              <path
                d={`M -94 ${headY + 22} C -96 ${headY + 86}, -50 ${headY + 122}, 0 ${headY + 126} C 50 ${headY + 122}, 96 ${headY + 86}, 94 ${headY + 22} Z`}
                fill={character.hijabColor}
                stroke={INK}
                strokeWidth={4.8}
              />
              <path
                d={`M -66 ${headY + 78} Q -24 ${headY + 94} 0 ${headY + 102} Q 24 ${headY + 94} 66 ${headY + 78}`}
                fill="none"
                stroke={character.hijabShadeColor ?? INK}
                strokeWidth={4}
                strokeLinecap="round"
              />
            </g>
          ) : null}

          {/* Arms */}
          {renderArm(
            -1,
            rig.leftArm,
            character.shirtColor,
            character.skinColor,
            sitDrop
          )}
          {renderArm(
            1,
            rig.rightArm,
            character.shirtColor,
            character.skinColor,
            sitDrop
          )}

          {/* Head */}
          <g transform={`translate(0, ${headY}) rotate(${rig.tilt})`}>
            <ellipse
              cx={0}
              cy={character.hijabColor ? 8 : 0}
              rx={character.hijabColor ? 80 : 94}
              ry={character.hijabColor ? 84 : 94}
              fill={character.skinColor}
              stroke={INK}
              strokeWidth={5.2}
            />
            {renderHairAndHeadgear(character)}
            {renderEyes(exprSpec, character, blink, lookX, lookY)}
            {renderMouth(exprSpec, character, talkLevel, talking, lookX, lookY)}
            {renderFacialHair(character)}
          </g>
        </g>

        {/* Overhead comic effect (not flipped when facing left) */}
        <g transform={`translate(0, ${rig.hopY + sitDrop})`}>
          {renderOverheadEffect(effect, timeSeconds)}
        </g>
      </svg>
    </div>
  )
}
