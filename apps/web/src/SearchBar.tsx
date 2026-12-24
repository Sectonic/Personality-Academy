import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'

import { carry, dress, plain, runsOf } from './pills'
import type { Mark } from './pills'
import { QUERY_MAX } from './type-query'
import { Icon, button } from './ui'

const TYPING_PAUSE = 280

// What to try when nothing is typed. Four that are as unlike as can be, in what they ask and how they are
// written: two Saviors as in a code, the last Animal as in a code, plain words with something ruled out, and a
// person. They fit a phone 390 wide on one line.
export const STARTERS = ['Ni/Te', '(S)', 'jumpers, not NF', 'Oprah']

const HINT = 'Type, trait or name'
// The big composer's own ring, light, width and corners. On a phone, and once cards pass under it, it is quieter.
const BAR = 'composer-surface composer-hero relative flex min-h-12 min-w-0 items-start rounded-[25px] py-1 pr-1 pl-4 text-left max-md:[--glow:0_0_0_0_transparent]! group-data-stuck/bar:[--glow:0_0_0_0_transparent]! md:rounded-[32px] md:py-3 md:pr-2.5 md:pl-[22px]'
// The field and the copy of its text behind it. Both set exactly the same lines.
const LINES = 'search-lines m-0 w-full border-0 p-0 text-[17px]/[38px] break-words whitespace-pre-wrap'
// A pill reaches this far past its words, and stands this high in a line of 38.
const REACH = 9
const TALL = 30

// The bar before the page has come to life, in the same place and size.
export const BarGhost = ({ q }: { q?: string }) => (
  <div aria-hidden="true">
    <div className={BAR}>
      <span className="grid h-[38px] place-items-center text-haze"><Icon name="search" /></span>
      <span className={`mr-14 ml-4 min-w-0 flex-1 text-left ${LINES} ${q ? 'text-ice' : 'truncate text-haze'}`}>{q ?? HINT}</span>
    </div>
    <span className="block h-12 md:h-[72px]" />
  </div>
)

type Pill = { key: string; not: boolean; left: number; top: number; width: number }

// Where the words of a pill are, line by line. Asked word by word, since a browser gives the space a line ends
// with a box of its own.
function linesOf(span: HTMLElement) {
  const text = span.firstChild!
  const range = document.createRange()
  const lines: { left: number; right: number; top: number; height: number }[] = []
  for (const { index, 0: word } of (span.textContent ?? '').matchAll(/\S+/g)) {
    range.setStart(text, index)
    range.setEnd(text, index + word.length)
    for (const { left, right, top, height } of range.getClientRects()) {
      const line = lines.find((line) => Math.abs(line.top - top) < height / 2)
      if (!line) lines.push({ left, right, top, height })
      else [line.left, line.right] = [Math.min(line.left, left), Math.max(line.right, right)]
    }
  }
  return lines
}

let pen: CanvasRenderingContext2D | null = null
function widthOf(text: string, el: HTMLElement) {
  pen ??= document.createElement('canvas').getContext('2d')
  if (!pen) return Infinity
  const { font } = getComputedStyle(el)
  if (pen.font !== font) pen.font = font
  return pen.measureText(text).width
}

type BarProps = {
  q: string
  onQuery: (q: string) => void
  // Whether the query in the address is still being read.
  reading: boolean
  // The last query whose filters are known, and the words each came from.
  read: { q: string; marks: readonly Mark[] }
  // The filters in words, for someone who cannot see the pills.
  said: string
}
// One field for everything, which grows downwards with what is typed. The words that became a filter sit
// in a pill. It is a plain text field all through: the pills are drawn behind it, and the room round them is
// made by wider spaces in the text itself, so the cursor, the selection and a phone's keyboard are the
// browser's own. A query that arrives from outside, as from a starter or Back, replaces what is typed.
export function SearchBar({ q, onQuery, reading, read, said }: BarProps) {
  // Exactly what the field holds, wide spaces included.
  const [value, setValue] = useState(q)
  const [sent, setSent] = useState(q)
  const [seen, setSeen] = useState(q)
  if (q !== seen) {
    setSeen(q)
    if (q !== sent) {
      setSent(q)
      setValue(q)
    }
  }
  const field = useRef<HTMLTextAreaElement>(null)
  const copy = useRef<HTMLDivElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const composing = useRef(false)
  const [, composed] = useState(0)
  const [pills, setPills] = useState<readonly Pill[]>([])
  // How tall the text is, and how wide a line of it can be.
  const [size, setSize] = useState<{ height: number; width: number }>()
  const note = useId()
  useEffect(() => () => clearTimeout(timer.current), [])

  const marks = carry(read, value)
  const shape = JSON.stringify(marks)
  // The field is the browser's. It is written to only when it should hold something else, letter for
  // letter as long, so the cursor goes back exactly where it was. Never while text is being composed.
  // oxlint-disable-next-line react-hooks/exhaustive-deps -- It settles at once: dressing a dressed text changes nothing.
  useLayoutEffect(() => {
    const el = field.current!
    if (composing.current) return
    const next = dress(value, marks, (text) => !!size && widthOf(text, el) <= size.width)
    if (el.value !== next) {
      const { selectionStart, selectionEnd, selectionDirection } = el
      el.value = next
      if (document.activeElement === el) el.setSelectionRange(selectionStart, selectionEnd, selectionDirection)
    }
    // oxlint-disable-next-line react/set-state-in-effect -- The spaces depend on how much fits on a line.
    if (next !== value) setValue(next)
  })
  // Where each pill goes is read off the copy, one piece for every line it is on.
  useLayoutEffect(() => {
    const el = copy.current!
    const measure = () => {
      const from = el.getBoundingClientRect()
      const next = [...el.querySelectorAll<HTMLElement>('[data-mark]')].flatMap((span) =>
        linesOf(span).map(({ left, right, top, height }) => ({ key: span.dataset.mark!, not: 'not' in span.dataset, left: left - from.left - REACH, top: top - from.top + (height - TALL) / 2, width: right - left + 2 * REACH })),
      )
      setPills((now) => (JSON.stringify(now) === JSON.stringify(next) ? now : next))
      setSize((now) => (now?.height === el.offsetHeight && now.width === el.clientWidth ? now : { height: el.offsetHeight, width: el.clientWidth }))
    }
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    document.fonts?.addEventListener('loadingdone', measure)
    return () => {
      watch.disconnect()
      document.fonts?.removeEventListener('loadingdone', measure)
    }
  }, [value, shape])

  const pass = (text: string) => {
    clearTimeout(timer.current)
    const next = plain(text).trim().replace(/\s+/g, ' ')
    setSent(next)
    if (next !== q) onQuery(next)
  }
  const take = (text: string) => {
    setValue(text)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => pass(text), TYPING_PAUSE)
  }
  // Copied text has the spaces that were typed, not the wide ones.
  const lift = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const { selectionStart, selectionEnd, value } = event.currentTarget
    if (selectionStart === selectionEnd) return
    event.preventDefault()
    event.clipboardData.setData('text/plain', plain(value.slice(selectionStart, selectionEnd)))
    if (event.type === 'cut') {
      event.currentTarget.setRangeText('', selectionStart, selectionEnd, 'end')
      take(event.currentTarget.value)
    }
  }
  return (
    <div
      className={`${BAR} cursor-text`}
      onMouseDown={(event) => {
        // A press beside the words is a press on the field.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        field.current?.focus()
      }}
    >
      <span className="pointer-events-none grid h-[38px] shrink-0 place-items-center">
        <Icon name="search" className={`size-5 transition-colors duration-150 ${reading ? 'animate-pulse text-sky' : 'text-haze'}`} />
      </span>
      {/* It grows as one movement. Only what is above and below is cut off meanwhile: a pill at either end of
          a line reaches past the words. */}
      <div style={size && { height: size.height }} className="relative mr-3 ml-4 min-w-0 flex-1 overflow-x-visible overflow-y-clip transition-[height] duration-240 ease-strong">
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0">
          {pills.map((pill, i) => (
            <span
              key={`${pill.key} ${i}`}
              data-pill={pill.key}
              style={{ left: pill.left, top: pill.top, width: pill.width, height: TALL }}
              className={`absolute animate-word rounded-full inset-ring ${pill.not ? 'inset-ring-sky/50' : 'bg-sky/18 inset-ring-sky/35'}`}
            />
          ))}
        </div>
        <div ref={copy} aria-hidden="true" className={`${LINES} pointer-events-none relative text-transparent`}>
          {runsOf(value, marks).map(({ text, mark }, i) =>
            mark ? (
              <span key={i} data-mark={mark.key} data-not={mark.not ? '' : undefined}>
                {text}
              </span>
            ) : (
              <span key={i}>{text}</span>
            ),
          )}
          {/* Holds the line the cursor is on when nothing is on it yet. */}
          {'\u200b'}
        </div>
        <textarea
          ref={field}
          defaultValue={q}
          rows={1}
          onChange={(event) => {
            const el = event.currentTarget
            // A pasted line break is a space here.
            if (/[\r\n]/.test(el.value)) {
              const at = el.selectionStart
              el.value = el.value.replace(/\r?\n|\r/g, ' ')
              el.setSelectionRange(at, at)
            }
            take(el.value)
          }}
          onCompositionStart={() => void (composing.current = true)}
          onCompositionEnd={(event) => {
            composing.current = false
            composed((n) => n + 1)
            take(event.currentTarget.value)
          }}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
            event.preventDefault()
            pass(event.currentTarget.value)
            // A touch keyboard covers what was found.
            if (!matchMedia('(hover: hover)').matches) event.currentTarget.blur()
          }}
          onCopy={lift}
          onCut={lift}
          aria-label="Search people by type, trait or name"
          aria-describedby={said ? note : undefined}
          placeholder={HINT}
          maxLength={QUERY_MAX}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="off"
          spellCheck={false}
          enterKeyHint="search"
          style={{ height: size?.height }}
          className={`${LINES} absolute inset-0 block h-full resize-none appearance-none overflow-hidden bg-transparent text-ice caret-ice placeholder:truncate placeholder:text-haze focus-visible:outline-none`}
        />
      </div>
      {said && <span id={note} className="sr-only">Read as {said}</span>}
      <Button
        aria-label="Clear search"
        onClick={() => {
          setValue('')
          pass('')
          field.current?.focus({ preventScroll: true })
        }}
        className={`-my-[3px] grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors duration-150 hover:bg-sky/12 hover:text-ice ${value ? '' : 'invisible'}`}
      >
        <Icon name="close" className="size-4" />
      </Button>
    </div>
  )
}

// One line under the bar that never changes height: searches to try, or how many people there are.
export const Rail = ({ children, label }: { children: ReactNode; label?: string }) => (
  <div role={label && 'group'} aria-label={label} className="relative -mx-5 flex h-12 items-center gap-1.5 overflow-x-auto overscroll-x-contain px-5 pt-2 [scrollbar-width:none] md:-mx-1 md:h-[72px] md:justify-center md:gap-2 md:px-1 md:pt-0">
    {children}
  </div>
)

export const Starters = ({ onPick }: { onPick: (q: string) => void }) => (
  <Rail label="Searches to try">
    <span aria-hidden="true" className="shrink-0 pr-0.5 text-sm/5 font-medium text-haze">Try:</span>
    {STARTERS.map((q) => (
      <Button key={q} onClick={() => onPick(q)} className={`${button.pill} shrink-0 !px-3 md:!px-4`}>
        {q}
      </Button>
    ))}
  </Rail>
)
