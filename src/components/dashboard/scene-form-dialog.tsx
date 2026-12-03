"use client"

import { useState, type FormEvent } from "react"
import { LoaderCircle, TriangleAlert } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import type { Scene } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import {
  DEFAULT_SCENE_BACKGROUND,
  DEFAULT_SCENE_DURATION,
  MAX_SCENE_DURATION,
} from "@/lib/scene-meta"

export interface SceneFormValues {
  name: string
  description: string
  duration: number
  backgroundColor: string
}

interface SceneFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  scene?: Scene | null
  onSubmit: (values: SceneFormValues) => Promise<void>
}

interface SceneFormProps {
  scene: Scene | null
  onSubmit: (values: SceneFormValues) => Promise<void>
  onCancel: () => void
}

function SceneForm({ scene, onSubmit, onCancel }: SceneFormProps) {
  const isEditing = Boolean(scene)
  const [name, setName] = useState(scene?.name ?? "")
  const [description, setDescription] = useState(scene?.description ?? "")
  const [duration, setDuration] = useState(
    String(scene?.duration ?? DEFAULT_SCENE_DURATION)
  )
  const [backgroundColor, setBackgroundColor] = useState(
    scene?.backgroundColor ?? DEFAULT_SCENE_BACKGROUND
  )
  const [nameError, setNameError] = useState<string | null>(null)
  const [durationError, setDurationError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = name.trim()
    const parsedDuration = Number(duration)
    let invalid = false

    if (!trimmedName) {
      setNameError("Scene name is required.")
      invalid = true
    }

    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setDurationError("Duration must be greater than 0 seconds.")
      invalid = true
    } else if (parsedDuration > MAX_SCENE_DURATION) {
      setDurationError(
        `Duration must be ${MAX_SCENE_DURATION} seconds or less.`
      )
      invalid = true
    }

    if (invalid) {
      return
    }

    setSaving(true)
    setSubmitError(null)

    try {
      await onSubmit({
        name: trimmedName,
        description: description.trim(),
        duration: parsedDuration,
        backgroundColor,
      })
      onCancel()
    } catch (error) {
      setSubmitError(
        getErrorMessage(error, "Unable to save this scene. Please try again.")
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEditing ? "Edit scene" : "Add scene"}</DialogTitle>
        <DialogDescription>
          {isEditing
            ? "Update this scene. Its position in the project stays the same."
            : "New scenes are added at the end of this project. You can reorder them later."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="scene-name"
            className="text-sm font-medium text-foreground"
          >
            Scene name <span className="text-rose-500">*</span>
          </label>
          <Input
            id="scene-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) {
                setNameError(null)
              }
            }}
            placeholder="e.g. Opening"
            maxLength={80}
            autoComplete="off"
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? "scene-name-error" : undefined}
          />
          {nameError ? (
            <p id="scene-name-error" className="text-xs text-rose-600">
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="scene-description"
            className="flex items-center gap-1.5 text-sm font-medium text-foreground"
          >
            Description
            <span className="text-xs font-normal text-muted-foreground">
              (optional)
            </span>
          </label>
          <Textarea
            id="scene-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What happens in this scene?"
            rows={3}
            maxLength={500}
          />
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label
              htmlFor="scene-duration"
              className="text-sm font-medium text-foreground"
            >
              Duration (seconds)
            </label>
            <Input
              id="scene-duration"
              type="number"
              value={duration}
              onChange={(event) => {
                setDuration(event.target.value)
                if (durationError) {
                  setDurationError(null)
                }
              }}
              min={0.5}
              max={MAX_SCENE_DURATION}
              step="0.5"
              inputMode="decimal"
              aria-invalid={Boolean(durationError)}
              aria-describedby={
                durationError ? "scene-duration-error" : undefined
              }
            />
            {durationError ? (
              <p id="scene-duration-error" className="text-xs text-rose-600">
                {durationError}
              </p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="scene-background"
              className="text-sm font-medium text-foreground"
            >
              Background color
            </label>
            <div className="flex h-9 items-center gap-2 rounded-lg border border-input px-2">
              <input
                id="scene-background"
                type="color"
                value={backgroundColor}
                onChange={(event) => setBackgroundColor(event.target.value)}
                className="size-5 cursor-pointer rounded border-0 bg-transparent p-0"
                aria-label="Scene background color"
              />
              <span className="font-mono text-xs text-muted-foreground uppercase">
                {backgroundColor}
              </span>
            </div>
          </div>
        </div>

        {submitError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
          >
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
            <span>{submitError}</span>
          </div>
        ) : null}

        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            size="lg"
            onClick={onCancel}
            disabled={saving}
          >
            Cancel
          </Button>
          <Button
            type="submit"
            size="lg"
            disabled={saving}
            className="min-w-32"
          >
            {saving ? <LoaderCircle className="animate-spin" /> : null}
            {saving ? "Saving..." : isEditing ? "Save changes" : "Add scene"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

export function SceneFormDialog({
  open,
  onOpenChange,
  scene = null,
  onSubmit,
}: SceneFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <SceneForm
          scene={scene}
          onSubmit={onSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
