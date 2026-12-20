import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog'

import { MessageView } from './chat'
import type { Snapshot } from './sharing'
import { Brand, Icon, SheetHandle, button, sheet, sheetNow } from './ui'

// One link to a copy of a chat. The newest comes first.
type SharedLink = { id: string; title: string; createdAt: string }

const address = (id: string) => `${window.location.origin}/share/${id}`

// 'busy' is the server saying there is nothing finished to share yet: no turns, or a reply still arriving.
async function ask(threadId: string, action: 'create' | 'list' | 'revoke'): Promise<SharedLink[] | 'busy'> {
  const response = await fetch('/api/share', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ threadId, action }) })
  if (response.status === 409) return 'busy'
  if (!response.ok) throw new Error(`share ${response.status}`)
  const body = (await response.json()) as { links?: SharedLink[] }
  if (!Array.isArray(body.links)) throw new Error('share: unexpected reply')
  return body.links
}

const PANEL = `${sheet} grid gap-4 bg-raised p-[26px] text-ice shadow-[0_40px_100px_rgb(0_0_0/0.6)] inset-ring inset-ring-sky/30 backdrop:bg-scrim card:fixed card:inset-0 card:m-auto card:h-fit card:max-h-[calc(100dvh-24px)] card:w-[min(460px,calc(100%-40px))] card:overflow-y-auto card:rounded-[28px] card:transition-[opacity,scale] card:duration-240 card:ease-strong card:data-ending-style:scale-95 card:data-ending-style:opacity-0 card:data-starting-style:scale-95 card:data-starting-style:opacity-0 sheet:overflow-y-auto sheet:pt-3 sheet:pb-[max(26px,env(safe-area-inset-bottom))]`

// The Share control in a chat's header, and what it opens: a small card on a wide screen, a sheet
// rising from the foot on a phone. A chat is private until a link is made here. A link shows the chat
// as it stood, to anyone who has it, to read and nothing more. There is very little to read in the
// dialog itself: one line before a link exists, and then only the things to do with it.
export function ShareButton({ threadId }: { threadId: string }) {
  const [view, setView] = useState({ open: false, sheet: false })
  // null while the links are being read.
  const [links, setLinks] = useState<SharedLink[] | null>(null)
  const [problem, setProblem] = useState<'' | 'busy' | 'failed'>('')
  const [note, setNote] = useState('')
  const [revoking, setRevoking] = useState(false)

  const run = async (action: 'create' | 'list' | 'revoke') => {
    setProblem('')
    setNote('')
    try {
      const next = await ask(threadId, action)
      if (next === 'busy') {
        setProblem('busy')
        setLinks((had) => had ?? [])
        return null
      }
      setLinks(next)
      return next
    } catch {
      setProblem('failed')
      setLinks((had) => had ?? [])
      return null
    }
  }
  const open = () => {
    setView({ open: true, sheet: sheetNow() })
    setLinks(null)
    setRevoking(false)
    void run('list')
  }
  const create = async () => {
    const before = links?.[0]?.id
    const next = await run('create')
    if (next?.[0]) setNote(next[0].id === before ? 'Already up to date.' : 'New link ready.')
  }
  const revoke = async () => {
    const next = await run('revoke')
    setRevoking(false)
    if (next) setNote('Revoked.')
  }
  const copy = async (id: string) => {
    try {
      await navigator.clipboard.writeText(address(id))
      setNote('Copied.')
    } catch {
      // Only when the browser will not copy for us: show the link somewhere it can be copied by hand.
      window.prompt('Copy this link', address(id))
    }
  }
  const latest = links?.[0]
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'
  const said = problem === 'busy' ? 'Nothing to share yet. Wait for the reply to finish.' : problem === 'failed' ? 'That did not work. Try again.' : note

  return (
    <>
      <Button aria-label="Share this chat" onClick={open} className={`${button.bare} md:w-auto md:gap-2 md:px-3.5`}>
        <Icon name="share" />
        <span className="max-md:hidden">Share</span>
      </Button>
      <Dialog presentation={view.sheet ? 'sheet' : 'dialog'} open={view.open} onOpenChange={(next) => !next && setView((v) => ({ ...v, open: false }))}>
        <DialogContent className={PANEL}>
          <SheetHandle />
          <div className="flex min-h-11 items-center justify-between gap-3">
            <DialogTitle className="text-lg/6 font-semibold">Share</DialogTitle>
            <DialogClose aria-label="Close" className={`${button.bare} -mr-2.5`}>
              <Icon name="close" />
            </DialogClose>
          </div>

          {links === null ? (
            <span role="status" aria-label="Loading" className="flex h-11 items-center gap-1.5">
              {[0, 150, 300].map((delay) => (
                <i key={delay} style={{ animationDelay: `${delay}ms` }} className="size-2 animate-think rounded-full bg-sky" />
              ))}
            </span>
          ) : latest ? (
            <div className="grid gap-2">
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => copy(latest.id)} className={`${button.primary} ${canShare ? '' : 'col-span-2'}`}>
                  <Icon name="copy" />
                  Copy link
                </Button>
                {canShare && (
                  <Button onClick={() => void navigator.share({ title: latest.title, url: address(latest.id) }).catch(() => {})} className={button.ghost}>
                    <Icon name="share" />
                    Share
                  </Button>
                )}
              </div>
              {revoking ? (
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={() => setRevoking(false)} className={button.ghost}>
                    Cancel
                  </Button>
                  <Button onClick={revoke} pendingAnnouncement="Revoking" className={`${button.danger} data-pending:opacity-60`}>
                    Revoke
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Button onClick={create} pendingAnnouncement="Making a new link" className={`${button.ghost} data-pending:opacity-60`}>
                    New link
                  </Button>
                  <Button onClick={() => setRevoking(true)} className={`${button.ghost} !text-coral`}>
                    {links.length === 1 ? 'Revoke link' : 'Revoke links'}
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="text-[15px]/[1.5] text-mist">Anyone with the link can read this chat snapshot.</p>
              {problem !== 'busy' && (
                <Button onClick={create} pendingAnnouncement="Creating link" className={`${button.primary} data-pending:opacity-60`}>
                  <Icon name="share" />
                  Create link
                </Button>
              )}
            </div>
          )}

          {/* What just happened, in a word or two. Its room is held, so the buttons do not move. */}
          <p role="status" className="type-small min-h-5 text-mist">
            {said}
          </p>
        </DialogContent>
      </Dialog>
    </>
  )
}

const PAGE = 'flex min-h-dvh flex-col bg-linear-[180deg,var(--color-night)_0,var(--color-abyss)_900px] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ice'

function Top() {
  return (
    <header className="mx-auto flex h-[68px] w-full max-w-[800px] items-center justify-between gap-3 px-5 pt-[env(safe-area-inset-top)]">
      <a href="/" aria-label="Personality Academy, home" className="flex min-h-11 min-w-11 items-center">
        <Brand compact className="text-lg/6" />
      </a>
      <a href="/chat" className={button.ghost}>
        Open app
      </a>
    </header>
  )
}

// A shared chat, for anyone with its link. It is the same conversation the owner saw, drawn by the
// same renderer, and it is only for reading: no composer, no retry, nothing that writes or that
// belongs to the owner. Cards still work, since looking through a search or turning a card over
// changes nothing for anyone else.
export function SharedConversation({ snapshot }: { snapshot: Snapshot }) {
  return (
    <div className={PAGE}>
      <Top />
      <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col px-5 pt-6 pb-16">
        <p className="type-small text-haze">Shared on <time dateTime={snapshot.createdAt}>{new Date(snapshot.createdAt).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}</time></p>
        <h1 className="type-h2 mt-1.5 [overflow-wrap:anywhere]">{snapshot.title || 'A shared chat'}</h1>
        <div className="mt-8 grid gap-[22px]">
          {snapshot.messages.map((message) => (
            <div key={message.id} className="grid min-w-0">
              <MessageView message={message} fresh={false} readOnly />
            </div>
          ))}
        </div>
        {/* Pushed to the foot of the screen under a short chat. Under a long one it follows at a comfortable distance. */}
        <div className="mt-auto grid justify-items-center gap-3 pt-24 text-center">
          <p className="type-h3">Ask your own question</p>
          <a href="/chat" className={button.primary}>
            Open Personality Academy
          </a>
        </div>
      </main>
    </div>
  )
}

// What a link shows once it has been taken back, or never existed.
export function SharedUnavailable() {
  return (
    <div className={PAGE}>
      <Top />
      <main className="mx-auto grid max-w-[520px] justify-items-center gap-3 px-5 pt-[16vh] pb-24 text-center">
        <h1 className="type-h2">This link no longer works</h1>
        <p className="type-lead">The chat it showed has been taken back by the person who shared it.</p>
        <a href="/chat" className={`${button.primary} mt-3`}>
          Ask your own question
        </a>
      </main>
    </div>
  )
}
