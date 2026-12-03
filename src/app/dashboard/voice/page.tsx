import type { Metadata } from "next"
import { Mic2 } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Voice Studio",
}

export default function VoicePage() {
  return (
    <PagePlaceholder
      title="Voice Studio"
      description="Generate natural narration, tune delivery, and match a voice to every character."
      icon={Mic2}
    />
  )
}
