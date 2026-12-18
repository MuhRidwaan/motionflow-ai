import type { CharacterEffect } from "@/lib/database/types"

const INK = "#18181f"

export function renderOverheadEffect(
  effect: CharacterEffect,
  timeSeconds: number
) {
  if (effect === "none") {
    return null
  }

  const floatY = Math.sin(timeSeconds * 4.5) * 6
  const pulse = 1 + 0.08 * Math.sin(timeSeconds * 6.5)

  return (
    <g transform={`translate(0, ${-332 + floatY}) scale(${pulse})`}>
      {effect === "tanda_seru" ? (
        <g>
          <rect
            x={-11}
            y={-52}
            width={22}
            height={44}
            rx={10}
            fill="#ef4444"
            stroke={INK}
            strokeWidth={4}
          />
          <circle
            cx={0}
            cy={8}
            r={11}
            fill="#ef4444"
            stroke={INK}
            strokeWidth={4}
          />
        </g>
      ) : null}

      {effect === "tanya" ? (
        <g>
          <path
            d="M -18 -38 C -18 -56, 18 -56, 18 -36 C 18 -22, 0 -22, 0 -8"
            fill="none"
            stroke="#f59e0b"
            strokeWidth={14}
            strokeLinecap="round"
          />
          <path
            d="M -18 -38 C -18 -56, 18 -56, 18 -36 C 18 -22, 0 -22, 0 -8"
            fill="none"
            stroke={INK}
            strokeWidth={4.5}
            strokeLinecap="round"
          />
          <circle
            cx={0}
            cy={10}
            r={9}
            fill="#f59e0b"
            stroke={INK}
            strokeWidth={4}
          />
        </g>
      ) : null}

      {effect === "bohlam" ? (
        <g>
          <line x1={-38} y1={-32} x2={-50} y2={-40} stroke="#facc15" strokeWidth={5} strokeLinecap="round" />
          <line x1={38} y1={-32} x2={50} y2={-40} stroke="#facc15" strokeWidth={5} strokeLinecap="round" />
          <line x1={0} y1={-56} x2={0} y2={-68} stroke="#facc15" strokeWidth={5} strokeLinecap="round" />
          <circle
            cx={0}
            cy={-24}
            r={24}
            fill="#fde047"
            stroke={INK}
            strokeWidth={4.5}
          />
          <path
            d="M -8 -22 C -4 -30, 4 -30, 8 -22"
            fill="none"
            stroke="#b45309"
            strokeWidth={3.5}
            strokeLinecap="round"
          />
          <rect
            x={-11}
            y={-2}
            width={22}
            height={14}
            rx={4}
            fill="#94a3b8"
            stroke={INK}
            strokeWidth={3.5}
          />
        </g>
      ) : null}

      {effect === "hati" ? (
        <path
          d="M 0 10 C -26 -8, -32 -34, -14 -42 C -4 -46, 0 -34, 0 -30 C 0 -34, 4 -46, 14 -42 C 32 -34, 26 -8, 0 10 Z"
          fill="#fb7185"
          stroke={INK}
          strokeWidth={4.5}
        />
      ) : null}

      {effect === "kilau" ? (
        <g>
          <path
            d="M 0 -46 L 8 -22 L 32 -14 L 8 -6 L 0 18 L -8 -6 L -32 -14 L -8 -22 Z"
            fill="#facc15"
            stroke={INK}
            strokeWidth={4}
            strokeLinejoin="round"
          />
          <path
            d="M 38 -42 L 42 -32 L 52 -28 L 42 -24 L 38 -14 L 34 -24 L 24 -28 L 34 -32 Z"
            fill="#fde047"
            stroke={INK}
            strokeWidth={3}
            strokeLinejoin="round"
          />
        </g>
      ) : null}

      {effect === "bintang" ? (
        <g transform={`rotate(${Math.sin(timeSeconds * 4) * 16})`}>
          <polygon
            points="0,-46 10,-24 34,-24 15,-10 22,12 0,-2 -22,12 -15,-10 -34,-24 -10,-24"
            fill="#facc15"
            stroke={INK}
            strokeWidth={4}
            strokeLinejoin="round"
          />
        </g>
      ) : null}

      {effect === "keringat" ? (
        <path
          d="M 54 -10 C 66 8, 68 24, 54 28 C 40 24, 42 8, 54 -10 Z"
          fill="#7dd3fc"
          stroke={INK}
          strokeWidth={4}
        />
      ) : null}

      {effect === "not" ? (
        <g>
          <line x1={-6} y1={4} x2={-6} y2={-42} stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <line x1={22} y1={-4} x2={22} y2={-48} stroke={INK} strokeWidth={6} strokeLinecap="round" />
          <line x1={-6} y1={-42} x2={22} y2={-48} stroke={INK} strokeWidth={9} strokeLinecap="round" />
          <ellipse cx={-15} cy={6} rx={13} ry={9} fill="#6366f1" stroke={INK} strokeWidth={4} />
          <ellipse cx={13} cy={-2} rx={13} ry={9} fill="#6366f1" stroke={INK} strokeWidth={4} />
        </g>
      ) : null}

      {effect === "zzz" ? (
        <g fontFamily="Inter, system-ui, sans-serif" fontWeight="900">
          <text
            x={-20}
            y={4}
            fontSize={28}
            fill="#60a5fa"
            stroke={INK}
            strokeWidth={3}
          >
            Z
          </text>
          <text
            x={6}
            y={-18}
            fontSize={36}
            fill="#3b82f6"
            stroke={INK}
            strokeWidth={3}
          >
            Z
          </text>
        </g>
      ) : null}
    </g>
  )
}
