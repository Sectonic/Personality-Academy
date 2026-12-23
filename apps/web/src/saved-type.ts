import { useSyncExternalStore } from 'react'
import { checklistSeed } from './coins'
import type { ParsedType, SavedTypes, Usage } from './contracts'
import type { SavedTypeEdit } from './server/saved-type'

// What someone has typed so far, as coins and a Social Type. Null while it cannot be read as either.
export function readDraft(text: string) {
  const social = /[\s#]+([1-4])\s*$/.exec(text)
  const selection = checklistSeed(social ? text.slice(0, social.index) : text)
  return selection && { selection, social: social ? (Number(social[1]) as ParsedType['social']) : null }
}

// `kept` is the type the chat on screen started with.
export type SavedTypeState = SavedTypes & { status: 'loading' | 'ready' | 'unavailable'; failed: boolean }

// One saved type for the whole page, so Settings and the switch by the composer always agree.
export function createSavedType() {
  let state: SavedTypeState = { saved: null, kept: null, status: 'loading', failed: false }
  // The chat on screen.
  let thread: string | null = null
  // What the server last confirmed, and for which chat. A failed change goes back to it.
  let confirmed: SavedTypes & { thread: string | null } = { saved: null, kept: null, thread }
  let latest = 0
  let pending: Promise<unknown> | undefined
  const listeners = new Set<() => void>()
  const set = (next: Partial<SavedTypeState>) => {
    state = { ...state, ...next }
    listeners.forEach((l) => l())
  }
  async function request(init: RequestInit) {
    const asked = thread
    const response = await fetch('/api/type' + (asked ? '?thread=' + asked : ''), init)
    if (!response.ok) throw Error('Saved type unavailable')
    const { saved, kept }: SavedTypes = await response.json()
    confirmed = { saved, kept, thread: asked }
  }
  const settled = () => ({ saved: confirmed.saved, kept: confirmed.thread === thread ? confirmed.kept : null })
  return {
    getState: () => state,
    subscribe: (l: () => void) => (listeners.add(l), () => void listeners.delete(l)),
    // Set while a change is on its way. A question sent meanwhile waits for it, so it gets the choice on screen.
    pending: () => pending,
    async load(next = thread) {
      if (next !== thread) {
        thread = next
        set({ kept: null })
      }
      // A change on its way will bring the newer answer.
      if (pending) return
      const mine = ++latest
      try {
        await request({ cache: 'no-store' })
        if (mine === latest) set({ ...settled(), status: 'ready' })
      } catch {
        if (mine === latest) set({ status: 'unavailable' })
      }
    },
    // Changes are sent in order and the last one wins. Resolves to whether this one was saved.
    async edit(change: SavedTypeEdit) {
      const mine = ++latest
      const { saved: account, kept } = state
      set({ failed: false, ...(change.action === 'use' && { saved: account && { ...account, use: change.use }, kept: kept && { ...kept, use: change.use } }) })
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
        set({ ...settled(), status: 'ready', failed: !saved })
        // Another chat came on screen meanwhile.
        if (confirmed.thread !== thread) void this.load()
      }
      return saved
    },
  }
}

// What the “My type” pill by the composer is for. Waiting until it is known who is here and what they
// saved. Null where this site has no accounts, so there is nowhere to save a type.
export type PillState = 'waiting' | 'guest' | 'unsaved' | 'on' | 'off'
export function pillState(usage: Pick<Usage, 'accounts' | 'email'> | null, { saved, kept, status }: SavedTypeState): PillState | null {
  if (!usage) return 'waiting'
  if (!usage.email) return usage.accounts ? 'guest' : null
  const here = kept ?? saved
  if (here) return here.use ? 'on' : 'off'
  // A type that did not load still leads to Settings, which offers to try again.
  return status === 'loading' ? 'waiting' : 'unsaved'
}

// The server never writes to it: the browser loads it once it knows someone is signed in.
export const savedType = createSavedType()
const initial = savedType.getState()
export const useSavedType = () => useSyncExternalStore(savedType.subscribe, savedType.getState, () => initial)
