import type * as React from "react"
import { cn } from "cn"

interface SectionHeadingProps {
  id?: string
  title: string
  description?: string
  badge?: React.ReactNode
  action?: React.ReactNode
  className?: string
}

export function SectionHeading({
  id,
  title,
  description,
  badge,
  action,
  className,
}: SectionHeadingProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-3",
        className
      )}
    >
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <h2
            id={id}
            className="text-base font-semibold tracking-tight text-foreground sm:text-lg"
          >
            {title}
          </h2>
          {badge}
        </div>
        {description ? (
          <p className="text-sm text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  )
}
