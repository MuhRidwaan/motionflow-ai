"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { getAssets } from "@/lib/database/asset-service"
import { getProject } from "@/lib/database/project-service"
import { getSceneElements } from "@/lib/database/scene-element-service"
import { getScene, getScenes } from "@/lib/database/scene-service"
import type {
  Asset,
  Project,
  Scene,
  SceneElement,
} from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

export type SceneEditorStatus = "loading" | "ready" | "not-found" | "error"

interface SceneEditorState {
  status: SceneEditorStatus
  project: Project | null
  scene: Scene | null
  scenes: Scene[]
  elements: SceneElement[]
  assets: Asset[]
  error: string | null
  loadKey: number
}

const initialState: SceneEditorState = {
  status: "loading",
  project: null,
  scene: null,
  scenes: [],
  elements: [],
  assets: [],
  error: null,
  loadKey: 0,
}

/**
 * Loads one scene, its canvas elements, and the project media metadata used by
 * the editor. A scene is only considered valid when it belongs to the project
 * in the URL, which keeps scenes from being opened under another project.
 */
export function useSceneEditor(projectId: string, sceneId: string) {
  const [state, setState] = useState<SceneEditorState>(initialState)
  const requestId = useRef(0)

  const load = useCallback(
    async (showLoading = false) => {
      const currentRequest = ++requestId.current

      setState((previous) => {
        if (showLoading) {
          return { ...initialState, loadKey: previous.loadKey }
        }

        return { ...previous, error: null }
      })

      try {
        const project = await getProject(projectId)

        if (currentRequest !== requestId.current) {
          return
        }

        if (!project) {
          setState((previous) => ({
            ...initialState,
            status: "not-found",
            loadKey: previous.loadKey,
          }))
          return
        }

        const scene = await getScene(sceneId)

        if (currentRequest !== requestId.current) {
          return
        }

        if (!scene || scene.projectId !== projectId) {
          setState((previous) => ({
            ...initialState,
            status: "not-found",
            loadKey: previous.loadKey,
          }))
          return
        }

        const [elements, assets, scenes] = await Promise.all([
          getSceneElements(sceneId),
          getAssets(projectId),
          getScenes(projectId),
        ])

        if (currentRequest !== requestId.current) {
          return
        }

        setState((previous) => ({
          status: "ready",
          project,
          scene,
          scenes,
          elements,
          assets,
          error: null,
          loadKey: previous.loadKey + 1,
        }))
      } catch (error) {
        if (currentRequest !== requestId.current) {
          return
        }

        setState((previous) => ({
          status: "error",
          project: previous.project,
          scene: previous.scene,
          scenes: previous.scenes,
          elements: previous.elements,
          assets: previous.assets,
          error: getErrorMessage(
            error,
            "Unable to load this scene from local storage."
          ),
          loadKey: previous.loadKey,
        }))
      }
    },
    [projectId, sceneId]
  )

  useEffect(() => {
    void load(true)

    return () => {
      requestId.current += 1
    }
  }, [load])

  const refresh = useCallback(() => load(), [load])

  return { ...state, refresh }
}
