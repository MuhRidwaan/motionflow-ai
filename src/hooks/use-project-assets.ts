"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { getAssets } from "@/lib/database/asset-service"
import { getProject } from "@/lib/database/project-service"
import type { Asset, Project } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

export type ProjectAssetsStatus = "loading" | "ready" | "not-found" | "error"

interface ProjectAssetsState {
  status: ProjectAssetsStatus
  project: Project | null
  assets: Asset[]
  error: string | null
}

const initialState: ProjectAssetsState = {
  status: "loading",
  project: null,
  assets: [],
  error: null,
}

/**
 * Loads a project and its asset metadata from IndexedDB. The first render is
 * always a loading state so server rendering never touches Dexie.
 */
export function useProjectAssets(projectId: string) {
  const [state, setState] = useState<ProjectAssetsState>(initialState)
  const requestId = useRef(0)

  const load = useCallback(
    async (showLoading = false) => {
      const currentRequest = ++requestId.current

      setState((previous) => {
        if (showLoading) {
          return {
            status: "loading",
            project: null,
            assets: [],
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
            assets: [],
            error: null,
          })
          return
        }

        const assets = await getAssets(projectId)

        if (currentRequest !== requestId.current) {
          return
        }

        setState({ status: "ready", project, assets, error: null })
      } catch (error) {
        if (currentRequest !== requestId.current) {
          return
        }

        setState((previous) => ({
          status: "error",
          project: previous.project,
          assets: previous.assets,
          error: getErrorMessage(
            error,
            "Unable to load media from local storage."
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
