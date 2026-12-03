import type { Metadata } from "next"

import { Badge } from "@/components/ui/badge"
import { QuickActionCard } from "@/components/dashboard/quick-action-card"
import { RecentProjects } from "@/components/dashboard/recent-projects"
import { SectionHeading } from "@/components/dashboard/section-heading"
import { StatsCard } from "@/components/dashboard/stats-card"
import { TemplateGallery } from "@/components/dashboard/template-gallery"
import { WelcomeSection } from "@/components/dashboard/welcome-section"
import { quickActions, stats } from "@/lib/mock-data"

export const metadata: Metadata = {
  title: "Overview",
}

export default function DashboardPage() {
  return (
    <div className="space-y-8 lg:space-y-10">
      <WelcomeSection />

      <section aria-labelledby="studio-overview-heading" className="space-y-4">
        <SectionHeading
          id="studio-overview-heading"
          title="Studio overview"
          description="A quick snapshot of your projects, renders, and credits."
          badge={<Badge variant="outline">Mock data</Badge>}
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {stats.map((stat) => (
            <StatsCard key={stat.id} stat={stat} />
          ))}
        </div>
      </section>

      <section aria-labelledby="quick-actions-heading" className="space-y-4">
        <SectionHeading
          id="quick-actions-heading"
          title="Quick actions"
          description="Jump straight into the workflow you need."
        />
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {quickActions.map((action) => (
            <QuickActionCard key={action.id} action={action} />
          ))}
        </div>
      </section>

      <RecentProjects />

      <TemplateGallery />
    </div>
  )
}
