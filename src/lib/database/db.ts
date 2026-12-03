import Dexie, { type EntityTable } from "dexie";
import type { Asset, Project, Scene } from "./types";

class MotionFlowDatabase extends Dexie {
  projects!: EntityTable<Project, "id">;
  scenes!: EntityTable<Scene, "id">;
  assets!: EntityTable<Asset, "id">;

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
  }
}

export const db = new MotionFlowDatabase();
