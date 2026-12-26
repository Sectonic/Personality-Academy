import { useEffect, useEffectEvent, useId, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'

import { COINS, matchesOf, settled, shapeOf, summaryOf } from './coins'
import { axes, requestedRows } from './traits'
import type { Coin, Selection, Shape } from './coins'
import { AnimalRow, AnimalStack, HUE, Spectra } from './diagrams'
import type { EntryContext } from './entry'
import { ChartGround, Ground } from './modality'
import { ANIMALS, twiceOf } from './ops'
import type { Letter, Order, Rank } from './ops'
import type { ParsedType } from './contracts'

const LETTERS = ['T', 'N', 'S', 'F'] as const

// The geometry is TypeChart's, from diagrams.tsx, so a finished chart here is the same drawing:
// one ring, four coins on it in the order first, second, last, third, and an Animal arc between
// each pair of neighbours.
const RING = { x: 220, y: 224, r: 131 }
const COIN = [
  { x: 112, y: 146, r: 86 },
  { x: 290, y: 172, r: 54 },
  { x: 292, y: 324, r: 31 },
  { x: 168, y: 298, r: 44 },
] as const
const ARC = [
  { stroke: 'stroke-ice/90', size: 46, text: 'fill-ice font-extrabold' },
  { stroke: 'stroke-ice/70', size: 40, text: 'fill-ice/85 font-extrabold' },
  { stroke: 'stroke-ice/40', size: 30, text: 'fill-mist font-bold' },
  { stroke: 'stroke-last', size: 23, text: 'fill-last font-bold' },
] as const
// An Animal whose place in the stack is not settled yet.
const ARC_OPEN = { stroke: 'stroke-ice/55', size: 30, text: 'fill-mist font-bold' }

const ringAt = (deg: number, radius = RING.r): [number, number] => [RING.x + radius * Math.cos((deg * Math.PI) / 180), RING.y + radius * Math.sin((deg * Math.PI) / 180)]
const TURN = COIN.map((c) => (Math.atan2(c.y - RING.y, c.x - RING.x) * 180) / Math.PI)
const SPAN = TURN.map((from, i) => (TURN[(i + 1) % 4] - from + 360) % 360)
const LETTER_TURN = TURN.map((from, i) => {
  const clear = Array.from({ length: Math.floor(SPAN[i]) }, (_, k) => from + k).filter((deg) => COIN.every((c) => Math.hypot(ringAt(deg)[0] - c.x, ringAt(deg)[1] - c.y) > c.r + 14))
  return clear[Math.floor(clear.length / 2)]
})
const xy = (p: readonly [number, number]) => p.map((n) => n.toFixed(1))

const FADE = 'transition-[opacity,stroke,stroke-width] duration-420 ease-strong'

// The type chart as it forms. What is not known yet is drawn soft and flat, without outlines: the
// ring, the two axes and four plain discs where the coins will be. As coins are flipped the colours, letters,
// axes and arcs fade in where they belong, and nothing moves.
// `taught` is for a diagram in a reply. There a coin known only by its need or letter is finished, so
// it is drawn as a Savior or a Demon like any other, in sky, which belongs to no function.
function FormingChart({ shape, label, taught }: { shape: Shape; label: string; taught?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <svg viewBox="16 30 394 374" role="img" aria-label={label} className="block h-auto w-full max-w-[400px] overflow-visible font-sans">
      <defs>
        {LETTERS.map((letter) => (
          <radialGradient key={letter} id={`${uid}-${letter}`} className={HUE[letter]} cx="36%" cy="28%" r="82%">
            <stop offset="0" style={{ stopColor: 'var(--hue-light)' }} />
            <stop offset="0.48" style={{ stopColor: 'var(--hue)' }} />
            <stop offset="1" style={{ stopColor: 'var(--hue-shade)' }} />
          </radialGradient>
        ))}
        {LETTERS.map((letter) => (
          <radialGradient key={letter} id={`${uid}-${letter}-dim`} className={HUE[letter]} cx="36%" cy="26%" r="86%">
            <stop offset="0" style={{ stopColor: 'var(--hue-glass)' }} />
            <stop offset="0.6" style={{ stopColor: 'var(--hue-glass-deep)' }} />
            <stop offset="1" style={{ stopColor: 'var(--color-abyss)' }} />
          </radialGradient>
        ))}
        {taught && (
          <radialGradient id={`${uid}-need`} cx="36%" cy="28%" r="82%">
            <stop offset="0" stopColor="#ffffff" />
            <stop offset="0.48" stopColor="var(--color-sky)" />
            <stop offset="1" stopColor="var(--color-azure)" />
          </radialGradient>
        )}
        <radialGradient id={`${uid}-shade`} cx="40%" cy="32%" r="72%">
          <stop offset="0.62" stopColor="#050a1c" stopOpacity="0" />
          <stop offset="1" stopColor="#050a1c" stopOpacity="0.42" />
        </radialGradient>
      </defs>
      {shape.sides.map((side, i) => {
        const style = side.rank === undefined ? ARC_OPEN : ARC[side.rank]
        const last = side.animal && side.rank === 3
        const [lx, ly] = xy(ringAt(LETTER_TURN[i], RING.r + 15 + style.size * 0.42))
        return (
          <g key={i}>
            <path
              d={`M${xy(ringAt(TURN[i])).join(' ')} A${RING.r} ${RING.r} 0 0 1 ${xy(ringAt(TURN[i] + SPAN[i])).join(' ')}`}
              strokeWidth={!side.animal ? 3 : last ? 4.5 : 7}
              strokeLinecap="round"
              strokeDasharray={last ? '0.1 10.5' : undefined}
              className={`fill-none ${FADE} ${side.animal ? style.stroke : 'stroke-sky/24'}`}
            />
            {side.animal && (
              <text key={`${side.animal}${side.rank}`} x={lx} y={Number(ly) + style.size * 0.36} textAnchor="middle" style={{ fontSize: style.size }} className={`animate-word ${style.text}`}>
                {last ? `(${side.animal})` : side.animal}
              </text>
            )}
          </g>
        )
      })}
      {[0, 1].map((i) => (
        <line key={i} x1={COIN[i].x} y1={COIN[i].y} x2={COIN[i + 2].x} y2={COIN[i + 2].y} strokeWidth="5.5" strokeLinecap="round" className={`${FADE} ${shape.corners[i].letter ? 'stroke-sky/45' : 'stroke-sky/24'}`} />
      ))}
      {shape.corners.map((corner, i) => {
        const { x, y, r } = COIN[i]
        const savior = i < 2
        const size = Math.max(15, r * 0.5)
        const badge = Math.max(11, r * 0.2)
        const [bx, by] = [x + r * 0.68, y - r * 0.76].map((n) => n.toFixed(1))
        const plain = taught && !corner.letter
        const ink = plain ? (savior ? 'var(--color-abyss)' : 'var(--color-ice)') : !corner.letter ? 'var(--color-mist)' : savior ? 'var(--color-abyss)' : 'var(--hue-text)'
        const tone = corner.letter ? (savior ? 'mod-lit' : 'mod-dim') : savior ? 'mod-lit-sky' : 'mod-dim-sky'
        // A coin says nothing until its letter, or at least whether it observes or decides, is known.
        const known = !corner.label.includes('?')
        return (
          <g key={i} className={corner.letter && HUE[corner.letter]}>
            {/* Raised with 20% sky, mixed ahead of time like the tones in styles.css. */}
            <circle cx={x} cy={y} r={r} className="fill-[#2b4379]" />
            {plain && (savior
              ? <circle cx={x} cy={y} r={r} fill={`url(#${uid}-need)`} strokeWidth={r * 0.065} className="stroke-white" />
              : <circle cx={x} cy={y} r={r} strokeWidth="2.25" className="fill-navy stroke-sky" />)}
            {/* One layer per function colour, so flipping between two letters is a crossfade. */}
            {LETTERS.map((letter) => (
              <g key={letter} style={{ opacity: corner.letter === letter ? 1 : 0 }} className={`${HUE[letter]} ${FADE} drop-shadow-[0_6px_9px_rgb(2_5_16/0.45)]`}>
                {savior ? (
                  <>
                    <circle cx={x} cy={y} r={r} fill={`url(#${uid}-${letter})`} strokeWidth={r * 0.065} className="stroke-white" />
                    <circle cx={x} cy={y} r={r * 0.96} fill={`url(#${uid}-shade)`} className="opacity-55" />
                  </>
                ) : (
                  <>
                    <circle cx={x} cy={y} r={r} fill={`url(#${uid}-${letter}-dim)`} strokeWidth="2.25" className="stroke-(--hue)" />
                  </>
                )}
              </g>
            ))}
            {known && corner.mod && <ChartGround key={`ground${corner.mod}${corner.letter}`} mod={corner.mod} x={x} y={y} r={r} savior={savior} tone={tone} className="animate-word" />}
            <text key={`${corner.mod}${corner.label}`} x={x} y={y + size * 0.35} textAnchor="middle" strokeWidth={known && corner.mod ? size * 0.14 : 0} style={{ fontSize: size, fill: ink }} className={`animate-word chart-label font-extrabold ${tone}`}>
              {known && corner.mod && (
                <tspan className="font-bold" style={{ fontSize: Math.max(11, size * 0.6) }}>
                  {corner.mod.toLowerCase()}
                </tspan>
              )}
              {known ? corner.label : ''}
            </text>
            <g style={{ opacity: corner.twice ? 1 : 0 }} className={FADE}>
              <circle cx={bx} cy={by} r={badge} className={savior ? 'fill-white' : 'fill-ice/90'} />
              <text x={bx} y={(Number(by) + badge * 0.36).toFixed(1)} textAnchor="middle" style={{ fontSize: badge * 1.02 }} className="fill-abyss font-extrabold tracking-[-0.04em]">
                2x
              </text>
            </g>
          </g>
        )
      })}
    </svg>
  )
}

// A type diagram in a reply, showing only what every type it stands for agrees on: needs, letters or
// functions on the coins, and the Animals those settle.
export function TypeSketch({ types, className = '' }: { types: readonly ParsedType[]; className?: string }) {
  const shape = shapeOf(types)
  const [first, second, last, third] = shape.corners.map((corner) => (corner.mod?.toLowerCase() ?? '') + corner.label)
  const animals = shape.rows.flatMap((row, i) => (row.animals.length === 1 ? [`${['first', 'second', 'third', 'last'][i]} ${ANIMALS[row.animals[0]].name}`] : []))
  return (
    <div className={`w-full max-w-[260px] py-1.5 ${className}`}>
      <FormingChart taught shape={shape} label={`Type diagram: Saviors ${first} and ${second}, Demons ${third} and ${last}${animals.length ? '. Animals: ' + animals.join(', ') : ''}.`} />
    </div>
  )
}

// The Animal stack as it forms, in the shared stack's own rows. A place is drawn as its Animal as
// soon as every matching type agrees on it, with whichever of its modalities and functions they also
// agree on. Until then it is an empty slot of the same size, so nothing below ever moves.
function FormingStack({ shape }: { shape: Shape }) {
  const last = shape.rows[3].animals
  const twice = last.length === 1 ? twiceOf(last[0]) : undefined
  return (
    <ol aria-label="Animal stack, first to last" className="grid gap-2">
      {shape.rows.map((row, rank) => (
        <AnimalRow key={rank} rank={rank as Rank} animal={row.animals.length === 1 ? row.animals[0] : undefined} twice={row.animals.length === 1 && row.animals[0] === twice} dense detail={{ mods: row.mods, fns: row.fns }} className="transition-[background-color,border-color,color] duration-240 max-[380px]:gap-1.5 max-[380px]:text-sm/5" />
      ))}
    </ol>
  )
}

// An Animal stack in a reply. The functions stand on each row once the types agree on them.
export function StackSketch({ order, types, className = '' }: { order: Order; types?: readonly ParsedType[]; className?: string }) {
  const shape = types && shapeOf(types)
  const detailed = shape?.rows.every((row) => row.fns.every(({ fn }) => fn))
  return <div className={`w-full py-1.5 ${detailed ? 'max-w-[340px]' : 'max-w-[250px]'} ${className}`}>{shape && detailed ? <FormingStack shape={shape} /> : <AnimalStack order={order} dense />}</div>
}

const glyph = (children: ReactNode) => (
  <svg viewBox="0 0 20 20" aria-hidden="true" className="size-4 shrink-0 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
    {children}
  </svg>
)
// A function letter is shown as the small coin it is on the chart.
const dot = (letter: Letter) => (
  <i aria-hidden="true" className={`${HUE[letter]} grid size-4 shrink-0 place-items-center rounded-full bg-(--hue) text-[9.5px]/none font-extrabold text-abyss not-italic`}>
    {letter}
  </i>
)
// A modality is the bars or waves it puts behind a coin.
const ground = (mod: 'M' | 'F') => (
  <i aria-hidden="true" className="relative isolate block size-4 shrink-0 rounded-full inset-ring-[1.5px] inset-ring-current [--ground-f:currentColor] [--ground-m:currentColor]">
    <Ground mod={mod} />
  </i>
)
const IN = <path d="M17.5 10h-6M14 7.5L11.5 10l2.5 2.5" />
const OUT = <path d="M11.5 10h6M15 7.5l2.5 2.5-2.5 2.5" />
// One picture per choice, keyed by coin and option. A round shape observes, a square one decides,
// and the arrow points in or out.
const ART: Record<string, ReactNode> = {
  'lead:Observer': glyph(<><path d="M2.5 10s3-5 7.5-5 7.5 5 7.5 5-3 5-7.5 5-7.5-5-7.5-5z" /><circle cx="10" cy="10" r="2" /></>),
  'lead:Decider': glyph(<path d="M10 17v-6M10 11L5 4M10 11l5-7" />),
  'observing:Oi': glyph(<><circle cx="6" cy="10" r="3.5" />{IN}</>),
  'observing:Oe': glyph(<><circle cx="6" cy="10" r="3.5" />{OUT}</>),
  'deciding:Di': glyph(<><rect x="2.5" y="6.5" width="7" height="7" rx="1.5" />{IN}</>),
  'deciding:De': glyph(<><rect x="2.5" y="6.5" width="7" height="7" rx="1.5" />{OUT}</>),
  'perception:Sensory': dot('S'),
  'perception:Intuition': dot('N'),
  'judgment:Thinking': dot('T'),
  'judgment:Feeling': dot('F'),
  'info:Consume': glyph(<path d="M10 3v8M6.5 8L10 11.5 13.5 8M4 15.5h12" />),
  'info:Blast': glyph(<path d="M10 12V4M6.5 7L10 3.5 13.5 7M4 15.5h12" />),
  'energy:Sleep': glyph(<path d="M15.5 12.5a6.5 6.5 0 0 1-8-8 6.5 6.5 0 1 0 8 8z" />),
  'energy:Play': glyph(<path d="M7 4.8v10.4L15.2 10z" />),
  'dominant:Info': glyph(<><circle cx="10" cy="10" r="7" /><path d="M10 9.5v4M10 6.6v.1" /></>),
  'dominant:Energy': glyph(<path d="M11 2.5L4.5 11.5h5l-.5 6 6.5-9h-5z" />),
  'sensory:Masculine': ground('M'),
  'sensory:Feminine': ground('F'),
}
ART['de:Masculine'] = ART['sensory:Masculine']
ART['de:Feminine'] = ART['sensory:Feminine']

// The two modality coins have the same two answers, so each answer says which coin it is for.
const sayOption = (coin: Coin, option: string) => (coin.group === 'Modality' ? `${option[0]} ${coin.label}` : option)

// Every half starts its icon at the same inset and gives it the same square, so the icons form one
// column per side and every word starts on one line down the list. The inset also keeps the right
// half clear of the knob in the middle.
const HALF = 'relative flex h-11 min-w-0 items-center gap-2 rounded-full pr-1.5 pl-5 @max-[320px]:gap-1.5 @max-[320px]:pl-4 text-sm/5 font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-sky'

// One coin as a single segmented pill with an answer in each half. It starts with neither chosen,
// and a small white knob in the middle shows it can be moved to either.
// The halves are two real radio buttons, so Tab reaches the coin and the arrow keys move between its
// answers. Pressing the chosen answer again, by pointer or Space, clears the coin. An answer the
// other coins already settle is tinted. One they rule out is dimmed and cannot be chosen.
export function CoinSwitch({ coin, value, implied, open, onChange }: { coin: Coin; value?: string; implied?: string; open: readonly [boolean, boolean]; onChange: (value?: string) => void }) {
  const id = useId()
  const at = coin.options.indexOf((value ?? implied) as never)
  return (
    <fieldset className="relative grid grid-cols-2 rounded-full bg-abyss/30 p-0.5">
      <legend className="sr-only">{coin.name}</legend>
      {/* One thumb. Unanswered, it is a small white knob resting in the middle, ready to go either
          way. Chosen or implied, it stretches into the pill behind that answer. Presses pass through
          it to the half underneath, so pressing either side of the knob chooses that side. */}
      <i
        aria-hidden="true"
        style={at < 0 ? { left: 'calc(50% - 9px)', top: 'calc(50% - 9px)', width: 18, height: 18 } : { left: at ? '50%' : 2, top: 2, width: 'calc(50% - 2px)', height: 'calc(100% - 4px)' }}
        className={`pointer-events-none absolute rounded-full transition-[left,top,width,height,background-color,box-shadow] duration-240 ease-strong ${value ? 'bg-ice' : implied ? 'bg-sky/20' : 'bg-ice shadow-[0_1px_4px_rgb(2_5_16/0.5)]'}`}
      />
      {coin.options.map((option, i) => {
        // One weight in every state, so choosing an answer cannot change its width or move it.
        const state = value === option ? 'text-abyss' : !open[i] ? 'text-haze/35' : implied === option ? 'text-ice' : 'text-mist hover:text-ice'
        const note = !open[i] ? 'Not possible with the other coins' : implied === option ? 'Follows from the other coins' : undefined
        return (
          <label key={option} title={note} className={`${HALF} ${state}`}>
            <input
              type="radio"
              name={id}
              checked={value === option}
              disabled={!open[i]}
              aria-description={note}
              onChange={() => {}}
              // Browsers can suppress the click on Space for an already checked radio.
              onKeyDown={(event) => {
                if (event.key !== ' ') return
                event.preventDefault()
                if (!event.repeat) onChange(value === option ? undefined : option)
              }}
              onClick={() => onChange(value === option ? undefined : option)}
              className="absolute inset-x-0 -inset-y-0.5 cursor-pointer appearance-none rounded-full outline-none disabled:cursor-not-allowed"
            />
            {/* An answer that is not chosen keeps its picture, only quieter than its word. */}
            {/* Half a pixel down sits the icon on the middle of the lowercase letters, not of the line. */}
            <span className={`grid size-4 shrink-0 translate-y-[0.5px] place-items-center transition-opacity duration-150 ${value === option ? '' : implied === option ? 'opacity-80' : 'opacity-50'}`}>{ART[`${coin.id}:${option}`]}</span>
            <span className="truncate">{sayOption(coin, option)}</span>
          </label>
        )
      })}
    </fieldset>
  )
}

// The checklist itself: every coin, with what the others already settle or rule out.
export function CoinList({ selection, onChange, className }: { selection: Selection; onChange: (selection: Selection) => void; className: string }) {
  const matches = matchesOf(selection)
  return (
    <div className={className}>
      {COINS.map((coin) => {
        const { [coin.id]: _, ...rest } = selection
        const open = coin.options.map((option) => matchesOf({ ...rest, [coin.id]: option }).length > 0) as [boolean, boolean]
        return <CoinSwitch key={coin.id} coin={coin} value={selection[coin.id]} implied={selection[coin.id] ? undefined : settled(matches, coin)} open={open} onChange={(value) => onChange(value ? { ...rest, [coin.id]: value } : rest)} />
      })}
    </div>
  )
}

// The Type Chart workspace: a checklist of the OPS coins beside the chart they add up to. Flipping
// a coin narrows the 512 types, and the diagram, the Animal stack and the trait cards fill in with
// whatever every remaining type agrees on. The state goes to the parent as words whenever it changes,
// so a question asked from the parent's composer carries it.
type ChartProps = { onContext: (entry: EntryContext) => void; initial?: never } | { initial: Selection; onContext?: never }

export function ChartWorkspace({ onContext, initial }: ChartProps) {
  const [selection, setSelection] = useState<Selection>(initial ?? {})
  const matches = useMemo(() => matchesOf(selection), [selection])
  const shape = useMemo(() => shapeOf(matches), [matches])
  const traits = useMemo(() => initial ? null : requestedRows(axes, [{ label: 'This chart', matches }]), [matches, initial])
  const chosen = Object.keys(selection).length > 0

  // Only a change of state is reported. A parent that passes a new function on every render must not
  // be told again.
  const report = useEffectEvent((summary: string) => onContext?.({ kind: 'chart', summary }))
  const summary = useMemo(() => initial ? null : summaryOf(selection), [selection, initial])
  useEffect(() => { if (summary) report(summary) }, [summary])

  return (
    <div className="@container mx-auto grid w-full max-w-[760px] gap-3">
      {/* One surface holds the switches and what they add up to, with space between them and no
          line. Being one row, the two sides end together whichever is taller. */}
      <div className="surface-panel grid min-w-0 grid-cols-1 items-stretch gap-4 rounded-[15px] p-5 @max-[640px]:pt-2 @max-[320px]:px-2 @[640px]:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] @[640px]:gap-10 @[640px]:p-6">
        <CoinList selection={selection} onChange={setSelection} className="chart-coins order-2 grid min-w-0 content-between gap-1 @[640px]:gap-2 @[640px]:order-none" />

        <figure className={`grid min-w-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-2 @[640px]:gap-4 ${initial ? 'inline-chart-preview @max-[320px]:[--chart-pad:8px]' : ''}`}>
          {/* The header keeps its height, so the chart does not move when the first coin is chosen. */}
          <figcaption className="relative flex h-11 items-center justify-center @[640px]:justify-between gap-1">
            <Button aria-label="Reset" title="Reset" onClick={() => setSelection({})} disabled={!chosen} className="inline-flex min-h-11 items-center justify-center rounded-full @max-[640px]:absolute @max-[640px]:left-0 @max-[640px]:size-11 @[320px]:-ml-3 @[640px]:px-3 text-[15px]/5 font-semibold text-mist transition-colors duration-150 hover:text-ice disabled:cursor-default disabled:opacity-35">
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 @[640px]:hidden" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 4v6h6M3.4 10a9 9 0 1 1 2 8" />
              </svg>
              <span className="hidden @[640px]:inline">Reset</span>
            </Button>
            {chosen && (
              <span key={shape.code} className="animate-word font-mono text-base/7 whitespace-nowrap @max-[320px]:text-[15px] @[640px]:text-[1.0625rem]/7 font-medium tracking-[-0.02em]">
                {shape.code}
              </span>
            )}
          </figcaption>
          <div className="mx-auto w-full max-w-[min(24dvh,220px)] self-center @[640px]:max-w-[310px]">
            <FormingChart shape={shape} label={chosen ? `OPS type chart, ${matches.length === 1 ? '' : 'partly known: '}${shape.code}.` : 'OPS type chart, nothing chosen yet.'} />
          </div>
          {initial ? <div className="hidden @[640px]:block"><FormingStack shape={shape} /></div> : <FormingStack shape={shape} />}
        </figure>
      </div>

      {traits && <Spectra rows={traits} strip />}
    </div>
  )
}
