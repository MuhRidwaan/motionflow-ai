import type {
  SceneBackgroundMode,
  SceneBackgroundPresetId,
  SceneCameraMotion,
  SceneElement,
} from "./database/types"

/** Maximum number of undo steps kept for one editor session. */
export const HISTORY_LIMIT = 50

/**
 * The complete editor document that can be undone and redone. Media blobs are
 * never part of this object; image elements only keep their `assetId`.
 */
export interface EditorDocument {
  elements: SceneElement[]
  backgroundColor: string
  backgroundMode?: SceneBackgroundMode
  backgroundPresetId?: SceneBackgroundPresetId
  backgroundAssetId?: string
  backgroundOverlay?: number
  cameraMotion?: SceneCameraMotion
  canvasWidth: number
  canvasHeight: number
  durationSeconds: number
}

export type EditorDocumentUpdater =
  | EditorDocument
  | ((previous: EditorDocument) => EditorDocument)

export interface EditorHistoryStore {
  getDocument(): EditorDocument
  readonly canUndo: boolean
  readonly canRedo: boolean
  readonly isDirty: boolean
  /** Applies a discrete change and records one history entry. */
  commit(updater: EditorDocumentUpdater): boolean
  /**
   * Applies a change without recording when a transaction is active. Outside a
   * transaction it behaves exactly like `commit`.
   */
  apply(updater: EditorDocumentUpdater): boolean
  beginTransaction(): number
  endTransaction(id?: number): void
  undo(): boolean
  redo(): boolean
  /** Marks the current (or provided) document as the last saved state. */
  markSaved(next?: EditorDocument): void
  reset(initial: EditorDocument): void
  readonly pastLength: number
  readonly futureLength: number
}

export function cloneEditorDocument(
  document: EditorDocument
): EditorDocument {
  return structuredClone(document)
}

function deepEqual(first: unknown, second: unknown): boolean {
  if (first === second) {
    return true
  }

  if (first instanceof Date || second instanceof Date) {
    return (
      first instanceof Date &&
      second instanceof Date &&
      first.getTime() === second.getTime()
    )
  }

  if (Array.isArray(first) || Array.isArray(second)) {
    if (!Array.isArray(first) || !Array.isArray(second)) {
      return false
    }

    if (first.length !== second.length) {
      return false
    }

    return first.every((value, index) => deepEqual(value, second[index]))
  }

  if (
    typeof first !== "object" ||
    first === null ||
    typeof second !== "object" ||
    second === null
  ) {
    return false
  }

  const firstRecord = first as Record<string, unknown>
  const secondRecord = second as Record<string, unknown>
  const firstKeys = Object.keys(firstRecord)

  if (firstKeys.length !== Object.keys(secondRecord).length) {
    return false
  }

  return firstKeys.every(
    (key) =>
      Object.prototype.hasOwnProperty.call(secondRecord, key) &&
      deepEqual(firstRecord[key], secondRecord[key])
  )
}

export function areEditorDocumentsEqual(
  first: EditorDocument,
  second: EditorDocument
): boolean {
  return deepEqual(first, second)
}

function resolveUpdater(
  updater: EditorDocumentUpdater,
  previous: EditorDocument
): EditorDocument {
  return typeof updater === "function" ? updater(previous) : updater
}

/**
 * Immutable snapshot history for one scene editor session. Every entry is a
 * deep copy, so later edits can never mutate an older snapshot. Active pointer
 * gestures and focused text/number inputs use transactions to collapse many
 * intermediate values into one undo step.
 */
export function createEditorHistory(
  initial: EditorDocument
): EditorHistoryStore {
  let document = cloneEditorDocument(initial)
  let saved = cloneEditorDocument(initial)
  let past: EditorDocument[] = []
  let future: EditorDocument[] = []
  let transaction: { id: number; baseline: EditorDocument } | null = null
  let transactionCounter = 0
  let dirty = false

  function trimPast() {
    if (past.length > HISTORY_LIMIT) {
      past = past.slice(past.length - HISTORY_LIMIT)
    }
  }

  function trimFuture() {
    if (future.length > HISTORY_LIMIT) {
      future = future.slice(future.length - HISTORY_LIMIT)
    }
  }

  function setDocument(next: EditorDocument) {
    document = next
    dirty = !areEditorDocumentsEqual(next, saved)
  }

  function pushPast(entry: EditorDocument) {
    past = [...past, entry]
    trimPast()
  }

  /** Commits the pending transaction, if any. Returns true when it recorded one. */
  function finalizeTransaction(): boolean {
    if (!transaction) {
      return false
    }

    const baseline = transaction.baseline
    transaction = null

    if (areEditorDocumentsEqual(baseline, document)) {
      return false
    }

    pushPast(baseline)
    future = []
    return true
  }

  function commit(updater: EditorDocumentUpdater): boolean {
    const current = document
    const next = resolveUpdater(updater, current)

    if (areEditorDocumentsEqual(current, next)) {
      return false
    }

    const pendingBaseline = transaction
      ? transaction.baseline
      : null
    transaction = null

    // When a field/gesture transaction is still open, the entry must point at
    // the state before that transaction started instead of its last frame.
    const entry =
      pendingBaseline && !areEditorDocumentsEqual(pendingBaseline, current)
        ? pendingBaseline
        : current

    pushPast(cloneEditorDocument(entry))
    future = []
    setDocument(cloneEditorDocument(next))
    return true
  }

  function apply(updater: EditorDocumentUpdater): boolean {
    if (!transaction) {
      return commit(updater)
    }

    const current = document
    const next = resolveUpdater(updater, current)

    if (areEditorDocumentsEqual(current, next)) {
      return false
    }

    // Callers update immutably, so the live frame does not need another clone.
    setDocument(next)
    return true
  }

  function beginTransaction(): number {
    finalizeTransaction()

    const id = ++transactionCounter
    transaction = {
      id,
      baseline: cloneEditorDocument(document),
    }

    return id
  }

  function endTransaction(id?: number): void {
    if (!transaction) {
      return
    }

    if (id !== undefined && transaction.id !== id) {
      return
    }

    finalizeTransaction()
  }

  function undo(): boolean {
    finalizeTransaction()

    const previous = past[past.length - 1]

    if (!previous) {
      return false
    }

    past = past.slice(0, -1)
    future = [...future, cloneEditorDocument(document)]
    trimFuture()
    setDocument(previous)
    return true
  }

  function redo(): boolean {
    finalizeTransaction()

    const next = future[future.length - 1]

    if (!next) {
      return false
    }

    future = future.slice(0, -1)
    pushPast(cloneEditorDocument(document))
    setDocument(next)
    return true
  }

  function markSaved(next?: EditorDocument): void {
    finalizeTransaction()

    if (next) {
      setDocument(cloneEditorDocument(next))
    }

    saved = cloneEditorDocument(document)
    dirty = false
  }

  function reset(initialDocument: EditorDocument): void {
    document = cloneEditorDocument(initialDocument)
    saved = cloneEditorDocument(initialDocument)
    past = []
    future = []
    transaction = null
    dirty = false
  }

  return {
    getDocument: () => document,
    get canUndo() {
      if (past.length > 0) {
        return true
      }

      // An open input/gesture transaction is undoable as soon as it changed the
      // document, even though it has not been committed to `past` yet.
      return (
        transaction !== null &&
        !areEditorDocumentsEqual(transaction.baseline, document)
      )
    },
    get canRedo() {
      return future.length > 0
    },
    get isDirty() {
      return dirty
    },
    get pastLength() {
      return past.length
    },
    get futureLength() {
      return future.length
    },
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
