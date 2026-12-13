import { createAsset, deleteAssetRecord } from "@/lib/database/asset-service"
import type { Asset } from "@/lib/database/types"
import {
  buildStoragePath,
  deleteMediaFile,
  saveMediaFile,
} from "@/lib/media/opfs-storage"

import type { AiGenerationTone } from "./ai-generation"
import {
  generateVoiceoverClip,
  type VoiceoverEngine,
} from "./voiceover"

export interface CreateAiVoiceoverAssetInput {
  projectId: string
  text: string
  durationSeconds: number
  tone: AiGenerationTone
  name: string
}

export interface AiVoiceoverAssetResult {
  asset: Asset
  engine: VoiceoverEngine
  notice: string
}

/**
 * Synthesizes a voiceover and persists it as a normal media asset:
 * audio bytes go to OPFS, metadata goes to Dexie. The generated file is removed
 * again if the metadata row cannot be written.
 */
export async function createAiVoiceoverAsset(
  input: CreateAiVoiceoverAssetInput
): Promise<AiVoiceoverAssetResult> {
  const clip = await generateVoiceoverClip({
    text: input.text,
    durationSeconds: input.durationSeconds,
    tone: input.tone,
  })
  const assetId = crypto.randomUUID()
  const storagePath = buildStoragePath(
    input.projectId,
    assetId,
    clip.extension
  )
  let fileWritten = false

  try {
    await saveMediaFile({
      projectId: input.projectId,
      assetId,
      extension: clip.extension,
      file: clip.file,
    })
    fileWritten = true

    const asset = await createAsset({
      id: assetId,
      projectId: input.projectId,
      name: (input.name.trim() || "AI voiceover").slice(0, 100),
      originalName: clip.file.name,
      type: "audio",
      mimeType: clip.mimeType,
      extension: clip.extension,
      size: clip.file.size,
      duration: clip.durationSeconds,
      width: null,
      height: null,
      storagePath,
    })

    return {
      asset,
      engine: clip.engine,
      notice: clip.notice,
    }
  } catch (error) {
    if (fileWritten) {
      try {
        await deleteMediaFile(storagePath)
      } catch {
        // A leftover file is harmless if the metadata row was never created.
      }
    }

    throw error
  }
}

/** Best-effort rollback for voiceovers created during a failed apply. */
export async function deleteAiVoiceoverAsset(asset: Asset): Promise<void> {
  try {
    await deleteAssetRecord(asset.id)
  } catch {
    // Metadata is cleaned up best effort; the error path must not mask itself.
  }

  try {
    await deleteMediaFile(asset.storagePath)
  } catch {
    // The metadata row is gone; an orphaned file can be cleaned later.
  }
}
