"use client"

import { useCallback, useReducer, useState } from "react"

import {
  createEditorHistory,
  type EditorDocument,
  type EditorDocumentUpdater,
  type EditorHistoryStore,
} from "@/lib/editor-history"

export interface UseEditorHistoryResult {
  store: EditorHistoryStore
  document: EditorDocument
  canUndo: boolean
  canRedo: boolean
  isDirty: boolean
  commit: (updater: EditorDocumentUpdater) => void
  apply: (updater: EditorDocumentUpdater) => void
  beginTransaction: () => number
  endTransaction: (id?: number) => void
  undo: () => void
  redo: () => void
  markSaved: (next?: EditorDocument) => void
  reset: (initial: EditorDocument) => void
}

/**
 * React binding for one scene editor history session. The workspace is keyed by
 * scene, so a new scene always gets a fresh store and history cannot leak
 * across scenes or projects.
 */
export function useEditorHistory(
  initial: EditorDocument | (() => EditorDocument)
): UseEditorHistoryResult {
  const [store] = useState(() =>
    createEditorHistory(typeof initial === "function" ? initial() : initial)
  )
  const [, forceRender] = useReducer((version: number) => version + 1, 0)

  const commit = useCallback(
    (updater: EditorDocumentUpdater) => {
      if (store.commit(updater)) {
        forceRender()
      }
    },
    [store]
  )

  const apply = useCallback(
    (updater: EditorDocumentUpdater) => {
      if (store.apply(updater)) {
        forceRender()
      }
    },
    [store]
  )

  const beginTransaction = useCallback(() => {
    const id = store.beginTransaction()
    forceRender()
    return id
  }, [store])

  const endTransaction = useCallback(
    (id?: number) => {
      store.endTransaction(id)
      forceRender()
    },
    [store]
  )

  const undo = useCallback(() => {
    if (store.undo()) {
      forceRender()
    }
  }, [store])

  const redo = useCallback(() => {
    if (store.redo()) {
      forceRender()
    }
  }, [store])

  const markSaved = useCallback(
    (next?: EditorDocument) => {
      store.markSaved(next)
      forceRender()
    },
    [store]
  )

  const reset = useCallback(
    (next: EditorDocument) => {
      store.reset(next)
      forceRender()
    },
    [store]
  )

  return {
    store,
    document: store.getDocument(),
    canUndo: store.canUndo,
    canRedo: store.canRedo,
    isDirty: store.isDirty,
    commit,
    apply,
    beginTransaction,
    endTransaction,
    undo,
    redo,
    markSaved,
    reset,
  }
}
