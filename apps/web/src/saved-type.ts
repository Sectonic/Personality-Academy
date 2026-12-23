import { useSyncExternalStore } from 'react'
import { checklistSeed } from './coins'
import type { ParsedType, SavedType, Usage } from './contracts'
import type { SavedTypeEdit } from './server/saved-type'

// What someone has typed so far, as coins and a Social Type. Null while it cannot be read as either.
export function readDraft(text: string) {
  const social = /[\s#]+([1-4])\s*$/.exec(text)
  const selection = checklistSeed(social ? text.slice(0, social.index) : text)
  return selection && { selection, social: social ? (Number(social[1]) as ParsedType['social']) : null }
}

export type SavedTypeState = { saved: SavedType | null; status: 'loading' | 'ready' | 'unavailable'; failed: boolean }

// One saved type for the whole page, so Settings and the switch by the composer always agree.
export function createSavedType() {
  let state: SavedTypeState = { saved: null, status: 'loading', failed: false }
  // What the server last confirmed. A failed change goes back to it.
  let confirmed: SavedType | null = null
  let latest = 0
  let pending: Promise<unknown> | undefined
  const listeners = new Set<() => void>()
  const set = (next: Partial<SavedTypeState>) => {
    state = { ...state, ...next }
    listeners.forEach((l) => l())
  }
  async function request(init: RequestInit) {
    const response = await fetch('/api/type', init)
    if (!response.ok) throw Error('Saved type unavailable')
    confirmed = ((await response.json()) as { saved: SavedType | null }).saved
  }
  return {
    getState: () => state,
    subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)),
    // Set while a change is on its way. A question sent meanwhile waits for it, so it gets the choice on screen.
    pending: () => pending,
    async load() {
      // A change on its way will bring the newer answer.
      if (pending) return
      const mine = ++latest
      try {
        await request({ cache: 'no-store' })
        if (mine === latest) set({ saved: confirmed, status: 'ready' })
      } catch {
        if (mine === latest) set({ status: 'unavailable' })
      }
    },
    // Changes are sent in order and the last one wins. Resolves to whether this one was saved.
    async edit(change: SavedTypeEdit) {
      const mine = ++latest
      set({ failed: false, ...(change.action === 'use' && state.saved && { saved: { ...state.saved, use: change.use } }) })
      const sent = (pending ?? Promise.resolve()).then(() =>
        request({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(change) }).then(
          () => true,
          () => false,
        ),
      )
      pending = sent
      const saved = await sent
      if (mine === latest) {
        pending = undefined
        set({ saved: confirmed, status: 'ready', failed: !saved })
      }
      return saved
    },
  }
}

// What the “My type” pill by the composer is for. Waiting until it is known who is here and what they
// saved. Null where this site has no accounts, so there is nowhere to save a type.
export type PillState = 'waiting' | 'guest' | 'unsaved' | 'on' | 'off'
export function pillState(usage: Pick<Usage, 'accounts' | 'email'> | null, { saved, status }: SavedTypeState): PillState | null {
  if (!usage) return 'waiting'
  if (!usage.email) return usage.accounts ? 'guest' : null
  if (saved) return saved.use ? 'on' : 'off'
  // A type that did not load still leads to Settings, which offers to try again.
  return status === 'loading' ? 'waiting' : 'unsaved'
}

// The server never writes to it: the browser loads it once it knows someone is signed in.
export const savedType = createSavedType()
const initial = savedType.getState()
export const useSavedType = () => useSyncExternalStore(savedType.subscribe, savedType.getState, () => initial)
