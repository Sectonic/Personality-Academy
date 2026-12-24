import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'

import { QUERY_MAX } from './type-query'
import type { Chip } from './type-query'
import { Icon, button } from './ui'

const TYPING_PAUSE = 280

// What to try when nothing is typed, chosen to show the kinds of thing it takes: letters with an Animal,
// a modality, two words only this community uses, something ruled out, and a Myers-Briggs type.
export const STARTERS = ['NT blast last', 'Double feminine', 'Jumpers', 'Glass lizards', 'NF, not play last', 'INTJ']

const BAR = 'composer-surface flex h-12 min-w-0 items-center rounded-full pr-1 pl-4 text-haze'
// Words stand a little further apart, so that two tints side by side do not touch.
const TEXT = 'text-[17px]/7 [word-spacing:3px]'
const HINT = 'Describe a type or name someone'

// The bar before the page has come to life, in the same place and size.
export const BarGhost = ({ q }: { q?: string }) => (
  <div aria-hidden="true">
    <span className={BAR}>
      <Icon name="search" />
      <span className={`truncate px-3 ${TEXT} ${q ? 'text-ice' : ''}`}>{q ?? HINT}</span>
    </span>
    <span className="mt-2 block h-11" />
  </div>
)

// A filter and the words it came from, as places in the query.
export type Mark = { key: string; not: boolean; words: readonly number[] }

// The query once more behind the field, letter for letter, with a tint under the words that became filters.
// The field's own text is on top, so the tint is all that is seen of this.
function Traced({ text, marks, lit }: { text: string; marks: readonly Mark[]; lit: string | null }) {
  const words = text.split(/(\s+)/)
  // Neighbouring words of one filter are one mark, with the space between them.
  const runs: { text: string; mark?: Mark }[] = []
  words.forEach((piece, i) => {
    // Pieces alternate: a word, then the space after it.
    const of = (n: number) => marks.find((mark) => mark.words.includes(n))
    const mark = i % 2 ? (of((i - 1) / 2) === of((i + 1) / 2) ? of((i - 1) / 2) : undefined) : of(i / 2)
    const last = runs.at(-1)
    if (last && last.mark === mark) last.text += piece
    else runs.push({ text: piece, mark })
  })
  return runs.map(({ text, mark }, i) =>
    mark ? (
      <span
        key={i}
        data-mark={mark.key}
        className={`-mx-[2.5px] rounded-[7px] px-[2.5px] py-0.5 transition-[background-color,box-shadow,opacity] duration-150 motion-safe:animate-word ${mark.not ? 'inset-ring inset-ring-sky/45' : 'bg-sky/18'} ${lit === mark.key ? (mark.not ? 'bg-sky/18 inset-ring-sky' : 'bg-sky/38') : ''}`}
      >
        {text}
      </span>
    ) : (
      <span key={i}>{text}</span>
    ),
  )
}

type BarProps = {
  q: string
  onQuery: (q: string) => void
  // Whether the query in the address is still being read.
  reading: boolean
  marks: readonly Mark[]
  lit: string | null
  field: RefObject<HTMLInputElement | null>
}
// One field for everything. It keeps what is being typed and passes it on at a pause. A query that arrives
// from outside, as from a starter or Back, replaces it. The echo of what was just passed on does not.
export function SearchBar({ q, onQuery, reading, marks, lit, field }: BarProps) {
  const [draft, setDraft] = useState(q)
  const [sent, setSent] = useState(q)
  const [seen, setSeen] = useState(q)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const under = useRef<HTMLDivElement>(null)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (q !== seen) {
    setSeen(q)
    if (q !== sent) {
      setSent(q)
      setDraft(q)
    }
  }
  const pass = (value: string) => {
    clearTimeout(timer.current)
    const next = value.trim()
    setSent(next)
    if (next !== q) onQuery(next)
  }
  const follow = () => {
    if (under.current && field.current) under.current.style.transform = `translateX(${-field.current.scrollLeft}px)`
  }
  // The tint belongs to the words that were read. While they are being changed there is none.
  const settled = draft.trim() === q && draft === draft.trimStart() && !/\s{2}/.test(draft)
  return (
    <InputGroup className={BAR}>
      <Icon name="search" className={`size-5 transition-colors duration-150 ${reading ? 'animate-pulse text-sky' : ''}`} />
      <div className={`relative h-full min-w-0 flex-1 ${TEXT}`}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-2 left-2 flex items-center overflow-hidden pl-1 text-transparent">
          <div ref={under} className="whitespace-pre">
            {settled && marks.length > 0 && <Traced text={draft} marks={marks} lit={lit} />}
          </div>
        </div>
        <Input
          ref={field}
          value={draft}
          onValueChange={(value) => {
            setDraft(value)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => pass(value), TYPING_PAUSE)
          }}
          onScroll={follow}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            pass(draft)
            // A touch keyboard covers what was found.
            if (!matchMedia('(hover: hover)').matches) event.currentTarget.blur()
          }}
          aria-label="Search people by type, trait or name"
          placeholder={HINT}
          maxLength={QUERY_MAX}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          // A field does not take these from around it, and both layers must set the same line.
          className={`relative h-full w-full min-w-0 bg-transparent px-3 text-ice placeholder:text-haze focus-visible:outline-none ${TEXT}`}
        />
      </div>
      <InputClear aria-label="Clear search" className="grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors duration-150 hover:bg-sky/12 hover:text-ice">
        <Icon name="close" className="size-4" />
      </InputClear>
    </InputGroup>
  )
}

// One line under the bar that never changes height. It scrolls sideways when it has more than fits.
export const Rail = ({ label, children }: { label: string; children: ReactNode }) => (
  <div role="group" aria-label={label} className="-mx-5 mt-2 flex h-11 items-center gap-2 overflow-x-auto overscroll-x-contain px-5 [scrollbar-width:none] md:-mx-1 md:px-1">
    {children}
  </div>
)

export const Starters = ({ onPick }: { onPick: (q: string) => void }) => (
  <Rail label="Searches to try">
    {STARTERS.map((q) => (
      <Button key={q} onClick={() => onPick(q)} className={`${button.pill} shrink-0`}>
        {q}
      </Button>
    ))}
  </Rail>
)

type ChipsProps = {
  // How many people match, once known.
  count?: string
  chips: readonly Chip[]
  name?: string
  busy: boolean
  onDrop: (keys: readonly string[]) => void
  onLight: (key: string | null) => void
}
// What the query was read as. Each filter comes off on its own, without the query being typed again.
export function Chips({ count, chips, name, busy, onDrop, onLight }: ChipsProps) {
  const all: (Chip & { person?: boolean })[] = [...(name ? [{ label: name, not: false, keys: ['name'], person: true }] : []), ...chips]
  return (
    <Rail label="Filters read from your search">
      {count && <span className="shrink-0 pr-1 text-sm/5 font-semibold text-ice tabular-nums">{count}</span>}
      {all.map(({ label, code, not, keys, person }) => (
        <Button
          key={keys.join(' ')}
          disabled={busy}
          aria-label={`Remove ${not ? 'not ' : ''}${label}`}
          onClick={() => onDrop(keys)}
          onMouseEnter={() => onLight(keys[0])}
          onMouseLeave={() => onLight(null)}
          onFocus={() => onLight(keys[0])}
          onBlur={() => onLight(null)}
          className={`relative inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-full pr-2.5 pl-3 text-[13px]/5 font-semibold whitespace-nowrap text-ice inset-ring transition-[background-color,box-shadow,opacity] duration-150 after:absolute after:inset-x-0 after:-inset-y-1 motion-safe:animate-word ${not ? 'inset-ring-sky/45 hover:bg-sky/12' : 'bg-sky/18 inset-ring-sky/40 hover:bg-sky/28'} ${busy ? 'opacity-40' : ''}`}
        >
          {person && <Icon name="person" className="size-3.5 text-mist" />}
          <span className={code ? 'font-mono font-medium tracking-[-0.02em]' : 'max-w-[24ch] truncate'}>
            {not && <span className="font-medium text-mist">not </span>}
            {label}
          </span>
          <Icon name="close" className="size-3.5 text-mist" />
        </Button>
      ))}
    </Rail>
  )
}
