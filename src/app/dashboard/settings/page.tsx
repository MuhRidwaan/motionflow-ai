import type { Metadata } from "next"

import { AiProviderSettings } from "@/components/dashboard/ai-provider-settings"
import { VoiceEngineSettings } from "@/components/dashboard/voice-engine-settings"

export const metadata: Metadata = {
  title: "Settings",
}

export default function SettingsPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">
          Settings
        </h1>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          Manage the AI engines used by the generator, switch between free
          providers, and keep a few keys ready for when a quota runs out.
        </p>
      </div>

      <VoiceEngineSettings />

      <AiProviderSettings />
    </div>
  )
}
