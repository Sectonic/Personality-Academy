import { useEffect, useRef, useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Pagination, PaginationEllipsis, PaginationItem, PaginationLink, PaginationList, PaginationNext, PaginationPrevious } from '@ui-sdk/react/pagination'

import type { Page, Profile } from './contracts'
import type { EntryContext } from './entry'
import { PersonTile, fromRecord, useProfile } from './profile'
import { Icon, Smooth, calm } from './ui'

const SIZE = 12

// Where Type Search was left: the page on show and every page fetched so far. Kept outside the
// component, so coming back with the browser's Back button shows the same people at once.
const kept = { page: 1, total: 0, pages: new Map<number, Profile[]>() }

async function fetchPage(page: number): Promise<Page> {
  const response = await fetch('/api/people', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query: {}, offset: (page - 1) * SIZE, recent: true }) })
  if (!response.ok) throw new Error(`people ${response.status}`)
  const found = (await response.json()) as Page
  if (!Array.isArray(found?.people)) throw new Error('people: unexpected reply')
  return found
}

const PAGE_LINK =
  'grid h-11 min-w-11 place-items-center rounded-full px-1 text-sm/5 font-semibold text-mist tabular-nums transition-[background-color,color,box-shadow] duration-150 hover:bg-sky/12 hover:text-ice data-current:bg-sky/18 data-current:text-ice data-current:inset-ring data-current:inset-ring-sky/40 data-disabled:pointer-events-none data-disabled:opacity-35'

// Everyone in the archive, most recently added first, twelve to a page. Nothing here asks the
// assistant anything: the cards open and the pages turn. The page's own composer sits above. Every
// time the people on show change, `onContext` is told who they are, so a question sent from that
// composer takes them along with it.
export function SearchWorkspace({ onContext }: { onContext: (entry: EntryContext) => void }) {
  const [open, dialog] = useProfile()
  const [page, setPage] = useState(kept.page)
  const [pending, setPending] = useState<number | null>(null)
  const [failed, setFailed] = useState<number | null>(null)
  const [roomy, setRoomy] = useState(false)
  // Cards on the first page drawn are simply there. A page turned to afterwards rises in.
  const [live, setLive] = useState(false)
  const section = useRef<HTMLElement>(null)
  const want = useRef<number | null>(null)

  const people = kept.pages.get(page)
  const pageCount = Math.ceil(kept.total / SIZE)
  const from = (page - 1) * SIZE + 1
  const to = from + (people?.length ?? 0) - 1

  const go = async (n: number, turned = true) => {
    want.current = n
    setFailed(null)
    setPending(n)
    setLive(turned)
    setRoomy((section.current?.clientWidth ?? 0) >= 560)
    // Bring the first card back into view when the grid's top has been scrolled past.
    const log = section.current?.closest('[data-scroller]')
    const by = log ? section.current!.getBoundingClientRect().top - log.getBoundingClientRect().top - 12 : 0
    if (turned && by < 0) log!.scrollBy({ top: by, behavior: calm() ? 'auto' : 'smooth' })
    try {
      if (!kept.pages.has(n)) {
        const found = await fetchPage(n)
        kept.total = found.total
        kept.pages.set(n, found.people.slice(0, SIZE))
      }
      // A page that is already here still dims the old one for a moment, so the swap reads as a change.
      else if (turned && !calm()) await new Promise((done) => setTimeout(done, 140))
      if (want.current !== n) return
      kept.page = n
      setPage(n)
    } catch {
      if (want.current !== n) return
      setFailed(n)
    }
    setPending(null)
  }
  useEffect(() => {
    // oxlint-disable-next-line react/set-state-in-effect -- Initialize the loading state and measure the mounted grid before the first fetch.
    if (!kept.pages.has(kept.page)) void go(kept.page, false)
    return () => {
      want.current = null
    }
  }, [])

  useEffect(() => onContext({ kind: 'search', page, people: (people ?? []).map((p) => p.name) }), [page, people, onContext])

  return (
    <section ref={section} aria-label="People on record" className="@container mx-auto grid max-w-[720px] gap-3">
        {failed !== null && (
          <p role="status" className="flex flex-wrap items-center gap-x-2 rounded-[20px] bg-sky/8 px-4 py-3 text-mist inset-ring inset-ring-sky/20">
            {people ? `Page ${failed} did not load.` : 'These did not load.'}
            <Button onClick={() => void go(failed, !!people)} className="min-h-11 rounded-full px-3 text-sm/5 font-semibold text-sky transition-colors duration-150 hover:text-ice">
              Try again
            </Button>
          </p>
        )}
        <Smooth>
          <ul inert={pending !== null} className={`grid grid-cols-2 gap-2.5 transition-opacity duration-150 @[560px]:grid-cols-4 ${pending !== null && people ? 'opacity-40' : ''}`}>
            {people
              ? people.map((person, i) => (
                  <li key={person.id} style={live ? { animationDelay: `${i * 24}ms` } : undefined} className={live ? 'animate-arrive' : ''}>
                    <PersonTile person={fromRecord(person)} onOpen={open} />
                  </li>
                ))
              : failed === null &&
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
          <p aria-live="polite" className="type-small text-haze tabular-nums">
            {people ? `${from.toLocaleString('en')}–${to.toLocaleString('en')} of ${kept.total.toLocaleString('en')}` : failed === null && 'Loading people'}
          </p>
        {pageCount > 1 && (
          <Pagination aria-label="Pages of people" pageCount={pageCount} page={pending ?? page} onPageChange={(n) => void go(n)} siblings={roomy ? 1 : 0} className="ml-auto">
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
