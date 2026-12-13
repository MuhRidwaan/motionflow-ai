"use client"

import { Sparkles } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  AiGenerationForm,
  type AiGenerationApplyOptions,
  type AiGenerationMode,
} from "@/components/dashboard/ai-generation-form"
import type {
  AiGeneratedPlan,
  AiGeneratedScene,
} from "@/lib/ai/ai-generation"

interface AiGenerationDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: AiGenerationMode
  /** Current scene duration in seconds, used when mode is "scene". */
  sceneDurationSeconds: number
  onApplyScene?: (
    scene: AiGeneratedScene,
    options: AiGenerationApplyOptions
  ) => void | Promise<void>
  onApplyPlan?: (
    plan: AiGeneratedPlan,
    options: AiGenerationApplyOptions
  ) => void | Promise<void>
}

const dialogCopy: Record<
  AiGenerationMode,
  { title: string; description: string }
> = {
  scene: {
    title: "AI Draft for this scene",
    description:
      "Turn a prompt into editable text, caption, and narration layers in the current scene. Applying the draft is a normal undoable edit.",
  },
  project: {
    title: "AI Draft from an idea",
    description:
      "Turn a prompt into editable scene drafts with optional voiceover. Generated scenes are appended to this project and never replace existing work.",
  },
  "new-project": {
    title: "Create a project with AI",
    description:
      "Describe an idea and MotionFlow AI will build a new local project with editable scenes, captions, and voiceover.",
  },
}

export function AiGenerationDialog({
  open,
  onOpenChange,
  mode,
  sceneDurationSeconds,
  onApplyScene,
  onApplyPlan,
}: AiGenerationDialogProps) {
  const copy = dialogCopy[mode]

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-indigo-600" />
            {copy.title}
          </DialogTitle>
          <DialogDescription>{copy.description}</DialogDescription>
        </DialogHeader>

        <div className="mt-4">
          <AiGenerationForm
            mode={mode}
            sceneDurationSeconds={sceneDurationSeconds}
            onApplyScene={onApplyScene}
            onApplyPlan={onApplyPlan}
            onApplied={() => onOpenChange(false)}
            onCancel={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
