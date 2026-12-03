"use client"

import { useState, type FormEvent } from "react"
import { LoaderCircle, TriangleAlert } from "lucide-react"
import { cn } from "cn"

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
import type { Project, VideoRatio } from "@/lib/database/types"
import { getErrorMessage } from "@/lib/errors"
import { videoRatioOptions } from "@/lib/project-meta"

export interface ProjectFormValues {
  name: string
  description: string
  videoRatio: VideoRatio
}

interface ProjectFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  project?: Project | null
  onSubmit: (values: ProjectFormValues) => Promise<void>
}

interface ProjectFormProps {
  project: Project | null
  onSubmit: (values: ProjectFormValues) => Promise<void>
  onCancel: () => void
}

const ratioPreviewStyles: Record<VideoRatio, string> = {
  "16:9": "h-4 w-7",
  "9:16": "h-7 w-4",
  "1:1": "h-5 w-5",
}

function ProjectForm({ project, onSubmit, onCancel }: ProjectFormProps) {
  const isEditing = Boolean(project)
  const [name, setName] = useState(project?.name ?? "")
  const [description, setDescription] = useState(project?.description ?? "")
  const [videoRatio, setVideoRatio] = useState<VideoRatio>(
    project?.videoRatio ?? "16:9"
  )
  const [nameError, setNameError] = useState<string | null>(null)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    const trimmedName = name.trim()

    if (!trimmedName) {
      setNameError("Project name is required.")
      return
    }

    setSaving(true)
    setSubmitError(null)

    try {
      await onSubmit({
        name: trimmedName,
        description: description.trim(),
        videoRatio,
      })
      onCancel()
    } catch (error) {
      setSubmitError(
        getErrorMessage(
          error,
          "Unable to save this project. Please try again."
        )
      )
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle>{isEditing ? "Edit project" : "Create project"}</DialogTitle>
        <DialogDescription>
          {isEditing
            ? "Update the details for this project. Changes are saved locally in your browser."
            : "Give your animation a name and format. You can change these later."}
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
        <div className="space-y-1.5">
          <label
            htmlFor="project-name"
            className="text-sm font-medium text-foreground"
          >
            Project name <span className="text-rose-500">*</span>
          </label>
          <Input
            id="project-name"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              if (nameError) {
                setNameError(null)
              }
            }}
            placeholder="e.g. Why is the sky blue?"
            maxLength={80}
            autoComplete="off"
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? "project-name-error" : undefined}
          />
          {nameError ? (
            <p id="project-name-error" className="text-xs text-rose-600">
              {nameError}
            </p>
          ) : null}
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor="project-description"
            className="flex items-center gap-1.5 text-sm font-medium text-foreground"
          >
            Description
            <span className="text-xs font-normal text-muted-foreground">
              (optional)
            </span>
          </label>
          <Textarea
            id="project-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What is this video about?"
            rows={3}
            maxLength={500}
          />
        </div>

        <fieldset className="space-y-1.5">
          <legend className="text-sm font-medium text-foreground">
            Video ratio
          </legend>
          <div className="grid grid-cols-3 gap-2">
            {videoRatioOptions.map((option) => {
              const selected = option.value === videoRatio

              return (
                <label
                  key={option.value}
                  className={cn(
                    "flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border px-2 py-3 text-center transition-colors focus-within:ring-3 focus-within:ring-ring/25",
                    selected
                      ? "border-indigo-300 bg-indigo-50 text-indigo-700"
                      : "border-border bg-white text-muted-foreground hover:bg-muted/50"
                  )}
                >
                  <input
                    type="radio"
                    name="video-ratio"
                    value={option.value}
                    checked={selected}
                    onChange={() => setVideoRatio(option.value)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={cn(
                      "rounded-[3px] border-2 border-current",
                      ratioPreviewStyles[option.value]
                    )}
                  />
                  <span className="text-xs font-semibold">{option.label}</span>
                  <span className="text-[10px]">{option.description}</span>
                </label>
              )
            })}
          </div>
        </fieldset>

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
            {saving
              ? "Saving..."
              : isEditing
                ? "Save changes"
                : "Create project"}
          </Button>
        </DialogFooter>
      </form>
    </>
  )
}

export function ProjectFormDialog({
  open,
  onOpenChange,
  project = null,
  onSubmit,
}: ProjectFormDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <ProjectForm
          project={project}
          onSubmit={onSubmit}
          onCancel={() => onOpenChange(false)}
        />
      </DialogContent>
    </Dialog>
  )
}
