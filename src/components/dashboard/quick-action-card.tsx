import Link from "next/link"
import { ArrowRight } from "lucide-react"
import { cn } from "cn"

import type { ActionAccent, QuickAction } from "@/lib/mock-data"

const accentStyles: Record<ActionAccent, string> = {
  indigo: "bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100",
  violet: "bg-violet-50 text-violet-600 group-hover:bg-violet-100",
  sky: "bg-sky-50 text-sky-600 group-hover:bg-sky-100",
  amber: "bg-amber-50 text-amber-600 group-hover:bg-amber-100",
}

export function QuickActionCard({ action }: { action: QuickAction }) {
  const Icon = action.icon

  return (
    <Link
      href={action.href}
      className="group flex flex-col rounded-xl border border-border/80 bg-white p-5 shadow-[0_1px_2px_0_rgb(15_23_42/0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
    >
      <span
        className={cn(
          "flex size-10 items-center justify-center rounded-lg transition-colors",
          accentStyles[action.accent]
        )}
      >
        <Icon className="size-5" />
      </span>
      <span className="mt-4 block text-sm font-semibold text-foreground">
        {action.title}
      </span>
      <span className="mt-1.5 block text-xs leading-relaxed text-muted-foreground">
        {action.description}
      </span>
      <span className="mt-4 inline-flex items-center gap-1 text-xs font-medium text-indigo-600 opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
        Get started
        <ArrowRight className="size-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
      </span>
    </Link>
  )
}
