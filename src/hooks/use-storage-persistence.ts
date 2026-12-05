"use client"

import { useCallback, useEffect, useRef, useState } from "react"

import { getErrorMessage } from "@/lib/errors"
import {
  readStorageSnapshot,
  requestPersistentStorage,
  type StorageSnapshot,
} from "@/lib/media/storage-persistence"

export type StoragePersistenceStatus =
  | "checking"
  | "persistent"
  | "best-effort"
  | "unknown"
  | "unsupported"
  | "error"

export type StorageRequestOutcome = "granted" | "denied" | "unknown"

interface StoragePersistenceState {
  status: StoragePersistenceStatus
  persisted: boolean | null
  usage: number | null
  quota: number | null
  canRequest: boolean
  canEstimate: boolean
  requesting: boolean
  requestOutcome: StorageRequestOutcome | null
  error: string | null
}

const initialState: StoragePersistenceState = {
  status: "checking",
  persisted: null,
  usage: null,
  quota: null,
  canRequest: false,
  canEstimate: false,
  requesting: false,
  requestOutcome: null,
  error: null,
}

function statusFromSnapshot(
  snapshot: StorageSnapshot
): StoragePersistenceStatus {
  if (!snapshot.support.canCheckPersistence) {
    return snapshot.support.canRequestPersistence ? "unknown" : "unsupported"
  }

  if (snapshot.persisted === true) {
    return "persistent"
  }

  if (snapshot.persisted === false) {
    return "best-effort"
  }

  return "unknown"
}

export function useStoragePersistence(refreshKey = "") {
  const [state, setState] = useState<StoragePersistenceState>(initialState)
  const requestId = useRef(0)

  const load = useCallback(async (showLoading = false) => {
    const currentRequest = ++requestId.current

    if (showLoading) {
      setState((previous) => ({
        ...previous,
        status: "checking",
        error: null,
      }))
    }

    try {
      const snapshot = await readStorageSnapshot()

      if (currentRequest !== requestId.current) {
        return
      }

      setState((previous) => ({
        status: statusFromSnapshot(snapshot),
        persisted: snapshot.persisted,
        usage: snapshot.usage,
        quota: snapshot.quota,
        canRequest: snapshot.support.canRequestPersistence,
        canEstimate: snapshot.support.canEstimate,
        requesting: false,
        requestOutcome: previous.requestOutcome,
        error: null,
      }))
    } catch (error) {
      if (currentRequest !== requestId.current) {
        return
      }

      setState((previous) => ({
        ...previous,
        status: "error",
        requesting: false,
        error: getErrorMessage(
          error,
          "Unable to read the browser's local storage status."
        ),
      }))
    }
  }, [])

  useEffect(() => {
    void load(true)
  }, [load, refreshKey])

  const refresh = useCallback(() => load(false), [load])

  const requestPersistence = useCallback(async () => {
    setState((previous) => ({
      ...previous,
      requesting: true,
      requestOutcome: null,
      error: null,
    }))

    try {
      const result = await requestPersistentStorage()

      if (!result.supported) {
        setState((previous) => ({
          ...previous,
          status: "unsupported",
          requesting: false,
        }))
        return
      }

      await load(false)

      setState((previous) => ({
        ...previous,
        requestOutcome:
          result.persisted === true
            ? "granted"
            : result.persisted === false
              ? "denied"
              : "unknown",
      }))
    } catch (error) {
      setState((previous) => ({
        ...previous,
        requesting: false,
        error: getErrorMessage(
          error,
          "The browser could not request persistent storage."
        ),
      }))
    }
  }, [load])

  return { ...state, refresh, requestPersistence }
}
