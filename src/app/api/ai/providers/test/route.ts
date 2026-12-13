import { connection } from "next/server"
import { z } from "zod"

import { AiPlanError, testAiProvider } from "@/lib/ai/llm-plan"

const bodySchema = z.object({
  provider: z.enum(["openrouter", "gemini", "deepseek"]),
  apiKey: z.string().trim().min(8).max(512).optional(),
  model: z.string().trim().min(1).max(120).optional(),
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
    return Response.json(
      { error: parsed.error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    )
  }

  try {
    return Response.json(await testAiProvider(parsed.data), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    if (error instanceof AiPlanError) {
      return Response.json({ error: error.message }, { status: error.status })
    }

    console.error("[ai/providers/test]", error)

    return Response.json(
      { error: "The provider test failed." },
      { status: 500 }
    )
  }
}
