import type { Fn, Modality, SpectrumOrder } from './ops'

export type Profile = {
  id: number
  name: string
  cardPhoto?: string
  thumbPhoto?: string
  photo: string | null
  links: { name: string; url: string }[]
  source: string
  code: string
  type: ParsedType | null
}
export type ParsedType = {
  mod: Modality
  saviors: readonly [Fn, Fn]
  order: SpectrumOrder
  social: 1 | 2 | 3 | 4 | null
}
// The user's own type, and whether replies may use it.
export type SavedType = { type: ParsedType; use: boolean }
// The account's saved type, and the one a chat keeps from when it started. They differ once the saved
// type is changed or removed, which starts with the next chat.
export type SavedTypes = { saved: SavedType | null; kept: SavedType | null }
// What a reply may know about the type in its chat. The type itself is only here while its switch is on.
// `since` is what has happened to the saved type after this chat started.
export type TypeStatus =
  | { status: 'guest' | 'unsaved' }
  | (({ status: 'off' } | { status: 'on'; type: ParsedType }) & { since?: 'changed' | 'removed' })
// Met by any of these traits, or with `not` by none of them. See people-filter.ts.
export type Condition = { anyOf: string[]; not?: boolean }
// `match` holds the filters. The fields after it are how searches were saved before, and how analytics groups.
export type Search = {
  name?: string
  match?: Condition[]
  first?: Fn
  second?: Fn
  mod?: Modality
  family?: 'NF' | 'NT' | 'SF' | 'ST'
  coins?: ('N'|'S'|'T'|'F'|'Oi'|'Oe'|'Di'|'De'|'Observer'|'Decider')[]
  savior?: Fn
  lastAnimal?: 'P' | 'B' | 'C' | 'S'
  animals?: string
  social?: number
}
export type Page = { query: Search; total: number; people: Profile[]; next: number | null }
export type AnalyticsChart = {
  graph?: 'bars' | 'columns' | 'donut'
  offset?: number
  startTie?: { count: number; categories: number }
  title: string
  dimension: string
  labels: string[]
  series: { label: string; total: number; counts: number[] }[]
  ranks?: number[]
  ranked: boolean
  cutoffTie?: { count: number; categories: number }
}
export type AgentVisual =
  | { kind: 'webSources'; links: { title: string; url: string }[]; suggestions: string[] }
  | { kind: 'analytics'; chart: AnalyticsChart }
  | { kind: 'types'; subjects: Subject[] }
  | { kind: 'spectra'; rows: SpectrumRow[] }
  | { kind: 'practice'; exercise: Exercise }
  | { kind: 'results'; page: Page }

export type ChatMode = 'gemini' | 'inkling' | 'local'
// Where a signed-in person stands with the Academy's Discord server. Absent when Discord is not configured.
export type DiscordStanding = 'unlinked' | 'linked' | 'verified'
// Why a membership check has no new answer: Discord refused the token, was unavailable, or was asked too soon.
export type DiscordProblem = 'reconnect' | 'busy' | 'wait'
export type DiscordAccount =
  | { standing: 'unlinked' }
  | {
      standing: Exclude<DiscordStanding, 'unlinked'>
      name: string | null
      avatar: string | null
      // Discord answered that they are not in the server, rather than not answering.
      absent: boolean
      removable: boolean
    }
export type Usage = { accounts?: boolean; email?: string; discord?: DiscordStanding; networkBlocked?: boolean; used: number; limit: number; resetAt: string; mode: ChatMode }

export type Subject = { kind: 'person'; person: Profile } | { kind: 'type'; type: ParsedType } | { kind: 'animals'; order: SpectrumOrder }

export type TraitPole = { low: number; high: number; best: number; worst: number; total: number; bins: number[] }
export type SpectrumRow = {
  left: string
  right: string
  points: { label: string; low: number; high: number; leftPole?: TraitPole; rightPole?: TraitPole }[]
}
export type Exercise = {
  clues: readonly { text: string; prompted?: boolean }[]
  steps: readonly { clue: number; question: string; options: readonly string[]; answer: string; why: string }[]
  read: string
}
