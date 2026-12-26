import { AccountMenu, Places, SavePrompt, SettingsDialog } from './AccountControls'
import { accountLink } from './account'
import { lazy, Suspense, memo, useCallback, useEffect, useEffectEvent, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode, Ref } from 'react'
import { flushSync } from 'react-dom'
import { Link, useNavigate, useRouterState, useSearch } from '@tanstack/react-router'
import { AlertDialog, AlertDialogClose, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from '@ui-sdk/react/alert-dialog'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@ui-sdk/react/dialog'
import { Field, FieldError, FieldLabel } from '@ui-sdk/react/field'
import { Input } from '@ui-sdk/react/input'
import { Menu, MenuContent, MenuItem, MenuTrigger } from '@ui-sdk/react/menu'
import { Meter, MeterIndicator, MeterTrack } from '@ui-sdk/react/meter'

import { Analytics } from './analytics'
import { ChartWorkspace } from './ChartWorkspace'
import { DISCORD } from './community'
import type { EntryContext } from './entry'
import { discordLimit, limit, limitPrompt, offersFor } from './limits'
import type { LimitPrompt } from './limits'
import { HERO, PLACES } from './home'
import { wordless } from './attachments'
import type { Attachment } from './attachments'
import { Composer } from './composer'
import { SentFiles } from './SentFiles'
import { holdOffer, replyBlocks, withOffers } from './inline'
import type { Offer } from './inline'
import { Markdown } from './markdown'
import { ChatType, TypeDialog, TypeOffer, TypePill } from './MyType'
import { pillState, savedType, useSavedType } from './saved-type'
import { ResultsCard, Types } from './agent'
import type { Usage } from './contracts'
import { AnimalStack, Spectra, Spectrum, TypingExercise } from './diagrams'
import { EXAMPLE } from './ops'
import { PeopleGallery } from './people'
import { fromFeatured, fromRecord, sideOf } from './profile'
import { SearchWorkspace } from './search'
import { BarGhost } from './SearchBar'
import { readPlace } from './type-query'
import { AnalyticsWorkspace } from './overview'
import { ShareButton } from './ShareButton'
import { HomeCards } from './HomeCards'
import { LearningPath } from './LearningPath'
import { LessonHeader } from './LessonHeader'
import { LessonPreview } from './LessonPreview'
import { Activity, WorkspaceAttachment } from './ChatDetails'
import { findLesson, lessonTitle } from './lessons'
import { useLearning } from './useLearning'
import type { Visual } from './script'
import { UNTITLED, chat } from './threads'
import { useChatState, useChatView } from './useChatState'
import type { View } from './useChatState'
import type { ChatState, Message, Thread, UserMessage } from './threads'
import { MODAL, Brand, DiscordMark, Expanded, Icon, SheetHandle, button, calm, sheet, sheetNow } from './ui'
import type { Expansion } from './ui'

const MENU_ITEM = 'flex min-h-11 w-full cursor-default items-center gap-3 rounded-xl px-3 text-[15px]/5 font-medium outline-none data-highlighted:bg-sky/15'

// A chat's name, where it is shown. When the name changes while it is on screen, as when a new chat
// is given its name, the new one fades in and rises a few pixels, quickly. It moves by transform
// only, so nothing around it shifts. A name that is simply there, on first load or on moving to
// another chat, does not play anything.
function Title({ id, text }: { id: string; text: string }) {
  // How many times this chat's name has changed since it came on screen here.
  const [seen, setSeen] = useState({ id, text, changes: 0 })
  if (seen.id !== id) setSeen({ id, text, changes: 0 })
  else if (seen.text !== text) setSeen({ id, text, changes: seen.changes + 1 })
  const changes = seen.id === id ? seen.changes + (seen.text === text ? 0 : 1) : 0
  return (
    <span key={changes} className={`truncate ${changes ? 'transition-[opacity,translate] duration-200 ease-strong starting:translate-y-1 starting:opacity-0' : ''}`}>
      {text}
    </span>
  )
}

// Three dots for something on its way.
function Dots({ label, className = '' }: { label: string; className?: string }) {
  return (
    <span role="status" aria-label={label} className={`inline-flex gap-1.5 ${className}`}>
      {[0, 150, 300].map((delay) => (
        <i key={delay} style={{ animationDelay: `${delay}ms` }} className="size-2 animate-think rounded-full bg-sky" />
      ))}
    </span>
  )
}

// The shape of something that is on its way. It holds the room, so nothing jumps when the real thing
// arrives, and it is never mistaken for there being nothing.
const BONE = 'animate-pulse rounded-full bg-sky/10'

// The chat list while it is being read back.
function ListSkeleton() {
  return (
    <div role="status" aria-label="Loading chats" className="grid gap-1 pt-9">
      {[62, 84, 48, 72, 56].map((width) => (
        <span key={width} className="flex h-11 items-center px-3">
          <i style={{ width: `${width}%` }} className={`h-3.5 ${BONE}`} />
        </span>
      ))}
    </div>
  )
}

// A conversation while it is being read back: a question, an answer, a question, an answer.
function ThreadSkeleton() {
  return (
    <div role="status" aria-label="Loading this chat" className="grid gap-[22px]">
      {[
        { asked: 44, lines: [96, 88, 62] },
        { asked: 58, lines: [92, 97, 84, 40] },
      ].map((turn) => (
        <div key={turn.asked} className="grid gap-[22px]">
          <i style={{ width: `${turn.asked}%` }} className={`h-11 justify-self-end ${BONE} !rounded-[24px]`} />
          <span className="grid gap-3">
            {turn.lines.map((width) => (
              <i key={width} style={{ width: `${width}%` }} className={`h-4 ${BONE}`} />
            ))}
          </span>
        </div>
      ))}
    </div>
  )
}

const RETRY = 'min-h-11 rounded-full px-3 text-sm/5 font-semibold text-sky transition-colors duration-150 hover:text-ice'

// Calls `load` when `mark` comes into view inside `root`, and again whenever the list changes while it is
// still in view. `ready` is false while a page is on its way, after a failure, or when there is no more.
function useReach(ready: boolean, load: () => void, count: number, threadId?: string, margin = '0px') {
  const mark = useRef<HTMLDivElement>(null)
  const request = useEffectEvent(load)
  useEffect(() => {
    const el = mark.current
    if (!el || !ready) return
    const observer = new IntersectionObserver((entries) => entries.some((entry) => entry.isIntersecting && entry.intersectionRect.height > 0) && request(), { root: el.closest('[data-scroller]'), rootMargin: margin })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ready, count, threadId, margin])
  return mark
}

// `sheet` records whether the screen called for a bottom sheet when the dialog was opened.
type Target = { kind: 'rename' | 'delete'; id: string; title: string; open: boolean; sheet: boolean }

function ThreadMenu({ thread, label, className, onPick, children }: { thread: Thread; label: string; className: string; onPick: (kind: Target['kind'], thread: Thread) => void; children: ReactNode }) {
  return (
    <Menu
      onAction={(value) => {
        if (value === 'pin') chat.togglePin(thread.id)
        else onPick(value as Target['kind'], thread)
      }}
    >
      <MenuTrigger aria-label={label} className={className}>
        {children}
      </MenuTrigger>
      <MenuContent
        align="start"
        sideOffset={6}
        className="z-50 min-w-[190px] origin-(--transform-origin) rounded-[18px] bg-popover p-1.5 shadow-[0_24px_60px_rgb(0_0_0/0.55)] inset-ring inset-ring-sky/30 outline-none transition-[opacity,scale] duration-150 ease-strong data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0"
      >
        {!thread.lessonId && thread.entry?.kind !== 'lesson' && (
          <MenuItem value="pin" className={MENU_ITEM}>
            <Icon name={thread.pinned ? 'unpin' : 'pin'} className="size-5 text-mist" />
            {thread.pinned ? 'Unpin' : 'Pin'}
          </MenuItem>
        )}
        <MenuItem value="rename" className={MENU_ITEM}>
          <Icon name="edit" className="size-5 text-mist" />
          Rename
        </MenuItem>
        <MenuItem value="delete" destructive className={`${MENU_ITEM} text-coral`}>
          <Icon name="trash" />
          Delete
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

const clock = (iso: string) => {
  const at = new Date(iso)
  return Number.isNaN(at.getTime()) ? '' : at.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })
}

// How much of today's allowance is used: a thin bar and one line under it. It is only drawn once
// the count is known, so the server and the first paint never disagree.
export function UsageMeter({ usage }: { usage: Usage }) {
  const out = usage.used >= usage.limit
  const resets = clock(usage.resetAt)
  return (
    <div className="mt-auto grid gap-2 px-3 pt-4 pb-1.5">
      <Meter value={Math.min(usage.used, usage.limit)} max={usage.limit} aria-label="Messages used today" getValueLabel={(value) => `${value} of ${usage.limit}`}>
        <MeterTrack className="block h-1 w-full overflow-hidden rounded-full bg-sky/12">
          <MeterIndicator className={`block h-full rounded-full transition-[width] duration-500 ease-strong ${out ? 'bg-ice' : 'bg-sky'}`} />
        </MeterTrack>
      </Meter>
      <p className="type-small flex flex-wrap justify-between gap-x-3 text-haze tabular-nums">
        <span>
          {Math.min(usage.used, usage.limit)} of {usage.limit} messages today
        </span>
        {out && resets ? <span>Resets {resets}</span> : usage.mode === 'local' && <span>Sample replies</span>}
      </p>
    </div>
  )
}

// `bare` leaves out the logo, for the sheet on a phone, where the page's own header is still in view.
function Sidebar({ state, onOpen, onGo, onPick, bare = false }: { state: ChatState; onOpen: (id: string) => void; onGo: (view: View) => void; onPick: (kind: Target['kind'], thread: Thread) => void; bare?: boolean }) {
  const conversations = state.threads.filter(t => !t.lessonId && t.entry?.kind !== 'lesson')
  const groups = [
    ['Pinned', conversations.filter((t) => t.pinned)],
    ['Recent', conversations.filter((t) => !t.pinned)],
  ] as const
  const { moreRecent, loadingRecent, recentError } = state
  const more = useReach(!!moreRecent && !loadingRecent && !recentError, () => void chat.loadRecent(), state.threads.length)
  return (
    <>
      {!bare && (
        <Link to="/" aria-label="Personality Academy, home" className="px-2.5 pt-1.5 pb-3">
          <Brand className="text-base/6" />
        </Link>
      )}
      <Places onGo={onGo} inLesson={state.threads.some(t => t.id === state.activeId && (!!t.lessonId || t.entry?.kind === 'lesson'))} />
      {/* The list is what scrolls. The logo, the places and today's count stay where they are. */}
      <nav aria-label="Chats" data-scroller="" className="relative -mx-1 grid min-h-0 flex-1 content-start gap-1 overflow-y-auto overscroll-contain px-1 [overflow-anchor:none] [scrollbar-width:thin]">
        {loadingRecent && state.threads.length === 0 && <ListSkeleton />}
        {groups.map(
          ([heading, threads]) =>
            threads.length > 0 && (
              <section key={heading} aria-label={heading}>
                <h2 className="px-3 pt-3 pb-1.5 text-[11.5px]/4 font-bold tracking-[0.12em] text-haze uppercase">{heading}</h2>
                <ul>
                  {threads.map((thread) => {
                    const on = thread.id === state.activeId
                    const title = thread.title || UNTITLED
                    return (
                      // Only new chats expand. Saved rows must reserve space before the paging marker is observed.
                      <li key={thread.id} className={`grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-300 ease-strong starting:opacity-0 ${thread.activity ? '' : 'starting:grid-rows-[0fr]'}`}>
                       <div className={`group grid min-h-0 grid-cols-[minmax(0,1fr)_36px] max-md:grid-cols-[minmax(0,1fr)_44px] items-center overflow-hidden rounded-[14px] transition-colors duration-150 ${on ? 'bg-sky/15' : 'hover:bg-sky/8'}`}>
                        <Button onClick={() => onOpen(thread.id)} aria-current={on ? 'true' : undefined} className={`flex min-h-11 min-w-0 items-center gap-2 rounded-[14px] pr-1 pl-3 text-left text-[14.5px]/5 font-medium -outline-offset-2 ${on ? 'text-ice' : 'text-mist'}`}>
                          {thread.pinned && <Icon name="pin" className="size-4 text-sky" />}
                          <Title id={thread.id} text={title} />
                        </Button>
                        <ThreadMenu
                          thread={thread}
                          label={`Options for ${title}`}
                          onPick={onPick}
                          className={`grid h-11 w-9 max-md:w-11 place-items-center rounded-xl text-mist -outline-offset-2 transition-[opacity,background-color,color] duration-150 group-hover:opacity-100 hover:bg-sky/15 hover:text-ice focus-visible:opacity-100 data-open:opacity-100 max-md:opacity-100 [@media(hover:none)]:opacity-100 ${on ? '' : 'opacity-0'}`}
                        >
                          <Icon name="more" />
                        </ThreadMenu>
                       </div>
                      </li>
                    )
                  })}
                </ul>
              </section>
            ),
        )}
        {/* Reaching the end of the list brings the next chats. A failure waits to be tried again. */}
        {(moreRecent || (loadingRecent && state.threads.length > 0) || recentError) && (
          <div ref={more} className="grid min-h-11 place-items-center">
            {recentError ? (
              <Button onClick={() => void chat.loadRecent()} className={RETRY}>
                Those did not load. Try again
              </Button>
            ) : (
              loadingRecent && <Dots label="Loading more chats" />
            )}
          </div>
        )}
      </nav>
      {state.usage ? (
        state.usage.email ? <AccountMenu email={state.usage.email} discord={!!state.usage.discord}><UsageMeter usage={state.usage} /></AccountMenu>
          : state.usage.accounts ? <a className={button.link + ' px-3'} href={accountLink(true)}>Create free account</a>
          : <UsageMeter usage={state.usage} />
      ) : (
        // Today's count is not known yet. Its place is held at the same size.
        <div aria-hidden="true" className="mt-auto grid gap-2 px-3 pt-4 pb-1.5">
          <i className={`h-1 w-full ${BONE}`} />
          <span className="flex h-5 items-center">
            <i className={`h-3 w-32 ${BONE}`} />
          </span>
        </div>
      )}
    </>
  )
}

// What the agent chose to show under its words.
function VisualView({ id, visual, readOnly = false }: { id: string; visual: Exclude<Visual, { kind: 'webSources' }>; readOnly?: boolean }) {
  switch (visual.kind) {
    case 'results':
      return <ResultsCard id={id} page={visual.page} />
    case 'analytics':
      return <Analytics chart={visual.chart} />
    case 'types':
      return <Types sides={visual.subjects.map(sideOf)} />
    // Each trait is a card of its own, so there is no card around them.
    case 'spectra':
      return <Spectra rows={visual.rows} />
    // The questions already have cards of their own. They sit straight in the thread, with no card around them.
    case 'practice':
      return <TypingExercise exercise={visual.exercise} />
    // The kinds below are what earlier replies were saved as. They draw as the same type view.
    case 'profile':
      return <Types sides={[{ person: fromRecord(visual.person) }]} />
    case 'pair':
      return <Types sides={visual.people.map((person) => ({ person: fromRecord(person) }))} />
    case 'diagram':
      return <Types sides={[{ type: visual.type }]} />
    case 'type':
      return (
        <>
          <Types sides={[visual.of === 'example' ? { type: EXAMPLE } : { person: fromFeatured(visual.of) }]} />
          {/* Asking a follow-up belongs to whoever owns the chat. Someone reading a copy is not offered it. */}
          {!readOnly && (
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => chat.send('Compare two types')} className={`${button.pill} !text-sky`}>
                Compare with another
              </Button>
              <Button onClick={() => chat.send('What is a Savior function?')} className={`${button.pill} !text-sky`}>
                Explain a part
              </Button>
            </div>
          )}
        </>
      )
    case 'stack':
      return <AnimalStack order={visual.order} className="max-w-[260px]" />
    case 'compare':
      return <Types sides={[{ person: fromFeatured(visual.a) }, { person: fromFeatured(visual.b) }]} />
    case 'spectrum':
      return <Spectrum initial={visual.order} />
    case 'people':
      return <PeopleGallery />
    case 'case':
      return <TypingExercise />
  }
}

const NOTICE = 'rounded-[20px] bg-sky/8 px-4 py-3 text-mist inset-ring inset-ring-sky/20'

// Memoized so a streaming reply repaints only its own paragraph, not every chart above it.
type Follow = 'asked' | 'end' | null

// Where to move the thread to as the newest reply grows, or null to leave it where it is. `at` is
// where it is now, `end` its very end, `asked` where the question being answered would sit at the top.
// Following the question stops once the question is at the top, so a long answer is read from its
// start. Pinned to the end goes to the end. Neither ever moves the thread backwards.
export function followTo(mode: Follow, at: number, end: number, asked: number): number | null {
  if (!mode) return null
  const to = mode === 'asked' ? Math.min(end, asked) : end
  return to > at + 1 ? to : null
}

// A question as it was sent. A long one is shown folded to six lines with a control to open it. All of
// it is always in the page and all of it was sent: folding only changes how much is on show.
function AskedWords({ message, className }: { message: UserMessage; className: string }) {
  const id = useId()
  const body = useRef<HTMLParagraphElement>(null)
  const [open, setOpen] = useState(false)
  // Until it can be measured, a question is taken to be long if it plainly is.
  const [long, setLong] = useState(message.text.length > 600 || message.text.split('\n').length > 8)
  useLayoutEffect(() => {
    const el = body.current
    if (!el || open) return
    const measure = () => setLong(el.scrollHeight > el.clientHeight + 1)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(el)
    return () => observer.disconnect()
  }, [open, message.text])
  const frame = useRef<HTMLDivElement>(null)
  const change = useRef<{ height: number; bottom: number; log: HTMLElement | null } | null>(null)
  const toggle = () => {
    const el = frame.current!
    const log = el.closest<HTMLElement>('[role="log"]')
    const { height, top, bottom } = el.getBoundingClientRect()
    // When the start is out of view, keep the visible button and following answer together.
    const anchor = open && log && top < log.getBoundingClientRect().top
    change.current = { height, bottom, log: anchor ? log : null }
    setOpen(!open)
  }
  useLayoutEffect(() => {
    const previous = change.current
    change.current = null
    if (!previous) return
    const el = frame.current!
    const { height, bottom } = el.getBoundingClientRect()
    if (previous.log) {
      // Resolve the fold and any browser scroll clamping in a single paint.
      previous.log.scrollTop += bottom - previous.bottom
    } else if (!calm()) {
      const easing = getComputedStyle(el).getPropertyValue('--ease-strong').trim() || 'ease-out'
      const motion = el.animate([{ height: previous.height + 'px' }, { height: height + 'px' }], { duration: 420, easing })
      return () => motion.cancel()
    }
  }, [open])
  return (
    <div className={className}>
      <div ref={frame} className="overflow-clip">
        <p ref={body} id={id} className={`[overflow-wrap:anywhere] whitespace-pre-wrap ${open ? '' : 'line-clamp-6'}`}>
          {message.text}
        </p>
      </div>
      {long && (
        <Button aria-expanded={open} aria-controls={id} onClick={toggle} className="relative mt-1 -mb-1 flex min-h-9 items-center gap-1 text-sm/5 font-semibold text-sky transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1 hover:text-ice">
          {open ? 'Show less' : 'Show more'}
          <Icon name="chevron" className={`size-4 transition-transform duration-240 ease-strong ${open ? 'rotate-180' : ''}`} />
        </Button>
      )}
    </div>
  )
}

// A question with its files in a row above its bubble. Files sent without a word have no bubble.
function Asked({ message, enter }: { message: UserMessage; enter: string }) {
  const { attachments: files = [], queued, text } = message
  return (
    <div data-asked={queued ? undefined : ''} data-queued={queued ? '' : undefined} className={`grid min-w-0 grid-cols-[minmax(0,1fr)] justify-items-end gap-2 ${enter}`}>
      {files.length > 0 && <SentFiles files={files} queued={queued} />}
      {!(files.length && text === wordless) && (
        <AskedWords message={message} className={`max-w-[84%] min-w-0 rounded-[24px] px-[18px] py-2.5 ${queued ? 'border-[1.5px] border-dashed border-sky/30 text-mist' : 'surface-bubble'}`} />
      )}
      {queued && <span className="sr-only">Queued</span>}
    </div>
  )
}

// Asks for a reply again. It waits while another reply is running, so two never run at once.
function Retry({ id, busy }: { id: string; busy: boolean }) {
  return (
    <Button disabled={busy} onClick={() => chat.retry(id)} className={`${RETRY} -ml-3 disabled:pointer-events-none disabled:opacity-45 data-disabled:pointer-events-none data-disabled:opacity-45`}>
      Retry
    </Button>
  )
}

// `busy` is whether a reply is running in this chat.
// `readOnly` is a chat someone else is reading: nothing in it asks, retries or writes.
// `onPutInType` opens the type picker, for someone signed in. `canJoin` is a guest who could make an
// account and `canConnect` is someone who has yet to connect Discord. An offer that suits none is left out.
export const MessageView = memo(function MessageView({ message, fresh, busy = false, readOnly = false, offer = 'community', canJoin = false, canConnect = false, onSettings, onPutInType }: { offer?: LimitPrompt; canJoin?: boolean; canConnect?: boolean; onSettings?: () => void; onPutInType?: () => void; message: Message; fresh: boolean; busy?: boolean; readOnly?: boolean }) {
  const enter = fresh ? 'animate-rise' : ''
  if (message.role === 'user') {
    return <Asked message={message} enter={enter} />
  }
  const { status } = message
  if (status === 'error') {
    return (
      <div className={`grid justify-items-start gap-0.5 ${enter}`}>
        <p role="status" className={`${NOTICE} justify-self-stretch`}>
          {message.text || 'That reply did not arrive. Try sending it again.'}
        </p>
        {/* A reply that failed can be asked for again. */}
        {!readOnly && <Retry id={message.id} busy={busy} />}
      </div>
    )
  }
  // A reply can say where each of its cards belongs. Its words are cut at those places, and the cards
  // go between the pieces in order. Cards with no place of their own follow the last words. A place
  // whose card has not arrived yet is simply not there yet.
  const streaming = status === 'thinking' || status === 'streaming'
  const { notice } = message
  const blocks = replyBlocks(streaming ? holdOffer(message.text) : message.text, streaming)
  // Each kind once to a reply, and only for its owner.
  const pieces = withOffers(blocks, { type: !readOnly && !!onPutInType, account: !readOnly && canJoin, discord: !readOnly && canConnect && !!onSettings })
  const action: Record<Offer, () => ReactNode> = {
    type: () => <TypeOffer key="type" onOpen={onPutInType!} />,
    account: () => <a key="account" className={`${button.ghost} justify-self-start`} href={accountLink(true)}>Create free account</a>,
    discord: () => <Button key="discord" onClick={onSettings} className={`${button.ghost} justify-self-start`}><DiscordMark />Connect Discord</Button>,
  }
  const say = (n: number) =>
    pieces[n].map((piece, i) =>
      'offer' in piece
        ? action[piece.offer]()
        : piece.text.trim() && <Markdown key={`words${n}:${i}`} text={piece.text} live={fresh} streaming={streaming && n === blocks.length - 1 && i === pieces[n].length - 1} />,
    )
  const visuals = status === 'stopped' ? [] : (message.visuals ?? (message.visual ? [message.visual] : []))
  // Each card keeps its own name within the reply, so what is open in one is not open in another.
  const card = (n: number) =>
    visuals[n] && visuals[n].kind !== 'webSources' && (
      <div key={`card${n}`} className={`grid min-w-0 gap-4 ${fresh ? 'animate-rise' : ''}`}>
        <VisualView id={n ? `${message.id}:${n}` : message.id} visual={visuals[n]} readOnly={readOnly} />
      </div>
    )
  return (
    <div className={`grid min-w-0 gap-4 ${enter}`}>
      {((streaming && !message.text) || !!message.steps?.length) && <Activity steps={message.steps ?? []} busy={streaming} />}
      {status === 'limit' && !message.text && <p className="text-[16.5px]/7">You’ve reached your message limit for today.</p>}
      {blocks.flatMap((_, n) => [say(n), n < blocks.length - 1 && card(n)])}
      {visuals.slice(blocks.length - 1).map((_, n) => card(blocks.length - 1 + n))}
      {/* Out of messages, for one person or a whole network. It is said in the reply's own words, which
          arrive like any reply, in the same place and the same type, so nothing is drawn twice when the
          last of them lands. Under them, one plain link to where the conversation can carry on. */}
      {status === 'limit' && offer === 'signup' && <a className={button.link} href={accountLink(true)}>Create a free account for {limit} messages a day</a>}
      {status === 'limit' && (offer === 'connect' || offer === 'join') && (
        <div className={`grid gap-4 ${fresh ? 'animate-word' : ''}`}>
          <p className="text-[16.5px]/7">
            {offer === 'connect'
              ? `Join the PA Discord server and connect your Discord account to get ${discordLimit} messages a day.`
              : `Your Discord is connected. Join the PA Discord server, then re-check in Settings to get ${discordLimit} messages a day.`}
          </p>
          {/* Too wide for one row on a phone, so there they stack at one width. */}
          <div className="grid w-fit gap-2 md:flex">
            <a href={DISCORD} target="_blank" rel="noopener noreferrer" className={button.primary}>
              Join the server
              <Icon name="external" className="size-4" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
            <Button onClick={onSettings} className={button.ghost}>
              {offer === 'connect' ? <><DiscordMark />Connect Discord</> : 'Open Settings'}
            </Button>
          </div>
        </div>
      )}
      {status === 'limit' && offer === 'unlocked' && (
        <p className={`text-[16.5px]/7 ${fresh ? 'animate-word' : ''}`}>
          You’re verified and now have {discordLimit} messages a day. Send your message again to continue.
        </p>
      )}
      {status === 'limit' && offer === 'community' && (
        <p className={`text-[16.5px]/7 ${fresh ? 'animate-word' : ''}`}>
          <a href={DISCORD} target="_blank" rel="noopener noreferrer" className="font-semibold text-sky underline decoration-sky/40 underline-offset-2 transition-colors duration-150 hover:text-ice">
            Keep the conversation going with <span className="whitespace-nowrap">our community<Icon name="external" className="ml-1.5 inline-block size-4 align-[-2px]" /></span>
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </p>
      )}
      {/* Something went wrong on the way and is being tried again. It is said while the reply is still
          arriving, and gone once it has. */}
      {streaming && notice && (
        <p role="status" className={`type-small text-haze ${fresh ? 'animate-word' : ''}`}>
          {notice}
        </p>
      )}
      {status === 'stopped' && (
        <p className="type-small flex items-center gap-3 font-medium text-haze">
          Stopped
          {!readOnly && <Retry id={message.id} busy={busy} />}
        </p>
      )}
    </div>
  )
})

export function ReplyStatus({ thread }: { thread: Thread }) {
  const active = thread.busy && thread.messages.find(m => m.role === 'bot' && (m.status === 'thinking' || m.status === 'streaming'))
  const opening = thread.entry?.kind === 'lesson' && thread.messages[1] === active
  const fallback = opening ? 'Preparing your lesson' : 'Thinking'
  const label = active && active.role === 'bot'
    ? active.notice ? 'Trying again…' : active.steps?.at(-1) ?? (active.text ? 'Writing the reply' : fallback)
    : undefined
  return <div role="status" className="sr-only">{label}</div>
}

// The point in a thread after which messages count as new. Normally that is now. A thread whose first
// question is still being answered has only just been started, here or from the landing page, so its
// first turn arrives like any other instead of simply being there.
function since(state: ChatState): number {
  const thread = state.threads.find((t) => t.id === state.activeId)
  const starting = thread?.busy && thread.messages.filter((m) => m.role === 'user' && !m.queued).length === 1
  // Turns read back from history carry no order of arrival, and are never new.
  return starting && thread.messages[0].seq > 0 ? thread.messages[0].seq - 1 : state.seq
}

// Which visual is open in full in each thread, by message id. Kept here so it is still true after
// moving to another chat and back.
const openIn = new Map<string, string>()

// Whether the page is laid out as on a phone, the same line as `md` in the styles. The server cannot know.
const MD = '(min-width: 43.75rem)'
const phoneNow = () => !matchMedia(MD).matches
const watchPhone = (changed: () => void) => {
  const query = matchMedia(MD)
  query.addEventListener('change', changed)
  return () => query.removeEventListener('change', changed)
}
const usePhone = () => useSyncExternalStore(watchPhone, phoneNow, () => undefined)

// Where Type Search's bar goes, over the ground that covers the cards passing under it. Until the bar is
// there, its ghost holds the room.
const BarPlace = ({ at, ghost, q, className }: { at?: Ref<HTMLDivElement>; ghost: boolean; q?: string; className: string }) => (
  <div ref={at} className={`group/bar w-full max-w-[680px] animate-word ${className}`}>
    <div aria-hidden="true" className="page-ground pointer-events-none absolute -top-[60px] -bottom-3.5 left-1/2 w-[100cqw] -translate-x-1/2 opacity-0 transition-opacity duration-150 group-data-stuck/bar:opacity-100" />
    {ghost && <BarGhost q={q} />}
  </div>
)

// Only the local design review links load the prototypes.
const PathSwitch = import.meta.env.DEV ? lazy(() => import('./path-lab').then(m => ({ default: m.PathSwitch }))) : null
const PathExample = import.meta.env.DEV ? lazy(() => import('./path-lab').then(m => ({ default: m.PathExample }))) : null

export function Chat() {
  const { path, settings: returned, error: returnedError } = useSearch({ from: '/app' })
  const navigate = useNavigate()
  const [settings, setSettings] = useState<boolean | 'type'>(!!returned)
  const showSettings = useCallback(() => setSettings(true), [])
  const addType = useCallback(() => setSettings('type'), [])
  const state = useChatState()
  const view = useChatView()
  // What the middle of the page shows: a conversation once one is selected, otherwise Home or a tool.
  // `stage` is what is on screen. It follows `goal` through a view transition, so what was there
  // recedes as what comes arrives, whether the change came from a link, a first question or the
  // browser's Back button. Moving from one conversation to another is not a change of stage.
  const goal: View | 'thread' = state.activeId ? 'thread' : view
  const [stage, setStage] = useState(goal)
  // Where Type Search puts its bar: in the place of the big composer, or on a phone above what scrolls. Its
  // query is read here for the first paint alone.
  const phone = usePhone()
  const [bar, setBar] = useState<HTMLElement | null>(null)
  const typed = useRouterState({ select: (s) => readPlace(s.location.search).q })
  const aim = useRef(goal)
  useLayoutEffect(() => {
    aim.current = goal
    if (stage === goal) return
    // oxlint-disable-next-line react/set-state-in-effect -- Synchronize the route before paint when native transitions are unavailable.
    if (calm() || !('startViewTransition' in document)) return setStage(goal)
    // Between Home and the tools only what sits under the big composer changes. The whole middle of the page
    // changes when Learn or a conversation arrives or leaves, and Type Search on a phone, where it has no
    // heading. stage.css reads this.
    document.documentElement.dataset.shift = [stage, goal].some((place) => place === 'thread' || place === 'learn' || (place === 'search' && phoneNow())) ? 'stage' : 'below'
    document.startViewTransition(() => flushSync(() => setStage(aim.current)))
  }, [goal, stage])
  const active = state.threads.find((t) => t.id === state.activeId)
  // A conversation chosen while a tool is still on screen is not drawn until the stage is its own.
  const thread = stage === 'thread' ? active : undefined
  const lessonId = thread?.entry?.kind === 'lesson' ? thread.entry.id : thread?.lessonId ?? undefined
  const { progress, lastLesson } = useLearning(state.threads, lessonId)
  const guest = state.usage?.accounts && !state.usage.email
  const email = state.usage?.email
  const offers = offersFor(state.usage)
  const pill = pillState(state.usage, useSavedType())
  const { activeId } = state
  useEffect(() => {
    if (!email) return
    void savedType.load(activeId)
    // The choice is the account's. Another tab or device may have changed it meanwhile.
    const refresh = () => document.visibilityState === 'visible' && void savedType.load()
    document.addEventListener('visibilitychange', refresh)
    return () => document.removeEventListener('visibilitychange', refresh)
  }, [email, activeId])
  const [picking, setPicking] = useState(false)
  const putInType = useCallback(() => setPicking(true), [setPicking])
  const last = thread?.messages.at(-1)
  const encourage = guest && !thread?.busy && last?.role === 'bot' && last.status === 'done' &&
    (Object.keys(progress).some(id => progress[id].length === findLesson(id)?.objectives.length)
      || state.threads.filter(t => !t.lessonId && t.entry?.kind !== 'lesson').length >= 2)
  useEffect(() => {
    const sync = (event: StorageEvent) => { if (event.key === 'pa:session-change') location.replace('/app') }
    const restore = (event: PageTransitionEvent) => { if (event.persisted) location.reload() }
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', restore)
    return () => { window.removeEventListener('storage', sync); window.removeEventListener('pageshow', restore) }
  }, [])
  const title = lessonId && thread ? lessonTitle(lessonId, thread.title, thread.renamed) : thread?.title || UNTITLED
  // A chat was chosen, by its address or from the list, and it has not been read back yet. That is
  // waiting, or a failure to say so about. It is never shown as a blank chat.
  const awaited = stage === 'thread' && !!state.activeId && !active && (!!state.loadingRecent || !!state.recentError)
  const [, redraw] = useState(0)
  const threadId = thread?.id
  const owner = (threadId && openIn.get(threadId)) || null
  const expansion = useMemo<Expansion>(
    () => ({
      owner,
      claim: (id) => {
        if (!threadId) return
        if (id) openIn.set(threadId, id)
        else openIn.delete(threadId)
        redraw((n) => n + 1)
      },
    }),
    [owner, threadId, redraw],
  )
  const [drawer, setDrawer] = useState(false)
  const [target, setTarget] = useState<Target>()
  const closeTarget = () => setTarget((t) => t && { ...t, open: false })
  const deleteNote = `“${target?.title}” will be removed. This can’t be undone.`
  const deleteWarning = `Deletes the chat “${target?.title}”`
  const answerDelete = (open: boolean, details: { returnValue?: unknown }) => {
    if (open) return
    if (target && details.returnValue === 'confirm') chat.remove(target.id)
    closeTarget()
  }
  // Rename and Delete take the list's place on a phone. One sheet is up at a time, never one on another.
  const pick = (kind: Target['kind'], t: Thread) => {
    setDrawer(false)
    setTarget({ kind, id: t.id, title: t.title || UNTITLED, open: true, sheet: sheetNow() })
  }
  // The control that opened Rename or Delete went away with the list. When they close on a phone,
  // the cursor goes back to the button that opens the list, not to nowhere.
  const done = target && !target.open && target.sheet
  useEffect(() => {
    if (!done) return
    const timer = window.setTimeout(() => {
      if (!document.activeElement || document.activeElement === document.body) document.querySelector<HTMLElement>('[data-open-chats]')?.focus()
    }, 320)
    return () => window.clearTimeout(timer)
  }, [done])

  // Only messages that arrive after a thread is opened ease in. Opening one shows it as it stands.
  const [opened, setOpened] = useState(() => ({ id: state.activeId, seq: since(state) }))
  if (opened.id !== state.activeId) setOpened({ id: state.activeId, seq: since(state) })

  const scroller = useRef<HTMLDivElement>(null)
  // On a phone the keyboard covers the foot of the screen without making the page any shorter, so the
  // composer would sit underneath it and the browser would slide the whole chat up to show it, header
  // and all. The chat is kept exactly as tall as what can be seen instead, so the header stays and the
  // composer sits on the keyboard. A thread that was at its end stays at its end.
  const shell = useRef<HTMLDivElement>(null)
  // Rotation rewraps messages before the viewport resize handler runs. Keep the
  // last scroll position measured at the old width for that case.
  const lastWidth = useRef(0)
  const wasAtEnd = useRef(false)
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    let frame = 0
    const fit = () => {
      frame = 0
      const box = shell.current
      const log = scroller.current
      if (!box || !log) return
      // Pinch zoom must remain free to pan around the existing page.
      if (Math.abs(view.scale - 1) >= 0.01) return
      if (view.offsetTop && window.scrollY) window.scrollTo(0, 0)
      const height = `${view.height}px`
      const reflow = lastWidth.current !== view.width
      if (!reflow && box.style.getPropertyValue('--seen') === height) return
      const atEnd = reflow ? wasAtEnd.current : log.scrollHeight - log.scrollTop - log.clientHeight < 80
      lastWidth.current = view.width
      box.style.setProperty('--seen', height)
      if (atEnd) log.scrollTop = log.scrollHeight
    }
    // Keyboard animations can fire both events in the same frame.
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(fit)
    }
    fit()
    view.addEventListener('resize', schedule)
    view.addEventListener('scroll', schedule)
    return () => {
      cancelAnimationFrame(frame)
      view.removeEventListener('resize', schedule)
      view.removeEventListener('scroll', schedule)
    }
  }, [])
  const foot = useRef<HTMLDivElement>(null)
  // How the thread keeps up with a reply that is arriving. 'asked' follows it down until the question
  // it answers reaches the top. 'end' stays pinned to the very end. null leaves the thread alone.
  const follow = useRef<Follow>(null)
  // Whether the reader has moved the thread themselves since this page last moved it.
  const touched = useRef(false)
  // Until when a glide this page started is taken to be still on its way.
  const gliding = useRef(0)
  // What the thread looked like the last time it was drawn: which one, its first turn and where that
  // sat, and a signature of its last turn that changes whenever the reply grows.
  const seen = useRef({ id: '', first: '', top: 0, last: '', count: 0 })
  useLayoutEffect(() => {
    const el = scroller.current!
    const was = seen.current
    const turns = thread?.messages ?? []
    const end = turns[turns.length - 1]
    const row = (id: string) => (id ? el.querySelector<HTMLElement>(`[data-turn="${id}"]`) : null)
    const now = {
      id: thread?.id ?? '',
      first: turns[0]?.id ?? '',
      top: 0,
      last: end ? `${end.id} ${end.role === 'bot' ? `${end.text.length} ${end.status} ${end.visuals?.length ?? (end.visual ? 1 : 0)}` : end.queued}` : '',
      count: turns.length,
    }
    now.top = row(now.first)?.offsetTop ?? 0
    seen.current = now
    if (!thread) return
    // A chat that is opened, or whose turns have just arrived, starts at its very end.
    if (was.id !== now.id || (was.count === 0 && now.count > 0)) {
      el.scrollTop = el.scrollHeight
      wasAtEnd.current = true
      // A short chat that is still being answered is followed like one just written in.
      follow.current ??= el.scrollHeight - el.clientHeight < 80 ? 'asked' : null
      return
    }
    // Earlier turns were added above. Move by exactly as much as they pushed the old first turn down,
    // so what the reader is looking at stays where it is, wherever they have scrolled to meanwhile.
    if (was.first !== now.first) {
      const moved = (row(was.first)?.offsetTop ?? was.top) - was.top
      if (moved) el.scrollTop += moved
      return
    }
    // The newest turn changed. Keep up with it in the way the reader last asked for, and only ever
    // forwards: a reply that is arriving never takes the thread back up.
    if (was.last === now.last) return
    const asked = el.querySelectorAll<HTMLElement>('[data-asked]')
    // The automatic lesson request is hidden. Keep its introduction in view as the chart arrives.
    const last = asked[asked.length - 1] ?? (lessonId ? el.querySelector<HTMLElement>('[data-turn]') : null)
    const top = last ? last.getBoundingClientRect().top - el.getBoundingClientRect().top + el.scrollTop - 12 : Infinity
    const to = followTo(follow.current, el.scrollTop, el.scrollHeight - el.clientHeight, top)
    if (to === null) return
    touched.current = false
    // A long way to go, as when a question has just been sent, is one glide. It is left to land: a
    // reply arrives many times a second, and starting the glide again each time would hold it still.
    // After that the thread simply steps down with the text as it grows.
    if (performance.now() < gliding.current) return
    if (to - el.scrollTop > 240 && !calm()) {
      gliding.current = performance.now() + 1200
      el.scrollTo({ top: to, behavior: 'smooth' })
    } else el.scrollTop = to
  }, [thread, lessonId])
  // The composer grows and shrinks with the message being written. A thread that was at its end stays there.
  useEffect(() => {
    const log = scroller.current
    if (stage !== 'thread' || !log) return
    // How the thread last stood, once settled. The browser moves it on its own when it grows, so a scroll
    // that comes with a new height says nothing about the reader.
    const look = () => ({ height: log.clientHeight, full: log.scrollHeight, atEnd: log.scrollHeight - log.scrollTop - log.clientHeight < 80 })
    let was = look()
    const settle = () => {
      if (log.clientHeight === was.height) was = look()
    }
    const watch = new ResizeObserver(() => {
      // More of a reply may have arrived since, without a scroll.
      if (log.scrollHeight === was.full ? was.atEnd : log.scrollHeight - log.scrollTop - was.height < 80) log.scrollTop = log.scrollHeight
      was = look()
    })
    log.addEventListener('scroll', settle, { passive: true })
    watch.observe(log)
    return () => {
      log.removeEventListener('scroll', settle)
      watch.disconnect()
    }
  }, [stage])
  // Home and the tools open at their top, wherever the place before them had been scrolled to.
  useLayoutEffect(() => {
    if (stage !== 'thread') scroller.current!.scrollTop = 0
  }, [stage])
  // Scrolling up to the first turn on screen brings the turns before it, one page at a time.
  const { before, loading, historyError, unloaded } = thread ?? {}
  const older = useReach(!!thread && !!before && !loading && !historyError && !unloaded, () => void chat.loadOlder(thread!.id), thread?.messages.length ?? 0, threadId, '240px 0px 0px 0px')
  const takeOver = () => {
    touched.current = true
    gliding.current = 0
  }

  // Where the cursor should go once that stage is on screen: the composer of Home, of a tool,
  // or of the conversation a first question has just started.
  const focusOn = useRef<typeof stage | null>(null)
  // What the tool on screen last said it is showing. Each tool reports on mount and on every change,
  // and its kind is its own name, so a report left by another tool is never sent from this one.
  const shown = useRef<EntryContext | null>(null)
  const onContext = useCallback((entry: EntryContext) => void (shown.current = entry), [])
  const send = (text: string, files: readonly Attachment[] = []) => {
    // A question can beat the first overview request. Preserve its origin without inventing figures.
    const entry: EntryContext | undefined = shown.current?.kind === stage ? shown.current
      : stage === 'analytics' ? { kind: 'analytics', charts: [] } : undefined
    const taken = thread ? chat.send(text, thread.id, undefined, files) : chat.send(text, null, entry, files)
    if (taken) follow.current = 'asked'
    if (taken && !thread) focusOn.current = 'thread'
    return taken
  }
  const openThread = (id: string) => {
    follow.current = null
    chat.open(id)
    setDrawer(false)
  }
  const [preview, setPreview] = useState<string>()
  const [previewPage, setPreviewPage] = useState(goal)
  if (goal !== previewPage) {
    setPreviewPage(goal)
    setPreview(undefined)
  }
  const openLesson = (id: string) => {
    setPreview(undefined)
    const lesson = findLesson(id)
    if (!lesson) return
    const prior = state.threads.find(t => (t.entry?.kind === 'lesson' && t.entry.id === id) || t.lessonId === id)
    if (prior) return openThread(prior.id)
    if (chat.send('Start the lesson “' + lesson.title + '”.', null, { kind: 'lesson', id, covered: progress[id] ?? [] })) {
      follow.current = 'asked'
    }
  }
  // Home shows the blank state, empties the composer and puts the cursor in it. Nothing is created
  // until the first message is sent. A tool is simply opened and the cursor stays where the
  // visitor put it, so the examples in the field keep turning. The link itself changes the address.
  const [draft, setDraft] = useState(0)
  const go = (to: View) => {
    follow.current = null
    setDrawer(false)
    focusOn.current = to === 'home' ? to : null
    if (to === 'home') setDraft((n) => n + 1)
  }
  // Sending the first message swaps the tool or the big composer for the compact one at the foot.
  // Keep the cursor in it. Opening an old thread from the list does not take focus.
  useEffect(() => {
    if (focusOn.current !== stage) return
    focusOn.current = null
    foot.current?.querySelector('textarea')?.focus()
  }, [stage, draft])
  // Arriving from the landing page with a question already asked: the cursor waits in the composer for
  // the follow-up. Not on touch screens, where it would raise the keyboard over the reply.
  useEffect(() => {
    if (!chat.getState().activeId || !window.matchMedia('(hover: hover)').matches) return
    // After the router has finished moving to this page, or it takes the focus back.
    const frame = requestAnimationFrame(() => foot.current?.querySelector('textarea')?.focus())
    return () => cancelAnimationFrame(frame)
  }, [])

  const input = thread && (
    <Composer variant="inline" label="Message" placeholder="Ask a follow-up" busy={thread.busy} onStop={() => chat.stop()} onSend={send} tools={<ChatType state={pill} onSettings={addType} />} />
  )
  const sidebar = <Sidebar state={state} onOpen={openThread} onGo={go} onPick={pick} />

  return (
    <div ref={shell} className="relative grid h-[var(--seen,100dvh)] grid-cols-[minmax(0,1fr)] overflow-hidden bg-abyss pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pl-[env(safe-area-inset-left)] md:grid-cols-[252px_minmax(0,1fr)]">
      <aside className="hidden min-h-0 flex-col gap-1 overflow-hidden px-2.5 py-3.5 md:flex">{sidebar}</aside>

      {/* On a phone the chats rise from the foot of the screen, like every other dialog there: Home, the tools,
          the pinned and recent chats with their menus, and today's count. The list scrolls inside the sheet. */}
      <Dialog presentation="sheet" open={drawer} onOpenChange={setDrawer}>
        <DialogContent className={`${sheet} flex flex-col gap-1 overflow-hidden bg-abyss px-2.5 pt-2.5 text-ice shadow-[0_-30px_80px_rgb(0_0_0/0.55)] inset-ring inset-ring-sky/25 backdrop:bg-scrim sheet:h-[92dvh] sheet:pb-[max(0.875rem,env(safe-area-inset-bottom))]`}>
          <SheetHandle />
          {/* The title, with a way out on its right that anyone can see and reach. */}
          <div className="flex min-h-11 items-center justify-between pl-3">
            <DialogTitle className="text-lg/6 font-semibold">Chats</DialogTitle>
            <DialogClose aria-label="Close chats" className={button.bare}>
              <Icon name="close" />
            </DialogClose>
          </div>
          <Sidebar state={state} onOpen={openThread} onGo={go} onPick={pick} bare />
        </DialogContent>
      </Dialog>

      <main className={`${stage === 'search' ? '@container/page' : ''} relative isolate grid min-h-0 min-w-0 grid-cols-[minmax(0,1fr)] grid-rows-[auto_minmax(0,1fr)_auto] overflow-hidden bg-night bg-[radial-gradient(120%_60%_at_50%_0,rgb(43_85_200/0.28),transparent_70%)] md:my-2 md:mr-2 md:rounded-[22px]`}>
        {/* A conversation is read on a flat ground. Every other place has the silk behind it,
            quieter on Learn, which has a sky of its own. */}
        <div aria-hidden="true" className={`silk-ground top-0 -z-10 transition-opacity duration-300 ${stage === 'thread' ? 'opacity-0' : stage === 'learn' ? 'opacity-60' : ''}`} />
        {/* Learn has its own chapter navigation. Only the mobile menu needs a hit area above the path. In Type
            Search the cards pass under this row, on the ground its bar brings along, so what scrolls there
            starts at the panel's top and leaves this row its room. */}
        <div className={stage === 'learn' ? 'pointer-events-none relative z-10 h-0' : stage === 'search' ? 'pointer-events-none relative z-30 h-0' : 'min-w-0'}>
          <div className="flex min-h-[60px] items-center gap-1 px-2.5">
            <Button aria-label="Open chats" data-open-chats="" onClick={() => setDrawer(true)} className={`${button.bare} pointer-events-auto md:hidden ${stage === 'learn' ? 'rounded-full bg-night/75 backdrop-blur-md' : ''}`}>
              <Icon name="menu" />
            </Button>
            {path && stage === 'home' && PathSwitch ? (
              <Suspense fallback={<div className="flex-1" />}><PathSwitch selected={path} /></Suspense>
            ) : thread && lessonId ? (
              <div className="flex-1">
                <h1 className="sr-only">{title}</h1>
              </div>
            ) : (
              <h1 className={stage === 'learn' ? 'sr-only' : 'flex min-w-0 flex-1 justify-center md:justify-start'}>
                {thread ? (
                  <ThreadMenu
                    thread={thread}
                    label={`Chat options, ${title}`}
                    onPick={pick}
                    className="inline-flex min-h-11 max-w-full min-w-0 items-center gap-1.5 rounded-[14px] px-3 text-[15.5px]/[22px] font-semibold text-ice transition-colors duration-150 hover:bg-sky/8 data-open:bg-sky/8"
                  >
                    <Title id={thread.id} text={title} />
                    <Icon name="chevron" className="size-4 text-haze" />
                  </ThreadMenu>
                ) : awaited ? (
                  <span role="status" aria-label="Loading this chat" className="flex h-11 items-center px-3">
                    <i className={`h-4 w-44 ${BONE}`} />
                  </span>
                ) : (
                  <span className="px-3 text-[15.5px]/[22px] font-semibold text-mist">{PLACES.find((place) => place.view === stage)?.label ?? UNTITLED}</span>
                )}
              </h1>
            )}
            {guest && <a href={accountLink()} className={button.link + ' pointer-events-auto ml-auto px-3'}>Log in</a>}
            {/* A chat with something in it can be shared. It stays private until a link is made. */}
            {thread && thread.messages.length > 0 ? (
              <ShareButton key={thread.id} threadId={thread.id} />
            ) : (
              <span aria-hidden="true" className={guest ? "hidden" : "w-11 shrink-0 md:hidden"} />
            )}
          </div>
        </div>
        <div className="stage flex min-h-0 min-w-0 flex-col">
          {/* iOS draws the text cursor in the wrong place when a field in something sticky is first focused, so on a
              phone the bar stands outside what scrolls. It is there from the start, so it has nothing to stick to. */}
          {stage === 'search' && (
            <div className="relative z-20 flex animate-rise justify-center px-5 pt-[60px] md:hidden">
              <BarPlace at={phone === true ? setBar : undefined} ghost={!bar} q={typed} className="relative" />
            </div>
          )}
          <div
            ref={scroller}
            data-scroller=""
            role={stage === 'thread' ? 'log' : undefined}
            aria-label={stage === 'thread' ? 'Conversation' : undefined}
            tabIndex={0}
            onWheel={takeOver}
            onPointerDown={takeOver}
            onTouchMove={takeOver}
            onKeyDown={takeOver}
            onScrollEnd={() => {
              gliding.current = 0
            }}
            onScroll={(event) => {
              const el = event.currentTarget
              const nearEnd = el.scrollHeight - el.scrollTop - el.clientHeight < 80
              if (window.visualViewport?.width === lastWidth.current) wasAtEnd.current = nearEnd
              // A scroll this page started says nothing about the reader. One the reader made says how to
              // follow from here: taken to the end, stay at the end as more arrives. Anywhere else, stay put.
              if (!touched.current) return
              follow.current = nearEnd ? 'end' : null
            }}
            className={`relative min-h-0 flex-1 overflow-auto overscroll-contain px-5 pb-9 [overflow-anchor:none] [scrollbar-width:thin] md:px-10 md:[mask-image:linear-gradient(#000_calc(100%-32px),transparent)] ${stage === 'learn' ? 'pt-2 md:pt-9' : stage === 'search' ? '' : 'pt-3'}`}
          >
            {thread ? (
              <div className="mx-auto grid max-w-[720px] gap-[22px]">
                {/* Above the first turn: where earlier turns arrive. It keeps one height whatever it shows. */}
                {unloaded && !historyError && thread.messages.length === 0 ? (
                  <ThreadSkeleton />
                ) : (
                  (before || loading || historyError || unloaded) && (
                    <div ref={older} className="grid h-11 place-items-center">
                      {historyError ? (
                        <Button onClick={() => void chat.loadOlder(thread.id)} className={RETRY}>
                          {unloaded ? 'This chat did not load. Try again' : 'Earlier messages did not load. Try again'}
                        </Button>
                      ) : (
                        loading && <Dots label="Loading earlier messages" />
                      )}
                    </div>
                  )
                )}
                <Expanded value={expansion}>
                  {/* LessonHeader already identifies the automatic opening turn. */}
                  {thread.messages.map((message, index) => !index && !before && lessonId ? null : (
                    <div key={message.id} data-turn={message.id} className="grid min-w-0">
                      {!index && !before && thread.entry && <WorkspaceAttachment entry={thread.entry} />}
                      <MessageView message={message} fresh={message.seq > opened.seq} busy={thread.busy} offer={limitPrompt(state.usage)} canJoin={offers.account} canConnect={offers.discord} onSettings={showSettings} onPutInType={email ? putInType : undefined} />
                    </div>
                  ))}
                </Expanded>
                {encourage && <SavePrompt />}
              </div>
            ) : awaited ? (
              <div className="mx-auto max-w-[720px]">
                {state.recentError ? (
                  <p role="status" className={`${NOTICE} flex flex-wrap items-center gap-x-2`}>
                    This chat did not load.
                    <Button onClick={() => void chat.loadRecent()} className={RETRY}>
                      Try again
                    </Button>
                  </p>
                ) : (
                  <ThreadSkeleton />
                )}
              </div>
            ) : stage === 'learn' ? (
              <LearningPath lastLesson={lastLesson} progress={progress} onLesson={setPreview} />
            ) : (
              // Home and the tools share one heading and one big composer, which never move: the same
              // place and the same size on each, on a phone too. Only the words of the heading, the
              // examples in the field and what sits underneath belong to the place. A conversation on its
              // way out leaves this empty for the one frame before Home takes it.
              stage !== 'thread' && (
                <div className={`flex animate-rise flex-col items-center ${stage === 'home' ? 'gap-10 md:gap-[clamp(1.75rem,10dvh-44px,3rem)]' : `pb-6 md:gap-8 ${stage === 'search' ? '' : 'gap-7'}`} ${stage === 'search' ? 'pt-4 md:pt-[calc(clamp(0px,25dvh-180px,3.5rem)+72px)]' : 'pt-[clamp(0px,25dvh-180px,3.5rem)]'}`}>
                  {/* Type Search's bar stays in view while its cards scroll, so it stands beside them, not in a box above. */}
                  <div ref={foot} className={stage === 'search' ? 'contents' : 'grid w-full max-w-[780px] justify-items-center gap-6 text-center md:gap-7'}>
                    {/* Room for two lines whatever the words, set on the lower one, so the composer never moves. */}
                    <h2 className={`type-display min-h-[2.12em] items-end !text-[2rem] md:!text-[2.25rem] lg:!text-[3rem] ${stage === 'search' ? 'relative z-10 hidden text-center md:flex' : 'flex'}`}>
                      <span key={stage} className="animate-word">
                        {HERO[stage].title}
                      </span>
                    </h2>
                    {stage === 'search' ? (
                      <BarPlace at={phone === false ? setBar : undefined} ghost={!bar} q={typed} className="sticky top-[60px] -mt-1 data-stuck:z-20 max-md:hidden" />
                    ) : (
                      <Composer key={draft} variant="hero" label="Message" placeholder={HERO[stage].examples} onSend={send} tools={<TypePill state={pill} onSettings={addType} />} />
                    )}
                  </div>
                  <div key={stage} className="below @container w-full animate-rise">
                    {stage === 'home' && path && PathExample ? (
                      <Suspense fallback={null}><PathExample selected={path} onLesson={setPreview} /></Suspense>
                    ) : stage === 'home' ? (
                      <HomeCards onGo={go} />
                    ) : stage === 'search' ? (
                      <SearchWorkspace onContext={onContext} onAsk={send} bar={bar} />
                    ) : stage === 'analytics' ? (
                      <AnalyticsWorkspace onContext={onContext} />
                    ) : (
                      <ChartWorkspace onContext={onContext} />
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        </div>

        {awaited && (
          // The composer's place is held, so the conversation does not move when it arrives.
          <div aria-hidden="true" className="px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:px-10">
            <div className="mx-auto max-w-[720px]">
              <i className={`block h-14 ${BONE} !rounded-[28px]`} />
              <span className="mt-2 block h-5" />
            </div>
          </div>
        )}
        {thread && (
          <div ref={foot} className="animate-rise px-5 pb-[max(0.875rem,env(safe-area-inset-bottom))] md:px-10">
            <div className="mx-auto max-w-[720px]">
              {lessonId ? (
                <LessonHeader key={lessonId} id={lessonId} progress={progress} onLesson={setPreview}>
                  {input}
                </LessonHeader>
              ) : input}
              <ReplyStatus thread={thread} />
            </div>
          </div>
        )}
      </main>

      {email && (
        <TypeDialog
          open={picking}
          onOpenChange={setPicking}
          // The button that opened it is gone once a type is saved. Carry on from the composer.
          onSaved={() => requestAnimationFrame(() => window.matchMedia('(hover: hover)').matches && foot.current?.querySelector('textarea')?.focus())}
        />
      )}

      {preview && <LessonPreview id={preview} progress={progress} onStart={openLesson} onClose={() => setPreview(undefined)} />}

      {email && (
        <SettingsDialog
          email={email}
          discord={!!state.usage?.discord}
          error={returnedError}
          open={!!settings}
          atType={settings === 'type'}
          onOpenChange={(open) => {
            setSettings(open)
            // Coming back from Discord is over once this closes. A reload should not open it again.
            if (!open && returned) void navigate({ to: '.', search: {}, replace: true, resetScroll: false })
          }}
        />
      )}

      <Dialog presentation={target?.sheet ? 'sheet' : 'dialog'} open={target?.kind === 'rename' && target.open} onOpenChange={(open) => !open && closeTarget()}>
        <DialogContent className={MODAL}>
          <SheetHandle />
          <DialogTitle className="text-lg/6 font-semibold">Rename chat</DialogTitle>
          <form
            className="grid gap-4"
            onSubmit={(event) => {
              event.preventDefault()
              if (target && chat.rename(target.id, String(new FormData(event.currentTarget).get('name') ?? ''))) closeTarget()
            }}
          >
            <Field name="name" className="group grid gap-2">
              <FieldLabel className="type-small text-mist">Name</FieldLabel>
              <Input
                key={target?.id}
                defaultValue={target?.title}
                required
                pattern=".*\S.*"
                maxLength={60}
                autoComplete="off"
                onFocus={(event) => event.currentTarget.select()}
                className="min-h-12 w-full min-w-0 rounded-2xl bg-abyss px-4 inset-ring inset-ring-sky/30 group-data-invalid:inset-ring-2 group-data-invalid:inset-ring-coral focus-visible:inset-ring-2 focus-visible:inset-ring-sky focus-visible:outline-none"
              />
              <FieldError className="text-[13.5px]/5 font-medium text-coral">Give the chat a name.</FieldError>
            </Field>
            <div className="flex justify-end gap-2">
              <DialogClose className={button.ghost}>Cancel</DialogClose>
              <Button type="submit" className={button.primary}>
                Save name
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deleting always asks first. An alert dialog cannot present as a sheet, so on a small touch
          screen the same question rises as a sheet instead. Swiping it away or pressing outside cancels. */}
      {target?.sheet ? (
        <Dialog presentation="sheet" open={target.kind === 'delete' && target.open} onOpenChange={answerDelete}>
          <DialogContent className={MODAL}>
            <SheetHandle />
            <DialogTitle className="text-lg/6 font-semibold">Delete this chat?</DialogTitle>
            <DialogDescription className="text-mist">{deleteNote}</DialogDescription>
            <div className="mt-1.5 grid grid-cols-2 gap-2">
              <DialogClose className={button.ghost}>Cancel</DialogClose>
              <DialogClose value="confirm" data-agent-confirm={deleteWarning} className={button.danger}>
                Delete chat
              </DialogClose>
            </div>
          </DialogContent>
        </Dialog>
      ) : (
        <AlertDialog open={target?.kind === 'delete' && target.open} onOpenChange={answerDelete}>
          <AlertDialogContent className={MODAL}>
            <AlertDialogTitle className="text-lg/6 font-semibold">Delete this chat?</AlertDialogTitle>
            <AlertDialogDescription className="text-mist">{deleteNote}</AlertDialogDescription>
            <div className="mt-1.5 flex justify-end gap-2">
              <AlertDialogClose className={button.ghost}>Cancel</AlertDialogClose>
              <AlertDialogClose value="confirm" data-agent-confirm={deleteWarning} className={button.danger}>
                Delete chat
              </AlertDialogClose>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  )
}
