import type { Metadata } from "next"
import { Gauge } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Usage & Credits",
}

export default function UsagePage() {
  return (
    <PagePlaceholder
      title="Usage & Credits"
      description="Track credit consumption, rendering minutes, and storage across your workspace."
      icon={Gauge}
    />
  )
}
