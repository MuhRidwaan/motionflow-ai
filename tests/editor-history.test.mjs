import assert from "node:assert/strict"
import test from "node:test"

import {
  HISTORY_LIMIT,
  createEditorHistory,
} from "../src/lib/editor-history.ts"

function createElement(id, x = 0.1) {
  const now = new Date("2026-01-01T00:00:00.000Z")

  return {
    id,
    sceneId: "scene-a",
    projectId: "project-a",
    type: "text",
    text: `Text ${id}`,
    fontSize: 0.07,
    fontWeight: 600,
    color: "#111827",
    x,
    y: 0.2,
    width: 0.5,
    height: 0.14,
    scale: 1,
    opacity: 1,
    rotation: 0,
    startTimeMs: 0,
    endTimeMs: 5000,
    keyframes: [],
    zIndex: 0,
    visible: true,
    locked: false,
    createdAt: now,
    updatedAt: now,
  }
}

function createDocument(overrides = {}) {
  return {
    elements: [createElement("a"), createElement("b", 0.3)],
    backgroundColor: "#ffffff",
    canvasWidth: 1920,
    canvasHeight: 1080,
    durationSeconds: 5,
    ...overrides,
  }
}

test("commits, undo, and redo one change", () => {
  const initial = createDocument()
  const history = createEditorHistory(initial)

  history.commit((previous) => ({
    ...previous,
    elements: previous.elements.map((element) =>
      element.id === "a" ? { ...element, x: 0.75 } : element
    ),
  }))

  assert.equal(history.getDocument().elements[0].x, 0.75)
  assert.equal(history.canUndo, true)
  assert.equal(history.canRedo, false)

  assert.equal(history.undo(), true)
  assert.equal(history.getDocument().elements[0].x, 0.1)
  assert.equal(history.canRedo, true)

  assert.equal(history.redo(), true)
  assert.equal(history.getDocument().elements[0].x, 0.75)
})

test("undo and redo are no-ops on empty history", () => {
  const history = createEditorHistory(createDocument())
  const before = history.getDocument()

  assert.equal(history.undo(), false)
  assert.equal(history.redo(), false)
  assert.equal(history.getDocument(), before)
  assert.equal(history.canUndo, false)
  assert.equal(history.canRedo, false)
})

test("a new change after undo clears the redo branch", () => {
  const history = createEditorHistory(createDocument())

  history.commit((previous) => ({ ...previous, durationSeconds: 6 }))
  history.commit((previous) => ({ ...previous, durationSeconds: 7 }))
  history.undo()

  assert.equal(history.canRedo, true)

  history.commit((previous) => ({ ...previous, backgroundColor: "#000000" }))

  assert.equal(history.canRedo, false)
  assert.equal(history.getDocument().durationSeconds, 6)
  assert.equal(history.getDocument().backgroundColor, "#000000")
})

test("history keeps at most HISTORY_LIMIT entries", () => {
  const history = createEditorHistory(createDocument())

  for (let index = 0; index < HISTORY_LIMIT + 15; index += 1) {
    history.commit((previous) => ({
      ...previous,
      durationSeconds: previous.durationSeconds + 0.1,
    }))
  }

  assert.equal(history.pastLength, HISTORY_LIMIT)

  for (let index = 0; index < HISTORY_LIMIT; index += 1) {
    assert.equal(history.undo(), true)
  }

  assert.equal(history.undo(), false)
})

test("snapshots are deep copies and never follow later mutation", () => {
  const initial = createDocument()
  const history = createEditorHistory(initial)

  initial.elements[0].x = 0.99
  assert.equal(history.getDocument().elements[0].x, 0.1)

  const next = {
    ...history.getDocument(),
    elements: history
      .getDocument()
      .elements.map((element) => ({ ...element, x: 0.6 })),
  }

  history.commit(next)
  next.elements[0].x = 9

  assert.equal(history.getDocument().elements[0].x, 0.6)
  history.undo()
  assert.equal(history.getDocument().elements[0].x, 0.1)
})

test("a transaction collapses many frames into one undo step", () => {
  const history = createEditorHistory(createDocument())
  const token = history.beginTransaction()

  for (let step = 1; step <= 20; step += 1) {
    history.apply((previous) => ({
      ...previous,
      elements: previous.elements.map((element) =>
        element.id === "a" ? { ...element, x: step / 20 } : element
      ),
    }))
  }

  assert.equal(history.canUndo, true)
  assert.equal(history.pastLength, 0)

  history.endTransaction(token)

  assert.equal(history.pastLength, 1)
  assert.equal(history.getDocument().elements[0].x, 1)

  history.undo()
  assert.equal(history.getDocument().elements[0].x, 0.1)
})

test("a transaction with no change does not create history", () => {
  const history = createEditorHistory(createDocument())
  const token = history.beginTransaction()

  history.endTransaction(token)

  assert.equal(history.pastLength, 0)
  assert.equal(history.canUndo, false)
})

test("undo and redo finalize an open transaction first", () => {
  const history = createEditorHistory(createDocument())
  history.beginTransaction()
  history.apply((previous) => ({
    ...previous,
    durationSeconds: previous.durationSeconds + 1,
  }))

  assert.equal(history.canUndo, true)
  assert.equal(history.undo(), true)
  assert.equal(history.getDocument().durationSeconds, 5)
})

test("saving records a baseline and undo back to it is clean", () => {
  const history = createEditorHistory(createDocument())

  history.commit((previous) => ({ ...previous, durationSeconds: 8 }))
  assert.equal(history.isDirty, true)

  history.markSaved(history.getDocument())
  assert.equal(history.isDirty, false)

  history.undo()
  assert.equal(history.isDirty, true)
  history.redo()
  assert.equal(history.isDirty, false)
})

test("two stores are isolated like two scene editor sessions", () => {
  const sceneA = createEditorHistory(createDocument())
  const sceneB = createEditorHistory(
    createDocument({ elements: [createElement("b-scene")] })
  )

  sceneA.commit((previous) => ({ ...previous, durationSeconds: 9 }))

  assert.equal(sceneA.getDocument().durationSeconds, 9)
  assert.equal(sceneB.getDocument().durationSeconds, 5)
  assert.equal(sceneB.canUndo, false)
  assert.equal(sceneB.getDocument().elements[0].id, "b-scene")
})
