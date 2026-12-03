"use client"

import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { Card } from "@/components/ui/card"
import { ProjectCard } from "@/components/dashboard/project-card"
import { SectionHeading } from "@/components/dashboard/section-heading"
import { projects } from "@/lib/mock-data"

export function RecentProjects() {
  return (
    <section aria-labelledby="recent-projects-heading" className="space-y-4">
      <SectionHeading
        id="recent-projects-heading"
        title="Recent projects"
        description="Pick up where you left off and keep your videos moving."
        action={
          <Link
            href="/dashboard/projects"
            className="inline-flex items-center gap-1 text-sm font-medium text-indigo-600 transition-colors hover:text-indigo-700"
          >
            View all
            <ArrowRight className="size-4" />
          </Link>
        }
      />

      <Card className="overflow-hidden">
        <div className="hidden grid-cols-[minmax(0,1fr)_88px_140px_116px_32px] gap-4 border-b border-border/70 bg-muted/30 px-6 py-2.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase md:grid">
          <span>Project</span>
          <span>Duration</span>
          <span>Last modified</span>
          <span>Status</span>
          <span className="sr-only">Actions</span>
        </div>
        <div className="divide-y divide-border/70">
          {projects.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      </Card>
    </section>
  )
}
