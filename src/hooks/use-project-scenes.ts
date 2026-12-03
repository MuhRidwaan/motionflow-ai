"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { getProject } from "@/lib/database/project-service"
import { getScenes } from "@/lib/database/scene-service"
import type { Project, Scene } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

export type ProjectScenesStatus =
  | "loading"
  | "ready"
  | "not-found"
  | "error"

interface ProjectScenesState {
  status: ProjectScenesStatus
  project: Project | null
  scenes: Scene[]
  error: string | null
}

const initialState: ProjectScenesState = {
  status: "loading",
  project: null,
  scenes: [],
  error: null,
}

/**
 * Loads one project and its scenes from IndexedDB on the client only. The
 * initial render always shows the loading state so SSR never touches Dexie.
 */
export function useProjectScenes(projectId: string) {
  const [state, setState] = useState<ProjectScenesState>(initialState)
  const requestId = useRef(0)

  const load = useCallback(
    async (showLoading = false) => {
      const currentRequest = ++requestId.current

      setState((previous) => {
        if (showLoading) {
          return {
            status: "loading",
            project: null,
            scenes: [],
            error: null,
          }
        }

        return { ...previous, error: null }
      })

      try {
        const project = await getProject(projectId)

        if (currentRequest !== requestId.current) {
          return
        }

        if (!project) {
          setState({
            status: "not-found",
            project: null,
            scenes: [],
            error: null,
          })
          return
        }

        const scenes = await getScenes(projectId)

        if (currentRequest !== requestId.current) {
          return
        }

        setState({ status: "ready", project, scenes, error: null })
      } catch (error) {
        if (currentRequest !== requestId.current) {
          return
        }

        setState((previous) => ({
          status: "error",
          project: previous.project,
          scenes: previous.scenes,
          error: getErrorMessage(
            error,
            "Unable to load scenes from local storage."
          ),
        }))
      }
    },
    [projectId]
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
