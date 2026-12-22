import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { experimental_decide } from 'ai'
import type { LanguageModel } from 'ai'
import type { ChatMode } from '../contracts'

export const flashModel = 'gemini-3.8-flash'
export const flashLiteModel = 'gemini-3.1-flash-lite'
export const decisionModel = 'gemini-decision-2'

type Settings = Readonly<Record<string, string | undefined>>

export type GeminiChoiceQuestion = {
  instructions: string
  criteria: Record<string, string>
}

export function chatMode(env: Settings = process.env): ChatMode {
  if (env.PA_CHAT_PROVIDER === 'inkling') return env.TINKER_API_KEY?.trim() ? 'inkling' : 'local'
  return env.GEMINI_API_KEY?.trim() ? 'gemini' : 'local'
}

// AI SDK 7 sends plain `google/...` strings through AI Gateway and authenticates
// with AI_GATEWAY_API_KEY or the Vercel OIDC token from the request context.
export function usesGateway(env: Settings = process.env): boolean {
  return Boolean(env.VERCEL_OIDC_TOKEN?.trim() || env.AI_GATEWAY_API_KEY?.trim() || env.VERCEL === '1')
}

function googleClient(env: Settings = process.env) {
  return createGoogleGenerativeAI({ apiKey: env.GEMINI_API_KEY })
}

export function geminiLanguageModel(modelId: string, env: Settings = process.env): LanguageModel {
  if (usesGateway(env)) return `google/${modelId}`
  return googleClient(env)(modelId)
}

export function geminiProviderOptions(
  extra?: { google: { thinkingConfig: { thinkingLevel: 'minimal' } } },
  env: Settings = process.env,
) {
  if (!usesGateway(env)) return extra
  const apiKey = env.GEMINI_API_KEY?.trim()
  return {
    ...extra,
    gateway: {
      only: ['google'],
      ...(apiKey ? { byok: { google: [{ apiKey }] } } : {}),
    },
  }
}

export function googleSearchTool(env: Settings = process.env) {
  return googleClient(env).tools.googleSearch({})
}

export async function geminiChoiceDecision(
  input: string,
  questions: Record<string, GeminiChoiceQuestion>,
  signal: AbortSignal,
  env: Settings = process.env,
): Promise<{ answers: Record<string, string>; inputTokens: number } | undefined> {
  const key = env.GEMINI_API_KEY?.trim()
  if (!key) return
  if (usesGateway(env)) {
    const result = await experimental_decide({
      model: `google/${decisionModel}`,
      state: input,
      questions: Object.fromEntries(
        Object.entries(questions).map(([name, question]) => [
          name,
          { type: 'choice' as const, instructions: question.instructions, criteria: question.criteria },
        ]),
      ),
      maxRetries: 0,
      abortSignal: signal,
      providerOptions: geminiProviderOptions(undefined, env),
    })
    const answers: Record<string, string> = {}
    for (const [name, answer] of Object.entries(result.answers)) {
      if (answer && typeof answer === 'object' && 'choice' in answer && typeof answer.choice === 'string')
        answers[name] = answer.choice
    }
    const inputTokens = result.usage.inputTokens
    if (inputTokens == null) return
    return { answers, inputTokens }
  }
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/decisions', {
    method: 'POST',
    redirect: 'error',
    headers: { 'x-goog-api-key': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: decisionModel,
      input,
      questions: Object.fromEntries(
        Object.entries(questions).map(([name, question]) => [
          name,
          { type: 'choice', instructions: question.instructions, criteria: question.criteria },
        ]),
      ),
    }),
    signal,
  })
  if (!response.ok) return
  const payload = (await response.json()) as {
    answers?: Record<string, { type?: string; choice?: string }>
    usage?: { total_input_tokens?: number }
  }
  const inputTokens = payload.usage?.total_input_tokens
  if (typeof inputTokens !== 'number' || !Number.isInteger(inputTokens) || inputTokens < 0) return
  const answers: Record<string, string> = {}
  for (const [name, answer] of Object.entries(payload.answers ?? {})) {
    if (answer?.type === 'choice' && typeof answer.choice === 'string') answers[name] = answer.choice
  }
  return { answers, inputTokens }
}
