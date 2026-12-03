import type { Metadata } from "next"

import { SceneEditor } from "@/components/dashboard/scene-editor"

export const metadata: Metadata = {
  title: "Scene Editor",
}

// Project and scene IDs come from IndexedDB, so this route cannot be
// prerendered with generateStaticParams. Opt out of instant-navigation
// validation and let the route render at request time instead.
export const instant = false

export default async function ProjectSceneEditorPage({
  params,
}: PageProps<"/dashboard/projects/[projectId]/scenes/[sceneId]">) {
  const { projectId, sceneId } = await params

  return <SceneEditor projectId={projectId} sceneId={sceneId} />
}
