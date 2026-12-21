import type { CSSProperties, ReactNode } from 'react'

import { chapters } from '../curriculum'
import s from './Fieldwork.module.css'

// Prototype progress: two lessons done, the third under way, the rest unvisited.
const DONE = 2
type State = 'done' | 'current' | 'todo'
const stateOf = (chapter: number, lesson: number): State =>
  chapter > 0 || lesson > DONE ? 'todo' : lesson === DONE ? 'current' : 'done'

// How far each stop swings from the centre line, as a share of the swing width.
const SWING = [-0.45, 0.85, -0.85, 0.45]

const INK = '#0a1433'
const CORAL = '#ff6b57'
const LINE = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

// The character is the Academy's coin come alive: a thick coin with the logo's split face.
const Limb = ({ d }: { d: string }) => (
  <g {...LINE}>
    <path d={d} stroke={INK} strokeWidth="14" />
    <path d={d} stroke="#8fbfff" strokeWidth="6.5" />
  </g>
)
const Boot = ({ x, y, turn = 0 }: { x: number; y: number; turn?: number }) => (
  <ellipse cx={x} cy={y} rx="14" ry="8.5" fill={CORAL} stroke={INK} strokeWidth="4" transform={`rotate(${turn} ${x} ${y})`} />
)
const Hand = ({ x, y }: { x: number; y: number }) => <circle cx={x} cy={y} r="9.5" fill="#fff" stroke={INK} strokeWidth="4" />
const Eye = ({ x, y, k = 1, up = 0 }: { x: number; y: number; k?: number; up?: number }) => (
  <>
    <ellipse cx={x} cy={y} rx={6.5 * k} ry={8.5 * k} fill={INK} />
    <circle cx={x + 2 * k} cy={y - 3.4 * k - up} r={2.7 * k} fill="#fff" />
  </>
)
const Blush = ({ x, y }: { x: number; y: number }) => <ellipse cx={x} cy={y} rx="6.5" ry="4" fill="#ff9d8f" opacity="0.85" />
const Spark = ({ x, y, r }: { x: number; y: number; r: number }) => (
  <path
    d={`M${x} ${y - r}Q${x} ${y} ${x + r} ${y}Q${x} ${y} ${x} ${y + r}Q${x} ${y} ${x - r} ${y}Q${x} ${y} ${x} ${y - r}z`}
    fill="#fff"
    stroke={INK}
    strokeWidth="3"
    strokeLinejoin="round"
  />
)
const Coin = () => (
  <>
    <circle cx="105" cy="110" r="54" fill="#2b55c8" stroke={INK} strokeWidth="5" />
    <circle cx="100" cy="104" r="54" fill="#8fbfff" stroke={INK} strokeWidth="5" />
    <circle cx="100" cy="104" r="48" fill="none" stroke={INK} strokeOpacity="0.2" strokeWidth="5" strokeDasharray="2 7.4" />
    <circle cx="100" cy="104" r="42" fill="#f6faff" />
    <path d="M134 79A42 42 0 0 1 75 138z" fill="#cfe2ff" />
    <circle cx="100" cy="104" r="42" fill="none" stroke={INK} strokeWidth="4" />
    <path d="M58 82A47 47 0 0 1 84 59" stroke="#fff" strokeWidth="5" {...LINE} />
  </>
)
const Shadow = () => <ellipse cx="103" cy="184" rx="54" ry="6" fill={INK} opacity="0.22" />

// Thinking Objectively: checking the evidence through a lens, notebook in hand.
const Inspecting = () => (
  <svg viewBox="0 32 200 158" className={s.buddy} aria-hidden="true">
    <Shadow />
    <g className={s.peer}>
      <g transform="rotate(-5 100 176)">
        <Limb d="M84 150V172" />
        <Limb d="M118 150V172" />
        <Boot x={79} y={177} />
        <Boot x={123} y={177} />
        <Limb d="M54 118Q34 124 38 140" />
        <Coin />
        <g transform="rotate(-10 34 150)">
          <rect x="15" y="128" width="36" height="44" rx="6" fill="#fff" stroke={INK} strokeWidth="4" />
          <path d="M15 141v-7a6 6 0 0 1 6-6h24a6 6 0 0 1 6 6v7z" fill={CORAL} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
          <path d="M24 152h18M24 161h11" stroke={INK} strokeOpacity="0.45" strokeWidth="3.5" {...LINE} />
        </g>
        <Hand x={42} y={143} />
        <Eye x={84} y={101} />
        <path d="M74 85Q83 77 93 83" stroke={INK} strokeWidth="4" {...LINE} />
        <path d="M88 124Q95 130 103 124" stroke={INK} strokeWidth="4" {...LINE} />
        <Blush x={73} y={116} />
        <Limb d="M146 128Q166 144 162 132" />
        <path d="M138 114L161 135" stroke={INK} strokeWidth="16" {...LINE} />
        <path d="M138 114L161 135" stroke={CORAL} strokeWidth="8" {...LINE} />
        <circle cx="119" cy="95" r="26" fill="#eaf4ff" />
        <Eye x={119} y={97} k={1.6} />
        <circle cx="119" cy="95" r="26" fill="none" stroke={INK} strokeWidth="12" />
        <circle cx="119" cy="95" r="26" fill="none" stroke={CORAL} strokeWidth="5" />
        <path d="M102 86A19 19 0 0 1 113 77" stroke="#fff" strokeWidth="4" {...LINE} />
        <Hand x={162} y={135} />
      </g>
    </g>
    <g className={s.twinkle}>
      <Spark x={168} y={52} r={12} />
      <Spark x={186} y={80} r={6.5} />
    </g>
  </svg>
)

// Human Needs: keeping all four in the air at once.
const ORBS = [
  [30, 26, 13, '#ffd23f'],
  [76, -8, 11, '#ff7a90'],
  [124, -10, 12, '#5eead4'],
  [170, 24, 13, '#ffffff'],
] as const
const Juggling = () => (
  <svg viewBox="0 -30 200 220" className={s.buddy} aria-hidden="true">
    <Shadow />
    <g transform="rotate(6 100 176)">
      <Limb d="M84 150V172" />
      <Boot x={79} y={177} />
      <Limb d="M116 148Q130 160 144 160" />
      <Boot x={152} y={158} turn={-28} />
      <Limb d="M58 84Q36 76 38 54" />
      <Limb d="M142 84Q164 76 162 54" />
      <Coin />
      <Hand x={38} y={50} />
      <Hand x={162} y={50} />
      <Eye x={86} y={97} up={1.5} />
      <Eye x={114} y={97} up={1.5} />
      <path d="M85 115Q100 140 115 115z" fill={INK} stroke={INK} strokeWidth="4" strokeLinejoin="round" />
      <path d="M93 127Q100 121 107 127Q100 134 93 127z" fill={CORAL} />
      <Blush x={71} y={112} />
      <Blush x={129} y={112} />
    </g>
    {ORBS.map(([x, y, r, fill], i) => (
      <g key={fill} className={s.orb} style={{ animationDelay: `${i * -0.45}s` }}>
        <circle cx={x} cy={y} r={r} fill={fill} stroke={INK} strokeWidth="4" />
        <path d={`M${x - r * 0.5} ${y - r * 0.1}A${r * 0.55} ${r * 0.55} 0 0 1 ${x - r * 0.05} ${y - r * 0.55}`} stroke="#fff" strokeOpacity={i === 3 ? 0 : 0.85} strokeWidth="3" {...LINE} />
      </g>
    ))}
  </svg>
)

// Scenery. Light shapes without outlines, so they sit back on the dark ground.
const Scene = ({ px, children }: { px: number; children: ReactNode }) => (
  <svg viewBox="0 0 96 96" className={s.prop} style={{ '--px': px } as CSSProperties} aria-hidden="true">
    {children}
  </svg>
)
const Firefly = ({ x, y, delay = 0 }: { x: number; y: number; delay?: number }) => (
  <g className={s.twinkle} style={{ animationDelay: `${-delay}s` }} fill="#ffe27a">
    <circle cx={x} cy={y} r="13" opacity="0.16" />
    <circle cx={x} cy={y} r="4.2" />
    <circle cx={x} cy={y} r="2" fill="#fffbe6" />
  </g>
)
const flies = (
  <>
    <Firefly x={26} y={30} />
    <Firefly x={68} y={50} delay={1.1} />
    <Firefly x={34} y={76} delay={1.9} />
  </>
)
const SCENERY: ReactNode[][] = [
  [
    flies,
    // A specimen jar with one firefly in it.
    <>
      <ellipse cx="48" cy="88" rx="30" ry="5" fill="#050a1c" opacity="0.5" />
      <rect x="24" y="24" width="48" height="62" rx="14" fill="#a3ceff" fillOpacity="0.16" stroke="#a3ceff" strokeWidth="4" />
      <rect x="28" y="11" width="40" height="15" rx="5" fill="#ffb81f" />
      <rect x="28" y="20" width="40" height="6" rx="3" fill="#c27a00" />
      <path d="M33 38v26" stroke="#eef5ff" strokeOpacity="0.7" strokeWidth="4" {...LINE} />
      <Firefly x={50} y={58} />
    </>,
    // A marker flag planted at the dig.
    <>
      <ellipse cx="44" cy="86" rx="30" ry="7" fill="#213b80" />
      <path d="M40 84V12" stroke="#eef5ff" strokeWidth="5" {...LINE} />
      <path d="M43 14l40 13-40 15z" fill="#ffb81f" stroke="#ffb81f" strokeWidth="4" strokeLinejoin="round" />
      <path d="M43 30l40-3-40 15z" fill="#c27a00" />
      <circle cx="40" cy="11" r="5" fill="#ffd965" />
    </>,
    flies,
  ],
  [
    flies,
    // A tent with the light on.
    <>
      <ellipse cx="48" cy="85" rx="44" ry="7" fill="#213b80" />
      <path d="M48 14l40 70H8z" fill="#a77bff" stroke="#a77bff" strokeWidth="4" strokeLinejoin="round" />
      <path d="M48 14L8 84h22z" fill="#6b3fd1" />
      <path d="M48 40l15 44H33z" fill="#ffe27a" />
      <path d="M48 40v44" stroke="#c27a00" strokeWidth="3" {...LINE} />
      <path d="M48 14V5" stroke="#eef5ff" strokeWidth="4" {...LINE} />
    </>,
    // A campfire.
    <>
      <radialGradient id="fieldwork-fire">
        <stop stopColor="#ffb347" stopOpacity="0.4" />
        <stop offset="1" stopColor="#ff8a3d" stopOpacity="0" />
      </radialGradient>
      <circle cx="48" cy="54" r="58" fill="url(#fieldwork-fire)" />
      <g className={s.flicker}>
        <path d="M48 14c12 16 22 27 16 44-5 13-27 13-32 0-4-12 6-18 8-28 4 4 8-4 8-16z" fill="#ff8a3d" />
        <path d="M48 42c6 8 9 14 5 21-3 5-10 4-10-3 0-6 4-10 5-18z" fill="#ffe27a" />
      </g>
      <g stroke="#b5653a" strokeWidth="10" {...LINE}>
        <path d="M24 84l48-12" />
        <path d="M24 72l48 12" stroke="#d98250" />
      </g>
    </>,
    flies,
  ],
]

const Glyph = ({ state, n }: { state: State; n: number }) =>
  state === 'done' ? (
    <svg viewBox="0 0 46 46" aria-hidden="true" {...LINE} strokeWidth="7.5">
      <path d="M10 26.5l9.5 9.5L36 16" stroke="var(--edge)" />
      <path d="M10 23l9.5 9.5L36 12.5" stroke="#fff" />
    </svg>
  ) : state === 'current' ? (
    <svg viewBox="0 0 46 46" aria-hidden="true" strokeLinejoin="round" strokeWidth="6">
      <path d="M17 14.5v20L34 24.5z" fill="var(--edge)" stroke="var(--edge)" transform="translate(0 2.5)" />
      <path d="M17 14.5v20L34 24.5z" fill="var(--c)" stroke="var(--c)" />
    </svg>
  ) : (
    <span className={s.number} aria-hidden="true">{n}</span>
  )

const TONES = ['amber', 'violet']
const POSES = [<Inspecting key="inspect" />, <Juggling key="juggle" />]
const STATUS: Record<State, string> = { done: ', completed', current: ', in progress', todo: '' }

export function Fieldwork({ onLesson }: { onLesson: (id: string) => void }) {
  return (
    <div className={s.root}>
      {chapters.slice(0, 2).map((chapter, c) => {
        const flip = c % 2 === 1
        const done = chapter.lessons.filter((_, i) => stateOf(c, i) === 'done').length
        return (
          <section key={chapter.id} className={s.chapter} data-tone={TONES[c]} data-flip={flip || undefined} aria-labelledby={`fieldwork-${chapter.id}`}>
            <header className={s.banner} data-flip={flip || undefined}>
              <div className={s.words}>
                <h2 id={`fieldwork-${chapter.id}`} className={s.title}>{chapter.title}</h2>
                <p className={s.pips}>
                  {chapter.lessons.map((lesson, i) => (
                    <span key={lesson.id} className={s.pip} data-on={i < done || undefined} aria-hidden="true" />
                  ))}
                  <b>{done}/{chapter.lessons.length}</b>
                  <span className="sr-only"> lessons completed</span>
                </p>
              </div>
              {POSES[c]}
            </header>
            <ol className={s.track}>
              {chapter.lessons.map((lesson, i) => {
                const state = stateOf(c, i)
                const x = SWING[i % SWING.length] * (flip ? -1 : 1)
                return (
                  <li key={lesson.id} className={s.row} data-state={state}>
                    <Scene px={-Math.sign(x) * 0.78}>{SCENERY[c][i % 4]}</Scene>
                    <button
                      type="button"
                      className={s.stop}
                      data-state={state}
                      style={{ '--x': x } as CSSProperties}
                      aria-current={state === 'current' ? 'step' : undefined}
                      onClick={() => onLesson(lesson.id)}
                    >
                      <span className={s.seat}>
                        {state === 'current' && (
                          <>
                            <span className={s.halo} />
                            <svg viewBox="0 0 142 142" className={s.ring} aria-hidden="true" fill="none" strokeWidth="8">
                              <circle cx="71" cy="71" r="65" stroke="#a3ceff" strokeOpacity="0.18" />
                              <circle cx="71" cy="71" r="65" pathLength="100" strokeDasharray="40 100" strokeLinecap="round" stroke="var(--hi)" transform="rotate(-90 71 71)" />
                            </svg>
                            <span className={s.tag} aria-hidden="true">Continue</span>
                          </>
                        )}
                        <span className={s.disc}>
                          <Glyph state={state} n={i + 1} />
                        </span>
                      </span>
                      <span className={s.name}>
                        {lesson.title}
                        <span className="sr-only">{STATUS[state]}</span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ol>
          </section>
        )
      })}
    </div>
  )
}
