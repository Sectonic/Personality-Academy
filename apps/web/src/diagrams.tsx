import { useCallback, useId, useState } from 'react'
import type { CSSProperties } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Radio, RadioGroup } from '@ui-sdk/react/radio'

import { ANIMALS, ORDERS, PEOPLE, SOCIAL_NEEDS, chartOf, codeOf, letterOf, modalityOf, orderCode, placeOf, spectrumAt, stackOf, twiceOf } from './ops'
import type { Exercise, SpectrumRow } from './contracts'
import type { Animal, Fn, Letter, Order, PersonId, Rank, SpectrumOrder, TypeSpec } from './ops'
import { ChartGround, Ground } from './modality'
import type { AnyMod } from './modality'
import { CASE } from './script'
import { traitHeights } from './trait-heights'
import { Icon, button, round } from './ui'

const LETTERS = ['T', 'N', 'S', 'F'] as const
// Each function part takes its hue once. Its fill, glow and text all read the tones it sets, in styles.css.
export const HUE: Record<Letter, string> = { T: 'fn-hue-t', N: 'fn-hue-n', S: 'fn-hue-s', F: 'fn-hue-f' }

// The layout follows Personality Academy's own type diagram. One ring carries the four Animals.
// The function coins sit on it, sized by place in the stack, in the order first, second, last, third,
// so the first-to-last axis runs much longer than the axis between the middle two.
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

const ringAt = (deg: number, radius = RING.r): [number, number] => [RING.x + radius * Math.cos((deg * Math.PI) / 180), RING.y + radius * Math.sin((deg * Math.PI) / 180)]
const TURN = COIN.map((c) => (Math.atan2(c.y - RING.y, c.x - RING.x) * 180) / Math.PI)
const SPAN = TURN.map((from, i) => (TURN[(i + 1) % 4] - from + 360) % 360)
// Each Animal letter goes beside the middle of the stretch of its arc that no coin covers.
const LETTER_TURN = TURN.map((from, i) => {
  const clear = Array.from({ length: Math.floor(SPAN[i]) }, (_, k) => from + k).filter((deg) => COIN.every((c) => Math.hypot(ringAt(deg)[0] - c.x, ringAt(deg)[1] - c.y) > c.r + 14))
  return clear[Math.floor(clear.length / 2)]
})
// Rounded so the server and the browser print the same numbers.
const xy = (p: readonly [number, number]) => p.map((n) => n.toFixed(1))

// One type as a diagram: sized function coins in their function colours, the two axes between
// opposites, and the Animal ring with each Animal's letter outside it. The two Saviors are lit discs
// with a white ring. The two Demons are dark glass with a contour in their colour. A function that
// works in two of the three active Animals carries a 2x mark.
export function TypeChart({ type, className = '' }: { type: TypeSpec; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '')
  const { corners, sides } = chartOf(type)
  const last = sides.find((s) => s.rank === 3)!
  const label =
    `OPS type chart for ${codeOf(type)}. Functions by size: ${[0, 1, 3, 2].map((i) => `${modalityOf(corners[i], type.mod).toLowerCase()} ${corners[i]}`).join(', ')}. ` +
    `Animals in order: ${[...type.order].map((a) => ANIMALS[a as Animal].name).join(', ')} last. ` +
    `Double activated: ${corners.filter((fn) => fn !== last.observer && fn !== last.decider).join(' and ')}.`

  return (
    <svg viewBox="16 30 394 374" role="img" aria-label={label} className={`block h-auto overflow-visible font-sans ${className}`}>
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
        {/* Shade gathering toward the lower edge, so every coin reads as a sphere, lit or not. */}
        <radialGradient id={`${uid}-shade`} cx="40%" cy="32%" r="72%">
          <stop offset="0.62" stopColor="#050a1c" stopOpacity="0" />
          <stop offset="1" stopColor="#050a1c" stopOpacity="0.42" />
        </radialGradient>
      </defs>
      {sides.map((side, i) => {
        const style = ARC[side.rank]
        const [lx, ly] = xy(ringAt(LETTER_TURN[i], RING.r + 15 + style.size * 0.42))
        return (
          <g key={side.animal}>
            <path
              d={`M${xy(ringAt(TURN[i])).join(' ')} A${RING.r} ${RING.r} 0 0 1 ${xy(ringAt(TURN[i] + SPAN[i])).join(' ')}`}
              strokeWidth={side.rank === 3 ? 4.5 : 7}
              strokeLinecap="round"
              strokeDasharray={side.rank === 3 ? '0.1 10.5' : undefined}
              className={`fill-none ${style.stroke}`}
            />
            <text x={lx} y={Number(ly) + style.size * 0.36} textAnchor="middle" style={{ fontSize: style.size }} className={style.text}>
              {side.rank === 3 ? `(${side.animal})` : side.animal}
            </text>
          </g>
        )
      })}
      {[0, 1].map((i) => (
        <line key={i} x1={COIN[i].x} y1={COIN[i].y} x2={COIN[i + 2].x} y2={COIN[i + 2].y} strokeWidth="5.5" strokeLinecap="round" className="stroke-sky/45" />
      ))}
      {corners.map((fn, i) => {
        const { x, y, r } = COIN[i]
        const savior = i < 2
        const size = Math.max(15, r * 0.5)
        const letter = letterOf(fn)
        const twice = fn !== last.observer && fn !== last.decider
        const badge = Math.max(11, r * 0.2)
        const [bx, by] = [x + r * 0.68, y - r * 0.76].map((n) => n.toFixed(1))
        return (
          <g key={fn} className={`${HUE[letter]} drop-shadow-[0_7px_10px_rgb(2_5_16/0.55)]`}>
            {savior ? (
              <circle cx={x} cy={y} r={r} fill={`url(#${uid}-${letter})`} strokeWidth={r * 0.065} className="stroke-white drop-shadow-[0_0_18px_var(--hue-glow)]" />
            ) : (
              <>
                <circle cx={x} cy={y} r={r} fill={`url(#${uid}-${letter}-dim)`} strokeWidth="2.25" className="stroke-(--hue)" />
                <circle cx={x} cy={y} r={r - 4} strokeWidth="5" className="fill-none stroke-(--hue) opacity-22 blur-[2.5px]" />
              </>
            )}
            {savior && <circle cx={x} cy={y} r={r * 0.96} fill={`url(#${uid}-shade)`} className="opacity-55" />}
            <ChartGround mod={modalityOf(fn, type.mod)} x={x} y={y} r={r} savior={savior} tone={savior ? 'mod-lit' : 'mod-dim'} />
            <text x={x} y={y + size * 0.35} textAnchor="middle" strokeWidth={size * 0.14} style={{ fontSize: size }} className={`chart-label font-extrabold ${savior ? 'mod-lit fill-abyss' : 'mod-dim fill-(--hue-text)'}`}>
              <tspan className="font-bold" style={{ fontSize: Math.max(11, size * 0.6) }}>
                {modalityOf(fn, type.mod).toLowerCase()}
              </tspan>
              {fn}
            </text>
            {twice && (
              <>
                <circle cx={bx} cy={by} r={badge} className={savior ? 'fill-white' : 'fill-ice/90'} />
                <text x={bx} y={(Number(by) + badge * 0.36).toFixed(1)} textAnchor="middle" style={{ fontSize: badge * 1.02 }} className="fill-abyss font-extrabold tracking-[-0.04em]">
                  2x
                </text>
              </>
            )}
          </g>
        )
      })}
    </svg>
  )
}

const SOCIAL = ['text-social-1', 'text-social-2', 'text-social-3', 'text-social-4'] as const
const BANDS = [[2, 24], [29, 48], [53, 72], [77, 98]] as const
const half = (y: number) => ((y - 2) / 96) * 50

// Social Type as Personality Academy draws it: a four-level pyramid, red 1 at the apex to blue 4 at
// the base. Only the person's own level is lit, in its colour, and the number stands beside it.
type Size = 'xs' | 'sm' | 'md' | 'lg' | 'xl'
const TEXT: Record<Size, string> = { xl: 'text-[4rem]', xs: 'text-[11px]', sm: 'text-[13px]', md: 'text-[15px]', lg: 'text-[1.1875rem]' }

// The pyramid is sized in em and everything sits on the text baseline, so beside a type code its
// base lines up with the letters and its apex with the tops of the brackets.
export function SocialMark({ level, size = 'md', className = '' }: { level: 1 | 2 | 3 | 4; size?: Size; className?: string }) {
  return (
    <span role="img" aria-label={`Social Type ${level} of 4`} className={`inline-flex shrink-0 items-baseline gap-[0.3em] ${TEXT[size]} ${SOCIAL[level - 1]} ${className}`}>
      <svg viewBox="0 0 100 100" aria-hidden="true" className="block h-auto w-[1.05em] overflow-visible">
        {BANDS.map(([top, bottom], i) => (
          <polygon
            key={top}
            points={[[50 - half(top), top], [50 + half(top), top], [50 + half(bottom), bottom], [50 - half(bottom), bottom]].map((p) => p.map((n) => n.toFixed(1)).join(',')).join(' ')}
            strokeLinejoin="round"
            strokeWidth="3"
            className={i === level - 1 ? 'fill-current stroke-current drop-shadow-[0_0_7px_currentColor]' : 'fill-ice/22 stroke-ice/22'}
          />
        ))}
      </svg>
      <span aria-hidden="true" className="font-sans leading-none font-extrabold tracking-[-0.03em]">
        {level}
      </span>
    </span>
  )
}

// Social Types as a figure: each pyramid large, over its four social needs from first to last, ranked
// like the rows of an Animal stack. The first is also the largest and the last the smallest.
export function SocialPyramids({ levels, className = '' }: { levels: readonly (1 | 2 | 3 | 4)[]; className?: string }) {
  return (
    <div className={`flex w-full flex-wrap gap-x-6 gap-y-5 py-1.5 ${className}`}>
      {levels.map((level) => (
        <figure key={level} className="grid min-w-[130px] max-w-[190px] flex-1 justify-items-center gap-3">
          <SocialMark level={level} size="xl" />
          <ol aria-label={`Social Type ${level}, first need to last`} className="grid w-full gap-1.5">
            {SOCIAL_NEEDS[level].map((need, i) => (
              <li key={need} className={`w-full justify-self-center rounded-full border-[1.5px] px-3 text-center font-semibold ${ROW_RANK[i]} ${['py-1.5 text-base/6 font-extrabold', 'max-w-[94%] py-1 text-sm/5', 'max-w-[88%] py-1 text-sm/5', 'max-w-[82%] py-0.5 text-[13px]/5'][i]}`}>
                {need}
              </li>
            ))}
          </ol>
        </figure>
      ))}
    </div>
  )
}

// A type's identifier, used wherever a type is named: its code, then its Social Type, as one unit.
// Many records have no Social Type, and then the code stands alone.
// `pill` sets it in its own capsule, for when it heads a diagram.
export function TypeId({ type, size = 'md', pill = false, className = '' }: { type: TypeSpec; size?: Size; pill?: boolean; className?: string }) {
  return (
    <span className={`inline-flex max-w-full min-w-0 items-baseline gap-[0.75em] font-mono leading-none font-medium tracking-[-0.02em] ${TEXT[size]} ${pill ? 'rounded-full bg-sky/8 px-4 py-2 inset-ring inset-ring-sky/20' : ''} ${className}`}>
      <span className="truncate py-[0.15em]">{codeOf(type)}</span>
      {type.social && <SocialMark level={type.social} size={size} />}
    </span>
  )
}

const ROW = 'grid w-full items-center gap-2.5 rounded-full border-[1.5px] bg-origin-border bg-no-repeat pr-2 pl-2.5 text-left font-semibold'
// First to last, for Animals and for social needs. The first stands out in a light outline with a soft
// glow. The last is red and dashed, like its arc on the type diagram.
const ROW_RANK = ['border-ice/70 bg-linear-to-r from-sky/42 to-sky/18 text-white shadow-[0_0_18px_rgb(163_206_255/0.22)]', 'border-transparent bg-linear-to-r from-sky/18 to-sky/7', 'border-transparent bg-sky/7 text-mist', 'border-dashed border-last/70 bg-last/7 text-last'] as const

// One row of an Animal stack, the same wherever a stack is drawn: the rank badge, the Animal's name,
// and with `detail` its modalities and two functions as coins. The row's fill steps down with rank,
// and the last Animal is dashed, red and in brackets. `twice` marks the double activated one 2x. Only what is passed is shown. With no
// `animal` the row is a subdued empty slot of the same size. A function that is not known leaves its
// place empty, and one not known to be a Savior or a Demon is drawn plain, as neither. Each coin stands on
// the bars or waves of its modality once that is known.
export function AnimalRow({ rank, animal, twice = false, dense = false, detail, className = '' }: { rank: Rank; animal?: Animal; twice?: boolean; dense?: boolean; detail?: { mods?: string; fns: readonly { fn?: Fn; mod?: AnyMod; savior?: boolean }[] }; className?: string }) {
  const mark = animal && twice && <span title="Double activated" className={`shrink-0 text-[13px] font-bold text-sky ${detail ? '' : 'pr-2'}`}>2x</span>
  // With functions but no modalities, the modality column is free, so the mark stands beside the coins.
  const spare = !!detail && !detail.mods
  return (
    <li className={`${ROW} ${dense ? 'min-h-[42px] text-[15px]/[1.375]' : 'min-h-[46px] text-base/[1.375]'} ${detail ? 'grid-cols-[26px_minmax(0,1fr)_30px_auto]' : 'grid-cols-[26px_minmax(0,1fr)]'} ${animal ? ROW_RANK[rank] : 'border-transparent bg-sky/5'} ${className}`}>
      <span className={`grid size-[26px] place-items-center rounded-full bg-abyss/50 text-[12.5px]/none font-bold ${!animal ? 'text-haze' : rank === 3 ? 'text-last' : 'text-sky'}`}>{rank + 1}</span>
      <span className="flex min-w-0 items-baseline justify-between gap-2">
        <span>{animal && (rank === 3 ? `(${ANIMALS[animal].name})` : ANIMALS[animal].name)}</span>
        {!spare && mark}
      </span>
      {detail && (
        <>
          {spare ? <span className="grid place-items-center">{mark}</span> : <span className="text-center font-mono text-[13px]/5 font-medium text-mist">{detail.mods}</span>}
          <span className="flex gap-1">
            {detail.fns.map(({ fn, mod, savior }, i) => (
              <span key={fn ?? i} className={`relative isolate grid size-8 place-items-center rounded-full text-[12.5px]/none font-extrabold ${fn ? `${HUE[letterOf(fn)]} ${savior === undefined ? 'mod-dim bg-sky/14 text-ice' : savior ? 'fn-coin' : 'fn-coin-dim'}` : ''}`}>
                {fn && mod ? (
                  <>
                    <Ground mod={mod} />
                    <span className="mod-label">{fn}</span>
                  </>
                ) : (
                  fn
                )}
              </span>
            ))}
          </span>
        </>
      )}
    </li>
  )
}

// An Animal order: vertical, first on top, the last one dashed and in brackets. Given a whole type,
// each row adds its modalities and its two functions as coins on the right.
export function AnimalStack({ order, type, dense = false, className = '' }: { order: Order; type?: TypeSpec; dense?: boolean; className?: string }) {
  return (
    <ol aria-label="Animal stack, first to last" className={`grid gap-2 ${className}`}>
      {type
        ? stackOf(type).map((row) => <AnimalRow key={row.animal} rank={row.rank} animal={row.animal} twice={row.animal === twiceOf(order[3] as Animal)} dense={dense} detail={{ mods: row.mods, fns: [row.observer, row.decider].map((fn) => ({ fn, mod: modalityOf(fn, type.mod), savior: type.saviors.includes(fn) })) }} />)
        : ([...order] as Animal[]).map((animal, rank) => <AnimalRow key={animal} rank={rank as Rank} animal={animal} twice={animal === twiceOf(order[3] as Animal)} dense={dense} />)}
    </ol>
  )
}

// A whole type: the diagram with its identifier attached above it, and the stack beside it.
export function TypeCard({ type }: { type: TypeSpec }) {
  return (
    <div className="@container">
      <div className="grid items-center gap-6 @[600px]:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] @[600px]:gap-8">
        <figure className="grid justify-items-center gap-2">
          <figcaption className="max-w-full">
            <TypeId type={type} size="lg" pill />
          </figcaption>
          <TypeChart type={type} className="w-full max-w-[420px]" />
        </figure>
        <AnimalStack order={type.order} type={type} />
      </div>
    </div>
  )
}

// The sixteen orders on one line across the bar, placed on a bell curve: close together in the middle,
// further apart toward the ends. The selected one wears a ring, and its
// label sits centred above it, held inside the rail at the ends with a short stem down to the ring.
export function Spectrum({ initial = 'CPSB' }: { initial?: SpectrumOrder }) {
  const [order, setOrder] = useState(initial)
  const step = (by: number) => setOrder(ORDERS[Math.max(0, Math.min(ORDERS.length - 1, ORDERS.indexOf(order) + by))])
  return (
    <div className="@container grid gap-1.5">
      <RadioGroup
        aria-label="Animal order on the energy spectrum"
        value={order}
        onValueChange={(value) => value && setOrder(value)}
        style={{ '--p': spectrumAt(order) } as CSSProperties}
        className="relative mx-4 h-[118px]"
      >
        <div aria-live="polite" className="absolute top-0 left-[clamp(44px,calc(var(--p)*1%),calc(100%-44px))] grid w-[120px] -translate-x-1/2 justify-items-center text-center whitespace-nowrap transition-[left] duration-[420ms] ease-strong">
          <span className="font-mono text-[1.625rem]/[1.25] font-medium tracking-[-0.02em]">{orderCode(order)}</span>
          <span className="type-small text-mist tabular-nums">{placeOf(order)}</span>
        </div>
        <i aria-hidden="true" className="absolute top-[58px] left-[calc(var(--p)*1%)] h-3.5 w-[1.5px] -translate-x-1/2 rounded-full bg-ice/55 transition-[left] duration-[420ms] ease-strong" />
        <div className="absolute -inset-x-4 top-[78px] h-5 rounded-full bg-linear-[90deg,#2247b0,var(--color-azure)_38%,var(--color-sky)_70%,#f6faff] shadow-[0_0_44px_rgb(91_155_255/0.6),inset_0_1px_0_rgb(255_255_255/0.35)]" />
        {ORDERS.map((o) => (
          <Radio
            key={o}
            value={o}
            aria-label={`${orderCode(o)}, ${placeOf(o)}`}
            style={{ left: `${spectrumAt(o)}%` }}
            className="absolute top-[88px] -mt-[5px] -ml-[5px] size-2.5 rounded-full border-2 border-abyss/85 bg-abyss/35 transition-transform duration-150 ease-strong before:absolute before:-inset-x-0.5 before:-inset-y-3 hover:scale-150 @[480px]:-mt-1.5 @[480px]:-ml-1.5 @[480px]:size-3"
          />
        ))}
        <i
          aria-hidden="true"
          className="pointer-events-none absolute top-[88px] left-[calc(var(--p)*1%)] -mt-[9px] -ml-[9px] size-[18px] rounded-full border-[3.5px] border-abyss bg-ice shadow-[0_0_0_2px_var(--color-ice),0_0_30px_rgb(163_206_255/0.9)] transition-[left] duration-[420ms] ease-strong @[480px]:-mt-4 @[480px]:-ml-4 @[480px]:size-8 @[480px]:border-[5px] @[480px]:shadow-[0_0_0_3px_var(--color-ice),0_0_30px_rgb(163_206_255/0.9)]"
        />
      </RadioGroup>
      <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 text-sm/5 font-bold">
        <span>Introverted</span>
        <span className="flex gap-1.5">
          <Button aria-label="Previous Animal order" onClick={() => step(-1)} className={`${button.ghost} ${round}`}>
            <Icon name="prev" />
          </Button>
          <Button aria-label="Next Animal order" onClick={() => step(1)} className={`${button.ghost} ${round}`}>
            <Icon name="next" />
          </Button>
        </span>
        <span className="text-right">Extroverted</span>
      </div>
      <div className="mt-[18px] grid justify-items-center gap-4 text-center">
        <AnimalStack order={order} className="w-full max-w-[250px]" />
      </div>
    </div>
  )
}

const onScale = (n: number) => Math.max(0, Math.min(100, Number(n) || 0))

// Where a marker sits, in words. A position is a place in the Academy's order, not a measurement,
// so it is never given as a number.
export function whereOn(row: Pick<SpectrumRow, 'left' | 'right'>, low: number, high: number): string {
  if (high - low >= 60) return `anywhere from ${row.left} to ${row.right}`
  const middle = (low + high) / 2
  const side = middle < 40 ? `toward ${row.left}` : middle > 60 ? `toward ${row.right}` : 'near the middle'
  return high > low ? `somewhere ${side}` : side
}

// How each subject is marked, the same on every card: two shapes, each filled then hollow. Shape and
// fill tell them apart, so nothing depends on telling colours apart.
const KEYS = [
  'size-3 rounded-full bg-ice',
  'size-[9.5px] rotate-45 rounded-[2px] bg-sky',
  'size-3 rounded-full border-[2.5px] border-ice',
  'size-[9.5px] rotate-45 rounded-[2px] border-[2.5px] border-sky',
]
const Key = ({ n }: { n: number }) => (
  <span aria-hidden="true" className="grid size-3.5 shrink-0 place-items-center">
    <i className={`block ${KEYS[n]}`} />
  </span>
)

const ordinal = (n: number) => `${n.toLocaleString('en')}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`
const between = (a: number, b: number, show: (n: number) => string) => (a === b ? show(a) : `${show(Math.min(a, b))}–${show(Math.max(a, b))}`)
const BINS = 16
const binOf = (position: number) => Math.min(BINS - 1, Math.floor(onScale(position) / (100 / BINS)))

// The TypeChart's graph: bars 5 wide and 5 apart. A little thinner on a phone, where two cards share a row.
const BAR = 'w-[3px] shrink-0 @[300px]:w-1 @[386px]:w-[5px]'
const GAPS = 'gap-1 @[300px]:gap-[5px]'

type TraitPoint = SpectrumRow['points'][number]
// One subject on one pole of a trait: which bars it lights, and its percentage and rank when the
// reply carried them. A reply saved before poles existed has only a place along the line, so it
// lights the bars that place falls in and says where it sits in words instead of numbers.
export function poleOf(row: Pick<SpectrumRow, 'left' | 'right'>, point: TraitPoint, right: boolean): { bins: number[]; percent?: string; rank?: string; total?: string; where: string } {
  const low = onScale(Math.min(point.low, point.high))
  const high = onScale(Math.max(point.low, point.high))
  const where = whereOn(row, low, high)
  const given = right ? point.rightPole : point.leftPole
  if (given)
    return {
      bins: [...new Set(given.bins)].filter((bin) => Number.isInteger(bin) && bin >= 0 && bin < BINS).sort((a, b) => a - b),
      percent: between(given.low, given.high, (n) => `${Number(n.toFixed(1))}%`),
      rank: between(given.best, given.worst, ordinal),
      total: given.total.toLocaleString('en'),
      where,
    }
  const [from, to] = right ? [binOf(low), binOf(high)] : [binOf(100 - high), binOf(100 - low)]
  return { bins: Array.from({ length: to - from + 1 }, (_, i) => from + i), where }
}

// Trait spectrums, as the Academy's TypeChart draws them: one card per trait, with nothing around the
// cards. Each card names a pole, gives the percentage and the rank out of every type, and shows the
// sixteen bars of how all types spread from 0% to 100% on it. The bar a type falls in is lit. An
// incomplete type lights every bar it could fall in and gives a range. Pressing the name turns the
// card over to the opposite pole.
// Every card is the same size, whatever it holds: one trait or five, one subject or four, exact or
// incomplete. It is the TypeChart's card: 187 by 233, thin and tall, with a graph 85 high of sixteen
// thin bars, 5 wide and 5 apart. Every part has a fixed height, so titles, numbers, bars and the 0%
// and 100% line up from card to card, and whole cards wrap when a row is full. Phones keep the height
// and the thin bars, two cards across.
// With several subjects the cards do not multiply: a row of names above chooses whose numbers every
// card shows. A subject that falls in exactly one bar has its mark under that bar, so subjects can be
// compared at a glance. An incomplete type has no single place, so it gets no mark: its bars light
// when it is chosen.
// `center` sets the cards in the middle of their area instead of at its start, for the landing page.
// `strip` is the Type Chart's own layout and leaves the others as they are. The traits share one
// quiet surface and one row, set apart by space alone: from 640 wide they divide the width equally,
// and their bars and type are sized to fit, so no name is cut short. Narrower than that the row
// scrolls sideways and snaps trait by trait, with the next one showing at the edge. Each trait's
// button brings it into view from the keyboard. There, a subject that could fall in any bar is not
// drawn at all: no bar is lit and no numbers are given, because "anywhere" is not a place. The bars
// then grow into the room the numbers would take, standing on the same base line.
export function Spectra({ rows, center = false, strip = false }: { rows: readonly SpectrumRow[]; center?: boolean; strip?: boolean }) {
  const traits = rows.slice(0, 5)
  const names = [...new Set(traits.flatMap((row) => row.points.map((p) => p.label)))].slice(0, 4)
  const [focus, setFocus] = useState(0)
  // The traits turned over to their left pole.
  const [turned, setTurned] = useState<readonly number[]>([])
  // Numbers only fade once the reader has changed something. As first drawn they are simply there.
  const [touched, setTouched] = useState(false)
  if (!names.length) return null
  const fade = touched ? 'animate-word' : ''
  return (
    <div className="@container grid gap-3">
      {names.length > 1 && (
        <RadioGroup
          aria-label="Whose numbers to show"
          value={String(focus)}
          onValueChange={(value) => {
            if (!value) return
            setFocus(Number(value))
            setTouched(true)
          }}
          className={`flex flex-wrap gap-1.5 ${center ? 'justify-center' : ''}`}
        >
          {names.map((name, key) => (
            <Radio key={key} value={String(key)} className={`inline-flex min-h-11 max-w-full items-center gap-2 rounded-full px-3.5 text-left text-sm/5 font-semibold inset-ring transition-[background-color,color,box-shadow] duration-150 [overflow-wrap:anywhere] ${key === focus ? 'bg-sky/18 text-ice inset-ring-sky/45' : 'bg-sky/6 text-mist inset-ring-sky/14 hover:bg-sky/12 hover:text-ice'}`}>
              <Key n={key} />
              {name}
            </Radio>
          ))}
        </RadioGroup>
      )}
      {/* Centred, the row is only as wide as two cards and the space between them, so four cards are
          always two and two and never three and one. The cards themselves are the same size as in chat. */}
      <div className={strip ? 'surface-panel flex snap-x snap-mandatory scroll-px-3 gap-4 overflow-x-auto overscroll-x-contain rounded-[15px] px-3 py-2 [scrollbar-width:none] @[640px]:grid @[640px]:grid-cols-5 @[640px]:overflow-visible' : `flex flex-wrap gap-3 ${center ? 'mx-auto w-full max-w-[386px] justify-center' : ''}`}>
        {traits.map((row, i) => {
          const left = turned.includes(i)
          const title = left ? row.left : row.right
          const heights = traitHeights[title]
          const poles = names.map((name) => {
            const point = row.points.find((p) => p.label === name)
            return point && poleOf(row, point, !left)
          })
          const anywhere = strip && poles[focus]?.bins.length === BINS
          const mine = anywhere ? undefined : poles[focus]
          const lit = new Set(mine?.bins)
          const [bar, gaps] = strip ? ['min-w-0 flex-1', 'gap-[3px]'] : [BAR, GAPS]
          // Subjects with one bar of their own. Ones that share a bar sit side by side under it.
          const marks = poles.flatMap((pole, key) => (pole?.bins.length === 1 ? [{ key, bin: pole.bins[0] }] : []))
          const nudge = (mark: (typeof marks)[number]) => {
            const sharing = marks.filter((other) => other.bin === mark.bin)
            return (sharing.indexOf(mark) - (sharing.length - 1) / 2) * 9
          }
          return (
            <div key={i} role="group" aria-label={title} className={`relative ${strip ? '' : 'surface-panel '}grid h-[233px] ${strip ? 'w-[42%] max-w-[187px] min-w-[150px] shrink-0 snap-start @[640px]:w-auto @[640px]:max-w-none @[640px]:min-w-0' : 'w-[calc(50%-6px)]'} grid-cols-1 content-start justify-items-center rounded-[15px] ${strip ? '' : 'px-2.5'} pt-1 text-center ${strip ? '' : '@[386px]:w-[187px]'}`}>
              <Button
                aria-label={`${title}. Show ${left ? row.right : row.left} instead`}
                onClick={() => {
                  setTurned(left ? turned.filter((n) => n !== i) : [...turned, i])
                  setTouched(true)
                }}
                className={`relative inline-flex h-9 max-w-full items-center gap-1 rounded-full px-1 after:absolute after:inset-x-0 after:-inset-y-1 text-[12.5px]/5 font-semibold tracking-[-0.01em] whitespace-nowrap transition-colors duration-150 hover:bg-sky/10 ${strip ? '@[300px]:text-[14.5px]/5 @[640px]:text-[12.5px]/5 @[700px]:text-[13.5px]/5 @[760px]:text-[14.5px]/5' : '@[300px]:gap-1.5 @[300px]:px-2 @[300px]:text-[15px]/5 @[386px]:text-[17px]/5'}`}
              >
                <span key={title} className={`truncate ${fade}`}>
                  {title}
                </span>
                <Icon name="swap" className="size-3.5 shrink-0 text-haze" />
              </Button>
              <p key={`${focus}${left}`} aria-hidden="true" className={`grid w-full grid-cols-1 content-start ${strip ? `overflow-hidden transition-[height,opacity] duration-420 ease-strong ${anywhere ? 'h-0 opacity-0' : 'h-16'}` : 'h-16'} ${fade}`}>
                {mine?.percent ? (
                  <>
                    <span className={`h-[38px] font-bold tracking-[-0.03em] whitespace-nowrap tabular-nums ${mine.percent.includes('–') ? (strip ? 'text-[15px]/9' : 'text-[15px]/9 @[300px]:text-[20px]/9') : strip ? 'text-[25px]/9' : 'text-[27px]/9 @[386px]:text-[30px]/[38px]'}`}>{mine.percent}</span>
                    {/* One line where it fits. Two are held, so a card where it wraps is the same height. */}
                    <span className="text-[10px]/[14px] text-balance text-mist tabular-nums @[300px]:text-[11px]/[14px]">
                      Ranked{' '}
                      <strong className="font-bold text-ice">
                        {mine.rank} out of {mine.total}
                      </strong>
                    </span>
                  </>
                ) : (
                  <span className="self-center text-sm/5 font-semibold text-balance text-mist">{strip ? '' : mine ? mine.where : 'Not placed on this trait'}</span>
                )}
              </p>
              <div aria-hidden="true" className={`mt-1.5 ${strip ? 'w-full' : 'w-fit'}`}>
              <div className={`flex ${anywhere ? 'h-[149px]' : 'h-[85px]'} items-end ${gaps}${strip ? ' transition-[height] duration-420 ease-strong' : ''}`}>
                {Array.from({ length: BINS }, (_, bin) => (
                  <i
                    key={bin}
                    style={{ height: `${Math.max(8, (heights?.[bin] ?? 0.5) * 100)}%` }}
                    className={`rounded-full transition-[height,background-color,box-shadow] duration-420 ease-strong ${bar} ${lit.has(bin) ? 'bg-sky shadow-[0_0_14px_rgb(163_206_255/0.6)]' : 'bg-sky/16'}`}
                  />
                ))}
              </div>
              {/* Always there, so a card with marks is no taller than one without. It repeats the bars' own
                  columns, so a mark is centred under its bar at every size. */}
              <div className={`mt-0.5 flex h-3.5 ${gaps}`}>
                {Array.from({ length: BINS }, (_, bin) => (
                  <span key={bin} className={`relative ${bar}`}>
                    {names.length > 1 &&
                      marks.map(
                        (mark) =>
                          mark.bin === bin && (
                            <span key={mark.key} style={{ marginLeft: nudge(mark) }} className={`absolute top-0 left-1/2 -translate-x-1/2 ${fade}`}>
                              <Key n={mark.key} />
                            </span>
                          ),
                      )}
                  </span>
                ))}
              </div>
              </div>
              <p aria-hidden="true" className="mt-0.5 flex h-3.5 w-full justify-between text-[10px]/[14px] text-haze">
                <span>0%</span>
                <span>100%</span>
              </p>
              <ul className="sr-only">
                {names.map((name, key) => {
                  const pole = strip && poles[key]?.bins.length === BINS ? undefined : poles[key]
                  return <li key={key}>{pole ? `${name}: ${pole.percent ? `${pole.percent}, ranked ${pole.rank} out of ${pole.total}` : pole.where}` : `${name}: not placed`}</li>
                })}
              </ul>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((word) => word[0].toUpperCase()).join('')

// A person's photo in a box that always holds its space. The picture loads lazily and fades in once
// it has arrived. With no photo, or one that fails, the box shows the person's initials instead, so
// nothing ever jumps, flashes or shows a broken image. `focus` keeps the face in a tight crop.
export function Photo({ src, name, focus, className = '' }: { src: string | null; name: string; focus?: readonly [number, number]; className?: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>(src ? 'loading' : 'failed')
  // A picture that finished loading before React attached its handlers never fires them, so ask it.
  const settle = useCallback((img: HTMLImageElement | null) => {
    if (img?.complete) setState(img.naturalWidth ? 'ready' : 'failed')
  }, [])
  const shown = src && state !== 'failed'
  return (
    <span role={shown ? undefined : 'img'} aria-label={shown ? undefined : name} className={`grid grid-cols-[minmax(0,1fr)] grid-rows-[minmax(0,1fr)] overflow-hidden bg-linear-140 from-navy to-deep *:col-start-1 *:row-start-1 ${className}`}>
      <span aria-hidden="true" className={`grid place-items-center font-bold tracking-[-0.02em] text-sky/70 transition-opacity duration-300 [container-type:inline-size] ${state === 'ready' ? 'opacity-0' : ''}`}>
        <span className="text-[min(34cqw,3rem)]">{initials(name)}</span>
      </span>
      {shown && (
        <img
          ref={settle}
          src={src}
          alt={name}
          loading="lazy"
          decoding="async"
          onLoad={() => setState('ready')}
          onError={() => setState('failed')}
          style={focus && { objectPosition: `${focus[0]}% ${focus[1]}%` }}
          className={`size-full min-h-0 min-w-0 object-cover transition-opacity duration-300 ${state === 'ready' ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
    </span>
  )
}

export function Portrait({ id, thumbnail = false, className = '' }: { id: PersonId; thumbnail?: boolean; className?: string }) {
  const { name, photo } = PEOPLE[id]
  return <img src={thumbnail ? photo.thumb : photo.src} width={photo.width} height={photo.height} alt={name} loading="lazy" decoding="async" style={{ objectPosition: `${photo.focus[0]}% ${photo.focus[1]}%` }} className={`object-cover ${className}`} />
}

const CHOICE =
  'grid gap-1 rounded-[20px] px-4 py-3 text-left text-[0.9688rem]/[1.45] font-semibold inset-ring transition-[background-color,box-shadow,scale,color] duration-240 ease-strong active:scale-98'
// An answer longer than this takes the full width, with the others under it, so a sentence is never
// squeezed into half a row. Short answers keep sitting side by side.
const LONG_CHOICE = 36
const CHOICE_STATE = {
  open: 'bg-sky/8 inset-ring-sky/14 hover:bg-sky/15 hover:inset-ring-sky/30',
  right: 'bg-correct/16 text-ice inset-ring-[1.5px] inset-ring-correct shadow-[0_0_30px_-10px_var(--color-correct)]',
  wrong: 'bg-incorrect/14 text-ice inset-ring-[1.5px] inset-ring-incorrect shadow-[0_0_30px_-10px_var(--color-incorrect)]',
  other: 'bg-sky/5 text-mist inset-ring-sky/10',
} as const

// A typing exercise: a short case with several clues, worked one decision at a time. The right
// answer turns green, a wrong pick turns red, and the reason appears beside Next. Then the read.
// Every step and the final read are laid out in the same grid cell, with the reason row always
// taking its space, so answering or moving on never changes the height.
// Steps share one cell. The one leaving fades first, then the next fades in over the same space.
const STEP = 'transition-[opacity,visibility] ease-out'
const STEP_IN = 'delay-150 duration-240'
const STEP_OUT = 'invisible opacity-0 duration-150'

export function TypingExercise({ exercise = CASE }: { exercise?: Exercise }) {
  const [step, setStep] = useState(0)
  const [choice, setChoice] = useState<string | null>(null)
  const id = useId()
  const done = step >= exercise.steps.length
  const go = (to: number) => {
    setStep(to)
    setChoice(null)
  }
  return (
    <div className="grid gap-5">
      <ol aria-label={exercise.clues.some((clue) => clue.prompted !== undefined) ? 'What you observed' : 'What to consider'} className={exercise.clues.length ? 'grid gap-2' : 'hidden'}>
        {exercise.clues.map((clue, i) => {
          const active = !done && exercise.steps[step].clue === i
          return (
            <li key={i} aria-current={active ? 'step' : undefined} className={`grid gap-1 rounded-[22px] px-[18px] py-3.5 transition-[background-color,box-shadow,opacity] duration-240 ${active ? 'surface-panel inset-ring inset-ring-sky/45' : done ? 'bg-sky/6' : 'bg-sky/6 opacity-55'}`}>
              {/* A point about an idea was not observed, so it carries no note on how it came up. */}
              {clue.prompted !== undefined && <span className={`text-xs/4 font-bold tracking-[0.1em] uppercase ${clue.prompted ? 'text-haze' : 'text-sky'}`}>{clue.prompted ? 'When asked' : 'Unprompted'}</span>}
              <span className="text-[1.0625rem]/[1.45] font-semibold text-pretty">{clue.text}</span>
            </li>
          )
        })}
      </ol>
      <div className="@container grid">
        {exercise.steps.map((current, i) => {
          const shown = step === i
          const picked = shown ? choice : null
          return (
            <div key={i} inert={!shown} className={`col-start-1 row-start-1 grid content-start gap-3 ${STEP} ${shown ? STEP_IN : STEP_OUT}`}>
              <p id={`${id}-${i}`} className="type-h3">
                <span className="mr-2 font-mono text-[13px] font-medium text-haze tabular-nums">
                  {i + 1}/{exercise.steps.length}
                </span>
                {current.question}
              </p>
              <RadioGroup aria-labelledby={`${id}-${i}`} value={picked} onValueChange={setChoice} className={`grid gap-2 ${current.options.some((option) => option.length > LONG_CHOICE) ? '' : current.options.length > 2 ? 'grid-cols-2' : '@[520px]:grid-cols-2'}`}>
                {current.options.map((option, n) => {
                  const state = picked === null ? 'open' : option === current.answer ? 'right' : option === picked ? 'wrong' : 'other'
                  return (
                    <Radio key={n} value={option} className={`${CHOICE} ${CHOICE_STATE[state]}`}>
                      <span className="flex items-center justify-between gap-3">
                        <span className="min-w-0 [overflow-wrap:anywhere]">{option}</span>
                        <Icon name={state === 'wrong' ? 'close' : 'check'} className={`size-5 shrink-0 ${state === 'right' ? 'text-correct' : state === 'wrong' ? 'text-incorrect' : 'invisible'}`} />
                      </span>
                    </Radio>
                  )
                })}
              </RadioGroup>
              <div className={`grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-4 ${STEP} ${picked === null ? 'invisible opacity-0' : ''}`}>
                <p aria-live="polite" className="text-[0.9375rem]/[1.45] text-mist text-pretty">
                  {current.why}
                </p>
                <Button onClick={() => go(i + 1)} disabled={picked === null} className={button.ghost}>
                  {i + 1 < exercise.steps.length ? 'Next' : 'See the read'}
                  <Icon name="arrow" />
                </Button>
              </div>
            </div>
          )
        })}
        <div inert={!done} className={`col-start-1 row-start-1 grid content-start justify-items-start gap-3.5 ${STEP} ${done ? STEP_IN : STEP_OUT}`}>
          <p className="type-h3">{exercise.read}</p>
          <Button onClick={() => go(0)} className={button.ghost}>
            Work it again
          </Button>
        </div>
      </div>
    </div>
  )
}
