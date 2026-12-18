import assert from "node:assert/strict"
import test from "node:test"

import {
  estimateSpeechSeconds,
  resolveAutoSceneTiming,
  resolveFixedSceneTiming,
} from "../src/lib/ai/scene-duration.ts"

test("auto scene timing leaves enough room for the full narration", () => {
  const narration =
    "Ini adalah contoh narasi yang cukup panjang untuk menguji durasi otomatis."
  const timing = resolveAutoSceneTiming(narration, 3600)
  const speechSeconds = estimateSpeechSeconds(narration)

  assert.ok(speechSeconds > 2)
  assert.ok(timing.durationSeconds >= timing.narrationStartSeconds + speechSeconds)
  assert.ok(
    timing.narrationEndSeconds - timing.narrationStartSeconds >= speechSeconds
  )
  assert.ok(timing.titleEndSeconds < timing.narrationStartSeconds)
  assert.ok(timing.durationSeconds >= 3)
  assert.equal(timing.narrationEndSeconds, timing.durationSeconds)
})

test("longer narration produces a longer or equal auto scene", () => {
  const shortTiming = resolveAutoSceneTiming("Halo semua.", 3600)
  const longTiming = resolveAutoSceneTiming(
    "Halo semua, hari ini kita akan membahas cara membuat video animasi yang rapi, jelas, dan tidak terpotong di setiap adegan.",
    3600
  )

  assert.ok(longTiming.durationSeconds > shortTiming.durationSeconds)
  assert.ok(longTiming.durationSeconds <= 3600)
})

test("auto timing respects the maximum scene duration", () => {
  const timing = resolveAutoSceneTiming("kata ".repeat(400), 10)

  assert.equal(timing.durationSeconds, 10)
  assert.ok(timing.narrationStartSeconds < timing.durationSeconds)
  assert.ok(timing.titleEndSeconds <= timing.durationSeconds - 0.6 + 1e-9)
})

test("empty narration still yields a valid short scene", () => {
  const timing = resolveAutoSceneTiming("", 3600)

  assert.equal(timing.durationSeconds, 3)
  assert.ok(timing.titleEndSeconds > 0)
  assert.ok(timing.narrationStartSeconds < timing.durationSeconds)
})

test("fixed scene timing keeps the requested duration", () => {
  const timing = resolveFixedSceneTiming(5)

  assert.equal(timing.durationSeconds, 5)
  assert.equal(timing.narrationEndSeconds, 5)
  assert.ok(timing.titleEndSeconds > 0.2)
  assert.ok(timing.narrationStartSeconds > timing.titleEndSeconds)
  assert.ok(timing.narrationStartSeconds < 5)
})
