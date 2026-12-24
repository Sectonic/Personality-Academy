import { useContext, useEffect, useEffectEvent, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Pagination, PaginationEllipsis, PaginationItem, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/react/pagination'

import type { Page, Profile, Search } from './contracts'
import { AnimalStack, Photo, TypeCard, TypeChart, TypeId } from './diagrams'
import { ANIMALS, orderCode } from './ops'
import { wordsOf } from './people-filter'
import { Identifier, Links, PersonTile, describe, fromRecord, useProfile } from './profile'
import type { Shown, Side } from './profile'
import { Expanded, Icon, Smooth, button, calm } from './ui'

const PANEL = 'surface-panel rounded-3xl p-[18px] md:rounded-[28px] md:p-6'

// The filters the agent searched with: `NT · not Blast last`. Searches saved earlier are written the way a type
// code is: modality, family, functions, Savior, Animals, last Animal, Social Type. People cannot edit a search. They ask, and the agent changes the filters.
export function filtersOf(query: Search): string {
  const functions = query.first && query.second ? `${query.first}/${query.second}` : query.first ? `${query.first} first` : query.second ? `${query.second} second` : ''
  return [query.name && `“${query.name}”`, query.mod, query.coins?.join(' '), query.family, functions, query.savior && `${query.savior} Savior`, query.animals, query.lastAnimal && `(${ANIMALS[query.lastAnimal].name}) last`, query.social && `· Social Type ${query.social}`, query.match?.length && (query.name ? '· ' : '') + wordsOf(query.match)].filter(Boolean).join(' ')
}

const count = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'person' : 'people'}`

const PREVIEW = 4
const SIZE = 12
// How long a collapse takes. It matches the height transition in Smooth.
const CLOSE = 420

// Where a search was left: collapsed or open, on which page, and every page fetched so far. Kept
// outside the component so it survives leaving the thread and coming back.
type Kept = { full: boolean; page: number; pages: Map<number, Profile[]> }
const kept = new Map<string, Kept>()

async function fetchPage(query: Search, offset: number): Promise<Page> {
  const response = await fetch('/api/people', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query, offset }) })
  if (!response.ok) throw new Error(`people ${response.status}`)
  const page = (await response.json()) as Page
  if (!Array.isArray(page?.people)) throw new Error('people: unexpected reply')
  return page
}

const pause = (ms: number) => new Promise((done) => setTimeout(done, ms))

const PAGE_LINK =
  'grid h-11 min-w-11 place-items-center rounded-full px-1 text-sm/5 font-semibold text-mist tabular-nums transition-[background-color,color,box-shadow] duration-150 hover:bg-sky/12 hover:text-ice data-current:bg-sky/18 data-current:text-ice data-current:inset-ring data-current:inset-ring-sky/40 data-disabled:pointer-events-none data-disabled:opacity-35'

// The people a search found, set straight into the conversation: one line saying which filters were
// used and how many matched, then four cards. There is no box around them and nothing scrolls inside:
// the thread is the only thing that scrolls. "Show more" opens the search in full, twelve to a page,
// with the pages numbered at the bottom right. "Show less" at the bottom left closes it to the four
// again. A thread has one search open in full at a time: opening another closes this one back to its
// four and to its first page. Every change of size or content is a movement: the grid eases to its new height, cards fade
// in, and a page being fetched keeps the old one in place, dimmed, until it can be swapped.
export function ResultsCard({ id, page: found }: { id: string; page: Page }) {
  const [open, dialog] = useProfile()
  const thread = useContext(Expanded)
  const [store] = useState<Kept>(() => kept.get(id) ?? { full: false, page: 1, pages: new Map() })
  // What is on screen now, the page on its way, and the height to hold while closing.
  const [view, setView] = useState({ full: store.full && (!thread || thread.owner === id), page: store.page })
  const [pending, setPending] = useState<number | null>(null)
  const [clip, setClip] = useState<number | null>(null)
  const [note, setNote] = useState('')
  // Cards that were there when the search was first drawn do not animate. Later ones do.
  const [live, setLive] = useState(false)
  const [roomy, setRoomy] = useState(false)
  const section = useRef<HTMLElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const want = useRef<number | null>(null)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])

  const filters = filtersOf(found.query)
  const preview = found.people.slice(0, PREVIEW)
  const pageCount = Math.ceil(found.total / SIZE)
  const expanded = view.full && clip === null
  const people = view.full ? (store.pages.get(view.page) ?? preview) : preview
  const staying = new Set(preview.map((p) => p.id))
  // Opening for the first time: the four stay and blank cards hold the room for the rest.
  const blanks = pending !== null && !view.full ? Math.max(0, Math.min(SIZE, found.total) - people.length) : 0
  const from = (view.page - 1) * SIZE + 1
  const to = Math.min(from + SIZE - 1, found.total)
  const range = `${from === to ? '' : `${from.toLocaleString('en')}–`}${to.toLocaleString('en')} of ${found.total.toLocaleString('en')}`

  // Bring the top of the search into view when it has been scrolled past, so a new page is read from
  // its first card.
  const toTop = () => {
    const log = section.current?.closest('[role="log"]')
    if (!log) return
    const by = section.current!.getBoundingClientRect().top - log.getBoundingClientRect().top - 12
    if (by < 0) log.scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' })
  }

  // While another search above this one closes, keep this one where the reader pressed it. Stop as
  // soon as the reader scrolls for themselves.
  const hold = () => {
    const log = section.current?.closest('[role="log"]')
    if (!log) return
    const top = section.current!.getBoundingClientRect().top
    const until = performance.now() + CLOSE + 120
    const hold = new AbortController()
    const letGo = () => hold.abort()
    for (const type of ['wheel', 'touchmove', 'pointerdown', 'keydown']) {
      log.addEventListener(type, letGo, { passive: true, signal: hold.signal })
    }
    const step = () => {
      if (!section.current || performance.now() > until || hold.signal.aborted) return letGo()
      const moved = section.current.getBoundingClientRect().top - top
      if (moved) log.scrollTop += moved
      requestAnimationFrame(step)
    }
    requestAnimationFrame(step)
  }

  const go = async (n: number) => {
    window.clearTimeout(timer.current)
    const swapping = expanded
    if (thread && thread.owner !== id) {
      if (thread.owner) hold()
      thread.claim(id)
    }
    want.current = n
    setClip(null)
    setLive(true)
    setNote('')
    setPending(n)
    setRoomy((section.current?.clientWidth ?? 0) >= 560)
    if (swapping) toTop()
    try {
      if (!store.pages.has(n)) store.pages.set(n, (await fetchPage(found.query, (n - 1) * SIZE)).people.slice(0, SIZE))
      // A page that is already here still dims the old one for a moment, so the swap reads as a change.
      else if (swapping && !calm()) await pause(140)
      if (want.current !== n) return
      Object.assign(store, { full: true, page: n })
      kept.set(id, store)
      setView({ full: true, page: n })
    } catch {
      if (want.current !== n) return
      setNote(swapping ? `Page ${n} did not load. Try it again.` : 'Those did not load. Try again.')
      if (!swapping) thread?.claim(null)
    }
    setPending(null)
  }

  // Back to the four and to page one. `asked` is the reader pressing Show less. Otherwise another
  // search took the place, and this one closes without moving the thread or giving the place up.
  const less = (asked: boolean) => {
    window.clearTimeout(timer.current)
    want.current = null
    setPending(null)
    setNote('')
    setLive(true)
    Object.assign(store, { full: false, page: 1 })
    const close = () => {
      setView({ full: false, page: 1 })
      setClip(null)
    }
    if (asked) {
      toTop()
      thread?.claim(null)
    }
    if (!view.full) return close()
    // Hold the grid at the height of four cards while the rest fade, then take them away.
    const fourth = list.current?.children[PREVIEW - 1] as HTMLElement | undefined
    if (!fourth || calm()) return close()
    setClip(fourth.offsetTop + fourth.offsetHeight)
    timer.current = window.setTimeout(close, CLOSE)
  }
  const owner = thread?.owner
  const closeOther = useEffectEvent(() => {
    if (thread && owner !== id && (view.full || pending !== null) && clip === null) less(false)
  })
  // oxlint-disable-next-line react/set-state-in-effect -- Collapse the previous results when another card claims the shared view.
  useEffect(() => closeOther(), [owner])

  return (
    <section ref={section} aria-label={`${count(found.total)} found${filters ? ` for ${filters}` : ''}`} className="@container grid gap-3">
      <p className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
        {filters && <span className="font-mono text-[15px]/[1.5] font-medium tracking-[-0.02em] text-ice">{filters}</span>}
        <span className="type-small text-haze tabular-nums">{found.total ? count(found.total) : 'No one matches'}</span>
      </p>
      {people.length > 0 && (
        <Smooth height={clip}>
          <ul ref={list} inert={pending !== null && view.full} className={`relative grid grid-cols-2 gap-2.5 transition-opacity duration-150 @[560px]:grid-cols-4 ${pending !== null && view.full ? 'opacity-40' : ''}`}>
            {people.map((person, i) => (
              <Tile key={person.id} fresh={live} order={i} leaving={clip !== null && !(view.page === 1 && staying.has(person.id))}>
                <PersonTile person={fromRecord(person)} onOpen={open} />
              </Tile>
            ))}
            {Array.from({ length: blanks }, (_, i) => (
              <li key={`blank${i}`} aria-hidden="true" style={{ animationDelay: `${i * 24}ms` }} className="grid animate-arrive gap-2 rounded-[20px] bg-sky/6 p-1.5 pb-2.5 inset-ring inset-ring-sky/12">
                <span className="aspect-[4/5] w-full animate-pulse rounded-[15px] bg-sky/8" />
                <span className="grid gap-0.5 px-1.5">
                  <span className="text-sm/[1.3]">&nbsp;</span>
                  <span className="py-[0.15em] font-mono text-[11px] leading-none">&nbsp;</span>
                </span>
              </li>
            ))}
          </ul>
        </Smooth>
      )}
      {found.total > preview.length && (
        <div className="flex min-h-11 flex-wrap items-center gap-x-4 gap-y-1">
          <Button onClick={expanded ? () => less(true) : () => go(1)} pendingAnnouncement="Loading more people" className={`${button.ghost} data-pending:opacity-60`}>
            <span className="in-data-pending:hidden">{expanded ? 'Show less' : 'Show more'}</span>
            <span className="not-in-data-pending:hidden">Loading</span>
          </Button>
          <p aria-live="polite" className="type-small text-haze tabular-nums">
            {note || (expanded && range)}
          </p>
          {expanded && pageCount > 1 && (
            <Pagination aria-label={`Pages of ${filters || 'results'}`} pageCount={pageCount} page={pending ?? view.page} onPageChange={(n) => void go(n)} siblings={roomy ? 1 : 0} className="ml-auto transition-opacity duration-300 starting:opacity-0">
              <PaginationList className="flex items-center @[300px]:gap-0.5">
                {({ items }) => (
                  <>
                    <PaginationItem>
                      <PaginationPrevious aria-label="Previous page" className={PAGE_LINK}>
                        <Icon name="prev" />
                      </PaginationPrevious>
                    </PaginationItem>
                    {items.map((item) => (
                      <PaginationItem key={item}>{typeof item === 'number' ? <PaginationLink page={item} aria-label={`Page ${item}`} className={PAGE_LINK} /> : <PaginationEllipsis className="grid h-11 w-3 @[300px]:w-5 place-items-center text-haze" />}</PaginationItem>
                    ))}
                    <PaginationItem>
                      <PaginationNext aria-label="Next page" className={PAGE_LINK}>
                        <Icon name="next" />
                      </PaginationNext>
                    </PaginationItem>
                  </>
                )}
              </PaginationList>
            </Pagination>
          )}
        </div>
      )}
      {dialog}
    </section>
  )
}

// One place in the grid. A card that arrives after the search was first drawn rises in, a little
// after the one before it. A card on its way out fades where it stands.
function Tile({ fresh, order, leaving, children }: { fresh: boolean; order: number; leaving: boolean; children: ReactNode }) {
  const [enter] = useState(fresh)
  return (
    <li inert={leaving} style={enter ? { animationDelay: `${Math.min(order, SIZE) * 24}ms` } : undefined} className={`transition-opacity duration-200 ${enter ? 'animate-arrive' : ''} ${leaving ? 'opacity-0' : ''}`}>
      {children}
    </li>
  )
}

const CODE = 'font-mono text-[1.1875rem]/[1.3] font-medium tracking-[-0.02em]'
// Columns for several subjects: two across once there is room, three for three, five or six.
const TWO = '@[420px]/types:grid-cols-2'
const THREE = `${TWO} @[600px]/types:grid-cols-3`
const COLUMNS = ['', '', TWO, THREE, TWO, THREE, THREE]

// The one type view. Each subject is a person with their type, a type with nobody attached, or an
// Animal order on its own, in any mix, up to six. One subject gets the full treatment: for a person,
// who they are above the diagram and stack with their links below; for a type, the diagram and stack;
// for an order, only the stack. A type or an order with nobody attached sits straight in the
// conversation, alone or among several. Only a person, who can be pressed, is on a card. Several
// have space between and nothing around them, in rows of two or three. On a phone they are one to a row, with who it is on the left
// and the diagram on the right. Nothing scrolls sideways and no name or code is cut short.
export function Types({ sides: all }: { sides: readonly Side[] }) {
  const [open, dialog] = useProfile()
  const sides = all.slice(0, 6)
  const [only] = sides
  if (!only) return null
  if (sides.length > 1) {
    // Beside a person's card, a bare subject keeps the card's inset so labels and diagrams still line up.
    // With no cards at all, wider gaps do the grouping instead.
    const mixed = sides.some((side) => 'person' in side)
    return (
      <div className="@container/types">
        <div className={`grid ${mixed ? 'gap-3' : 'gap-x-6 gap-y-7'} ${COLUMNS[sides.length]}`}>
          {sides.map((side, i) => (
            <SubjectCard key={i} side={side} inset={mixed} onOpen={open} />
          ))}
        </div>
        {dialog}
      </div>
    )
  }
  if ('order' in only)
    return (
      <figure className="grid w-full max-w-[260px] gap-2.5">
        <figcaption className={CODE}>{orderCode(only.order)}</figcaption>
        <AnimalStack order={only.order} dense />
      </figure>
    )
  if ('type' in only)
    return <TypeCard type={only.type} />
  const { person } = only
  return (
    <div className={`${PANEL} @container grid gap-5`}>
      <Button aria-label={`${describe(person)}. Open full type`} onClick={() => open(person)} className="group grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3.5 justify-self-start rounded-3xl p-1.5 pr-4 text-left transition-colors duration-150 hover:bg-sky/8">
        <Photo src={person.thumbPhoto ?? person.photo} name={person.name} focus={person.focus} className="h-[72px] w-[60px] rounded-2xl ring-1 ring-sky/25 transition-[box-shadow] duration-240 group-hover:ring-sky/60" />
        <span className="grid min-w-0 justify-items-start gap-1.5">
          <span className="max-w-full truncate text-xl/[1.25] font-bold tracking-[-0.02em]">{person.name}</span>
          <Identifier person={person} size="sm" className="text-mist" />
        </span>
      </Button>
      {person.type ? (
        <div className="grid items-center gap-6 @[600px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @[600px]:gap-8">
          <TypeChart type={person.type} className="mx-auto w-full max-w-[380px]" />
          <AnimalStack order={person.type.order} type={person.type} />
        </div>
      ) : (
        <p className="text-mist">Only part of this type is on record, so there is no diagram to draw yet.</p>
      )}
      <Links person={person} />
      {dialog}
    </div>
  )
}

// Who or what it is sits beside its diagram on a phone, and above it once cards share a row.
const SUBJECT_ID = 'flex-wrap gap-y-1 !whitespace-normal [&>span:first-child]:whitespace-normal @[170px]/subject:text-[13px]'
const WIDE = '@[420px]/types:justify-items-center @[420px]/types:text-center'

// One subject among several. A person is on a card of their own. A type or an order has no card. A person is their photo, name and identifier, and
// pressing them opens their profile. A type is its identifier. An order is its code. Under or beside
// that: the diagram, or the stack for an order. Cards in a row share their two rows, so every
// diagram starts at the same height whatever sits above it.
function SubjectCard({ side, inset, onOpen }: { side: Side; inset: boolean; onOpen: (person: Shown) => void }) {
  const person = 'person' in side ? side.person : null
  const type = person ? person.type : 'type' in side ? side.type : null
  return (
    <div className={`${person ? 'surface-panel rounded-3xl' : ''} ${inset ? 'p-3.5 @[420px]/types:p-[18px]' : ''} grid grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] items-center gap-3 @[420px]/types:row-span-2 @[420px]/types:grid-cols-1 @[420px]/types:grid-rows-subgrid @[420px]/types:gap-2.5 ${WIDE}`}>
      {/* The header is the container its text sizes by. The card cannot be: a container cannot share rows with its neighbours. */}
      <div className={`@container/subject grid w-full min-w-0 justify-items-start @[420px]/types:self-end ${WIDE}`}>
        {person ? (
          <Button aria-label={`${describe(person)}. Open full type`} onClick={() => onOpen(person)} className={`group -m-1.5 grid min-w-0 grid-cols-[minmax(0,1fr)] justify-items-start gap-1.5 rounded-2xl p-1.5 text-left transition-colors duration-150 hover:bg-sky/8 ${WIDE}`}>
            <Photo src={person.thumbPhoto ?? person.photo} name={person.name} focus={person.focus} className="size-12 rounded-full ring-1 ring-sky/25 transition-[box-shadow] duration-240 group-hover:ring-sky/60 @[420px]/types:size-16" />
            <span className="max-w-full text-[17px]/[1.25] font-bold tracking-[-0.02em] text-balance [overflow-wrap:anywhere]">{person.name}</span>
            <Identifier person={person} size="xs" className={`text-mist ${SUBJECT_ID}`} />
          </Button>
        ) : type ? (
          <TypeId type={type} size="xs" className={SUBJECT_ID} />
        ) : (
          'order' in side && <span className={CODE}>{orderCode(side.order)}</span>
        )}
      </div>
      <div className="grid w-full min-w-0 justify-items-center @[420px]/types:self-start">
        {type ? <TypeChart type={type} className="w-full max-w-[300px]" /> : 'order' in side ? <AnimalStack order={side.order} dense className="w-full max-w-[250px] text-left" /> : <p className="type-small text-haze">Only part of this type is on record.</p>}
      </div>
    </div>
  )
}
