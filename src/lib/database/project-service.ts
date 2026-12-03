import { deleteProjectMediaDirectory } from "@/lib/media/opfs-storage"

import { db } from "./db"
import type { Project, VideoRatio } from "./types"

export async function getProjects(): Promise<Project[]> {
  return db.projects.orderBy("updatedAt").reverse().toArray()
}

export async function getProject(id: string): Promise<Project | undefined> {
  return db.projects.get(id)
}

export async function createProject(data: {
  name: string
  description?: string
  videoRatio?: VideoRatio
}): Promise<string> {
  const now = new Date()
  const id = crypto.randomUUID()

  await db.projects.add({
    id,
    name: data.name,
    description: data.description ?? "",
    videoRatio: data.videoRatio ?? "16:9",
    status: "draft",
    createdAt: now,
    updatedAt: now,
  })

  return id
}

export async function updateProject(
  id: string,
  data: Partial<Pick<Project, "name" | "description" | "videoRatio" | "status">>
): Promise<void> {
  await db.projects.update(id, {
    ...data,
    updatedAt: new Date(),
  })
}

/**
 * Removes the project, its scenes, and all asset metadata in one transaction.
 * Stored files are deleted afterwards so no metadata is left pointing at a
 * missing file. A failed OPFS cleanup never rolls back the user's deletion.
 */
export async function deleteProject(id: string): Promise<void> {
  await db.transaction(
    "rw",
    db.projects,
    db.scenes,
    db.assets,
    db.sceneElements,
    async () => {
      await db.sceneElements.where("projectId").equals(id).delete()
      await db.scenes.where("projectId").equals(id).delete()
      await db.assets.where("projectId").equals(id).delete()
      await db.projects.delete(id)
    }
  )

  try {
    await deleteProjectMediaDirectory(id)
  } catch {
    // The database rows are already gone; leftover files are harmless orphans.
  }
}
