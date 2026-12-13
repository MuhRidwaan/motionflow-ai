"use client"

import { useEffect, useState } from "react"

import type { Asset } from "@/lib/database/types"
import {
  clampFilmstripFrameCount,
  getVideoFilmstrip,
} from "@/lib/media/video-filmstrip"

export type VideoFilmstripStatus = "idle" | "loading" | "ready" | "error"

interface VideoFilmstripState {
  status: VideoFilmstripStatus
  frames: string[]
  key: string | null
}

const initialState: VideoFilmstripState = {
  status: "idle",
  frames: [],
  key: null,
}

/**
 * Loads a small filmstrip for one video asset. Frames are cached per asset and
 * frame count by the filmstrip module, so re-renders from dragging, trimming,
 * scrubbing, or zooming do not trigger another extraction.
 */
export function useVideoFilmstrip(
  asset: Asset | null,
  frameCount: number
): VideoFilmstripState {
  const assetId = asset?.id ?? null
  const storagePath = asset?.storagePath ?? null
  const duration = asset?.duration ?? null
  const count = clampFilmstripFrameCount(frameCount)
  const key =
    assetId && storagePath
      ? `${assetId}:${storagePath}:${Math.round(duration ?? 0)}:${count}`
      : null
  const [state, setState] = useState<VideoFilmstripState>(initialState)

  useEffect(() => {
    if (!assetId || !storagePath || !key) {
      return
    }

    let canceled = false

    void getVideoFilmstrip(
      {
        id: assetId,
        storagePath,
        duration,
      },
      count
    )
      .then((frames) => {
        if (canceled) {
          return
        }

        setState({
          status: frames.length > 0 ? "ready" : "error",
          frames,
          key,
        })
      })
      .catch(() => {
        if (!canceled) {
          setState({ status: "error", frames: [], key })
        }
      })

    return () => {
      canceled = true
    }
  }, [assetId, count, duration, key, storagePath])

  if (!key) {
    return initialState
  }

  if (state.key === key) {
    return state
  }

  // Keep the previous strip visible while a new duration bucket extracts, but
  // never show frames that belong to a different video asset.
  const sameAsset = state.key?.startsWith(`${assetId}:`) ?? false

  return {
    status: sameAsset && state.frames.length > 0 ? "ready" : "loading",
    frames: sameAsset ? state.frames : [],
    key,
  }
}
