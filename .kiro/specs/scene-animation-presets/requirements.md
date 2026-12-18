# Requirements Document

## Introduction

Feature: **scene-animation-presets** (Stage 8 — Timeline & Animation, animation layer).

MotionFlow AI is a local-first browser video editor (Next.js 16 App Router, TypeScript strict, Dexie/IndexedDB metadata, OPFS media, GSAP 3). Stage 8 (Timeline & Animation) already delivers a scene timeline, playhead, playback controls, element clip windows, and manual keyframe animation for position, scale, opacity, and rotation. Stage 9 groundwork already produces AI/paste plans, Piper voiceover audio elements attached to scenes, and caption cues with four animation styles (`pop-up`, `karaoke`, `highlight`, `word-by-word`) whose word timings are derived deterministically inside each cue window.

This feature adds reusable **animation presets** on top of that foundation, drawing on the owner-provided `skill/` references (camera moves such as push/pull/pan/punch-zoom, narration-driven word timing, word-level caption emphasis):

1. Element-level entrance/exit/emphasis presets compiled onto the existing keyframe model.
2. Timed caption emphasis variants that extend (not replace) the existing caption animation styles.
3. Optional per-scene camera-like motion (push-in/pull-out/pan-lite/tilt-lite) synchronized to scene duration.
4. Voiceover-aware beat anchoring that reuses caption word timings and clip windows instead of storing per-word data.

Everything remains local-first, deterministic under the single GSAP playhead, editable in the existing scene editor panels, and persistable through the existing element fields without destructive database changes.

## Glossary

- **Scene (adegan)**: One editable unit of a project, with duration, canvas size, background color, and a set of elements. Stored in Dexie as a `Scene`.
- **Element**: A layer inside a scene: `text`, `caption`, `image`, `video`, or `audio`. Visual elements carry geometry, clip window, base transform (`x`, `y`, `scale`, `opacity`, `rotation`), and optional `keyframes`.
- **Caption cue**: A `caption` element storing text, style fields, and `animationStyle`; its per-word timings are derived at render time from its cue window (`buildCaptionWordTimings`), never persisted.
- **Keyframe**: A persisted record `{ id, timeMs, x, y, scale, opacity, rotation }` on an element, interpolated linearly between consecutive keyframes by `evaluateElementAtTime`.
- **Animation preset**: A named, parameter-free motion recipe that compiles to persisted keyframes (element presets, scene motion) or to a render-time derivation from existing fields (caption emphasis variants). A preset is applied, edited, and removed through the scene editor UI.
- **Entrance / Exit preset**: An element preset whose keyframes animate the element from an off-final state to its base transform (entrance) or from its base transform to an off-final state (exit), anchored to the element's clip window.
- **Emphasis preset**: An element preset producing a short in-place beat (for example `shake` or `punch-zoom`) inside the element's clip window.
- **Punch-zoom**: A short emphasis that scales the target up briefly (bounded amplitude) and settles back to scale 1, as used on key words in the skill caption references.
- **Scene motion preset**: A per-scene camera-like move (`none`, `push-in`, `pull-out`, `pan-lite`, `tilt-lite`) that translates/zeros into synchronized transform motion across the scene's visual elements, spanning the full scene duration.
- **Narration window**: The resolved start/end millisecond window of a scene's voiceover `audio` element clip (from `resolveElementTiming`), used as the beat anchor when present.
- **Playhead / Playback Engine**: The single GSAP-ticker-driven time source in `scene-editor.tsx` and `scene-project-preview.tsx` that drives scrubbing, playback, and media sync.
- **Local-first**: All computation, persistence (Dexie + OPFS), and rendering happen in the browser; no network calls are introduced by this feature.

## Requirements

### Requirement 1: Element Animation Presets (Entrance, Exit, Emphasis)

**User Story:** As a video creator, I want to apply ready-made entrance, exit, and emphasis animations to any visual element with one click, so that my scenes feel animated without hand-authoring every keyframe.

#### Acceptance Criteria

1. THE Scene_Editor SHALL provide an element animation preset library containing at least: `Pop-up scale-in`, `Fade-in`, `Slide-in` (one direction is sufficient), `Fade-out`, `Slide-out`, `Shake` (emphasis), and `Punch-zoom` (emphasis), applicable to `text`, `image`, and `video` elements from the existing element properties panel.
2. WHEN a user applies an entrance or exit preset to a selected element, THE Preset_System SHALL generate keyframes anchored to that element's resolved clip window (`startTimeMs`/`endTimeMs` from `resolveElementTiming`) such that the element holds its static base transform for the remainder of its window after the entrance completes, and before the exit begins.
3. WHEN a user applies an emphasis preset to a selected element, THE Preset_System SHALL generate keyframes located strictly inside the element's clip window, excluding the first and last 200 ms of the window when the window is longer than 600 ms.
4. WHEN the Preset_System generates keyframes, THE Preset_System SHALL clamp every generated value to the existing element bounds (position fractions −2..3, scale 0.05..10, opacity 0..1, rotation −3600..3600, time 0..scene duration, respecting the 10 ms keyframe snap).
5. WHEN a user applies a preset to an element, THE Preset_System SHALL generate at most 12 keyframes for that single application (in addition to any scene motion keyframes already on the element) and SHALL record the application as a single undoable entry in the existing editor history.
6. WHEN a user removes an applied preset from an element, THE Scene_Editor SHALL clear that element's keyframes and leave the element's text/media reference, static base transform, clip window, visibility, lock state, and layer order unchanged.
7. THE Properties_Panel SHALL render preset-generated keyframes through the existing keyframe list, add/update/remove controls, and seek-on-click behavior, so any preset result remains manually editable after application.

### Requirement 2: Caption Animation Styles and Timed Emphasis Variants

**User Story:** As a caption author, I want the existing caption animation styles to keep working and to gain timed emphasis variants such as punch-zoom on the active word, so that captions feel animated in sync with the voiceover without new per-word data.

#### Acceptance Criteria

1. THE Caption_System SHALL keep `pop-up`, `karaoke`, `highlight`, and `word-by-word` valid values for `animationStyle`, so cues saved before this feature load and render exactly as before.
2. WHEN a caption cue carries a new timed emphasis variant of `animationStyle`, THE Caption_System SHALL accept the new value in the caption animation style validation set (`isCaptionAnimationStyle`) and reject unknown values with the existing descriptive error.
3. WHEN a cue with a timed emphasis variant is rendered, THE Canvas_Renderer SHALL derive word timings through `buildCaptionWordTimings` inside the cue window and apply the emphasis to the currently active word purely as a function of the shared playhead timestamp, with no timers, CSS animation clocks, or second playback loop.
4. WHILE a punch-zoom emphasis variant is active on a word, THE Canvas_Renderer SHALL scale that word by no more than 1.12 relative to its resting scale of 1 and SHALL return the word to scale 1 once it is no longer the active word.
5. THE Caption_System SHALL implement caption emphasis without element `keyframes`, keeping caption cues on the existing derived-timing rendering path and the timeline's current behavior of not showing per-caption keyframe diamonds.
6. WHEN a user changes a cue's `animationStyle` in the existing caption style selector or Caption Studio, THE Scene_Editor SHALL persist the change through the existing element save path with no additional fields.

### Requirement 3: Scene Motion Presets (Camera-Like Moves)

**User Story:** As a video creator, I want an optional camera-like move per scene (push-in, pull-out, pan-lite, tilt-lite) that spans the whole scene, so that static scenes gain subtle cinematic motion.

#### Acceptance Criteria

1. THE Scene_Editor SHALL offer per-scene motion presets `none`, `push-in`, `pull-out`, `pan-lite`, and `tilt-lite`, selectable from the existing scene editor UI without redesigning existing pages.
2. WHEN a user applies a scene motion preset, THE Preset_System SHALL generate synchronized transform keyframes on every visible `text`, `image`, and `video` element of the scene, spanning time 0 to the full scene duration, while leaving `caption` and `audio` elements without motion keyframes so subtitles and audio timing stay stable.
3. WHEN the Preset_System generates a scene motion preset, the final scale of any element SHALL stay within 1.0..1.12 for `push-in`, 0.92..1.0 for `pull-out`, and position offsets SHALL stay within 0.06 canvas fractions for `pan-lite` and `tilt-lite`, in addition to the global element clamps.
4. WHEN the scene duration changes after a scene motion preset exists, THE Scene_Editor SHALL re-clamp the motion keyframes through the existing duration-change path (`clampElementTimingForDuration` semantics) so the motion still spans the new scene duration without inverted or out-of-range keyframes.
5. WHEN a user clears the scene motion preset, THE Scene_Editor SHALL remove the motion keyframes from the affected elements and leave each element's static base transform, clip window, and layer order unchanged.
6. WHEN a scene motion preset is applied to elements that already carry element-level preset keyframes, THE Preset_System SHALL merge the motion keyframes with the existing element keyframes into one sorted keyframe set without deleting element-specific keyframes.
7. WHEN a scene motion preset is applied or cleared, THE Scene_Editor SHALL record the operation as a single undoable entry in the existing editor history.

### Requirement 4: Voiceover-Synced Preset Timing

**User Story:** As a creator using AI voiceovers, I want entrance and emphasis beats to line up with the scene's narration, so that motion supports the spoken words instead of fighting them.

#### Acceptance Criteria

1. WHEN a scene contains a voiceover `audio` element, THE Preset_System SHALL use that element's resolved clip window as the narration window anchor for element entrance presets and caption emphasis timing in that scene.
2. WHEN a caption cue overlaps the narration window, THE Preset_System SHALL derive emphasis beats from the cue's derived word timings inside the cue window, without persisting per-word timing data.
3. IF a scene contains no audio element, THE Preset_System SHALL anchor presets to each element's own clip window and to caption cue windows, producing the same behavior as voiceover-free scenes have today.
4. THE Preset_System SHALL estimate narration beats from word-weight timing only; alignment to the actual audio waveform is excluded from this requirement.

### Requirement 5: Local-First Persistence and Data Preservation

**User Story:** As the project owner, I want presets stored inside the existing data model with no destructive migration, so that existing projects keep working and data integrity is protected.

#### Acceptance Criteria

1. THE Preset_System SHALL run entirely in the browser with no network requests, and SHALL add no new runtime dependencies beyond the already-installed GSAP 3.
2. THE Database SHALL persist preset results exclusively through existing element fields (`keyframes`, `animationStyle`, `startTimeMs`, `endTimeMs`, `scale`, `opacity`, `rotation`), adding no new Dexie tables, no new element columns, and no destructive migrations; adding caption `animationStyle` values SHALL NOT require a schema version bump because the field already stores a validated string.
3. WHEN a scene saved before this feature is opened, THE Scene_Editor SHALL render every element statically exactly as before, with empty preset state treated as "no motion".
4. WHEN a preset is applied, the scene is saved, and the project is reloaded, the persisted keyframes and caption styles SHALL equal the values produced at application time (round-trip equality through the existing element normalization path).
5. WHEN an element's preset-generated keyframes pass through the existing save normalization, every keyframe SHALL survive with the same `timeMs`, transform values within clamps, and stable IDs, and duplicate keyframe times SHALL be rejected by the existing normalization rules.

### Requirement 6: Deterministic Playback and Performance Guardrails

**User Story:** As a creator editing dense scenes, I want preset animation to stay in sync during scrubbing and playback and to keep the editor responsive, so that animation never breaks the editing or preview experience.

#### Acceptance Criteria

1. THE Playback_Engine SHALL evaluate all preset-generated motion through the existing deterministic evaluator (`evaluateElementAtTime`), so the canvas state at any timestamp is identical between manual scrubbing, scene playback, and the read-only full-project preview.
2. THE Playback_Engine SHALL keep the shared GSAP ticker as the only animation clock, with no per-preset timers or requestAnimationFrame loops.
3. WHEN a scene contains the current maximum element count (100) and each visual element carries a preset of at most 12 keyframes, THE Scene_Editor SHALL evaluate every visible element per frame with work linear in the total keyframe count and without per-frame media fetches or object URL creation.
4. WHEN the user scrubs the timeline during preset playback, THE Canvas_Renderer SHALL show the same intermediate transform it shows when paused at that timestamp, including mid-emphasis states of caption word emphasis.

## Out of Scope

- MP4 or any video export/render of animated scenes and captions (Stage 10).
- 3D stickman worlds, lipsync mouth shapes, expression cues, and SFX event tracks from the skill references.
- New AI/LLM/network calls, provider changes, or model downloads.
- Persisted per-word timing storage, words.json ingestion, or faster-whisper alignment formats.
- Audio waveform analysis for exact word alignment.
- Redesign of the timeline, properties panel, or dashboard pages beyond adding preset controls.
