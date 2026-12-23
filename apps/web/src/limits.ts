import type { Usage } from './contracts'

// Messages per UTC day.
export const guestLimit = 20
export const limit = 50
export const discordLimit = 200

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
