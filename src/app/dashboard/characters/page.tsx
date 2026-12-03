import type { Metadata } from "next"
import { Users } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Characters",
}

export default function CharactersPage() {
  return (
    <PagePlaceholder
      title="Characters"
      description="Design reusable characters with consistent looks, voices, and personalities across videos."
      icon={Users}
    />
  )
}
