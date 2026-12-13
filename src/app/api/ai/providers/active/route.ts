import { connection } from "next/server"
import { ZodError, z } from "zod"

import {
  AiProviderStoreError,
  getAiProviderList,
  setActiveAiProvider,
} from "@/lib/ai/provider-store"

const bodySchema = z.object({
  provider: z.enum(["openrouter", "gemini", "deepseek"]),
})

export async function POST(request: Request) {
  await connection()

  let body: unknown

  try {
    body = await request.json()
  } catch {
    return Response.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    )
  }

  const parsed = bodySchema.safeParse(body)

  if (!parsed.success) {
    return Response.json({ error: "Unknown provider." }, { status: 400 })
  }

  try {
    await setActiveAiProvider(parsed.data.provider)

    return Response.json(await getAiProviderList(), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    if (error instanceof AiProviderStoreError) {
      return Response.json({ error: error.message }, { status: error.status })
    }

    if (error instanceof ZodError) {
      return Response.json({ error: "Unknown provider." }, { status: 400 })
    }

    console.error("[ai/providers/active]", error)

    return Response.json(
      { error: "The active provider could not be changed." },
      { status: 500 }
    )
  }
}
