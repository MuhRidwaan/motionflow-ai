"use client"

import { useEffect, useState } from "react"

import type { Asset } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import { readMediaFile } from "@/lib/media/opfs-storage"

export type AssetPreviewStatus = "loading" | "ready" | "error"

interface AssetPreviewState {
  status: AssetPreviewStatus
  url: string | null
  error: string | null
}

const initialState: AssetPreviewState = {
  status: "loading",
  url: null,
  error: null,
}

/**
 * Reads the stored file and exposes a temporary object URL. The URL is revoked
 * when the asset changes or the component unmounts.
 */
export function useAssetPreviewUrl(asset: Asset) {
  const [state, setState] = useState<AssetPreviewState>(initialState)

  useEffect(() => {
    let canceled = false
    let objectUrl: string | null = null

    async function loadPreview() {
      try {
        const file = await readMediaFile(asset.storagePath)

        if (canceled) {
          return
        }

        objectUrl = URL.createObjectURL(file)
        setState({ status: "ready", url: objectUrl, error: null })
      } catch (error) {
        if (canceled) {
          return
        }

        setState({
          status: "error",
          url: null,
          error: getErrorMessage(
            error,
            "The stored file could not be opened for preview."
          ),
        })
      }
    }

    void loadPreview()

    return () => {
      canceled = true

      if (objectUrl) {
        URL.revokeObjectURL(objectUrl)
      }
    }
  }, [asset.id, asset.storagePath])

  return state
}
