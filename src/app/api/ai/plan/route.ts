import { connection } from "next/server"
import { ZodError } from "zod"

import { aiGenerationRequestSchema } from "@/lib/ai/ai-generation"
import {
  AiPlanError,
  getAiPlanProviderStatus,
  requestAiPlan,
} from "@/lib/ai/llm-plan"

/**
 * Server-side proxy for the AI planner.
 *
 * The provider key stays on the server. The browser only learns whether a
 * provider is configured, and receives plans that already passed Zod
 * validation.
 */
export async function GET() {
  await connection()

  return Response.json(await getAiPlanProviderStatus(), {
    headers: { "Cache-Control": "no-store" },
  })
}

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

  const parsed = aiGenerationRequestSchema.safeParse(body)

  if (!parsed.success) {
    return Response.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "The AI request is not valid.",
      },
      { status: 400 }
    )
  }

  const status = await getAiPlanProviderStatus()

  if (!status.configured) {
    return Response.json(
      {
        error:
          "No AI provider is configured. Add a key in Settings, or set OPENROUTER_API_KEY / GEMINI_API_KEY in .env.local.",
        ...status,
      },
      { status: 503 }
    )
  }

  try {
    const { plan, model, provider } = await requestAiPlan(parsed.data)

    return Response.json(
      { plan, provider, model },
      { headers: { "Cache-Control": "no-store" } }
    )
  } catch (error) {
    if (error instanceof AiPlanError) {
      return Response.json({ error: error.message }, { status: error.status })
    }

    if (error instanceof ZodError) {
      return Response.json(
        {
          error:
            error.issues[0]?.message ??
            "The AI plan did not match the expected schema.",
        },
        { status: 422 }
      )
    }

    return Response.json(
      { error: "The AI planner failed. Please try again." },
      { status: 500 }
    )
  }
}
