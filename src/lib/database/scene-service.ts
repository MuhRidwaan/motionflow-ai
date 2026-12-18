import {
  DEFAULT_BACKGROUND_OVERLAY,
} from "../scene-backgrounds";
import {
  DEFAULT_SCENE_BACKGROUND,
  DEFAULT_SCENE_DURATION,
  MAX_SCENE_DURATION,
  getDefaultCanvasSize,
} from "../scene-meta";
import { db } from "./db";
import type { Scene } from "./types";

export type MoveSceneDirection = "up" | "down";

export type UpdateSceneInput = Partial<
  Pick<Scene, "name" | "description" | "duration" | "backgroundColor">
>;

export interface CreateSceneInput {
  projectId: string;
  name: string;
  description?: string;
  duration?: number;
  backgroundColor?: string;
}

const hexColorPattern = /^#[0-9a-f]{6}$/i;

function normalizeName(name: string): string {
  const trimmedName = name.trim();

  if (!trimmedName) {
    throw new Error("Scene name is required.");
  }

  return trimmedName;
}

function normalizeDuration(duration: number | undefined): number {
  const value = duration ?? DEFAULT_SCENE_DURATION;

  if (!Number.isFinite(value) || value <= 0) {
    throw new Error("Scene duration must be greater than 0 seconds.");
  }

  if (value > MAX_SCENE_DURATION) {
    throw new Error(
      `Scene duration must be ${MAX_SCENE_DURATION} seconds or less.`
    );
  }

  return value;
}

function normalizeBackgroundColor(color: string | undefined): string {
  const value = (color ?? DEFAULT_SCENE_BACKGROUND).trim().toLowerCase();

  if (!hexColorPattern.test(value)) {
    throw new Error("Background color must be a hex value like #ffffff.");
  }

  return value;
}

export async function getScenes(projectId: string): Promise<Scene[]> {
  return db.scenes.where("projectId").equals(projectId).sortBy("order");
}

export async function getScene(id: string): Promise<Scene | undefined> {
  return db.scenes.get(id);
}

export async function createScene(data: CreateSceneInput): Promise<string> {
  const name = normalizeName(data.name);
  const duration = normalizeDuration(data.duration);
  const backgroundColor = normalizeBackgroundColor(data.backgroundColor);
  const id = crypto.randomUUID();
  const now = new Date();

  await db.transaction("rw", db.projects, db.scenes, async () => {
    const project = await db.projects.get(data.projectId);

    if (!project) {
      throw new Error(
        "Project not found. Scenes can only be added to an existing project."
      );
    }

    const scenes = await db.scenes
      .where("projectId")
      .equals(data.projectId)
      .sortBy("order");
    const lastOrder = scenes.length > 0 ? scenes[scenes.length - 1].order : -1;
    const canvas = getDefaultCanvasSize(project.videoRatio);

    await db.scenes.add({
      id,
      projectId: data.projectId,
      name,
      description: data.description?.trim() ?? "",
      order: lastOrder + 1,
      duration,
      backgroundColor,
      backgroundMode: "solid",
      backgroundOverlay: DEFAULT_BACKGROUND_OVERLAY,
      cameraMotion: "none",
      canvasWidth: canvas.width,
      canvasHeight: canvas.height,
      createdAt: now,
      updatedAt: now,
    });
    await db.projects.update(data.projectId, { updatedAt: now });
  });

  return id;
}

export async function updateScene(
  id: string,
  data: UpdateSceneInput
): Promise<void> {
  const now = new Date();
  const changes: Partial<
    Pick<
      Scene,
      "name" | "description" | "duration" | "backgroundColor" | "updatedAt"
    >
  > = {
    updatedAt: now,
  };

  if (data.name !== undefined) {
    changes.name = normalizeName(data.name);
  }

  if (data.description !== undefined) {
    changes.description = data.description.trim();
  }

  if (data.duration !== undefined) {
    changes.duration = normalizeDuration(data.duration);
  }

  if (data.backgroundColor !== undefined) {
    changes.backgroundColor = normalizeBackgroundColor(data.backgroundColor);
  }

  await db.transaction("rw", db.projects, db.scenes, async () => {
    const scene = await db.scenes.get(id);

    if (!scene) {
      throw new Error("Scene not found.");
    }

    await db.scenes.update(id, changes);
    await db.projects.update(scene.projectId, { updatedAt: now });
  });
}

export async function deleteScene(id: string): Promise<void> {
  await db.transaction(
    "rw",
    db.projects,
    db.scenes,
    db.sceneElements,
    async () => {
      const scene = await db.scenes.get(id);

      if (!scene) {
        return;
      }

      const now = new Date();

      await db.sceneElements.where("sceneId").equals(id).delete();
      await db.scenes.delete(id);

      const remainingScenes = await db.scenes
        .where("projectId")
        .equals(scene.projectId)
        .sortBy("order");

      for (const [index, remainingScene] of remainingScenes.entries()) {
        if (remainingScene.order !== index) {
          await db.scenes.update(remainingScene.id, {
            order: index,
            updatedAt: now,
          });
        }
      }

      await db.projects.update(scene.projectId, { updatedAt: now });
    }
  );
}

/**
 * Swaps a scene with its neighbour and rewrites the order of every scene in
 * the project so the list always stays contiguous, starting at 0.
 */
export async function moveScene(
  id: string,
  direction: MoveSceneDirection
): Promise<boolean> {
  return db.transaction("rw", db.projects, db.scenes, async () => {
    const scene = await db.scenes.get(id);

    if (!scene) {
      return false;
    }

    const orderedScenes = await db.scenes
      .where("projectId")
      .equals(scene.projectId)
      .sortBy("order");
    const currentIndex = orderedScenes.findIndex((item) => item.id === id);
    const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

    if (
      currentIndex === -1 ||
      targetIndex < 0 ||
      targetIndex >= orderedScenes.length
    ) {
      return false;
    }

    const reorderedScenes = [...orderedScenes];
    const [movedScene] = reorderedScenes.splice(currentIndex, 1);
    reorderedScenes.splice(targetIndex, 0, movedScene);

    const now = new Date();
    let changed = false;

    for (const [index, item] of reorderedScenes.entries()) {
      if (item.order !== index) {
        changed = true;
        await db.scenes.update(item.id, {
          order: index,
          updatedAt: now,
        });
      }
    }

    if (changed) {
      await db.projects.update(scene.projectId, { updatedAt: now });
    }

    return true;
  });
}
