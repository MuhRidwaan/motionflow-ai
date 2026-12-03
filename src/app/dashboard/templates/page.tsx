import type { Metadata } from "next"
import { LayoutTemplate } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Templates",
}

export default function TemplatesPage() {
  return (
    <PagePlaceholder
      title="Templates"
      description="Start faster with curated animation formats for education, storytelling, explainers, and shorts."
      icon={LayoutTemplate}
    />
  )
}
