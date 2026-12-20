import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'

import { chapters, type Chapter, type Lesson } from './curriculum'
import { coveredFor } from './lessons'
import s from './LearningPath.module.css'

// The course as a sky. Each chapter is a small system of planets above its lessons, and the lessons wind
// down the column beneath it. An index in the margin, or a picker where there is no room for it, moves between chapters.

// Light falls from the upper left, except on worlds that circle a star, which lights them.
const WORLDS = {
  blue: ['#a9ccff', '#5b9bff', '#1a3072'],
  moon: ['#ffffff', '#cfdcf5', '#6f84b8'],
  sun: ['#fff6d8', '#ffc46e', '#f2785c'],
  green: ['#a6f3cf', '#3ecf8e', '#12704a'],
  gold: ['#ffeeb0', '#f2cf47', '#96691a'],
  violet: ['#e2ccff', '#b07ce8', '#5b3496'],
  rose: ['#ffd3e0', '#ff8fb0', '#a23a62'],
  teal: ['#bdf5f0', '#4fd6d0', '#17767a'],
  red: ['#ffc2c0', '#ee5a5e', '#8f2630'],
  orange: ['#ffdcb5', '#f29a4a', '#99531c'],
  dark: ['#3a57a8', '#16286a', '#0a1433'],
} as const
type World = keyof typeof WORLDS

const lin = (id: string, from: string, to: string) => (
  <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
    <stop offset="0" stopColor={from} />
    <stop offset="1" stopColor={to} />
  </linearGradient>
)
const corona = (id: string, color: string) => (
  <radialGradient id={id}>
    <stop offset="0.4" stopColor={color} stopOpacity="0.34" />
    <stop offset="1" stopColor={color} stopOpacity="0" />
  </radialGradient>
)
const PAINT = (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs>
      {lin('lp-done-top', '#6ee6b0', '#2fbf80')}
      {lin('lp-done-side', '#1c9565', '#0f6444')}
      {lin('lp-next-top', '#ffffff', '#cfe3ff')}
      {lin('lp-next-side', '#9dbdf2', '#6388cf')}
      {lin('lp-rest-top', '#3a57a8', '#22397f')}
      {lin('lp-rest-side', '#182b6c', '#0d1a4c')}
      {(Object.keys(WORLDS) as World[]).flatMap((name) => [false, true].map((sunlit) => (
        <radialGradient key={`${name}${sunlit}`} id={`lp-${name}${sunlit ? '-sun' : ''}`} cx={sunlit ? 0.5 : 0.34} cy={sunlit ? 0.92 : 0.3} r="0.9">
          <stop offset="0" stopColor={WORLDS[name][0]} />
          <stop offset="0.45" stopColor={WORLDS[name][1]} />
          <stop offset="1" stopColor={WORLDS[name][2]} />
        </radialGradient>
      )))}
      {corona('lp-warm', '#ff9d8f')}
      {corona('lp-cool', '#a3ceff')}
      <radialGradient id="lp-shade" cx="0.3" cy="0.28" r="0.95">
        <stop offset="0.5" stopColor="#050a1c" stopOpacity="0" />
        <stop offset="1" stopColor="#050a1c" stopOpacity="0.88" />
      </radialGradient>
      <linearGradient id="lp-edge" x1="0.15" y1="0.1" x2="0.8" y2="0.9">
        <stop offset="0" stopColor="#fff" stopOpacity="0.6" />
        <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="lp-ring" gradientUnits="userSpaceOnUse" x1="84" y1="0" x2="276" y2="0">
        <stop offset="0" stopColor="#a3ceff" stopOpacity="0.2" />
        <stop offset="0.35" stopColor="#eef5ff" stopOpacity="0.95" />
        <stop offset="0.7" stopColor="#a3ceff" stopOpacity="0.6" />
        <stop offset="1" stopColor="#5b9bff" stopOpacity="0.2" />
      </linearGradient>
    </defs>
  </svg>
)

// Every scene is drawn about its middle, on a 360 by 252 field.
const CX = 180
const CY = 126

// A body on a circular orbit. It starts, and rests under reduced motion, part-way round. An upright body keeps
// its lit side where it was as it goes. A bare one draws no orbit of its own.
function Orbit({ r, period, start = 0, size, fill, upright, reverse, bare }: { r: number; period: number; start?: number; size: number; fill: World; upright?: boolean; reverse?: boolean; bare?: boolean }) {
  const pace = { animationDuration: `${period}s` }
  const body = <circle cx={CX} cy={CY - r} r={size} fill={`url(#lp-${fill}${upright ? '' : '-sun'})`} stroke={fill === 'dark' ? 'rgb(163 206 255 / 0.5)' : undefined} />
  return (
    <>
      {!bare && <circle className={s.orbitPath} cx={CX} cy={CY} r={r} />}
      <g transform={`rotate(${start * 360} ${CX} ${CY})`}>
        <g className={s.orbit} data-reverse={reverse || undefined} style={pace}>
          {upright ? <g transform={`rotate(${-start * 360} ${CX} ${CY - r})`}><g className={s.upright} style={pace}>{body}</g></g> : body}
        </g>
      </g>
    </>
  )
}

// A world at the middle of the scene. Bands need a name of their own to be cut to its disc.
function Globe({ r, fill, bands }: { r: number; fill: World; bands?: string }) {
  return (
    <>
      <circle cx={CX} cy={CY} r={r} fill={`url(#lp-${fill})`} />
      {bands && (
        <>
          <clipPath id={`lp-disc-${bands}`}><circle cx={CX} cy={CY} r={r} /></clipPath>
          <g clipPath={`url(#lp-disc-${bands})`} fill="none" stroke="#fff" strokeOpacity="0.13">
            <path strokeWidth={r * 0.15} d={`M${CX - r - 4} ${CY - r * 0.37}q${r + 4} ${r * 0.27} ${2 * r + 8} ${-r * 0.07}`} />
            <path strokeWidth={r * 0.08} d={`M${CX - r - 4} ${CY + r * 0.3}q${r + 4} ${r * 0.3} ${2 * r + 8} ${-r * 0.03}`} />
          </g>
        </>
      )}
      <circle cx={CX} cy={CY} r={r - 0.5} fill="none" stroke="url(#lp-edge)" />
    </>
  )
}

const ring = (half: 0 | 1, tilt = -16, rx = 96, ry = 24) => (
  <path transform={`rotate(${tilt} ${CX} ${CY})`} fill="none" stroke="url(#lp-ring)" strokeWidth="6" strokeLinecap="round" opacity={half ? 0.45 : 1} d={`M${CX - rx} ${CY}A${rx} ${ry} 0 0 ${half} ${CX + rx} ${CY}`} />
)
const star = (r: number, fill: World, glow: 'warm' | 'cool') => (
  <>
    <circle cx={CX} cy={CY} r={r * 2.2} fill={`url(#lp-${glow})`} />
    <circle cx={CX} cy={CY} r={r} fill={`url(#lp-${fill})`} />
  </>
)

// One system per chapter, each a picture of what the chapter is about.
const SCENES: Record<string, { accent: string; art: ReactNode }> = {
  // One ringed world and the moon that watches it.
  objectivity: {
    accent: '#5b9bff',
    art: (
      <>
        <Orbit r={112} period={36} start={0.1} size={10} fill="moon" upright />
        <g className={s.float}>{ring(1)}<Globe r={60} fill="blue" bands="objectivity" />{ring(0)}</g>
      </>
    ),
  },
  // Four worlds round one sun.
  needs: {
    accent: '#ff9d8f',
    art: (
      <>
        {star(27, 'sun', 'warm')}
        <Orbit r={52} period={16} start={0.3} size={6.5} fill="blue" />
        <Orbit r={72} period={26} start={0.62} size={9.5} fill="green" />
        <Orbit r={92} period={38} start={0.85} size={7.5} fill="gold" />
        <Orbit r={112} period={54} start={0.45} size={11} fill="violet" />
      </>
    ),
  },
  // Two worlds that share one orbit, each the other's opposite.
  letters: {
    accent: '#3ecf8e',
    art: (
      <>
        <Orbit r={46} period={30} start={0.2} size={26} fill="green" upright />
        <Orbit r={46} period={30} start={0.7} size={26} fill="gold" upright bare />
        <Orbit r={108} period={48} start={0.55} size={7} fill="moon" upright />
      </>
    ),
  },
  // Eight moons on one ring, four lit and four dark.
  functions: {
    accent: '#b07ce8',
    art: (
      <>
        <Globe r={42} fill="violet" bands="functions" />
        {Array.from({ length: 8 }, (_, i) => <Orbit key={i} r={98} period={96} start={i / 8 + 0.04} size={i % 2 ? 6 : 8} fill={i % 2 ? 'dark' : 'moon'} upright bare={i > 0} />)}
      </>
    ),
  },
  // A giant with two crossed rings.
  animals: {
    accent: '#f2cf47',
    art: (
      <>
        <Orbit r={114} period={44} start={0.7} size={8} fill="moon" upright />
        <g className={s.float}>{ring(1, -24)}{ring(1, 24)}<Globe r={52} fill="gold" bands="animals" />{ring(0, -24)}{ring(0, 24)}</g>
      </>
    ),
  },
  // A star that sends out waves.
  energy: {
    accent: '#a3ceff',
    art: (
      <>
        {[0, 2, 4].map((delay) => <circle key={delay} className={s.ripple} style={{ animationDelay: `${-delay}s` }} cx={CX} cy={CY} r="28" />)}
        {star(22, 'moon', 'cool')}
        <Orbit r={70} period={22} start={0.15} size={6} fill="blue" />
        <Orbit r={112} period={46} start={0.6} size={9} fill="teal" />
      </>
    ),
  },
  // One world with a lit moon and a dark one, going opposite ways.
  modalities: {
    accent: '#ff8fb0',
    art: (
      <>
        <Globe r={48} fill="rose" />
        <Orbit r={76} period={26} start={0.3} size={11} fill="dark" upright />
        <Orbit r={110} period={42} start={0.8} size={9} fill="moon" upright reverse />
      </>
    ),
  },
  // Four worlds in one line, turning together.
  social: {
    accent: '#f29a4a',
    art: (
      <>
        {star(14, 'sun', 'warm')}
        <Orbit r={46} period={70} start={0.16} size={6.5} fill="red" />
        <Orbit r={68} period={70} start={0.16} size={8} fill="orange" />
        <Orbit r={90} period={70} start={0.16} size={9.5} fill="green" />
        <Orbit r={112} period={70} start={0.16} size={11} fill="blue" />
      </>
    ),
  },
  // A world under two watchers on the same pass.
  reading: {
    accent: '#4fd6d0',
    art: (
      <>
        <Orbit r={110} period={30} start={0.05} size={6} fill="moon" upright />
        <Orbit r={110} period={30} start={0.55} size={6} fill="moon" upright bare />
        <g className={s.float}>{ring(1, 26, 90, 20)}<Globe r={46} fill="teal" bands="reading" />{ring(0, 26, 90, 20)}</g>
      </>
    ),
  },
  // A world mostly in its own shadow.
  'typing-self': {
    accent: '#a3ceff',
    art: (
      <>
        <Orbit r={106} period={44} start={0.35} size={12} fill="blue" upright />
        <g className={s.float}>
          <Globe r={56} fill="moon" />
          <circle cx={CX} cy={CY} r="56" fill="url(#lp-shade)" />
        </g>
      </>
    ),
  },
  // Two worlds side by side, each with its own moon.
  'typing-others': {
    accent: '#ff9d8f',
    art: (
      <>
        <g transform="translate(-66 0)"><Globe r={30} fill="blue" /><Orbit r={52} period={20} start={0.1} size={6} fill="moon" upright /></g>
        <g transform="translate(66 0)"><Globe r={30} fill="rose" /><Orbit r={52} period={28} start={0.6} size={7} fill="moon" upright reverse /></g>
      </>
    ),
  },
}
const SKY = [[44, 40, 1.8, 0], [318, 62, 1.5, 1.1], [30, 196, 1.2, 0.6], [330, 214, 1.5, 2]] as const

// Where each lesson sits across the column, as a percentage. The next chapter mirrors it.
const WIND = [26, 60, 74, 40]

type Look = 'done' | 'next' | 'open' | 'new'

function Stop({ lesson, index, look, fresh, covered, tag, onLesson }: { lesson: Lesson; index: number; look: Look; fresh: boolean; covered: number; tag: string; onLesson: (id: string) => void }) {
  const total = lesson.objectives.length
  const paint = look === 'done' || look === 'next' ? look : 'rest'
  const status = covered >= total ? 'Complete' : fresh ? 'Not started' : `${covered} of ${total} covered`
  return (
    <button type="button" className={s.stop} data-state={look} aria-label={`${lesson.title}. ${status}`} aria-current={look === 'next' ? 'step' : undefined} onClick={() => onLesson(lesson.id)}>
      {look === 'next' && <span className={s.go}>{tag}</span>}
      <svg viewBox="0 0 96 66" aria-hidden="true">
        {look === 'next' && <ellipse className={s.halo} cx="48" cy="38" rx="46" ry="28" />}
        <path fill={`url(#lp-${paint}-side)`} d="M8 34v10a40 22 0 0 0 80 0V34z" />
        <g className={s.cap}>
          <ellipse className={s.top} cx="48" cy="34" rx="39.5" ry="21.5" fill={`url(#lp-${paint}-top)`} />
          <ellipse className={s.rim} cx="48" cy="34" rx="33" ry="16.5" />
          {look === 'done' ? <path className={s.check} d="M37 34l8 7.5 15-16" /> : look === 'next' ? <path className={s.play} d="M43 25l15 9-15 9z" /> : <text className={s.digit} x="48" y="41.5">{index + 1}</text>}
        </g>
        {(look === 'next' || look === 'open') && (
          <g className={s.cap}>
            <path className={s.track} d="M48 6a45 28 0 1 1-.1 0" />
            {covered > 0 && <path className={s.gauge} pathLength="100" strokeDasharray={`${(covered / total) * 100} 100`} d="M48 6a45 28 0 1 1-.1 0" />}
          </g>
        )}
      </svg>
      <span className={s.name}>{lesson.title}</span>
    </button>
  )
}

export function LearningPath({ onLesson, progress, lastLesson, course = chapters, minimap = true }: { lastLesson?: string; onLesson: (id: string) => void; progress: Record<string, number[]>; course?: Chapter[]; minimap?: boolean }) {
  const parts = course.map((chapter) => {
    const entries = chapter.lessons.map((lesson) => {
      const seen = progress[lesson.id] as number[] | undefined
      const covered = seen ? coveredFor(lesson.id, seen).length : 0
      return { lesson, covered, state: !seen ? ('new' as const) : covered >= lesson.objectives.length ? ('done' as const) : ('open' as const) }
    })
    return { chapter, entries, done: entries.filter((entry) => entry.state === 'done').length }
  })
  const all = parts.flatMap((part) => part.entries)
  const frontier = all.find((entry) => entry.state !== 'done')
  // Resume a detour without lighting up skipped chapters.
  const last = all.findIndex((entry) => entry.lesson.id === lastLesson)
  const next = last < 0 ? frontier : all.slice(last).find((entry) => entry.state !== 'done') ?? frontier
  const tag = Object.keys(progress).length ? 'Continue' : 'Start'

  const root = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState(course[0]?.id)
  useEffect(() => {
    const el = root.current
    if (!el) return
    const scroller = el.closest('[data-scroller]')
    // Planets move only near the screen. The chapter crossing a line a third of the way down is the active one.
    const live = new IntersectionObserver((entries) => entries.forEach((entry) => entry.target.toggleAttribute('data-live', entry.isIntersecting)), { root: scroller, rootMargin: '200px 0px' })
    const spy = new IntersectionObserver((entries) => {
      const hit = entries.find((entry) => entry.isIntersecting)
      if (hit) setActive((hit.target as HTMLElement).dataset.chapter!)
    }, { root: scroller, rootMargin: '-35% 0px -64% 0px' })
    for (const section of el.querySelectorAll('[data-chapter]')) {
      live.observe(section)
      spy.observe(section)
    }
    return () => {
      live.disconnect()
      spy.disconnect()
    }
  }, [course])
  const jump = (id: string) => {
    setActive(id)
    document.getElementById(`learn-${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' })
  }

  return (
    <div ref={root} className={s.page}>
      {PAINT}
      <div className={s.layout}>
        {minimap && (
          <>
            <select className={s.jump} aria-label="Jump to chapter" value={active} onChange={(event) => jump(event.target.value)}>
              {course.map((chapter, c) => <option key={chapter.id} value={chapter.id}>{c + 1}. {chapter.title}</option>)}
            </select>
            <nav aria-label="Chapters" className={s.index}>
              <ol style={{ '--at': Math.max(0, course.findIndex((chapter) => chapter.id === active)) } as CSSProperties}>
                {parts.map(({ chapter, entries, done }, c) => (
                  <li key={chapter.id}>
                    <button type="button" className={s.entry} data-done={done === entries.length || undefined} aria-current={active === chapter.id ? 'true' : undefined} onClick={() => jump(chapter.id)}>
                      <span className={s.entryNo} aria-hidden="true">{String(c + 1).padStart(2, '0')}</span>
                      <span><span className="sr-only">Chapter {c + 1}: </span>{chapter.title}</span>
                    </button>
                  </li>
                ))}
              </ol>
            </nav>
          </>
        )}
        <div className={s.path}>
          {parts.map(({ chapter, entries, done }, c) => {
            const scene = SCENES[chapter.id] ?? SCENES.objectivity
            return (
              <section key={chapter.id} id={`learn-${chapter.id}`} data-chapter={chapter.id} className={s.chapter} aria-labelledby={`learn-${chapter.id}-title`} style={{ '--accent': scene.accent } as CSSProperties}>
                <header className={s.head}>
                  <span className={s.eyebrow}>Chapter {c + 1}</span>
                  <h2 id={`learn-${chapter.id}-title`} className={s.title}>{chapter.title}</h2>
                  <span className={s.count}>
                    <span className={s.pips} aria-hidden="true">
                      {entries.map(({ lesson }, i) => <i key={lesson.id} data-done={i < done || undefined} />)}
                    </span>
                    {done}/{entries.length}
                    <span className="sr-only"> lessons complete</span>
                  </span>
                </header>
                <svg className={s.scene} viewBox="0 0 360 252" aria-hidden="true">
                  {SKY.map(([x, y, r, delay]) => <circle key={x} className={s.twinkle} style={{ animationDelay: `${delay}s` }} cx={c % 2 ? 360 - x : x} cy={y} r={r} fill="#eef5ff" />)}
                  {scene.art}
                </svg>
                <ol className={s.stops}>
                  {entries.map(({ lesson, covered, state }, i) => (
                    <li key={lesson.id} style={{ '--x': c % 2 ? 100 - WIND[i % 4] : WIND[i % 4] } as CSSProperties}>
                      <Stop lesson={lesson} index={i} covered={covered} fresh={state === 'new'} look={next?.lesson === lesson ? 'next' : state} tag={tag} onLesson={onLesson} />
                    </li>
                  ))}
                </ol>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}
