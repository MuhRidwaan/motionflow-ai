"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { getProjects } from "@/lib/database/project-service"
import type { Project } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"

export type ProjectsStatus = "loading" | "ready" | "error"

interface ProjectsState {
  status: ProjectsStatus
  projects: Project[]
  error: string | null
}

const initialState: ProjectsState = {
  status: "loading",
  projects: [],
  error: null,
}

/**
 * Reads projects from IndexedDB on the client only. The initial render always
 * shows the loading state so no database access happens during SSR.
 */
export function useProjects() {
  const [state, setState] = useState<ProjectsState>(initialState)
  const requestId = useRef(0)

  const load = useCallback(async (showLoading = false) => {
    const currentRequest = ++requestId.current

    setState((previous) => {
      if (showLoading || previous.projects.length === 0) {
        return { status: "loading", projects: previous.projects, error: null }
      }

      return { ...previous, error: null }
    })

    try {
      const projects = await getProjects()

      if (currentRequest !== requestId.current) {
        return
      }

      setState({ status: "ready", projects, error: null })
    } catch (error) {
      if (currentRequest !== requestId.current) {
        return
      }

      setState((previous) => ({
        status: "error",
        projects: previous.projects,
        error: getErrorMessage(
          error,
          "Unable to load projects from local storage."
        ),
      }))
    }
  }, [])

  useEffect(() => {
    void load()

    return () => {
      requestId.current += 1
    }
  }, [load])

  const refresh = useCallback(() => load(), [load])

  return { ...state, refresh }
}
