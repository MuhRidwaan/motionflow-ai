import assert from "node:assert/strict"
import test from "node:test"

import {
  CHARACTER_CAST,
  CHARACTER_EFFECT_OPTIONS,
  CHARACTER_EXPRESSION_OPTIONS,
  CHARACTER_EXPRESSION_SPECS,
  CHARACTER_POSE_OPTIONS,
  evaluateCharacterBlink,
  evaluateCharacterPoseRig,
  evaluateCharacterTalkLevel,
  getCharacterDefinition,
  isCharacterEffect,
  isCharacterExpression,
  isCharacterFacing,
  isCharacterId,
  isCharacterPose,
} from "../src/lib/characters.ts"

test("character cast presets and lookups are complete", () => {
  assert.equal(CHARACTER_CAST.length, 24)
  for (const character of CHARACTER_CAST) {
    assert.equal(isCharacterId(character.id), true)
    assert.equal(getCharacterDefinition(character.id).id, character.id)
  }
  assert.equal(isCharacterId("unknown"), false)
})

test("all expressions, poses, facings, and effects validate cleanly", () => {
  for (const pose of CHARACTER_POSE_OPTIONS) {
    assert.equal(isCharacterPose(pose.value), true)
    const rig = evaluateCharacterPoseRig(pose.value, 0.75)
    assert.equal(rig.leftArm.length, 3)
    assert.equal(rig.rightArm.length, 3)
  }

  for (const expr of CHARACTER_EXPRESSION_OPTIONS) {
    assert.equal(isCharacterExpression(expr.value), true)
    assert.ok(CHARACTER_EXPRESSION_SPECS[expr.value])
  }

  assert.equal(isCharacterFacing("front"), true)
  assert.equal(isCharacterFacing("left"), true)
  assert.equal(isCharacterFacing("right"), true)
  assert.equal(isCharacterFacing("back"), false)

  for (const effect of CHARACTER_EFFECT_OPTIONS) {
    assert.equal(isCharacterEffect(effect.value), true)
  }
})

test("character motion functions are deterministic across playhead timestamps", () => {
  const waveAtZero = evaluateCharacterPoseRig("lambai", 0)
  const waveLater = evaluateCharacterPoseRig("lambai", 0.2)
  assert.notEqual(waveAtZero.rightArm[1], waveLater.rightArm[1])

  const walkA = evaluateCharacterPoseRig("jalan", 0.1)
  const walkB = evaluateCharacterPoseRig("jalan", 0.4)
  assert.equal(walkA.legs, "walk")
  assert.notEqual(walkA.walkPhase, walkB.walkPhase)

  assert.equal(evaluateCharacterTalkLevel(0.5, false), 0)
  assert.ok(evaluateCharacterTalkLevel(0.5, true) > 0)

  assert.equal(evaluateCharacterBlink(1.0, 0), 0)
  assert.ok(evaluateCharacterBlink(3.22, 0) > 0.9)
})
