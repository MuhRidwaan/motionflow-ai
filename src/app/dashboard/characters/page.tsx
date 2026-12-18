import type { Metadata } from "next"

import { CharactersView } from "@/components/dashboard/characters-view"

export const metadata: Metadata = {
  title: "Characters",
}

export default function CharactersPage() {
  return <CharactersView />
}
