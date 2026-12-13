"use client"

import { useCallback, useEffect, useState } from "react"
import {
  Check,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Zap,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { invalidateAiPlanEngineStatus } from "@/lib/ai/ai-generation"

interface ProviderKeyView {
  id: string
  label: string
  hint: string
  source: "settings" | "env"
}

interface ProviderView {
  id: string
  label: string
  description: string
  docsUrl: string
  defaultModel: string
  model: string
  configured: boolean
  active: boolean
  envConfigured: boolean
  keys: ProviderKeyView[]
}

interface ProviderListResponse {
  providers: ProviderView[]
  activeProvider: string | null
}

interface ProviderTestResponse {
  ok: boolean
  model: string
  results: Array<{
    hint: string
    ok: boolean
    message: string
  }>
}

interface ProviderDraft {
  apiKey: string
  model: string
}

type Notice = { kind: "ok" | "error" | "info"; text: string }

function payloadError(payload: unknown): string | null {
  if (
    typeof payload === "object" &&
    payload !== null &&
    "error" in payload &&
    typeof (payload as { error?: unknown }).error === "string"
  ) {
    return (payload as { error: string }).error
  }

  return null
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong."
}

function isProviderList(payload: unknown): payload is ProviderListResponse {
  return (
    typeof payload === "object" &&
    payload !== null &&
    Array.isArray((payload as { providers?: unknown }).providers)
  )
}

async function requestProviderList(
  url: string,
  init?: RequestInit
): Promise<ProviderListResponse> {
  const response = await fetch(url, {
    cache: "no-store",
    ...init,
  })
  const payload: unknown = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(payloadError(payload) ?? `Request failed (${response.status}).`)
  }

  if (!isProviderList(payload)) {
    throw new Error("The server returned an unexpected response.")
  }

  return payload
}

export function AiProviderSettings() {
  const [data, setData] = useState<ProviderListResponse | null>(null)
  const [drafts, setDrafts] = useState<Record<string, ProviderDraft>>({})
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)
  const [notices, setNotices] = useState<Record<string, Notice>>({})

  const syncDrafts = useCallback((next: ProviderListResponse) => {
    setDrafts((current) => {
      const updated: Record<string, ProviderDraft> = {}

      for (const provider of next.providers) {
        updated[provider.id] = current[provider.id] ?? {
          apiKey: "",
          model: provider.model,
        }
      }

      return updated
    })
  }, [])

  const load = async () => {
    setLoading(true)
    setLoadError(null)

    try {
      const next = await requestProviderList("/api/ai/providers")
      setData(next)
      syncDrafts(next)
    } catch (error) {
      setLoadError(errorMessage(error))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true

    requestProviderList("/api/ai/providers")
      .then((next) => {
        if (!active) {
          return
        }

        setData(next)
        syncDrafts(next)
      })
      .catch((error: unknown) => {
        if (active) {
          setLoadError(errorMessage(error))
        }
      })
      .finally(() => {
        if (active) {
          setLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [syncDrafts])

  const setNotice = (providerId: string, notice: Notice | null) => {
    setNotices((current) => {
      const updated = { ...current }

      if (notice) {
        updated[providerId] = notice
      } else {
        delete updated[providerId]
      }

      return updated
    })
  }

  const applyList = (next: ProviderListResponse) => {
    setData(next)
    syncDrafts(next)
    invalidateAiPlanEngineStatus()
  }

  const saveProvider = async (provider: ProviderView) => {
    const draft = drafts[provider.id] ?? { apiKey: "", model: provider.model }
    const apiKey = draft.apiKey.trim()
    const model = draft.model.trim()

    setBusy(`save:${provider.id}`)
    setNotice(provider.id, null)

    try {
      const next = await requestProviderList("/api/ai/providers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: provider.id,
          ...(apiKey ? { apiKey } : {}),
          ...(model ? { model } : {}),
        }),
      })

      applyList(next)
      setDrafts((current) => ({
        ...current,
        [provider.id]: { apiKey: "", model },
      }))
      setNotice(provider.id, {
        kind: "ok",
        text: apiKey ? "Key saved." : "Model saved.",
      })
    } catch (error) {
      setNotice(provider.id, { kind: "error", text: errorMessage(error) })
    } finally {
      setBusy(null)
    }
  }

  const removeKey = async (provider: ProviderView, keyId: string) => {
    setBusy(`remove:${provider.id}:${keyId}`)
    setNotice(provider.id, null)

    try {
      const next = await requestProviderList(
        `/api/ai/providers?provider=${encodeURIComponent(
          provider.id
        )}&keyId=${encodeURIComponent(keyId)}`,
        { method: "DELETE" }
      )

      applyList(next)
      setNotice(provider.id, { kind: "ok", text: "Key removed." })
    } catch (error) {
      setNotice(provider.id, { kind: "error", text: errorMessage(error) })
    } finally {
      setBusy(null)
    }
  }

  const activateProvider = async (provider: ProviderView) => {
    setBusy(`activate:${provider.id}`)
    setNotice(provider.id, null)

    try {
      const next = await requestProviderList("/api/ai/providers/active", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ provider: provider.id }),
      })

      applyList(next)
      setNotice(provider.id, {
        kind: "ok",
        text: `${provider.label} is now the active provider.`,
      })
    } catch (error) {
      setNotice(provider.id, { kind: "error", text: errorMessage(error) })
    } finally {
      setBusy(null)
    }
  }

  const testProvider = async (provider: ProviderView) => {
    const draft = drafts[provider.id]
    const manualKey = draft?.apiKey.trim()

    setBusy(`test:${provider.id}`)
    setNotice(provider.id, null)

    try {
      const response = await fetch("/api/ai/providers/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          provider: provider.id,
          ...(manualKey ? { apiKey: manualKey } : {}),
          ...(draft?.model ? { model: draft.model.trim() } : {}),
        }),
      })
      const payload: unknown = await response.json().catch(() => null)

      if (!response.ok) {
        throw new Error(
          payloadError(payload) ?? `Request failed (${response.status}).`
        )
      }

      const result = payload as ProviderTestResponse
      const lines = result.results.map(
        (entry) => `${entry.hint}: ${entry.ok ? "OK" : entry.message}`
      )

      setNotice(provider.id, {
        kind: result.ok ? "ok" : "error",
        text: lines.join("\n") || "No keys to test.",
      })
    } catch (error) {
      setNotice(provider.id, { kind: "error", text: errorMessage(error) })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-2 border-b border-border p-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold tracking-tight">
            <ShieldCheck className="size-4 text-indigo-600" />
            AI providers
          </h2>
          <p className="max-w-2xl text-xs text-muted-foreground">
            Add several keys so free quotas can be rotated. The active provider
            is used for every new AI generation, and when a key runs out the
            next key of that provider is tried automatically.
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => void load()}
          disabled={loading}
          className="shrink-0"
        >
          <RefreshCw className={loading ? "animate-spin" : undefined} />
          Refresh
        </Button>
      </div>

      {loadError ? (
        <div className="space-y-3 p-5">
          <p className="text-xs text-destructive">{loadError}</p>
          <Button type="button" size="sm" variant="outline" onClick={() => void load()}>
            Try again
          </Button>
        </div>
      ) : loading && !data ? (
        <div className="flex items-center gap-2 p-5 text-xs text-muted-foreground">
          <Loader2 className="size-4 animate-spin" />
          Loading providers…
        </div>
      ) : (
        <div className="grid gap-4 p-5 lg:grid-cols-2">
          {data?.providers.map((provider) => {
            const draft = drafts[provider.id] ?? {
              apiKey: "",
              model: provider.model,
            }
            const modelDirty = draft.model.trim() !== provider.model
            const canSave =
              !busy && (draft.apiKey.trim().length > 0 || modelDirty)
            const notice = notices[provider.id]

            return (
              <div
                key={provider.id}
                className="flex flex-col rounded-lg border border-border p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-semibold">
                        {provider.label}
                      </span>
                      {provider.active ? (
                        <Badge variant="success">
                          <Check />
                          Active
                        </Badge>
                      ) : provider.configured ? (
                        <Badge variant="muted">Ready</Badge>
                      ) : (
                        <Badge variant="outline">No key</Badge>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {provider.description}
                    </p>
                    <a
                      href={provider.docsUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-indigo-600 hover:underline"
                    >
                      Get an API key
                      <ExternalLink className="size-3" />
                    </a>
                  </div>
                </div>

                <div className="mt-3 space-y-1.5">
                  <label
                    htmlFor={`ai-provider-model-${provider.id}`}
                    className="text-[11px] font-medium text-muted-foreground"
                  >
                    Model
                  </label>
                  <Input
                    id={`ai-provider-model-${provider.id}`}
                    value={draft.model}
                    onChange={(event) =>
                      setDrafts((current) => ({
                        ...current,
                        [provider.id]: { ...draft, model: event.target.value },
                      }))
                    }
                    placeholder={provider.defaultModel}
                    spellCheck={false}
                    className="h-8 text-xs"
                  />
                </div>

                <div className="mt-2 space-y-1.5">
                  <label
                    htmlFor={`ai-provider-key-${provider.id}`}
                    className="text-[11px] font-medium text-muted-foreground"
                  >
                    API key
                  </label>
                  <div className="flex gap-2">
                    <Input
                      id={`ai-provider-key-${provider.id}`}
                      type="password"
                      value={draft.apiKey}
                      onChange={(event) =>
                        setDrafts((current) => ({
                          ...current,
                          [provider.id]: { ...draft, apiKey: event.target.value },
                        }))
                      }
                      placeholder={
                        provider.configured
                          ? "Add another key"
                          : "Paste API key"
                      }
                      autoComplete="off"
                      spellCheck={false}
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => void saveProvider(provider)}
                      disabled={!canSave}
                      className="shrink-0"
                    >
                      {busy === `save:${provider.id}` ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Plus />
                      )}
                      Save
                    </Button>
                  </div>
                </div>

                {provider.keys.length > 0 ? (
                  <ul className="mt-3 space-y-1">
                    {provider.keys.map((key) => (
                      <li
                        key={key.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/40 px-2 py-1"
                      >
                        <span className="flex min-w-0 items-center gap-1.5 text-[11px] text-muted-foreground">
                          <KeyRound className="size-3 shrink-0" />
                          <span className="font-mono">{key.hint}</span>
                          <span className="truncate">{key.label}</span>
                          {key.source === "env" ? (
                            <Badge
                              variant="outline"
                              className="px-1.5 py-0 text-[9px]"
                            >
                              .env
                            </Badge>
                          ) : null}
                        </span>
                        {key.source === "settings" ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            aria-label={`Remove ${key.label}`}
                            title="Remove key"
                            onClick={() => void removeKey(provider, key.id)}
                            disabled={Boolean(busy)}
                          >
                            <Trash2 className="size-3" />
                          </Button>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    variant={provider.active ? "secondary" : "outline"}
                    size="sm"
                    onClick={() => void activateProvider(provider)}
                    disabled={
                      Boolean(busy) || provider.active || !provider.configured
                    }
                  >
                    <Zap />
                    {provider.active ? "In use" : "Use this provider"}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => void testProvider(provider)}
                    disabled={
                      Boolean(busy) ||
                      (!provider.configured && !draft.apiKey.trim())
                    }
                  >
                    {busy === `test:${provider.id}` ? (
                      <Loader2 className="animate-spin" />
                    ) : (
                      <RefreshCw />
                    )}
                    Test key
                  </Button>
                </div>

                {notice ? (
                  <p
                    className={
                      notice.kind === "error"
                        ? "mt-2 whitespace-pre-line text-[11px] text-destructive"
                        : "mt-2 whitespace-pre-line text-[11px] text-emerald-600 dark:text-emerald-400"
                    }
                  >
                    {notice.text}
                  </p>
                ) : null}
              </div>
            )
          })}
        </div>
      )}

      <div className="border-t border-border bg-muted/30 px-5 py-3">
        <p className="text-[11px] leading-relaxed text-muted-foreground">
          Keys are saved to <code className="font-mono">.data/ai-providers.json</code>{" "}
          on the machine running the app and are never sent back to the browser.
          Only a masked hint is shown here. Keys from{" "}
          <code className="font-mono">.env.local</code> appear automatically and
          cannot be removed from this page.
        </p>
      </div>
    </Card>
  )
}
