import Link from "next/link"
import { ArrowUpRight, ArrowRight } from "lucide-react"
import { cn } from "cn"

import type { Template } from "@/lib/mock-data"
import { templates } from "@/lib/mock-data"
import { SectionHeading } from "@/components/dashboard/section-heading"

function TemplateCard({ template }: { template: Template }) {
  const Icon = template.icon

  return (
    <Link
      href="/dashboard/templates"
      className="group overflow-hidden rounded-xl border border-border/80 bg-white shadow-[0_1px_2px_0_rgb(15_23_42/0.04)] transition-all duration-200 hover:-translate-y-0.5 hover:border-indigo-200 hover:shadow-md"
    >
      <div
        className={cn(
          "relative aspect-[16/9] overflow-hidden bg-gradient-to-br",
          template.gradient
        )}
      >
        <div className="absolute -top-8 -right-6 size-24 rounded-full bg-white/15" />
        <div className="absolute -bottom-10 -left-5 size-28 rounded-full bg-black/10" />
        <div className="absolute inset-0 flex items-center justify-center">
          <Icon className="size-9 text-white/85 transition-transform duration-300 group-hover:scale-110" />
        </div>
        <span className="absolute bottom-2.5 left-2.5 rounded-md bg-black/20 px-1.5 py-0.5 text-[10px] font-medium text-white backdrop-blur-sm">
          {template.duration}
        </span>
      </div>
      <div className="flex items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-foreground">
            {template.title}
          </p>
          <p className="mt-0.5 truncate text-xs text-muted-foreground">
            {template.category} · {template.uses}
          </p>
        </div>
        <ArrowUpRight className="size-4 shrink-0 text-muted-foreground transition-colors group-hover:text-indigo-600" />
      </div>
    </Link>
  )
}

export function TemplateGallery() {
  return (
    <section aria-labelledby="popular-templates-heading" className="space-y-4">
      <SectionHeading
        id="popular-templates-heading"
        title="Popular templates"
        description="Start from a proven format and make it your own."
        action={
          <Link
            href="/dashboard/templates"
            className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 transition-colors hover:text-indigo-700"
          >
            Browse all
            <ArrowRight className="size-4" />
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {templates.map((template) => (
          <TemplateCard key={template.id} template={template} />
        ))}
      </div>
    </section>
  )
}
