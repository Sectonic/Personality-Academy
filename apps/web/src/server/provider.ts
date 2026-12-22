import type { ChatMode } from '../contracts'

export const flashModel = 'gemini-3.8-flash'

// Gemini 3.x @ai-sdk/google accepts BLOCK_NONE and OFF. BLOCK_NONE is the
// lowest non-OFF threshold and stops OPS terms such as Sexuals from tripping
// the default content filter.
export const googleSafetySettings = [
  { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_HARASSMENT', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_HATE_SPEECH', threshold: 'BLOCK_NONE' },
  { category: 'HARM_CATEGORY_DANGEROUS_CONTENT', threshold: 'BLOCK_NONE' },
] as const

export const googleProviderOptions = {
  google: { safetySettings: [...googleSafetySettings] },
}

type Settings = Readonly<Record<string, string | undefined>>

export function chatMode(env: Settings = process.env): ChatMode {
  if (env.PA_CHAT_PROVIDER === 'inkling') return env.TINKER_API_KEY?.trim() ? 'inkling' : 'local'
  return env.GEMINI_API_KEY?.trim() ? 'gemini' : 'local'
}
