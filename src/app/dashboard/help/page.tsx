import type { Metadata } from "next"
import { CircleQuestionMark } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Help Center",
}

export default function HelpPage() {
  return (
    <PagePlaceholder
      title="Help Center"
      description="Find guides, answers, and support for getting the most out of MotionFlow AI."
      icon={CircleQuestionMark}
    />
  )
}
