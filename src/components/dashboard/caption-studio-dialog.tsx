"use client"

import { useEffect, useRef, useState } from "react"
import {
  Captions,
  Mic,
  MicOff,
  Plus,
  Sparkles,
  Trash2,
  TriangleAlert,
} from "lucide-react"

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
import {
  MIN_CLIP_DURATION_MS,
  formatTimelineSeconds,
} from "@/lib/animation"
import {
  CAPTION_ANIMATION_STYLES,
  buildCaptionCuesFromTranscript,
  createCaptionSpeechSession,
  isCaptionSpeechSupported,
  type CaptionCueDraft,
  type CaptionSpeechSession,
} from "@/lib/captions"
import type { SceneCaptionElement } from "@/lib/database/types"
import { clamp } from "@/lib/scene-editor"

interface CaptionStudioDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  sceneDurationMs: number
  playheadMs: number
  captions: SceneCaptionElement[]
  onCreateCues: (cues: CaptionCueDraft[]) => void
  onUpdateCaption: (element: SceneCaptionElement) => void
  onDeleteCaption: (id: string) => void
  onSelectCaption: (id: string) => void
  onBeginEdit?: () => void
  onEndEdit?: () => void
}

function toSeconds(ms: number): string {
  return (ms / 1000).toFixed(2)
}

function parseSeconds(value: string): number | null {
  const parsed = Number(value.trim())

  if (value.trim() === "" || !Number.isFinite(parsed)) {
    return null
  }

  return Math.round(parsed * 1000)
}

function SecondsField({
  id,
  label,
  valueMs,
  minMs,
  maxMs,
  onChange,
  onEditStart,
  onEditEnd,
}: {
  id: string
  label: string
  valueMs: number
  minMs: number
  maxMs: number
  onChange: (valueMs: number) => void
  onEditStart?: () => void
  onEditEnd?: () => void
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const display = draft ?? toSeconds(valueMs)

  function commit(raw: string) {
    const next = parseSeconds(raw)

    if (next !== null) {
      onChange(clamp(next, minMs, maxMs))
    }

    setDraft(null)
  }

  return (
    <div className="space-y-1">
      <label
        htmlFor={id}
        className="text-[11px] font-medium text-muted-foreground"
      >
        {label}
      </label>
      <div className="relative">
        <Input
          id={id}
          type="number"
          value={display}
          min={minMs / 1000}
          max={maxMs / 1000}
          step={0.1}
          onFocus={() => {
            setDraft(toSeconds(valueMs))
            onEditStart?.()
          }}
          onChange={(event) => setDraft(event.target.value)}
          onBlur={() => {
            if (draft !== null) {
              commit(draft)
            }
            onEditEnd?.()
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.currentTarget.blur()
            } else if (event.key === "Escape") {
              setDraft(null)
              event.currentTarget.blur()
            }
          }}
          className="h-8 pr-5 text-xs"
        />
        <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-muted-foreground">
          s
        </span>
      </div>
    </div>
  )
}

/**
 * Caption Studio is a local-first cue workbench. Manual cues, transcript
 * chunking, and optional browser speech recognition all produce the same
 * `CaptionCueDraft` shape, which the editor turns into normal scene elements.
 */
export function CaptionStudioDialog({
  open,
  onOpenChange,
  sceneDurationMs,
  playheadMs,
  captions,
  onCreateCues,
  onUpdateCaption,
  onDeleteCaption,
  onSelectCaption,
  onBeginEdit,
  onEndEdit,
}: CaptionStudioDialogProps) {
  const initialStartMs = clamp(playheadMs, 0, sceneDurationMs)
  const initialEndMs = clamp(
    initialStartMs + 3000,
    initialStartMs + MIN_CLIP_DURATION_MS,
    sceneDurationMs
  )

  const [manualText, setManualText] = useState("")
  const [manualStart, setManualStart] = useState(() =>
    toSeconds(initialStartMs)
  )
  const [manualEnd, setManualEnd] = useState(() => toSeconds(initialEndMs))
  const [transcript, setTranscript] = useState("")
  const [transcriptStart, setTranscriptStart] = useState(() =>
    toSeconds(initialStartMs)
  )
  const [transcriptEnd, setTranscriptEnd] = useState(() =>
    toSeconds(sceneDurationMs)
  )
  const [error, setError] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [speechSupported] = useState(() => isCaptionSpeechSupported())
  const [isListening, setIsListening] = useState(false)
  const [interimTranscript, setInterimTranscript] = useState("")
  const [speechError, setSpeechError] = useState<string | null>(null)
  const speechSessionRef = useRef<CaptionSpeechSession | null>(null)

  const sceneSeconds = sceneDurationMs / 1000

  useEffect(() => {
    return () => {
      speechSessionRef.current?.abort()
      speechSessionRef.current = null
    }
  }, [])

  function handleAddManualCue() {
    const text = manualText.trim()

    if (!text) {
      setError("Type caption text before adding the cue.")
      return
    }

    const startMs = parseSeconds(manualStart)
    const endMs = parseSeconds(manualEnd)

    if (startMs === null || endMs === null) {
      setError("Enter a valid start and end time in seconds.")
      return
    }

    if (endMs - startMs < MIN_CLIP_DURATION_MS) {
      setError(
        `A cue must be at least ${MIN_CLIP_DURATION_MS / 1000}s long.`
      )
      return
    }

    if (startMs < 0 || endMs > sceneDurationMs) {
      setError(
        `Cue timing must stay inside the scene (0–${toSeconds(sceneDurationMs)}s).`
      )
      return
    }

    onCreateCues([{ text, startTimeMs: startMs, endTimeMs: endMs }])
    setManualText("")
    setError(null)
    setFeedback(`Added cue at ${formatTimelineSeconds(startMs)}.`)
  }

  function handleGenerateFromTranscript() {
    if (!transcript.trim()) {
      setError("Paste or dictate a transcript first.")
      return
    }

    const startMs = parseSeconds(transcriptStart)
    const endMs = parseSeconds(transcriptEnd)

    if (startMs === null || endMs === null) {
      setError("Enter a valid transcript time range.")
      return
    }

    if (endMs - startMs < MIN_CLIP_DURATION_MS) {
      setError(
        `The transcript range must be at least ${MIN_CLIP_DURATION_MS / 1000}s long.`
      )
      return
    }

    const cues = buildCaptionCuesFromTranscript(
      transcript,
      startMs,
      endMs,
      sceneDurationMs
    )

    if (cues.length === 0) {
      setError("The transcript did not contain any usable words.")
      return
    }

    onCreateCues(cues)
    setError(null)
    setFeedback(
      `Generated ${cues.length} ${cues.length === 1 ? "cue" : "cues"} from the transcript.`
    )
  }

  function handleToggleSpeech() {
    setSpeechError(null)

    if (isListening) {
      speechSessionRef.current?.stop()
      speechSessionRef.current = null
      setIsListening(false)
      setInterimTranscript("")
      return
    }

    const session = createCaptionSpeechSession({
      lang: "en-US",
      onResult: (text, isFinal) => {
        if (isFinal) {
          setTranscript((previous) =>
            previous.trim() ? `${previous.trim()} ${text}` : text
          )
          setInterimTranscript("")
        } else {
          setInterimTranscript(text)
        }
      },
      onError: (message) => {
        setSpeechError(message)
        setIsListening(false)
        speechSessionRef.current = null
      },
      onEnd: () => {
        setIsListening(false)
        setInterimTranscript("")
        speechSessionRef.current = null
      },
    })

    if (!session) {
      setSpeechError(
        "This browser does not expose the SpeechRecognition API. Type or paste the transcript instead."
      )
      return
    }

    speechSessionRef.current = session
    setIsListening(true)
    session.start()
  }

  function updateCaptionTiming(
    caption: SceneCaptionElement,
    patch: Partial<Pick<SceneCaptionElement, "startTimeMs" | "endTimeMs">>
  ) {
    const startTimeMs = clamp(
      Math.round(patch.startTimeMs ?? caption.startTimeMs ?? 0),
      0,
      sceneDurationMs - MIN_CLIP_DURATION_MS
    )
    const endTimeMs = clamp(
      Math.round(patch.endTimeMs ?? caption.endTimeMs ?? sceneDurationMs),
      startTimeMs + MIN_CLIP_DURATION_MS,
      sceneDurationMs
    )

    onUpdateCaption({ ...caption, startTimeMs, endTimeMs })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Captions className="size-4 text-amber-600" />
            Caption Studio
          </DialogTitle>
          <DialogDescription>
            Add cues at the playhead, generate cues from a transcript, or use
            your browser&apos;s speech recognition. Everything stays in this
            scene and saves with the normal Save button.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-4 space-y-4">
          <section className="rounded-lg border border-border bg-muted/15 p-3">
            <h3 className="text-xs font-semibold text-foreground">
              Add a cue manually
            </h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Start defaults to the current playhead. Timing is clamped to the
              scene duration.
            </p>

            <div className="mt-2.5 space-y-2.5">
              <Textarea
                value={manualText}
                onChange={(event) => setManualText(event.target.value)}
                rows={2}
                maxLength={2000}
                placeholder="Type the subtitle text for this cue..."
                className="min-h-14 text-xs"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <SecondsField
                  id="caption-manual-start"
                  label="Start"
                  valueMs={parseSeconds(manualStart) ?? 0}
                  minMs={0}
                  maxMs={Math.max(0, sceneDurationMs - MIN_CLIP_DURATION_MS)}
                  onChange={(valueMs) => setManualStart(toSeconds(valueMs))}
                  onEditStart={onBeginEdit}
                  onEditEnd={onEndEdit}
                />
                <SecondsField
                  id="caption-manual-end"
                  label="End"
                  valueMs={parseSeconds(manualEnd) ?? 0}
                  minMs={(parseSeconds(manualStart) ?? 0) + MIN_CLIP_DURATION_MS}
                  maxMs={sceneDurationMs}
                  onChange={(valueMs) => setManualEnd(toSeconds(valueMs))}
                  onEditStart={onBeginEdit}
                  onEditEnd={onEndEdit}
                />
              </div>

              <Button
                type="button"
                size="sm"
                onClick={handleAddManualCue}
                className="h-8 w-full gap-1.5 text-xs sm:w-auto"
              >
                <Plus className="size-3.5" />
                Add cue
              </Button>
            </div>
          </section>

          <section className="rounded-lg border border-border bg-muted/15 p-3">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
              <Sparkles className="size-3.5 text-indigo-600" />
              Generate from transcript
            </h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              Splits sentences into readable cues and distributes them across
              the chosen range. No AI model or audio file is required.
            </p>

            <div className="mt-2.5 space-y-2.5">
              {speechSupported ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    variant={isListening ? "destructive" : "outline"}
                    size="sm"
                    onClick={handleToggleSpeech}
                    className="h-8 gap-1.5 text-xs"
                  >
                    {isListening ? (
                      <MicOff className="size-3.5" />
                    ) : (
                      <Mic className="size-3.5 text-rose-600" />
                    )}
                    {isListening ? "Stop dictation" : "Dictate with browser"}
                  </Button>
                  {isListening ? (
                    <span className="flex items-center gap-1.5 text-[11px] font-medium text-rose-600">
                      <span className="size-1.5 animate-pulse rounded-full bg-rose-500" />
                      Listening…
                    </span>
                  ) : null}
                </div>
              ) : (
                <p className="rounded-md border border-amber-200 bg-amber-50 px-2 py-1.5 text-[11px] text-amber-800">
                  Browser speech recognition is not available here. Type or paste
                  the transcript below.
                </p>
              )}

              {interimTranscript ? (
                <p className="rounded-md bg-white px-2 py-1 text-[11px] text-muted-foreground italic">
                  {interimTranscript}
                </p>
              ) : null}

              {speechError ? (
                <p className="rounded-md border border-rose-200 bg-rose-50 px-2 py-1.5 text-[11px] text-rose-700">
                  {speechError}
                </p>
              ) : null}

              <Textarea
                value={transcript}
                onChange={(event) => setTranscript(event.target.value)}
                rows={4}
                maxLength={8000}
                placeholder="Paste a transcript or use dictation. Sentence punctuation helps cue boundaries."
                className="min-h-20 text-xs"
              />

              <div className="grid grid-cols-2 gap-2.5">
                <SecondsField
                  id="caption-transcript-start"
                  label="Range start"
                  valueMs={parseSeconds(transcriptStart) ?? 0}
                  minMs={0}
                  maxMs={Math.max(0, sceneDurationMs - MIN_CLIP_DURATION_MS)}
                  onChange={(valueMs) => setTranscriptStart(toSeconds(valueMs))}
                  onEditStart={onBeginEdit}
                  onEditEnd={onEndEdit}
                />
                <SecondsField
                  id="caption-transcript-end"
                  label="Range end"
                  valueMs={parseSeconds(transcriptEnd) ?? 0}
                  minMs={
                    (parseSeconds(transcriptStart) ?? 0) + MIN_CLIP_DURATION_MS
                  }
                  maxMs={sceneDurationMs}
                  onChange={(valueMs) => setTranscriptEnd(toSeconds(valueMs))}
                  onEditStart={onBeginEdit}
                  onEditEnd={onEndEdit}
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={handleGenerateFromTranscript}
                  className="h-8 gap-1.5 text-xs"
                >
                  <Sparkles className="size-3.5 text-indigo-600" />
                  Generate cues
                </Button>
                <span className="text-[10px] text-muted-foreground">
                  {sceneSeconds.toFixed(2)}s scene · starts at{" "}
                  {formatTimelineSeconds(playheadMs)}
                </span>
              </div>
            </div>
          </section>

          {error ? (
            <p className="flex items-start gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-2 text-[11px] text-rose-700">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              {error}
            </p>
          ) : null}

          {feedback ? (
            <p className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-700">
              {feedback}
            </p>
          ) : null}

          <section>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-foreground">
                Scene cues
              </h3>
              <span className="text-[10px] text-muted-foreground">
                {captions.length} {captions.length === 1 ? "cue" : "cues"} ·
                edits update the timeline immediately
              </span>
            </div>

            {captions.length === 0 ? (
              <p className="mt-2 rounded-lg border border-dashed border-border px-3 py-4 text-center text-[11px] text-muted-foreground">
                No caption cues yet. Add one above or generate from a
                transcript.
              </p>
            ) : (
              <div className="mt-2 space-y-2">
                {captions.map((caption, index) => {
                  const timingStart = caption.startTimeMs ?? 0
                  const timingEnd = caption.endTimeMs ?? sceneDurationMs

                  return (
                    <div
                      key={caption.id}
                      className="rounded-lg border border-border bg-white p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onSelectCaption(caption.id)}
                          className="rounded px-1 py-0.5 text-left text-[11px] font-semibold text-foreground outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-indigo-500/40"
                          title="Select this cue on the canvas and timeline"
                        >
                          Cue {index + 1} ·{" "}
                          {formatTimelineSeconds(timingStart)}–
                          {formatTimelineSeconds(timingEnd)}
                        </button>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-xs"
                          aria-label={`Delete cue ${index + 1}`}
                          title="Delete cue"
                          onClick={() => onDeleteCaption(caption.id)}
                          className="text-rose-600 hover:text-rose-700"
                        >
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>

                      <Textarea
                        value={caption.text}
                        onChange={(event) =>
                          onUpdateCaption({
                            ...caption,
                            text: event.target.value,
                          })
                        }
                        onFocus={onBeginEdit}
                        onBlur={onEndEdit}
                        rows={2}
                        maxLength={2000}
                        aria-label={`Cue ${index + 1} text`}
                        className="mt-1.5 min-h-12 text-xs"
                      />

                      <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                        <SecondsField
                          id={`caption-cue-start-${caption.id}`}
                          label="Start"
                          valueMs={timingStart}
                          minMs={0}
                          maxMs={Math.max(
                            0,
                            timingEnd - MIN_CLIP_DURATION_MS
                          )}
                          onChange={(valueMs) =>
                            updateCaptionTiming(caption, {
                              startTimeMs: valueMs,
                            })
                          }
                          onEditStart={onBeginEdit}
                          onEditEnd={onEndEdit}
                        />
                        <SecondsField
                          id={`caption-cue-end-${caption.id}`}
                          label="End"
                          valueMs={timingEnd}
                          minMs={timingStart + MIN_CLIP_DURATION_MS}
                          maxMs={sceneDurationMs}
                          onChange={(valueMs) =>
                            updateCaptionTiming(caption, {
                              endTimeMs: valueMs,
                            })
                          }
                          onEditStart={onBeginEdit}
                          onEditEnd={onEndEdit}
                        />
                        <div className="space-y-1">
                          <label
                            htmlFor={`caption-cue-style-${caption.id}`}
                            className="text-[11px] font-medium text-muted-foreground"
                          >
                            Style
                          </label>
                          <select
                            id={`caption-cue-style-${caption.id}`}
                            value={caption.animationStyle}
                            onChange={(event) =>
                              onUpdateCaption({
                                ...caption,
                                animationStyle: event.target
                                  .value as SceneCaptionElement["animationStyle"],
                              })
                            }
                            className="h-8 w-full rounded-lg border border-input bg-transparent px-2 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
                          >
                            {CAPTION_ANIMATION_STYLES.map((option) => (
                              <option key={option.value} value={option.value}>
                                {option.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div className="space-y-1">
                          <label
                            htmlFor={`caption-cue-color-${caption.id}`}
                            className="text-[11px] font-medium text-muted-foreground"
                          >
                            Text color
                          </label>
                          <div className="flex h-8 items-center gap-2 rounded-lg border border-input px-2">
                            <input
                              id={`caption-cue-color-${caption.id}`}
                              type="color"
                              value={caption.color}
                              onFocus={onBeginEdit}
                              onBlur={onEndEdit}
                              onChange={(event) =>
                                onUpdateCaption({
                                  ...caption,
                                  color: event.target.value.toLowerCase(),
                                })
                              }
                              className="size-4 shrink-0 cursor-pointer rounded border-0 bg-transparent p-0"
                            />
                            <span className="truncate font-mono text-[10px] text-muted-foreground uppercase">
                              {caption.color}
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </section>
        </div>

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
