"use client"

import { useAssetPreviewUrl } from "@/hooks/use-asset-preview-url"
import type {
  Asset,
  SceneBackgroundMode,
  SceneBackgroundPresetId,
} from "@/lib/database/types"
import {
  clampBackgroundOverlay,
  getSceneBackgroundPreset,
} from "@/lib/scene-backgrounds"

function BackgroundImageLayer({
  asset,
  overlay,
}: {
  asset: Asset
  overlay: number
}) {
  const { status, url } = useAssetPreviewUrl(asset)
  const safeOverlay = clampBackgroundOverlay(overlay)

  return (
    <div className="absolute inset-0" data-scene-background-image="true">
      {status === "ready" && url ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={url}
          alt=""
          draggable={false}
          className="absolute inset-0 size-full object-cover"
        />
      ) : null}
      {safeOverlay > 0 ? (
        <div
          className="absolute inset-0"
          style={{
            backgroundColor: `rgba(2, 6, 23, ${safeOverlay})`,
          }}
        />
      ) : null}
    </div>
  )
}

export function SceneBackground({
  mode = "solid",
  backgroundColor,
  presetId,
  imageAsset,
  overlay,
}: {
  mode?: SceneBackgroundMode
  backgroundColor: string
  presetId?: SceneBackgroundPresetId
  imageAsset?: Asset | null
  overlay?: number
}) {
  const preset =
    mode === "preset" ? getSceneBackgroundPreset(presetId) : null
  const image =
    mode === "image" && imageAsset?.type === "image" ? imageAsset : null

  return (
    <div
      className="pointer-events-none absolute inset-0 overflow-hidden"
      aria-hidden="true"
      data-scene-background={mode}
    >
      <div
        className="absolute inset-0"
        style={{ backgroundColor }}
        data-scene-background-base="true"
      />
      {preset ? (
        <div
          className="absolute inset-0"
          style={preset.backgroundStyle}
          data-scene-background-preset={preset.id}
        />
      ) : null}
      {image ? (
        <BackgroundImageLayer asset={image} overlay={overlay ?? 0.35} />
      ) : null}
    </div>
  )
}
