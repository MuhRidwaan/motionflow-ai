import type { Metadata } from "next"
import { Settings2 } from "lucide-react"

import { PagePlaceholder } from "@/components/dashboard/page-placeholder"

export const metadata: Metadata = {
  title: "Settings",
}

export default function SettingsPage() {
  return (
    <PagePlaceholder
      title="Settings"
      description="Manage your profile, workspace preferences, branding, and default render options."
      icon={Settings2}
    />
  )
}
