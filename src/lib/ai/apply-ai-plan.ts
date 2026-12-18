import { db } from "@/lib/database/db"
import { deleteProject, createProject } from "@/lib/database/project-service"
import type { Asset, Scene, VideoRatio } from "@/lib/database/types"
import { DEFAULT_BACKGROUND_OVERLAY } from "@/lib/scene-backgrounds"
import { getDefaultCanvasSize } from "@/lib/scene-meta"

import {
  aiGeneratedPlanSchema,
  buildAiAudioElement,
  buildAiSceneElements,
  fitAiSceneToVoiceover,
  resolveAiNarrationWindow,
  type AiGeneratedPlan,
  type AiGeneratedScene,
  type AiGenerationTone,
} from "./ai-generation"
import { deleteAiVoiceoverAsset, createAiVoiceoverAsset } from "./voiceover-asset"
import type { VoiceoverEngine } from "./voiceover"

export interface ApplyAiPlanOptions {
  /** Synthesize and attach one narration clip per scene that has narration. */
  includeVoiceover?: boolean
  /** Voice delivery used by the local/remote TTS engine. */
  tone?: AiGenerationTone
}

export interface ApplyAiPlanResult {
  sceneIds: string[]
  elementCount: number
  voiceoverCount: number
  voiceoverEngine: VoiceoverEngine | null
  voiceoverNotice: string | null
}

interface PreparedScene {
  scene: AiGeneratedScene
  sceneId: string
  durationMs: number
  voiceover: Asset | null
}

/**
 * Appends a validated AI plan to a project as normal scenes and elements. The
 * whole database write happens in one Dexie transaction so a failure never
 * leaves half a plan behind, and existing scenes/elements are never deleted or
 * overwritten.
 *
 * Voiceover clips are synthesized and written to OPFS *before* the transaction
 * (browser storage writes must not run inside a Dexie transaction). If the
 * database write fails, every created clip is rolled back.
 */
export async function applyAiPlanToProject(
  projectId: string,
  input: AiGeneratedPlan,
  options: ApplyAiPlanOptions = {}
): Promise<ApplyAiPlanResult> {
  const plan = aiGeneratedPlanSchema.parse(input)
  const includeVoiceover = options.includeVoiceover === true
  const tone = options.tone ?? "clear"
  const createdVoiceovers: Asset[] = []
  let voiceoverEngine: VoiceoverEngine | null = null
  let voiceoverNotice: string | null = null

  try {
    const prepared: PreparedScene[] = []

    for (const generatedScene of plan.scenes) {
      const sceneId = crypto.randomUUID()
      const initialDurationMs = Math.round(
        generatedScene.durationSeconds * 1000
      )
      const narrationWindow = includeVoiceover
        ? resolveAiNarrationWindow(generatedScene, initialDurationMs)
        : null
      let voiceover: Asset | null = null

      if (narrationWindow && generatedScene.narration.trim()) {
        const result = await createAiVoiceoverAsset({
          projectId,
          text: generatedScene.narration,
          durationSeconds: Math.max(
            0.2,
            (narrationWindow.endMs - narrationWindow.startMs) / 1000
          ),
          tone,
          name: `AI voiceover · ${generatedScene.title}`,
        })

        voiceover = result.asset
        voiceoverEngine = result.engine
        voiceoverNotice = result.notice
        createdVoiceovers.push(result.asset)
      }

      // Piper/remote TTS can be slightly longer than the text estimate; grow
      // the scene so the narration clip is never cut off at the scene end.
      const fitted = fitAiSceneToVoiceover(
        generatedScene,
        initialDurationMs,
        voiceover?.duration ?? null
      )

      prepared.push({
        scene: fitted.scene,
        sceneId,
        durationMs: fitted.sceneDurationMs,
        voiceover,
      })
    }

    const result = await db.transaction(
      "rw",
      db.projects,
      db.scenes,
      db.sceneElements,
      async () => {
        const project = await db.projects.get(projectId)

        if (!project) {
          throw new Error(
            "Project not found. AI drafts can only be added to an existing project."
          )
        }

        const existingScenes = await db.scenes
          .where("projectId")
          .equals(projectId)
          .sortBy("order")
        const nextOrder =
          existingScenes.length > 0
            ? existingScenes[existingScenes.length - 1].order + 1
            : 0
        const canvas = getDefaultCanvasSize(project.videoRatio)
        const now = new Date()
        const sceneIds: string[] = []
        let elementCount = 0
        let voiceoverCount = 0

        for (const [index, entry] of prepared.entries()) {
          const backgroundPresetId = entry.scene.backgroundPresetId
          const scene: Scene = {
            id: entry.sceneId,
            projectId,
            name: entry.scene.title,
            description: entry.scene.summary,
            order: nextOrder + index,
            duration: entry.scene.durationSeconds,
            backgroundColor: entry.scene.backgroundColor,
            backgroundMode: backgroundPresetId ? "preset" : "solid",
            backgroundPresetId,
            backgroundOverlay:
              entry.scene.backgroundOverlay ?? DEFAULT_BACKGROUND_OVERLAY,
            cameraMotion: entry.scene.cameraMotion ?? "none",
            canvasWidth: canvas.width,
            canvasHeight: canvas.height,
            createdAt: now,
            updatedAt: now,
          }

          await db.scenes.add(scene)

          const elements = buildAiSceneElements({
            projectId,
            sceneId: entry.sceneId,
            sceneDurationMs: entry.durationMs,
            scene: entry.scene,
            backgroundColor: entry.scene.backgroundColor,
          })

          const audioElement = entry.voiceover
            ? buildAiAudioElement({
                projectId,
                sceneId: entry.sceneId,
                scene: entry.scene,
                sceneDurationMs: entry.durationMs,
                asset: entry.voiceover,
                zIndex: elements.length,
              })
            : null

          if (audioElement) {
            elements.push(audioElement)
            voiceoverCount += 1
          }

          const persisted = elements.map((element, elementIndex) => ({
            ...element,
            zIndex: elementIndex,
          }))

          if (persisted.length > 0) {
            await db.sceneElements.bulkAdd(persisted)
          }

          sceneIds.push(entry.sceneId)
          elementCount += persisted.length
        }

        await db.projects.update(projectId, { updatedAt: now })

        return { sceneIds, elementCount, voiceoverCount }
      }
    )

    return {
      ...result,
      voiceoverEngine,
      voiceoverNotice,
    }
  } catch (error) {
    await Promise.allSettled(
      createdVoiceovers.map((asset) => deleteAiVoiceoverAsset(asset))
    )
    throw error
  }
}

export interface CreateAiProjectInput {
  plan: AiGeneratedPlan
  name?: string
  description?: string
  videoRatio?: VideoRatio
  includeVoiceover?: boolean
  tone?: AiGenerationTone
}

export interface CreateAiProjectResult extends ApplyAiPlanResult {
  projectId: string
}

/**
 * Front-door entry: creates a new project from a validated plan, then populates
 * it with scenes, text/captions, and optional voiceovers. A failure removes the
 * half-created project (and its OPFS files) so nothing partial is left behind.
 */
export async function createAiProject(
  input: CreateAiProjectInput
): Promise<CreateAiProjectResult> {
  const plan = aiGeneratedPlanSchema.parse(input.plan)
  const name = (input.name?.trim() || plan.title).slice(0, 80)
  const projectId = await createProject({
    name,
    description: (input.description?.trim() || plan.summary).slice(0, 500),
    videoRatio: input.videoRatio ?? "16:9",
  })

  try {
    const result = await applyAiPlanToProject(projectId, plan, {
      includeVoiceover: input.includeVoiceover,
      tone: input.tone,
    })

    return { projectId, ...result }
  } catch (error) {
    try {
      await deleteProject(projectId)
    } catch {
      // The original error is more useful than a cleanup failure.
    }

    throw error
  }
}
