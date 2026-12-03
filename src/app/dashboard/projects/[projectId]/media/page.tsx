import { Suspense } from "react"
import type { Metadata } from "next"

import { MediaView } from "@/components/dashboard/media-view"

export const metadata: Metadata = {
  title: "Project Media",
}

// Project IDs come from IndexedDB, so this route cannot be prerendered with
// generateStaticParams. Opt out of instant-navigation validation and let the
// route render at request time instead.
export const instant = false

export default async function ProjectMediaPage({
  params,
}: PageProps<"/dashboard/projects/[projectId]/media">) {
  const { projectId } = await params

  return (
    <Suspense fallback={null}>
      <MediaView projectId={projectId} />
    </Suspense>
  )
}
