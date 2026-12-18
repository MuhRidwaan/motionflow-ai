"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import gsap from "gsap"
import { Pause, Play, Search, Sparkles, Users } from "lucide-react"

import { CanvasCharacter } from "@/components/dashboard/canvas-character"
import { Badge } from "@/components/ui/badge"
import { Button, buttonVariants } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import {
  CHARACTER_CAST,
  CHARACTER_EFFECT_OPTIONS,
  CHARACTER_EXPRESSION_OPTIONS,
  CHARACTER_FACING_OPTIONS,
  CHARACTER_POSE_OPTIONS,
} from "@/lib/characters"
import type {
  CharacterEffect,
  CharacterExpression,
  CharacterFacing,
  CharacterId,
  CharacterPose,
} from "@/lib/database/types"

type CharacterStyleFilter = "all" | "stickman" | "rid-cartoon" | "blocky"

const STYLE_FILTERS: ReadonlyArray<{
  value: CharacterStyleFilter
  label: string
}> = [
  { value: "all", label: "Semua" },
  { value: "stickman", label: "Stickman" },
  { value: "rid-cartoon", label: "Kartun" },
  { value: "blocky", label: "Blocky" },
]

export function CharactersView() {
  const [selectedId, setSelectedId] = useState<CharacterId>("raka")
  const [pose, setPose] = useState<CharacterPose>("lambai")
  const [expression, setExpression] = useState<CharacterExpression>("senang")
  const [facing, setFacing] = useState<CharacterFacing>("front")
  const [effect, setEffect] = useState<CharacterEffect>("kilau")
  const [talking, setTalking] = useState(true)
  const [playing, setPlaying] = useState(true)
  const [playheadMs, setPlayheadMs] = useState(0)
  const [styleFilter, setStyleFilter] = useState<CharacterStyleFilter>("all")
  const [query, setQuery] = useState("")

  useEffect(() => {
    if (!playing) {
      return
    }

    let last = performance.now()
    let elapsed = 0

    function tick() {
      const now = performance.now()
      const delta = Math.max(0, now - last)
      last = now
      elapsed += delta
      setPlayheadMs(elapsed)
    }

    gsap.ticker.add(tick)
    return () => {
      gsap.ticker.remove(tick)
    }
  }, [playing])

  const activeCharacter =
    CHARACTER_CAST.find((item) => item.id === selectedId) ?? CHARACTER_CAST[0]

  const normalizedQuery = query.trim().toLowerCase()
  const filteredCast = CHARACTER_CAST.filter((character) => {
    if (styleFilter !== "all" && character.style !== styleFilter) {
      return false
    }
    if (!normalizedQuery) {
      return true
    }
    return (
      character.name.toLowerCase().includes(normalizedQuery) ||
      character.role.toLowerCase().includes(normalizedQuery)
    )
  })

  function handleStyleFilter(next: CharacterStyleFilter) {
    setStyleFilter(next)
    if (next === "all" || activeCharacter.style === next) {
      return
    }
    const firstMatch = CHARACTER_CAST.find((item) => item.style === next)
    if (firstMatch) {
      setSelectedId(firstMatch.id)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">
              Characters
            </h1>
            <Badge variant="indigo">
              <Users />
              {CHARACTER_CAST.length} presets
            </Badge>
          </div>
          <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
            Animated 2D stickman and cartoon characters ready for AI-generated
            scenes and manual Scene Editor layers. Preview poses, expressions,
            talking mouth sync, and comic effects below.
          </p>
        </div>

        <Link
          href="/dashboard/create"
          className={buttonVariants({ size: "lg", className: "h-9 gap-1.5 px-3" })}
        >
          <Sparkles className="size-4" />
          Create with AI
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-4">
          <Card className="bg-white p-5">
            <div className="flex items-center justify-between gap-3 border-b border-border/70 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-foreground">
                  {activeCharacter.name}
                </h2>
                <p className="text-xs text-muted-foreground">
                  {activeCharacter.role}
                </p>
              </div>
              <Button
                type="button"
                size="sm"
                variant={playing ? "outline" : "default"}
                onClick={() => setPlaying((value) => !value)}
                className="h-8 gap-1.5 text-xs"
              >
                {playing ? (
                  <Pause className="size-3.5" />
                ) : (
                  <Play className="size-3.5" />
                )}
                {playing ? "Pause motion" : "Play motion"}
              </Button>
            </div>

            <div className="mt-4 flex h-72 items-center justify-center rounded-xl border border-slate-200 bg-gradient-to-b from-sky-50 to-slate-100 p-4">
              <div className="h-full w-56">
                <CanvasCharacter
                  characterId={selectedId}
                  pose={pose}
                  expression={expression}
                  facing={facing}
                  effect={effect}
                  talking={talking}
                  playheadMs={playheadMs}
                />
              </div>
            </div>
          </Card>

          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5">
              {STYLE_FILTERS.map((item) => {
                const isActive = styleFilter === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    onClick={() => handleStyleFilter(item.value)}
                    aria-pressed={isActive}
                    className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                      isActive
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-border bg-white text-muted-foreground hover:border-indigo-300 hover:text-foreground"
                    }`}
                  >
                    {item.label}
                  </button>
                )
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari nama atau peran..."
                aria-label="Cari karakter"
                className="h-8 w-full rounded-lg border border-input bg-white pr-2.5 pl-8 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
              />
            </div>
          </div>

          {filteredCast.length > 0 ? (
            <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-4">
              {filteredCast.map((character, index) => {
                const isSelected = character.id === selectedId
                return (
                  <button
                    key={character.id}
                    type="button"
                    onClick={() => setSelectedId(character.id)}
                    aria-pressed={isSelected}
                    className={`flex flex-col items-center rounded-xl border bg-white p-3 text-center transition-all hover:border-indigo-300 ${
                      isSelected
                        ? "border-indigo-500 ring-2 ring-indigo-500/20"
                        : "border-border"
                    }`}
                  >
                    <div className="h-28 w-24">
                      <CanvasCharacter
                        characterId={character.id}
                        pose="diam"
                        expression="senang"
                        facing="front"
                        effect="none"
                        talking={false}
                        playheadMs={playheadMs}
                        seed={index}
                      />
                    </div>
                    <p className="mt-2 text-xs font-semibold text-foreground">
                      {character.name}
                    </p>
                    <p className="mt-0.5 line-clamp-2 text-[10px] text-muted-foreground">
                      {character.role}
                    </p>
                  </button>
                )
              })}
            </div>
          ) : (
            <Card className="bg-white p-6 text-center">
              <p className="text-sm font-medium text-foreground">
                Tidak ada karakter yang cocok.
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Coba ubah filter gaya atau kata pencarian.
              </p>
            </Card>
          )}
        </div>

        <Card className="h-fit space-y-4 bg-white p-5">
          <h2 className="text-sm font-semibold text-foreground">
            Customize preview
          </h2>

          <div className="space-y-1.5">
            <label
              htmlFor="gallery-pose"
              className="text-xs font-medium text-foreground"
            >
              Pose
            </label>
            <select
              id="gallery-pose"
              value={pose}
              onChange={(event) => setPose(event.target.value as CharacterPose)}
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_POSE_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gallery-expression"
              className="text-xs font-medium text-foreground"
            >
              Expression
            </label>
            <select
              id="gallery-expression"
              value={expression}
              onChange={(event) =>
                setExpression(event.target.value as CharacterExpression)
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_EXPRESSION_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gallery-facing"
              className="text-xs font-medium text-foreground"
            >
              Facing
            </label>
            <select
              id="gallery-facing"
              value={facing}
              onChange={(event) =>
                setFacing(event.target.value as CharacterFacing)
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_FACING_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="gallery-effect"
              className="text-xs font-medium text-foreground"
            >
              Comic effect
            </label>
            <select
              id="gallery-effect"
              value={effect}
              onChange={(event) =>
                setEffect(event.target.value as CharacterEffect)
              }
              className="h-8 w-full rounded-lg border border-input bg-transparent px-2.5 text-xs font-medium shadow-xs outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25"
            >
              {CHARACTER_EFFECT_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-pressed={talking}
            onClick={() => setTalking((value) => !value)}
            className="h-8 w-full justify-start text-xs"
          >
            {talking
              ? "Talking mouth animation: on"
              : "Talking mouth animation: off"}
          </Button>
        </Card>
      </div>
    </div>
  )
}
