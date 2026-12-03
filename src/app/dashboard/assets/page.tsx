import type { Metadata } from "next"
import { Images } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Assets Library",
}

export default function AssetsPage() {
  return (
    <PagePlaceholder
      title="Assets Library"
      description="Keep generated scenes, images, audio, and brand assets organized for every project."
      icon={Images}
    />
  )
}
