import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Pagination, PaginationEllipsis, PaginationItem, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/react/pagination'

import type { Page, Profile } from './contracts'
import type { EntryContext } from './entry'
import { PersonTile, fromRecord, useProfile } from './profile'
import type { Mark } from './pills'
import { Rail, SearchBar, Starters } from './SearchBar'
import { conditionsOf, possible } from './people-filter'
import { SIZE, chipsOf, readPlace } from './type-query'
import type { Place, Reading } from './type-query'
import { Icon, Smooth, button, calm } from './ui'

type Found = { body: string; page: number; total: number; people: Profile[] }

// Every page fetched and every query read so far. Kept outside the component, so coming back with the
// browser's Back button shows the same people at once.
const kept = { found: new Map<string, Found>(), readings: new Map<string, Reading>(), traces: new Map<string, Record<string, number[]>>() }

class SlowDown extends Error {}

async function post<T>(url: string, body: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal })
  if (response.status === 429) throw new SlowDown()
  if (!response.ok) throw new Error(`${url} ${response.status}`)
  return (await response.json()) as T
}

const NOTHING: Reading = { wishes: [], ask: false }

// What the query asks for, read by the server. Typing on calls off the reading before it.
function useReading(q: string) {
  const [, arrived] = useState(0)
  const [failed, setFailed] = useState<{ q: string; slow: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const reading = q ? kept.readings.get(q) : NOTHING
  useEffect(() => {
    if (!q || kept.readings.has(q)) return
    const stop = new AbortController()
    void (async () => {
      try {
        const read = await post<Reading>('/api/search', JSON.stringify({ q }), stop.signal)
        if (!Array.isArray(read?.wishes)) throw new Error('search: unexpected reply')
        kept.readings.set(q, read)
        setFailed(null)
        arrived((n) => n + 1)
      } catch (error) {
        if (!stop.signal.aborted) setFailed({ q, slow: error instanceof SlowDown })
      }
    })()
    return () => stop.abort()
  }, [q, attempt])
  // The words behind each filter follow a moment later. Nothing waits for them, and nothing is said if
  // they do not come.
  const wishes = reading?.wishes
  useEffect(() => {
    if (!q || !wishes?.length || kept.traces.has(q)) return
    const stop = new AbortController()
    post<Record<string, number[]>>('/api/search', JSON.stringify({ q, trace: wishes.map(({ id, not }) => ({ id, not })) }), stop.signal).then(
      (words) => {
        kept.traces.set(q, words)
        arrived((n) => n + 1)
      },
      () => {
        if (stop.signal.aborted) return
        kept.traces.set(q, {})
        arrived((n) => n + 1)
      },
    )
    return () => stop.abort()
  }, [q, wishes])
  return { reading, words: kept.traces.get(q), failed: failed?.q === q && !reading ? failed : null, retry: () => setAttempt((n) => n + 1) }
}

// Between the bar and the first card.
const GAP = 16

const PAGE_LINK =
  'grid h-11 min-w-11 place-items-center rounded-full px-1 text-sm/5 font-semibold text-mist tabular-nums transition-[background-color,color,box-shadow] duration-150 hover:bg-sky/12 hover:text-ice data-current:bg-sky/18 data-current:text-ice data-current:inset-ring data-current:inset-ring-sky/40 data-disabled:pointer-events-none data-disabled:opacity-35'

// Everyone in the archive, most recently added first, twelve to a page, narrowed by one bar that takes a
// type, a trait, a name or a mix of them in plain words. The address says what is on show. Every time the
// people on show change, `onContext` is told who they are, so a question taken to a chat brings them along.
// `bar` is where the bar goes, over the cards. It stays in view while they scroll.
export function SearchWorkspace({ onContext, onAsk, bar }: { onContext: (entry: EntryContext) => void; onAsk: (q: string) => void; bar: HTMLElement | null }) {
  const [open, dialog] = useProfile()
  const navigate = useNavigate()
  // On the way to another place the address has already changed while this is still on screen. What
  // was showing stays until it is gone.
  const address = useSearch({ from: '/app/search', shouldThrow: false })
  const [held, setHeld] = useState(address)
  if (address && address !== held) setHeld(address)
  // The router passes on whatever the route's own check left out, so it is read again here.
  const { q = '', page = 1 } = useMemo(() => readPlace(held ?? {}), [held])
  const { reading, words, failed: unread, retry } = useReading(q)
  // The last query that was read. Its people stay on show, dimmed, while the next one is.
  const [latest, setLatest] = useState({ q, reading: reading ?? NOTHING })
  if (reading && (latest.q !== q || latest.reading !== reading)) setLatest({ q, reading })
  const read = reading ?? latest.reading
  const asked = useMemo(() => ({ wishes: read.wishes.map(({ id, not }) => ({ id, not })), name: read.name?.text }), [read])
  const filtered = asked.wishes.length > 0 || !!asked.name
  // A question, or words that say nothing about a type or a person. Neither is a search.
  const nothing = !!q && !read.wishes.length && !read.name
  const body = useMemo(
    () => (reading ? JSON.stringify({ query: { name: asked.name, match: conditionsOf(asked.wishes) }, offset: (page - 1) * SIZE, recent: !asked.name }) : undefined),
    [reading, asked, page],
  )
  // The filters whose words are known, for the pills. Until the next query's are, the last ones stay on the
  // words that are still there.
  const [tinted, setTinted] = useState<{ q: string; from?: Reading; marks: Mark[] }>({ q: '', marks: [] })
  if (reading && (words || !reading.wishes.length) && (tinted.q !== q || tinted.from !== reading)) {
    // Several filters that spell out one part of a code are one pill.
    const marks = chipsOf(reading.wishes).map(({ keys, not }) => ({ key: keys[0], not, words: keys.flatMap((key) => words?.[key] ?? []) }))
    setTinted({ q, from: reading, marks: [...marks, ...(reading.name ? [{ key: 'name', not: false, words: reading.name.words }] : [])] })
  }

  const [shown, setShown] = useState(() => (body ? kept.found.get(body) : undefined))
  const [failed, setFailed] = useState<{ body: string; slow: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [roomy, setRoomy] = useState(false)
  // Cards on the first page drawn are simply there. Those that come afterwards rise in.
  const [live, setLive] = useState(false)
  const section = useRef<HTMLElement>(null)

  const problem = unread ?? (body && failed?.body === body ? failed : null)
  // The people on screen belong to an earlier question until this one is answered.
  const stale = shown?.body !== body
  const people = shown?.people
  const total = shown?.total ?? 0
  const pageCount = Math.ceil(total / SIZE)
  const from = ((shown?.page ?? 1) - 1) * SIZE + 1
  const to = from + (people?.length ?? 0) - 1

  // Changes replace the address, so Back leaves Type Search in one step and Forward returns to it as
  // it was. A query still being typed when the visitor leaves must not bring them back.
  const go = (change: (latest: Place) => Place) => {
    if (!address) return
    setLive(true)
    void navigate({ to: '/app/search', search: (latest) => change(readPlace(latest)), replace: true, resetScroll: false })
  }
  // How far the first card has gone up under the bar. Below zero there is still room between them.
  const under = () => (bar && section.current ? bar.getBoundingClientRect().bottom - section.current.getBoundingClientRect().top : 0)
  // Brings the first card back into view when it has been scrolled past, with the bar left where it is.
  const reveal = (behavior: ScrollBehavior) => {
    const by = under() + GAP
    if (by > 0 && bar?.hasAttribute('data-stuck')) section.current?.closest('[data-scroller]')?.scrollBy({ top: -by, behavior })
  }
  const search = (next: string) => {
    // Fewer people make a shorter page. While the bar is held at the top the page keeps its length, or the bar
    // would drop down under the hand that is typing.
    const log = section.current?.closest('[data-scroller]')
    if (log && bar?.hasAttribute('data-stuck')) section.current!.style.minHeight = `${log.clientHeight}px`
    go(() => (next ? { q: next } : {}))
    reveal('auto')
  }
  const turn = (n: number) => {
    go((latest) => ({ ...latest, page: n > 1 ? n : undefined }))
    reveal(calm() ? 'auto' : 'smooth')
  }
  const watch = useEffectEvent((log: Element) => {
    // 60 is where it sticks, under the page's name.
    bar!.toggleAttribute('data-stuck', log.scrollTop > 0 && bar!.getBoundingClientRect().top - log.getBoundingClientRect().top < 60.5)
    if (!log.scrollTop) section.current!.style.minHeight = ''
  })
  useEffect(() => {
    const log = section.current?.closest('[data-scroller]')
    if (!log || !bar) return
    const look = () => watch(log)
    look()
    log.addEventListener('scroll', look, { passive: true })
    return () => log.removeEventListener('scroll', look)
  }, [bar])

  const toLast = useEffectEvent((count: number) => go((latest) => ({ ...latest, page: Math.ceil(count / SIZE) })))
  useEffect(() => {
    if (!body) return
    const here = kept.found.get(body)
    const stop = new AbortController()
    // A page that is already here still dims the old one for a moment, so the swap reads as a change.
    const timer = setTimeout(async () => {
      setRoomy((section.current?.clientWidth ?? 0) >= 560)
      setFailed(null)
      try {
        let found = here
        if (!found) {
          const reply = await post<Page>('/api/people', body, stop.signal)
          if (!Array.isArray(reply?.people)) throw new Error('people: unexpected reply')
          // An address can name a page past the end. Show the last one there is.
          if (!reply.people.length && reply.total) return toLast(reply.total)
          found = { body, page, total: reply.total, people: reply.people.slice(0, SIZE) }
          kept.found.set(body, found)
        }
        if (!stop.signal.aborted) setShown(found)
      } catch (error) {
        if (!stop.signal.aborted) setFailed({ body, slow: error instanceof SlowDown })
      }
    }, here && !calm() ? 140 : 0)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [body, page, attempt])

  // The filters are the ones on now. People and a count go with them only once they are the answer to them.
  useEffect(() => {
    const answer = body && shown?.body === body ? shown : undefined
    onContext({ kind: 'search', page, people: answer?.people.map((p) => p.name) ?? [], total: answer?.total, ...(q && reading && filtered && { asked: { q, wishes: asked.wishes, ...(asked.name && { name: asked.name }) } }) })
  }, [q, reading, asked, filtered, page, body, shown, onContext])

  const askInChat = (
    <Button onClick={() => onAsk(q)} className={button.primary}>
      Ask in chat
      <Icon name="arrow" className="size-4" />
    </Button>
  )
  const said = reading ? [...(asked.name ? [asked.name] : []), ...chipsOf(asked.wishes).map(({ label, not }) => (not ? 'not ' : '') + label)].join(', ') : ''

  return (
    <section ref={section} aria-label="People on record" className="@container mx-auto grid max-w-[720px] grid-cols-1 content-start gap-3">
        {bar &&
          createPortal(
            <div role="search" aria-label="People">
              <SearchBar q={q} onQuery={search} reading={!!q && !reading && !unread} read={tinted} said={said} />
              {q && !(nothing && reading) ? (
                <Rail>
                  <p className={`text-[15px]/5 font-semibold text-ice tabular-nums transition-opacity duration-150 ${stale ? 'opacity-40' : ''}`}>{shown && !problem && `${total.toLocaleString('en')} ${total === 1 ? 'person' : 'people'}`}</p>
                </Rail>
              ) : (
                <Starters onPick={search} />
              )}
            </div>,
            bar,
          )}
        <Smooth>
          {reading && (read.ask || nothing) && (
            // A question is offered to the assistant. Nothing is sent, and no message is used, until it is pressed.
            <div className="surface-panel mb-3 flex animate-word flex-wrap items-center justify-between gap-x-5 gap-y-4 rounded-[26px] p-5">
              <div className="grid min-w-0 flex-1 basis-[240px] gap-1">
                <h3 className="type-h3">{read.ask ? 'That sounds like a question' : 'No type, trait or name in that'}</h3>
                <p className="text-[15px]/6 text-mist">{read.ask ? 'The assistant can answer it in a chat.' : 'Try one of the searches above, or ask the assistant.'}</p>
              </div>
              {askInChat}
            </div>
          )}
        </Smooth>
        {read.reduced && (
          <p role="status" className="type-small text-haze">
            Only names can be searched right now.
          </p>
        )}
        {problem && (
          <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-[20px] bg-sky/8 px-4 py-3 text-mist inset-ring inset-ring-sky/20">
            {problem.slow ? 'That was a lot of searches. Wait a minute, then try again.' : page > 1 ? `Page ${page} did not load.` : 'These did not load.'}
            <Button onClick={unread ? retry : () => setAttempt((n) => n + 1)} className="min-h-11 rounded-full px-3 text-sm/5 font-semibold text-sky transition-colors duration-150 hover:text-ice">
              Try again
            </Button>
          </p>
        )}
        <Smooth>
          {people?.length === 0 && (
            <div className={`grid justify-items-center gap-3 rounded-[26px] bg-sky/6 px-5 py-12 text-center inset-ring inset-ring-sky/12 transition-opacity duration-150 ${stale ? 'opacity-40' : 'animate-arrive'}`}>
              <h3 className="type-h3">No one on record matches</h3>
              <p className="max-w-[36ch] text-mist">{possible(conditionsOf(asked.wishes)) ? 'Try saying less, or change the search.' : 'No type can be all of that at once.'}</p>
            </div>
          )}
          <ul inert={stale} hidden={nothing && !!reading} className={`${nothing && reading ? 'hidden' : 'grid'} grid-cols-2 gap-2.5 transition-opacity duration-150 @[560px]:grid-cols-4 ${stale && people ? 'opacity-40' : ''}`}>
            {people
              ? people.map((person, i) => (
                  <li key={person.id} style={live ? { animationDelay: `${i * 24}ms` } : undefined} className={live ? 'animate-arrive' : ''}>
                    <PersonTile person={fromRecord(person)} onOpen={open} />
                  </li>
                ))
              : !problem &&
                // The first page is on its way. Blank cards hold its room.
                Array.from({ length: SIZE }, (_, i) => (
                  <li key={i} aria-hidden="true" className="grid gap-2 rounded-[20px] bg-sky/6 p-1.5 pb-2.5 inset-ring inset-ring-sky/12">
                    <span className="aspect-[4/5] w-full animate-pulse rounded-[15px] bg-sky/8" />
                    <span className="grid gap-0.5 px-1.5">
                      <span className="text-sm/[1.3]">&nbsp;</span>
                      <span className="py-[0.15em] font-mono text-[11px] leading-none">&nbsp;</span>
                    </span>
                  </li>
                ))}
          </ul>
        </Smooth>
        <div className={`${nothing && reading ? 'hidden' : 'flex'} min-h-11 flex-wrap items-center gap-x-4`}>
          <p aria-live="polite" className={`type-small text-haze tabular-nums ${people?.length === 0 || (q && pageCount === 1) ? 'sr-only' : ''}`}>
            {people?.length ? `${from.toLocaleString('en')}–${to.toLocaleString('en')} of ${total.toLocaleString('en')}` : people ? 'No matches' : !problem && 'Loading people'}
          </p>
        {pageCount > 1 && (
          <Pagination aria-label="Pages of people" pageCount={pageCount} page={page} onPageChange={turn} siblings={roomy ? 1 : 0} className="ml-auto">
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
      {dialog}
    </section>
  )
}
