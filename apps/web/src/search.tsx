import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'
import { Pagination, PaginationEllipsis, PaginationItem, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/react/pagination'

import type { Page, Profile } from './contracts'
import type { EntryContext } from './entry'
import { PersonTile, fromRecord, useProfile } from './profile'
import type { Layout } from './layout-lab'
import { SearchFilters } from './SearchFilters'
import { SIZE, chosenIn, readPlace, requestOf } from './search-filter'
import type { Filter, Place } from './search-filter'
import { Icon, Smooth, button, calm } from './ui'

type Found = { body: string; page: number; total: number; people: Profile[] }

// Every page fetched so far, by what was asked for, and whether the filters were left open. Kept
// outside the component, so coming back with the browser's Back button shows the same people at once.
const kept = { found: new Map<string, Found>(), open: false }

// Several switches flipped in a row make one request.
const FLIP_PAUSE = 200

class SlowDown extends Error {}

async function fetchPeople(body: string, signal: AbortSignal): Promise<Page> {
  const response = await fetch('/api/people', { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal })
  if (response.status === 429) throw new SlowDown()
  if (!response.ok) throw new Error(`people ${response.status}`)
  const found = (await response.json()) as Page
  if (!Array.isArray(found?.people)) throw new Error('people: unexpected reply')
  return found
}

const PAGE_LINK =
  'grid h-11 min-w-11 place-items-center rounded-full px-1 text-sm/5 font-semibold text-mist tabular-nums transition-[background-color,color,box-shadow] duration-150 hover:bg-sky/12 hover:text-ice data-current:bg-sky/18 data-current:text-ice data-current:inset-ring data-current:inset-ring-sky/40 data-disabled:pointer-events-none data-disabled:opacity-35'

// Everyone in the archive, most recently added first, twelve to a page, narrowed by name and by OPS
// type. Nothing here asks the assistant anything: it is all read from the directory. The address says
// what is on show. The page's own composer sits above. Every time the people on show change,
// `onContext` is told who they are, so a question sent from that composer takes them along with it.
//
// `bar` is where layout A keeps the name field and the Filters button: above what scrolls.
export function SearchWorkspace({ onContext, layout, bar }: { onContext: (entry: EntryContext) => void; layout?: Layout; bar?: HTMLElement | null }) {
  const [open, dialog] = useProfile()
  const navigate = useNavigate()
  // On the way to another place the address has already changed while this is still on screen. What
  // was showing stays until it is gone.
  const address = useSearch({ from: '/app/search', shouldThrow: false })
  const [held, setHeld] = useState(address)
  if (address && address !== held) setHeld(address)
  // The router passes on whatever the route's own check left out, so it is read again here.
  const place = useMemo(() => readPlace(held ?? {}), [held])
  const { page = 1, ...filter } = place
  const body = useMemo(() => JSON.stringify(requestOf(place)), [place])

  const [shown, setShown] = useState(() => kept.found.get(body))
  const [failed, setFailed] = useState<{ body: string; slow: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [panel, setPanel] = useState(kept.open)
  const [roomy, setRoomy] = useState(false)
  // Cards on the first page drawn are simply there. Those that come afterwards rise in.
  const [live, setLive] = useState(false)
  const section = useRef<HTMLElement>(null)
  const toggle = useRef<HTMLButtonElement>(null)
  const [clears, setClears] = useState(0)
  const pause = useRef(0)

  const problem = failed?.body === body ? failed : null
  // The people on screen belong to an earlier question until this one is answered.
  const stale = shown?.body !== body
  const people = shown?.people
  const total = shown?.total ?? 0
  const pageCount = Math.ceil(total / SIZE)
  const from = ((shown?.page ?? 1) - 1) * SIZE + 1
  const to = from + (people?.length ?? 0) - 1

  // Changes replace the address, so Back leaves Type Search in one step and Forward returns to it as
  // it was. A name still being typed when the visitor leaves must not bring them back.
  const go = (change: (latest: Place) => Place, wait = 0) => {
    if (!address) return
    pause.current = wait
    setLive(true)
    void navigate({ to: '/app/search', search: (latest) => ({ ...change(readPlace(latest)), layout: latest.layout }), replace: true, resetScroll: false })
  }
  const narrow = (change: (latest: Filter) => Filter) => go((latest) => ({ ...change(latest), page: undefined }), FLIP_PAUSE)
  const clear = () => {
    narrow(() => ({}))
    setClears((n) => n + 1)
    toggle.current?.focus()
  }
  // Bring the top of the results back into view when it has been scrolled past, or `always` up to the top.
  const reveal = (always = false) => {
    const log = section.current?.closest('[data-scroller]')
    const by = log ? section.current!.getBoundingClientRect().top - log.getBoundingClientRect().top - 12 : 0
    if (log && (always || by < 0)) log.scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' })
  }
  const turn = (n: number) => {
    go((latest) => ({ ...latest, page: n > 1 ? n : undefined }))
    reveal()
  }

  const toLast = useEffectEvent((count: number) => go((latest) => ({ ...latest, page: Math.ceil(count / SIZE) })))
  useEffect(() => {
    const here = kept.found.get(body)
    const stop = new AbortController()
    // A page that is already here still dims the old one for a moment, so the swap reads as a change.
    const timer = setTimeout(async () => {
      setRoomy((section.current?.clientWidth ?? 0) >= 560)
      setFailed(null)
      try {
        let found = here
        if (!found) {
          const reply = await fetchPeople(body, stop.signal)
          // An address can name a page past the end. Show the last one there is.
          if (!reply.people.length && reply.total) return toLast(reply.total)
          found = { body, page, total: reply.total, people: reply.people.slice(0, SIZE) }
          kept.found.set(body, found)
        }
        if (!stop.signal.aborted) setShown(found)
      } catch (error) {
        if (!stop.signal.aborted) setFailed({ body, slow: error instanceof SlowDown })
      }
    }, here ? (calm() ? 0 : 140) : pause.current)
    return () => {
      clearTimeout(timer)
      stop.abort()
    }
  }, [body, page, attempt])

  // The filters are the ones switched on now. People and a count go with them only once they are the answer to them.
  useEffect(() => {
    const { page: at = 1, ...on } = place
    const answer = shown?.body === body ? shown : undefined
    onContext({ kind: 'search', page: at, people: answer?.people.map((p) => p.name) ?? [], total: answer?.total, ...(Object.keys(on).length && { filter: on }) })
  }, [place, body, shown, onContext])

  return (
    <section ref={section} aria-label="People on record" className="@container mx-auto grid max-w-[720px] grid-cols-1 gap-3">
        <SearchFilters
          filter={filter}
          total={problem ? undefined : shown?.total}
          open={panel}
          onOpen={(next) => {
            kept.open = next
            setPanel(next)
            // A's button can be pressed with the panel's place scrolled out of view. B's panel opens under the
            // big composer, with room for half of it, so it is brought up.
            if (layout) reveal(layout === 'b' && next)
          }}
          layout={layout}
          bar={bar}
          onChange={narrow}
          onClear={clear}
          clears={clears}
          toggle={toggle}
        />
        {problem && (
          <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-[20px] bg-sky/8 px-4 py-3 text-mist inset-ring inset-ring-sky/20">
            {problem.slow ? 'That was a lot of searches. Wait a minute, then try again.' : page > 1 ? `Page ${page} did not load.` : 'These did not load.'}
            <Button onClick={() => setAttempt((n) => n + 1)} className="min-h-11 rounded-full px-3 text-sm/5 font-semibold text-sky transition-colors duration-150 hover:text-ice">
              Try again
            </Button>
          </p>
        )}
        <Smooth>
          {people?.length === 0 && (
            <div className={`grid justify-items-center gap-3 rounded-[26px] bg-sky/6 px-5 py-12 text-center inset-ring inset-ring-sky/12 transition-opacity duration-150 ${stale ? 'opacity-40' : 'animate-arrive'}`}>
              <h3 className="type-h3">No one on record matches</h3>
              <p className="max-w-[36ch] text-mist">{!filter.name ? 'Try fewer filters.' : chosenIn(filter).length ? 'Check the spelling, or try fewer filters.' : 'Check the spelling.'}</p>
              <Button onClick={clear} className={button.ghost}>
                Clear all
              </Button>
            </div>
          )}
          <ul inert={stale} className={`grid grid-cols-2 gap-2.5 transition-opacity duration-150 @[560px]:grid-cols-4 ${stale && people ? 'opacity-40' : ''}`}>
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
        <div className="flex min-h-11 flex-wrap items-center gap-x-4">
          <p aria-live="polite" className={`type-small text-haze tabular-nums ${people?.length === 0 ? 'sr-only' : ''}`}>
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
