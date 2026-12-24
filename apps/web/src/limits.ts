import type { Usage } from './contracts'

// Messages per UTC day.
export const guestLimit = 20
export const limit = 50
export const discordLimit = 200

// Characters in one message.
export const messageMax = 25_000

// Tokens, near enough for a budget without a tokenizer: four bytes each, which also suits other scripts.
const encoder = new TextEncoder()
export const tokensOf = (text: string) => Math.ceil(encoder.encode(text).length / 4)

// What is sent again as context, in tokens and in questions. Every turn goes whole or not at all.
// Once the turns since the last summary pass `compact`, the server keeps notes on all but the `recent` ones.
// `sent` is the most a page sends. It leaves room for the turns that arrive before a summary is ready.
// `compact.turns` stays under the 20 turns a page loads, so a reload always holds every turn since the summary.
export const historyBudget = {
  sent: { tokens: 48_000, turns: 60 },
  compact: { tokens: 24_000, turns: 18 },
  recent: { tokens: 12_000, turns: 10 },
  // The most a summary reads from saved turns the page did not send.
  unsent: { tokens: 200_000, turns: 300 },
} as const

// What to offer someone who has run out of messages.
export type LimitPrompt = 'signup' | 'connect' | 'join' | 'unlocked' | 'community'

export function limitPrompt(usage: Usage | null): LimitPrompt {
  if (!usage) return 'community'
  // Accounts share the network's messages with guests. Verified Discord members have their own.
  if (usage.accounts && !usage.email) return usage.networkBlocked ? 'community' : 'signup'
  if (usage.discord === 'unlinked') return 'connect'
  if (usage.discord === 'linked') return 'join'
  // Verified after running out, with the message about the old limit still on screen.
  if (usage.discord === 'verified' && !usage.networkBlocked && usage.used < usage.limit) return 'unlocked'
  return 'community'
}

// What a reply may offer in the middle of a chat. Each is only for someone who has yet to do it.
export function offersFor(usage: Usage | null) {
  return { account: !!usage?.accounts && !usage.email, discord: !!usage?.email && usage.discord === 'unlinked' }
}
