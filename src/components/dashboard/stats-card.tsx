import { cn } from "cn"

import { Card } from "@/components/ui/card"
import type { StatAccent, StatItem } from "@/lib/mock-data"

const accentStyles: Record<
  StatAccent,
  { icon: string; value: string; sparkline: string; progress: string }
> = {
  indigo: {
    icon: "bg-indigo-50 text-indigo-600",
    value: "text-indigo-600",
    sparkline: "text-indigo-500",
    progress: "bg-indigo-500",
  },
  violet: {
    icon: "bg-violet-50 text-violet-600",
    value: "text-violet-600",
    sparkline: "text-violet-500",
    progress: "bg-violet-500",
  },
  amber: {
    icon: "bg-amber-50 text-amber-600",
    value: "text-amber-600",
    sparkline: "text-amber-500",
    progress: "bg-amber-500",
  },
  emerald: {
    icon: "bg-emerald-50 text-emerald-600",
    value: "text-emerald-600",
    sparkline: "text-emerald-500",
    progress: "bg-emerald-500",
  },
}

function Sparkline({
  points,
  className,
}: {
  points: number[]
  className?: string
}) {
  const width = 76
  const height = 28
  const max = Math.max(...points)
  const min = Math.min(...points)
  const range = max - min || 1

  const coordinates = points.map((point, index) => {
    const x = (index / (points.length - 1)) * width
    const y = height - 3 - ((point - min) / range) * (height - 6)

    return [x, y] as const
  })

  const line = coordinates
    .map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`)
    .join(" ")
  const area = `0,${height} ${line} ${width},${height}`

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
      className={cn("h-8 w-20 shrink-0 overflow-visible", className)}
    >
      <polygon points={area} fill="currentColor" opacity="0.08" />
      <polyline
        points={line}
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function StatsCard({ stat }: { stat: StatItem }) {
  const Icon = stat.icon
  const styles = accentStyles[stat.accent]

  return (
    <Card className="group relative overflow-hidden gap-0 p-5 transition-shadow duration-200 hover:shadow-md">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">
            {stat.label}
          </p>
          <p className="mt-2 text-2xl font-semibold tracking-tight text-foreground tabular-nums">
            {stat.value.toLocaleString("en-US")}
          </p>
        </div>
        <span
          className={cn(
            "flex size-9 shrink-0 items-center justify-center rounded-lg",
            styles.icon
          )}
        >
          <Icon className="size-4" />
        </span>
      </div>

      <div className="mt-4 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-xs">
            <span className={cn("font-semibold", styles.value)}>
              {stat.metaValue}
            </span>{" "}
            <span className="text-muted-foreground">{stat.metaLabel}</span>
          </p>
          {typeof stat.progress === "number" ? (
            <div className="mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-muted">
              <div
                className={cn("h-full rounded-full", styles.progress)}
                style={{ width: `${stat.progress}%` }}
              />
            </div>
          ) : null}
        </div>
        {stat.sparkline ? (
          <Sparkline points={stat.sparkline} className={styles.sparkline} />
        ) : null}
      </div>
    </Card>
  )
}
