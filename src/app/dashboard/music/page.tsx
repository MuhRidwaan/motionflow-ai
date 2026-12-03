import type { Metadata } from "next"
import { Music2 } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Music Library",
}

export default function MusicPage() {
  return (
    <PagePlaceholder
      title="Music Library"
      description="Find background tracks and sound effects that fit the mood of every scene."
      icon={Music2}
    />
  )
}
