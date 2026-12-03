import type { Metadata } from "next"

import { ScenesView } from "@/components/dashboard/scenes-view"

export const metadata: Metadata = {
  title: "Project Scenes",
}

// Project IDs come from IndexedDB, so this route cannot be prerendered with
// generateStaticParams. Opt out of instant-navigation validation and let the
// route render at request time instead.
export const instant = false

export default async function ProjectScenesPage({
  params,
}: PageProps<"/dashboard/projects/[projectId]/scenes">) {
  const { projectId } = await params

  return <ScenesView projectId={projectId} />
}
