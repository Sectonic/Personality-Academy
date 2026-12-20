import { site } from './seo'
import { useRef, useState } from 'react'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'

import { MessageView } from './chat'
import type { Snapshot } from './sharing'
import { Brand, Icon, button } from './ui'

// One link to a copy of a chat. The newest comes first.
type SharedLink = { id: string; title: string; createdAt: string }

const address = (id: string) => `${import.meta.env.DEV ? window.location.origin : site}/share/${id}`

// The newest link to the chat as it stands now. The server hands back the one it has when nothing has
// changed. 'busy' is the server saying there is nothing finished to share yet: no turns, or a reply still arriving.
async function link(threadId: string): Promise<SharedLink | 'busy'> {
  const response = await fetch('/api/share', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ threadId, action: 'create' }),
  })
  if (response.status === 409) return 'busy'
  if (!response.ok) throw new Error(`share ${response.status}`)
  const body = (await response.json()) as { links?: SharedLink[] }
  if (!body.links?.[0]?.id) throw new Error('share: unexpected reply')
  return body.links[0]
}

// The thread menu's look, from chat.tsx, which this file cannot import a constant from without a cycle at load.
const MENU =
  'z-50 min-w-[190px] origin-(--transform-origin) rounded-[18px] bg-popover p-1.5 shadow-[0_24px_60px_rgb(0_0_0/0.55)] inset-ring inset-ring-sky/30 outline-none transition-[opacity,scale] duration-150 ease-strong data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'
const MENU_ITEM =
  'flex min-h-11 w-full cursor-default items-center gap-3 rounded-xl px-3 text-[15px]/5 font-medium outline-none data-highlighted:bg-sky/15 data-disabled:opacity-50'

// The Share control in a chat's header, and the small menu it opens, the same on a phone and a desktop.
// A chat is private until this is opened: opening it makes a link to the chat as it stands, and the
// menu holds only what to do with it. A link shows the chat to anyone who has it, to read and nothing more.
export function ShareButton({ threadId }: { threadId: string }) {
  // null while the link is being made. It is made again at every opening, so an old one is never handed out.
  const [made, setMade] = useState<SharedLink | 'busy' | 'failed' | null>(null)
  const [copied, setCopied] = useState(false)
  // Which opening is current. A reply to an earlier one is dropped.
  const turn = useRef(0)

  const onOpenChange = (open: boolean) => {
    const mine = ++turn.current
    if (!open) return
    setMade(null)
    setCopied(false)
    link(threadId).then(
      (next) => mine === turn.current && setMade(next),
      () => mine === turn.current && setMade('failed'),
    )
  }
  const ready = made !== null && typeof made === 'object' ? made : null
  const copy = async () => {
    if (!ready) return
    try {
      await navigator.clipboard.writeText(address(ready.id))
      setCopied(true)
    } catch {
      // Only when the browser will not copy for us: show the link somewhere it can be copied by hand.
      window.prompt('Copy this link', address(ready.id))
    }
  }
  const canShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function'

  return (
    <Menu onOpenChange={onOpenChange}>
      <MenuTrigger aria-label="Share this chat" className={`${button.bare} md:w-auto md:gap-2 md:px-3.5`}>
        <Icon name="share" />
        <span className="max-md:hidden">Share</span>
      </MenuTrigger>
      <MenuContent align="end" sideOffset={6} aria-busy={made === null} className={MENU}>
        {/* Stays open on Copy, so the word can change to say it worked. */}
        <MenuItem value="copy" disabled={!ready} closeOnSelect={false} onSelect={copy} className={MENU_ITEM}>
          <Icon name={copied ? 'check' : 'copy'} className="size-5 text-mist" />
          {copied ? 'Copied' : 'Copy link'}
        </MenuItem>
        {canShare && (
          <MenuItem
            value="share"
            disabled={!ready}
            onSelect={() =>
              void (ready && navigator.share({ title: ready.title, url: address(ready.id) }).catch(() => {}))
            }
            className={MENU_ITEM}
          >
            <Icon name="share" className="size-5 text-mist" />
            Share
          </MenuItem>
        )}
        {/* Why there is no link, when there is none. Empty and out of sight otherwise. */}
        <p role="status" className="type-small max-w-[240px] px-3 py-2 text-mist empty:hidden">
          {made === 'busy' ? (
            'Nothing to share yet. Wait for the reply to finish.'
          ) : made === 'failed' ? (
            'That did not work. Close this and try again.'
          ) : copied ? (
            <span className="sr-only">Link copied.</span>
          ) : null}
        </p>
      </MenuContent>
    </Menu>
  )
}

const PAGE =
  'flex min-h-dvh flex-col bg-linear-[180deg,var(--color-night)_0,var(--color-abyss)_900px] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ice'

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
        <p className="type-small text-haze">
          Shared on{' '}
          <time dateTime={snapshot.createdAt}>
            {new Date(snapshot.createdAt).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}
          </time>
        </p>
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
