import type { Metadata } from "next"

import { AiCreateView } from "@/components/dashboard/ai-create-view"

export const metadata: Metadata = {
  title: "Create with AI",
}

export default function CreateVideoPage() {
  return <AiCreateView />
}
