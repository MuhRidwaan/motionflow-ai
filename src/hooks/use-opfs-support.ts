"use client"

import { useEffect, useState } from "react"

import { isOpfsSupported } from "@/lib/media/opfs-storage"

export type OpfsSupportStatus = "checking" | "supported" | "unsupported"

/** OPFS access only exists in the browser, so support is checked after mount. */
export function useOpfsSupport(): OpfsSupportStatus {
  const [status, setStatus] = useState<OpfsSupportStatus>("checking")

  useEffect(() => {
    let active = true

    async function checkSupport() {
      const supported = isOpfsSupported()

      if (active) {
        setStatus(supported ? "supported" : "unsupported")
      }
    }

    void checkSupport()

    return () => {
      active = false
    }
  }, [])

  return status
}
