import { deleteMediaFile } from "@/lib/media/opfs-storage"

import { db } from "./db"
import type { Asset, AssetType } from "./types"

export type CreateAssetInput = Pick<
  Asset,
  | "id"
  | "projectId"
  | "name"
  | "originalName"
  | "type"
  | "mimeType"
  | "extension"
  | "size"
  | "duration"
  | "width"
  | "height"
  | "storagePath"
>

export interface AssetUsageScene {
  id: string
  name: string
}

export interface AssetUsageReport {
  assetId: string
  scenes: AssetUsageScene[]
}

export class AssetInUseError extends Error {
  readonly usage: AssetUsageReport[]

  constructor(usage: AssetUsageReport[]) {
    super(
      "One or more selected media files are still used by a scene. Remove them from those scenes first."
    )
    this.name = "AssetInUseError"
    this.usage = usage
  }
}

function validateAssetInput(data: CreateAssetInput): void {
  if (!data.id || !data.projectId) {
    throw new Error("Asset ID and project ID are required.")
  }

  if (!data.name.trim() || !data.originalName.trim()) {
    throw new Error("Asset name is required.")
  }

  if (!Number.isFinite(data.size) || data.size <= 0) {
    throw new Error("Asset size must be greater than 0 bytes.")
  }

  if (!data.storagePath.trim()) {
    throw new Error("Asset storage path is required.")
  }
}

function sortByNewest(assets: Asset[]): Asset[] {
  return assets.sort(
    (first, second) =>
      second.createdAt.getTime() - first.createdAt.getTime() ||
      first.name.localeCompare(second.name)
  )
}

export async function getAssets(projectId: string): Promise<Asset[]> {
  const assets = await db.assets.where("projectId").equals(projectId).toArray()

  return sortByNewest(assets)
}

export async function getAssetsByType(
  projectId: string,
  type: AssetType
): Promise<Asset[]> {
  const assets = await db.assets
    .where("[projectId+type]")
    .equals([projectId, type])
    .toArray()

  return sortByNewest(assets)
}

export async function getAsset(id: string): Promise<Asset | undefined> {
  return db.assets.get(id)
}

export async function createAsset(data: CreateAssetInput): Promise<Asset> {
  validateAssetInput(data)

  return db.transaction("rw", db.projects, db.assets, async () => {
    const project = await db.projects.get(data.projectId)

    if (!project) {
      throw new Error(
        "Project not found. Media can only be uploaded to an existing project."
      )
    }

    const now = new Date()
    const asset: Asset = {
      ...data,
      name: data.name.trim(),
      originalName: data.originalName.trim(),
      createdAt: now,
      updatedAt: now,
    }

    await db.assets.add(asset)
    return asset
  })
}

async function collectAssetUsage(
  projectId: string,
  assetIds: string[]
): Promise<AssetUsageReport[]> {
  const requestedIds = new Set(assetIds)

  if (requestedIds.size === 0) {
    return []
  }

  const elements = await db.sceneElements
    .where("projectId")
    .equals(projectId)
    .toArray()
  const sceneIdsByAsset = new Map<string, Set<string>>()

  for (const element of elements) {
    if (
      element.type !== "image" &&
      element.type !== "video" &&
      element.type !== "audio"
    ) {
      continue
    }

    if (!requestedIds.has(element.assetId)) {
      continue
    }

    const sceneIds = sceneIdsByAsset.get(element.assetId) ?? new Set<string>()
    sceneIds.add(element.sceneId)
    sceneIdsByAsset.set(element.assetId, sceneIds)
  }

  if (sceneIdsByAsset.size === 0) {
    return []
  }

  const allSceneIds = new Set<string>()

  for (const sceneIds of sceneIdsByAsset.values()) {
    for (const sceneId of sceneIds) {
      allSceneIds.add(sceneId)
    }
  }

  const scenes = await db.scenes.bulkGet(Array.from(allSceneIds))
  const sceneNames = new Map<string, string>()

  for (const scene of scenes) {
    if (scene) {
      sceneNames.set(scene.id, scene.name)
    }
  }

  return Array.from(sceneIdsByAsset, ([assetId, sceneIds]) => ({
    assetId,
    scenes: Array.from(sceneIds)
      .map((sceneId) => ({
        id: sceneId,
        name: sceneNames.get(sceneId) ?? "Unknown scene",
      }))
      .sort((first, second) => first.name.localeCompare(second.name)),
  }))
}

/**
 * Returns the scenes that still reference each selected image asset. The
 * delete flow uses this before removing metadata so scene elements never end up
 * pointing at a missing asset.
 */
export async function getAssetUsage(
  projectId: string,
  assetIds: string[]
): Promise<AssetUsageReport[]> {
  return db.transaction("r", db.sceneElements, db.scenes, () =>
    collectAssetUsage(projectId, assetIds)
  )
}

/** Removes only the IndexedDB metadata row for upload rollback flows. */
export async function deleteAssetRecord(id: string): Promise<Asset | null> {
  return db.transaction("rw", db.assets, async () => {
    const asset = await db.assets.get(id)

    if (!asset) {
      return null
    }

    await db.assets.delete(id)
    return asset
  })
}

/**
 * Metadata is removed first so a failed file deletion can never leave an asset
 * pointing at a missing file. Assets still referenced by a scene are rejected.
 */
export async function deleteAsset(id: string): Promise<Asset | null> {
  const existing = await db.assets.get(id)

  if (!existing) {
    return null
  }

  const deleted = await db.transaction(
    "rw",
    db.assets,
    db.sceneElements,
    db.scenes,
    async () => {
      const usage = await collectAssetUsage(existing.projectId, [id])

      if (usage.length > 0) {
        throw new AssetInUseError(usage)
      }

      await db.assets.delete(id)
      return existing
    }
  )

  try {
    await deleteMediaFile(deleted.storagePath)
  } catch {
    // The metadata row is already gone; a leftover file can be cleaned later.
  }

  return deleted
}

/**
 * Deletes several assets that belong to the given project. The reference check
 * and metadata removal run in one transaction, then each stored file is removed
 * best effort. Assets from other projects are ignored so a bad ID cannot cross
 * project boundaries.
 */
export async function deleteAssets(
  projectId: string,
  ids: string[]
): Promise<Asset[]> {
  if (ids.length === 0) {
    return []
  }

  const uniqueIds = Array.from(new Set(ids))
  const deleted: Asset[] = []

  await db.transaction(
    "rw",
    db.assets,
    db.sceneElements,
    db.scenes,
    async () => {
      const usage = await collectAssetUsage(projectId, uniqueIds)

      if (usage.length > 0) {
        throw new AssetInUseError(usage)
      }

      for (const id of uniqueIds) {
        const asset = await db.assets.get(id)

        if (!asset || asset.projectId !== projectId) {
          continue
        }

        await db.assets.delete(id)
        deleted.push(asset)
      }
    }
  )

  await Promise.allSettled(
    deleted.map((asset) => deleteMediaFile(asset.storagePath))
  )

  return deleted
}

export async function deleteProjectAssets(projectId: string): Promise<number> {
  return db.assets.where("projectId").equals(projectId).delete()
}
