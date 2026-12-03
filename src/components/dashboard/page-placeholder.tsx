import type { LucideIcon } from "lucide-react"
import Link from "next/link"
import { ArrowLeft, Sparkles } from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"

interface PagePlaceholderProps {
  title: string
  description: string
  icon: LucideIcon
}

export function PagePlaceholder({
  title,
  description,
  icon: Icon,
}: PagePlaceholderProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <Badge variant="indigo">
            <Sparkles />
            In development
          </Badge>
          <h1 className="mt-3 text-2xl font-semibold tracking-tight text-foreground">
            {title}
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            {description}
          </p>
        </div>
        <Link
          href="/dashboard"
          className={cn(
            buttonVariants({ variant: "outline", size: "lg" }),
            "h-9 shrink-0 gap-1.5 px-3"
          )}
        >
          <ArrowLeft className="size-4" />
          Back to overview
        </Link>
      </div>

      <Card className="flex min-h-[360px] flex-col items-center justify-center gap-5 border-dashed bg-white p-8 text-center">
        <div className="flex size-14 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
          <Icon className="size-7" />
        </div>
        <div className="max-w-md space-y-1.5">
          <h2 className="text-base font-semibold text-foreground">
            This workspace is on the way
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            This experience is being designed with the same care as your
            dashboard. Check back soon for the full workflow.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Link
            href="/dashboard/create"
            className={cn(
              buttonVariants({ size: "lg" }),
              "h-9 gap-1.5 px-3"
            )}
          >
            <Sparkles className="size-4" />
            Create a video
          </Link>
          <Link
            href="/dashboard/templates"
            className={cn(
              buttonVariants({ variant: "outline", size: "lg" }),
              "h-9 px-3"
            )}
          >
            Explore templates
          </Link>
        </div>
      </Card>
    </div>
  )
}
