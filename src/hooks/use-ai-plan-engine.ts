"use client"

import { useEffect, useState } from "react"

import {
  getAiPlanEngineStatus,
  type AiPlanEngineStatus,
} from "@/lib/ai/ai-generation"

/**
 * Reads the plan engine capability once per session. Returns null while the
 * probe is still running so the UI can avoid claiming an engine too early.
 */
export function useAiPlanEngineStatus(): AiPlanEngineStatus | null {
  const [status, setStatus] = useState<AiPlanEngineStatus | null>(null)

  useEffect(() => {
    let active = true

    getAiPlanEngineStatus()
      .then((value) => {
        if (active) {
          setStatus(value)
        }
      })
      .catch(() => {
        if (active) {
          setStatus({ configured: false, provider: null, model: null })
        }
      })

    return () => {
      active = false
    }
  }, [])

  return status
}
