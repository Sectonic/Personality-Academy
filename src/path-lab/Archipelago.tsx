import type { CSSProperties, ReactNode } from 'react'

import { chapters, type Lesson } from '../curriculum'
import css from './Archipelago.module.css'

// Prototype progress: two lessons finished, the third under way, the rest untouched.
const WORLD = chapters.slice(0, 2)
const ORDER = WORLD.flatMap(chapter => chapter.lessons.map(lesson => lesson.id))
type State = 'done' | 'current' | 'upcoming'
const stateOf = (id: string): State => {
  const i = ORDER.indexOf(id)
  return i < 2 ? 'done' : i === 2 ? 'current' : 'upcoming'
}
const COVERED = 1

// One isometric grid for both islands: x runs down to the right, y down to the left, z straight up.
// Every solid is lit the same way: top lightest, left face mid, right face darkest.
const U = 24
const OX = 180
const OY = 104
type Tone = readonly [string, string, string]
type Spot = readonly [number, number, number?]
const n = (v: number) => +v.toFixed(1)
const P = (x: number, y: number, z = 0) => [n(OX + (x - y) * 0.866 * U), n(OY + (x + y) * 0.5 * U - z * U)] as const
const poly = (...v: (readonly [number, number])[]) => v.map(p => p.join(',')).join(' ')
// A circle lying on the ground becomes this ellipse.
const round = (r: number) => [n(1.2247 * r * U), n(0.7071 * r * U)] as const

function Box({ at: [x, y, z = 0], size: [w, d, h], tone: [top, left, right] }: { at: Spot; size: readonly [number, number, number]; tone: Tone }) {
  return (
    <g>
      <polygon fill={right} points={poly(P(x + w, y, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x + w, y, z))} />
      <polygon fill={left} points={poly(P(x, y + d, z + h), P(x + w, y + d, z + h), P(x + w, y + d, z), P(x, y + d, z))} />
      <polygon fill={top} points={poly(P(x, y, z + h), P(x + w, y, z + h), P(x + w, y + d, z + h), P(x, y + d, z + h))} />
    </g>
  )
}

function Roof({ at: [x, y, z = 0], size: [w, d, h], tone: [left, right] }: { at: Spot; size: readonly [number, number, number]; tone: readonly [string, string] }) {
  const apex = P(x + w / 2, y + d / 2, z + h)
  return (
    <g>
      <polygon fill={right} points={poly(P(x + w, y, z), P(x + w, y + d, z), apex)} />
      <polygon fill={left} points={poly(P(x, y + d, z), P(x + w, y + d, z), apex)} />
    </g>
  )
}

function Cyl({ at: [x, y, z = 0], r, h, tone: [top, side, shade] }: { at: Spot; r: number; h: number; tone: Tone }) {
  const [cx, b] = P(x, y, z)
  const t = n(b - h * U)
  const [rx, ry] = round(r)
  return (
    <g>
      <path fill={side} d={`M${cx - rx} ${t}V${b}A${rx} ${ry} 0 0 0 ${cx + rx} ${b}V${t}z`} />
      <path fill={shade} stroke="none" d={`M${cx} ${t}V${b + ry}A${rx} ${ry} 0 0 0 ${cx + rx} ${b}V${t}z`} />
      <ellipse cx={cx} cy={t} rx={rx} ry={ry} fill={top} />
    </g>
  )
}

function Pine({ at: [x, y], s = 1 }: { at: Spot; s?: number }) {
  const [cx, cy] = P(x, y)
  const tier = (base: number, r: number, h: number) => {
    const [rx, ry] = round(r * s)
    const b = n(cy - base * U * s)
    const a = n(b - h * U * s)
    return (
      <>
        <path fill="#2fb47c" d={`M${cx - rx} ${b}A${rx} ${ry} 0 0 0 ${cx + rx} ${b}L${cx} ${a}z`} />
        <path fill="#17805a" stroke="none" d={`M${cx} ${b + ry}A${rx} ${ry} 0 0 0 ${cx + rx} ${b}L${cx} ${a}z`} />
      </>
    )
  }
  return (
    <g>
      <rect x={cx - 2} y={cy - 9 * s} width="4" height={10 * s} fill="#7a4a2b" />
      {tier(0.3, 0.5, 1.1)}
      {tier(0.9, 0.38, 0.9)}
    </g>
  )
}

function Orchard({ at: [x, y] }: { at: Spot }) {
  const [cx, cy] = P(x, y)
  return (
    <g>
      <rect x={cx - 2.5} y={cy - 12} width="5" height="13" fill="#7a4a2b" />
      <circle cx={cx} cy={cy - 24} r="15" fill="#3fbf7a" />
      <path stroke="none" fill="#249a5e" d={`M${cx + 2} ${cy - 38.5}a15 15 0 0 1 0 29a19 19 0 0 0 0 -29z`} />
      {[[-6, -28], [4, -20], [-3, -17]].map(([dx, dy]) => <circle key={dx} cx={cx + dx} cy={cy + dy} r="2.8" strokeWidth="1" fill="#ff7e6b" />)}
    </g>
  )
}

function Peg({ at: [x, y, z], fill }: { at: Spot; fill: string }) {
  const [cx, cy] = P(x, y, z)
  return (
    <g>
      <rect x={cx - 4} y={cy - 12} width="8" height="12" rx="4" fill={fill} />
      <circle cx={cx} cy={cy - 15.5} r="4.5" fill="#ffe1c4" />
    </g>
  )
}

const Cloud = ({ x, y, s = 1, fill }: { x: number; y: number; s?: number; fill: string }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className={css.cloud} fill={fill} d="M4 20a9 9 0 0 1 4-17a13 13 0 0 1 24-3a10 10 0 0 1 16 8a7 7 0 0 1 2 12z" />
  </g>
)

const Spark = ({ x, y, s = 1, delay = 0 }: { x: number; y: number; s?: number; delay?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${s})`}>
    <path className={css.twinkle} style={{ animationDelay: `${delay}s` }} fill="#fff" d="M0-7 1.6-1.6 7 0 1.6 1.6 0 7-1.6 1.6-7 0-1.6-1.6z" />
  </g>
)

// The floating ground: a turf slab over earth and rock that steps in as it goes down.
const Land = ({ turf, earth, rock }: Record<'turf' | 'earth' | 'rock', Tone>) => (
  <>
    <Box at={[2, 1.8, -4]} size={[3.2, 3.2, 1.3]} tone={rock} />
    <Box at={[1.1, 1, -2.7]} size={[4.9, 4.9, 1.2]} tone={rock} />
    <Box at={[0.3, 0.3, -1.5]} size={[6.4, 6.4, 1]} tone={earth} />
    <Box at={[0, 0, -0.5]} size={[7, 7, 0.5]} tone={turf} />
  </>
)

const STONE: Tone = ['#e9f0ff', '#aebde0', '#8597c4']
const FAR = '#1d3684'
const NEAR = '#dfeaff'

// Each chapter as a place. Thinking Objectively: an observatory, a two-sided coin and a scale.
// Human Needs: one cabin alone on a hill, a fire with company, sorted blocks and an orchard.
const ART: Record<string, { sky: ReactNode; land: ReactNode }> = {
  objectivity: {
    sky: (
      <>
        <circle cx="272" cy="60" r="44" fill="#eef5ff" />
        <circle cx="256" cy="46" r="8" fill="#c5dbfa" />
        <circle cx="288" cy="76" r="11" fill="#c5dbfa" />
        <circle cx="292" cy="40" r="5" fill="#c5dbfa" />
        <Cloud x={14} y={84} s={1.3} fill={FAR} />
        <Cloud x={296} y={118} fill={FAR} />
        <Spark x={62} y={38} />
        <Spark x={124} y={20} s={0.7} delay={1.1} />
        <Spark x={338} y={160} s={0.8} delay={2} />
        <Spark x={30} y={150} s={0.6} delay={0.6} />
      </>
    ),
    land: (
      <>
        <Land turf={['#52dba0', '#27a974', '#1b8259']} earth={['#c99258', '#9c693c', '#7c4d2d']} rock={['#7686c2', '#5565a3', '#414f88']} />
        {([[3.3, 3.5], [3.7, 4.5], [4.3, 5.3], [5.2, 5.9], [6.1, 6.4]] as const).map(at => <Cyl key={at[0]} at={at} r={0.28} h={0.06} tone={STONE} />)}
        <Pine at={[0.5, 2.2]} />
        <Pine at={[3.2, 0.4]} s={0.9} />
        <Cyl at={[2.3, 2.3]} r={1.05} h={2.3} tone={['#eef5ff', '#eef5ff', '#b7c7e8']} />
        <path fill="none" stroke="#5b9bff" strokeWidth="5" d="M151.6 129A30.9 17.8 0 0 0 208.4 129" />
        <path fill="#1a3072" d="M173 176.5v-12a7 7 0 0 1 14 0v12z" />
        <rect x="176" y="136" width="8" height="11" rx="4" fill="#1a3072" />
        <path fill="#5b9bff" d="M149.1 104A30.9 34 0 0 1 210.9 104A30.9 17.8 0 0 1 149.1 104z" />
        <path fill="#2b55c8" stroke="none" d="M180 70A30.9 34 0 0 1 210.9 104A30.9 17.8 0 0 1 180 121.8z" />
        <path fill="#050a1c" d="M170 74q-8 18-6 43l10 3q-2-25 5-45z" />
        <path fill="none" d="M149.1 104A30.9 34 0 0 1 210.9 104A30.9 17.8 0 0 1 149.1 104z" />
        <path strokeWidth="13" d="M176 94 220 58" />
        <path stroke="#eef5ff" strokeWidth="9" d="M176 94 220 58" />
        <path stroke="#f2cf47" strokeWidth="9" strokeLinecap="butt" d="M213 63.7 221 57.2" />
        <Box at={[5.2, 1.2]} size={[1, 1, 0.45]} tone={STONE} />
        <ellipse cx="268" cy="160" rx="14" ry="21" fill="#b8821c" />
        <ellipse cx="263" cy="160" rx="14" ry="21" fill="#f2cf47" />
        <path fill="#1a3072" stroke="none" d="M263 139A14 21 0 0 1 263 181z" />
        <ellipse cx="263" cy="160" rx="14" ry="21" fill="none" />
        <Pine at={[0.9, 3.6]} />
        <Pine at={[0.7, 5.9]} s={0.85} />
        <Pine at={[1.6, 5.2]} s={1.1} />
        <Pine at={[2.6, 6]} s={0.8} />
        <ellipse cx="201" cy="226" rx="9" ry="5" fill="#c08a1e" />
        <rect x="199" y="190" width="4" height="36" fill="#f2cf47" />
        <polygon fill="#f2cf47" points="183,193 219,185 219,189 183,197" />
        <path d="M183 196v10M219 188v12" />
        <path fill="#eef5ff" d="M174 206h18a9 6 0 0 1-18 0z" />
        <path fill="#eef5ff" d="M210 200h18a9 6 0 0 1-18 0z" />
        <Peg at={[6.2, 4.3]} fill="#ff9d8f" />
        <rect x="149.5" y="218" width="3" height="28" fill="#eef5ff" />
        <path fill="#ff7e6b" d="M149.5 218l-17 6 17 6z" />
      </>
    ),
  },
  needs: {
    sky: (
      <>
        <circle cx="88" cy="62" r="46" fill="#ff8a6b" />
        <circle cx="88" cy="62" r="33" fill="#ffb070" />
        <circle cx="88" cy="62" r="20" fill="#ffd76e" />
        <Cloud x={268} y={70} s={1.3} fill={FAR} />
        <Cloud x={6} y={128} fill={FAR} />
        <Spark x={300} y={34} />
        <Spark x={232} y={18} s={0.7} delay={1.4} />
        <Spark x={24} y={176} s={0.7} delay={0.5} />
        <Spark x={340} y={150} s={0.6} delay={2.2} />
      </>
    ),
    land: (
      <>
        <Land turf={['#f8d25c', '#dba22e', '#b97c1a']} earth={['#d9744a', '#b0522f', '#8d3d24']} rock={['#8a5a86', '#6b4169', '#52304f']} />
        <Box at={[0.3, 0.3]} size={[2.6, 2.6, 0.7]} tone={['#7fdc8c', '#45ab62', '#2f8750']} />
        <Box at={[0.9, 0.9, 0.7]} size={[1.3, 1.3, 0.9]} tone={['#fff3e0', '#f6d2b0', '#dba783']} />
        <polygon fill="#c85546" points={poly(P(1.35, 2.2, 0.7), P(1.75, 2.2, 0.7), P(1.75, 2.2, 1.25), P(1.35, 2.2, 1.25))} />
        <polygon fill="#ffd76e" points={poly(P(2.2, 1.3, 1.1), P(2.2, 1.8, 1.1), P(2.2, 1.8, 1.4), P(2.2, 1.3, 1.4))} />
        <Roof at={[0.7, 0.7, 1.6]} size={[1.7, 1.7, 0.9]} tone={['#ff7e6b', '#d4503f']} />
        <path d="M180 81.2V60" />
        <path fill="#a3ceff" d="M180 60l15 5-15 5z" />
        <Peg at={[2.55, 1.1, 0.7]} fill="#5b9bff" />
        <Box at={[4.7, 0.5]} size={[1, 1, 0.8]} tone={['#8fd0ff', '#55a3ec', '#3479cc']} />
        <Box at={[4.85, 0.65, 0.8]} size={[0.7, 0.7, 0.6]} tone={['#ffffff', '#d6e3fb', '#a9bbdd']} />
        <Box at={[5.85, 0.55]} size={[0.9, 0.9, 0.7]} tone={['#ffa596', '#ee7867', '#c85546']} />
        <Box at={[4.9, 1.7]} size={[0.9, 0.9, 0.7]} tone={['#7ff0c0', '#3ecf8e', '#22a26b']} />
        <Orchard at={[0.8, 3.9]} />
        <Orchard at={[0.7, 5.6]} />
        <Orchard at={[1.9, 5]} />
        <Cyl at={[2.5, 6.1]} r={0.28} h={0.3} tone={['#ff7e6b', '#d99a55', '#b0733a']} />
        <ellipse cx="178" cy="213" rx="46" ry="27" fill="#fff3b0" opacity="0.45" stroke="none" />
        <Peg at={[4.9, 3.4]} fill="#3ecf8e" />
        <Peg at={[3.3, 4.5]} fill="#ff7e6b" />
        <Cyl at={[4.6, 4.7]} r={0.62} h={0.1} tone={['#4a3350', '#e9f0ff', '#aebde0']} />
        <path stroke="#7a4a2b" strokeWidth="5" d="M168 214l20-5M168 208l20 7" />
        <g className={css.flame}>
          <path fill="#ff7a3d" d="M178 180c12 12 15 20 12 28c-3 8-21 8-24 0c-3-9 6-14 12-28z" />
          <path fill="#ffd76e" stroke="none" d="M178 195c6 6 7 10 5 14c-2 4-8 4-10 0c-2-4 2-7 5-14z" />
        </g>
        <Peg at={[4.1, 5.9]} fill="#5b9bff" />
        <Peg at={[5.7, 5.4]} fill="#b07ce8" />
      </>
    ),
  },
}

// Where each stepping stone sits across the column, as a percentage. The next chapter mirrors it.
const WIND = [26, 60, 74, 40]

function Stone({ lesson, index, onLesson }: { lesson: Lesson; index: number; onLesson: (id: string) => void }) {
  const state = stateOf(lesson.id)
  const total = lesson.objectives.length
  return (
    <button type="button" className={css.stone} data-state={state} onClick={() => onLesson(lesson.id)}>
      {state === 'current' && <span className={css.go}>Continue </span>}
      <svg viewBox="0 0 96 88" aria-hidden="true">
        {state === 'current' && <ellipse className={css.halo} cx="48" cy="38" rx="46" ry="28" />}
        <g className={css.ink}>
          <polygon className={css.rock} points="12,46 24,66 36,62 48,84 60,64 72,68 84,46" />
          <polygon className={css.rockLit} stroke="none" points="13,47 24,65 36,61 47,82 47,47" />
          <path className={css.side} d="M8 34v10a40 22 0 0 0 80 0V34z" />
          <g className={css.cap}>
            <ellipse className={css.top} cx="48" cy="34" rx="40" ry="22" />
            <ellipse className={css.rim} cx="48" cy="34" rx="33" ry="16.5" />
            {state === 'done' && <path className={css.check} d="M36 34l9 8 16-17" />}
            {state === 'current' && <path className={css.play} d="M42 23l18 11-18 11z" />}
            {state === 'upcoming' && <text className={css.digit} x="48" y="42.5">{index + 1}</text>}
          </g>
        </g>
        {state === 'current' && (
          <g className={css.cap}>
            <path className={css.track} d="M48 6a45 28 0 1 1-.1 0" />
            <path className={css.gauge} pathLength="100" strokeDasharray={`${(COVERED / total) * 100} 100`} d="M48 6a45 28 0 1 1-.1 0" />
          </g>
        )}
      </svg>
      <span className={css.name}>{lesson.title}</span>
      <span className="sr-only">
        {state === 'done' ? ', completed' : state === 'current' ? `, in progress, ${COVERED} of ${total} skills` : ', not started'}
      </span>
    </button>
  )
}

export function Archipelago({ onLesson }: { onLesson: (id: string) => void }) {
  return (
    <div className={css.root}>
      {WORLD.map((chapter, c) => {
        const done = chapter.lessons.filter(lesson => stateOf(lesson.id) === 'done').length
        const art = ART[chapter.id]
        return (
          <section key={chapter.id} className={css.chapter} aria-labelledby={`isle-${chapter.id}`} style={{ '--accent': c % 2 ? '#ff9d8f' : '#5b9bff' } as CSSProperties}>
            <header className={css.head}>
              <span className={css.eyebrow}>Chapter {c + 1}</span>
              <h2 id={`isle-${chapter.id}`} className={css.title}>{chapter.title}</h2>
              <span className={css.count}>
                <span className={css.pips} aria-hidden="true">
                  {chapter.lessons.map((lesson, i) => <i key={lesson.id} data-done={i < done || undefined} />)}
                </span>
                {done}/{chapter.lessons.length}
                <span className="sr-only"> lessons complete</span>
              </span>
            </header>
            <svg className={css.island} viewBox="0 0 360 336" aria-hidden="true">
              {art.sky}
              <g className={`${css.ink} ${css.float}`}>{art.land}</g>
              <g className={css.ink}>
                <Cloud x={c % 2 ? 258 : 30} y={258} fill={NEAR} />
                <Cloud x={c % 2 ? 40 : 270} y={280} s={0.8} fill={NEAR} />
              </g>
            </svg>
            <ol className={css.stones}>
              {chapter.lessons.map((lesson, i) => (
                <li key={lesson.id} style={{ '--x': c % 2 ? 100 - WIND[i % 4] : WIND[i % 4] } as CSSProperties}>
                  <Stone lesson={lesson} index={i} onLesson={onLesson} />
                </li>
              ))}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
