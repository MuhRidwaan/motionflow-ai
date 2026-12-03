import type { Metadata } from "next"
import { Clapperboard } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Create Video",
}

export default function CreateVideoPage() {
  return (
    <PagePlaceholder
      title="Create Video"
      description="Describe an idea, choose a style, and let MotionFlow AI turn it into an animated video."
      icon={Clapperboard}
    />
  )
}
