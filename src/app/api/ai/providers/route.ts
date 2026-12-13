import { connection } from "next/server"
import { ZodError, z } from "zod"

import {
  AiProviderStoreError,
  getAiProviderList,
  removeAiProviderKey,
  saveAiProvider,
} from "@/lib/ai/provider-store"

const providerIdSchema = z.enum(["openrouter", "gemini", "deepseek"])

const modelSchema = z
  .string()
  .trim()
  .min(1)
  .max(120)
  .regex(
    /^[A-Za-z0-9._:/-]+$/,
    "Model names may only contain letters, numbers, dots, dashes, slashes, colons, and underscores."
  )

const apiKeySchema = z
  .string()
  .trim()
  .min(8, "That API key looks too short.")
  .max(512, "That API key looks too long.")
  .refine((value) => !/\s/.test(value), "API keys cannot contain spaces.")

const saveSchema = z
  .object({
    provider: providerIdSchema,
    apiKey: apiKeySchema.optional(),
    model: modelSchema.optional(),
  })
  .refine((value) => Boolean(value.apiKey || value.model), {
    message: "Provide an API key or a model name.",
    path: ["apiKey"],
  })

function jsonError(error: unknown): Response {
  if (error instanceof AiProviderStoreError) {
    return Response.json({ error: error.message }, { status: error.status })
  }

  if (error instanceof ZodError) {
    return Response.json(
      { error: error.issues[0]?.message ?? "Invalid request." },
      { status: 400 }
    )
  }

  console.error("[ai/providers]", error)

  return Response.json(
    { error: "The provider settings could not be updated." },
    { status: 500 }
  )
}

export async function GET() {
  await connection()

  try {
    return Response.json(await getAiProviderList(), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    return jsonError(error)
  }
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

  const parsed = saveSchema.safeParse(body)

  if (!parsed.success) {
    return Response.json(
      {
        error:
          parsed.error.issues[0]?.message ?? "The provider settings are invalid.",
      },
      { status: 400 }
    )
  }

  try {
    await saveAiProvider(parsed.data)

    return Response.json(await getAiProviderList(), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    return jsonError(error)
  }
}

export async function DELETE(request: Request) {
  await connection()

  const url = new URL(request.url)
  const provider = providerIdSchema.safeParse(url.searchParams.get("provider"))
  const keyId = url.searchParams.get("keyId")?.trim()

  if (!provider.success || !keyId) {
    return Response.json(
      { error: "A provider and keyId are required." },
      { status: 400 }
    )
  }

  try {
    await removeAiProviderKey(provider.data, keyId)

    return Response.json(await getAiProviderList(), {
      headers: { "Cache-Control": "no-store" },
    })
  } catch (error) {
    return jsonError(error)
  }
}
