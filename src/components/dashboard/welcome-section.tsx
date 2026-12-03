import Link from "next/link"
import { LayoutTemplate, Play, Sparkles } from "lucide-react"
import { cn } from "cn"

import { Badge } from "@/components/ui/badge"
import { buttonVariants } from "@/components/ui/button"

export function WelcomeSection() {
  return (
    <section className="relative overflow-hidden rounded-2xl border border-border/80 bg-white p-6 shadow-[0_1px_2px_0_rgb(15_23_42/0.04)] sm:p-8">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-32 -right-24 size-72 rounded-full bg-indigo-50 blur-3xl"
      />
      <div className="relative flex flex-col gap-8 xl:flex-row xl:items-center xl:justify-between">
        <div className="max-w-xl">
          <Badge variant="indigo">
            <Sparkles />
            AI Animation Studio
          </Badge>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">
            Welcome back, Creator!
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground sm:text-base">
            Turn your ideas into animated videos with AI.
          </p>
          <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
            <Link
              href="/dashboard/create"
              className={cn(
                buttonVariants({ size: "lg" }),
                "h-10 gap-2 px-4 shadow-sm shadow-indigo-600/20"
              )}
            >
              <Play className="size-4 fill-current" />
              Create New Video
            </Link>
            <Link
              href="/dashboard/templates"
              className={cn(
                buttonVariants({ variant: "outline", size: "lg" }),
                "h-10 gap-2 px-4"
              )}
            >
              <LayoutTemplate className="size-4" />
              Explore Templates
            </Link>
          </div>
          <p className="mt-4 flex items-center gap-1.5 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-indigo-500" />
            Prompt to a ready-to-edit animation in minutes.
          </p>
        </div>

        <div className="relative hidden w-[320px] shrink-0 xl:block">
          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-lg shadow-slate-950/5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <span className="size-2 rounded-full bg-rose-400" />
                <span className="size-2 rounded-full bg-amber-400" />
                <span className="size-2 rounded-full bg-emerald-400" />
              </div>
              <span className="text-[10px] font-medium text-muted-foreground">
                Scene 01 · 1080p
              </span>
            </div>
            <div className="relative mt-3 flex aspect-video items-center justify-center overflow-hidden rounded-lg bg-gradient-to-br from-indigo-600 via-indigo-500 to-sky-500">
              <div
                aria-hidden="true"
                className="absolute inset-0 bg-[radial-gradient(circle_at_center,white_1px,transparent_1px)] opacity-20 [background-size:16px_16px]"
              />
              <span className="relative flex size-12 items-center justify-center rounded-full bg-white text-indigo-600 shadow-lg shadow-indigo-950/20">
                <Play className="size-5 fill-current" />
              </span>
              <div className="absolute inset-x-3 bottom-3 h-1 overflow-hidden rounded-full bg-white/30">
                <div className="h-full w-1/2 rounded-full bg-white" />
              </div>
            </div>
            <div className="mt-3 flex items-center gap-2 text-[10px]">
              <span className="rounded-md bg-indigo-50 px-2 py-1 font-medium text-indigo-700">
                Prompt → Animation
              </span>
              <span className="text-muted-foreground">24 fps</span>
            </div>
          </div>
          <div className="absolute -bottom-3 -left-4 flex items-center gap-2 rounded-lg border border-border bg-white px-3 py-2 shadow-md shadow-slate-950/5">
            <span className="flex size-6 items-center justify-center rounded-md bg-emerald-50 text-emerald-600">
              <Sparkles className="size-3.5" />
            </span>
            <span className="text-[11px] font-medium text-foreground">
              Scene generated
            </span>
          </div>
        </div>
      </div>
    </section>
  )
}
