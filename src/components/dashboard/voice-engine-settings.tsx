"use client"

import { useState } from "react"
import { AudioLines, Loader2, Play, Trash2, Volume2 } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  deletePiperVoiceCache,
  getPiperEngineStatus,
  PIPER_DEFAULT_VOICE_LABEL,
  synthesizePiperPreview,
} from "@/lib/ai/piper-tts"

type Status =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; cached: boolean; voiceId: string }
  | { kind: "error"; message: string }

export function VoiceEngineSettings() {
  const [status, setStatus] = useState<Status>({ kind: "idle" })
  const [previewUrl, setPreviewUrl] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const checkStatus = async () => {
    setStatus({ kind: "loading" })
    setNotice(null)

    try {
      const result = await getPiperEngineStatus()
      setStatus({ kind: "ok", ...result })
    } catch (error) {
      setStatus({
        kind: "error",
        message: error instanceof Error ? error.message : "Status check failed.",
      })
    }
  }

  const playPreview = async () => {
    setBusy("preview")
    setNotice(null)

    try {
      const url = await synthesizePiperPreview(
        "Halo! Ini contoh suara narasi dari MotionFlow."
      )

      setPreviewUrl((current) => {
        if (current) {
          URL.revokeObjectURL(current)
        }

        return url
      })
      const audio = new Audio(url)
      await audio.play()
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Preview synthesis failed."
      )
    } finally {
      setBusy(null)
    }
  }

  const clearCache = async () => {
    setBusy("clear")
    setNotice(null)

    try {
      const removed = await deletePiperVoiceCache()

      setStatus((current) =>
        current.kind === "ok" ? { ...current, cached: false } : current
      )
      setNotice(
        removed
          ? "Downloaded voice model files were removed from this device."
          : "No downloaded voice model was found on this device."
      )
    } catch (error) {
      setNotice(
        error instanceof Error ? error.message : "Cache removal failed."
      )
    } finally {
      setBusy(null)
    }
  }

  const cached = status.kind === "ok" ? status.cached : null

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-border p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <AudioLines className="size-4 text-indigo-600" />
            Voice engine
          </h2>
          <p className="max-w-2xl text-xs text-muted-foreground">
            Narration audio is synthesized with a neural Piper voice directly in
            your browser. Free and offline-friendly: the Indonesian voice model
            (~63&nbsp;MB) is downloaded once and cached on this device, and no
            API key or tokens are ever used.
          </p>
        </div>
        <Badge variant="success">Free · offline</Badge>
      </div>

      <div className="grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
        <div className="space-y-1.5">
          <label
            htmlFor="voice-engine-voice-id"
            className="text-[11px] font-medium text-muted-foreground"
          >
            Voice model
          </label>
          <Input
            id="voice-engine-voice-id"
            value={PIPER_DEFAULT_VOICE_LABEL}
            readOnly
            className="h-8 text-xs"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => void checkStatus()}
            disabled={busy !== null}
          >
            {status.kind === "loading" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Volume2 />
            )}
            Check status
          </Button>
          <Button
            type="button"
            size="sm"
            onClick={() => void playPreview()}
            disabled={busy !== null}
          >
            {busy === "preview" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Play />
            )}
            Test voice
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => void clearCache()}
            disabled={busy !== null}
          >
            {busy === "clear" ? (
              <Loader2 className="animate-spin" />
            ) : (
              <Trash2 />
            )}
            Remove model
          </Button>
        </div>
      </div>

      {status.kind === "ok" ? (
        <div className="space-y-2 px-5 pb-3">
          <p className="text-[11px] text-muted-foreground">
            Voice model {status.voiceId} is{" "}
            {cached
              ? "already downloaded and cached on this device."
              : "not downloaded yet; the first voiceover will fetch it once."}
          </p>
          {previewUrl ? (
            <audio
              controls
              src={previewUrl}
              className="h-8 w-full"
              preload="none"
            />
          ) : null}
        </div>
      ) : null}

      {notice ? (
        <p className="px-5 pb-5 text-[11px] text-destructive">{notice}</p>
      ) : null}
    </Card>
  )
}
