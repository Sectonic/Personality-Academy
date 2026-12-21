import type { ChatMode } from '../contracts'

export const flashModel = 'gemini-3.8-flash'

type Settings = Readonly<Record<string, string | undefined>>

export function chatMode(env: Settings = process.env): ChatMode {
  if (env.PA_CHAT_PROVIDER === 'inkling') return env.TINKER_API_KEY?.trim() ? 'inkling' : 'local'
  return env.GEMINI_API_KEY?.trim() ? 'gemini' : 'local'
}
