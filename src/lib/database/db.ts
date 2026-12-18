import Dexie, { type EntityTable } from "dexie";
import type { Asset, Project, Scene, SceneElement } from "./types";

class MotionFlowDatabase extends Dexie {
  projects!: EntityTable<Project, "id">;
  scenes!: EntityTable<Scene, "id">;
  assets!: EntityTable<Asset, "id">;
  sceneElements!: EntityTable<SceneElement, "id">;

  constructor() {
    super("MotionFlowDB");

    this.version(1).stores({
      projects: "id, name, status, createdAt, updatedAt",
    });

    this.version(2).stores({
      projects: "id, name, status, createdAt, updatedAt",
      scenes:
        "id, projectId, order, [projectId+order], createdAt, updatedAt",
    });

    this.version(3).stores({
      projects: "id, name, status, createdAt, updatedAt",
      scenes:
        "id, projectId, order, [projectId+order], createdAt, updatedAt",
      assets:
        "id, projectId, type, [projectId+type], createdAt, updatedAt",
    });

    this.version(4).stores({
      projects: "id, name, status, createdAt, updatedAt",
      scenes:
        "id, projectId, order, [projectId+order], createdAt, updatedAt",
      assets:
        "id, projectId, type, [projectId+type], createdAt, updatedAt",
      sceneElements: "id, sceneId, projectId, createdAt, updatedAt",
    });

    // Adds optional background preset/image and camera motion fields. Existing
    // scenes keep their solid backgroundColor and get safe defaults.
    this.version(5)
      .stores({
        projects: "id, name, status, createdAt, updatedAt",
        scenes:
          "id, projectId, order, [projectId+order], createdAt, updatedAt",
        assets:
          "id, projectId, type, [projectId+type], createdAt, updatedAt",
        sceneElements: "id, sceneId, projectId, createdAt, updatedAt",
      })
      .upgrade(async (transaction) => {
        await transaction
          .table<Scene, string>("scenes")
          .toCollection()
          .modify((scene) => {
            if (!scene.backgroundMode) {
              scene.backgroundMode = "solid";
            }

            if (typeof scene.backgroundOverlay !== "number") {
              scene.backgroundOverlay = 0.35;
            }

            if (!scene.cameraMotion) {
              scene.cameraMotion = "none";
            }
          });
      });
  }
}

export const db = new MotionFlowDatabase();
