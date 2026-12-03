export type VideoRatio = "16:9" | "9:16" | "1:1";

export type ProjectStatus = "draft" | "completed";

export interface Project {
  id: string;
  name: string;
  description: string;
  videoRatio: VideoRatio;
  status: ProjectStatus;
  createdAt: Date;
  updatedAt: Date;
}

export interface Scene {
  id: string;
  projectId: string;
  name: string;
  description: string;
  order: number;
  duration: number;
  backgroundColor: string;
  createdAt: Date;
  updatedAt: Date;
}

export type AssetType = "video" | "image" | "audio";

export interface Asset {
  id: string;
  projectId: string;
  name: string;
  originalName: string;
  type: AssetType;
  mimeType: string;
  extension: string;
  size: number;
  duration: number | null;
  width: number | null;
  height: number | null;
  storagePath: string;
  createdAt: Date;
  updatedAt: Date;
}
