import { DISCORD } from './community'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { Button } from '@ui-sdk/react/button'

import { Composer } from './composer'
import type { SpectrumRow } from './contracts'
import { Spectra, TypeCard, TypingExercise } from './diagrams'
import { EXAMPLE } from './ops'
import { PeopleGallery } from './people'
import { StarterPills } from './starters'
import { chat } from './threads'
import { Brand, Icon, button } from './ui'

const FOOT_LINK = 'inline-flex min-h-11 items-center gap-1.5 text-[15px]/5 font-semibold text-mist transition-colors duration-150 hover:text-ice'

function useLandingNav() {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const bar = ref.current!
    const update = () => bar.toggleAttribute('data-scrolled', window.scrollY > 8)
    update()
    window.addEventListener('scroll', update, { passive: true })
    // Settle the restored position before enabling transitions for subsequent scrolls.
    const frame = requestAnimationFrame(() => bar.setAttribute('data-ready', ''))
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', update)
    }
  }, [])
  return ref
}

// Hides a section that starts below the fold, then shows it the first time it scrolls into view.
// The server renders it visible, so the page reads the same without scripts.
function useReveal() {
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !('IntersectionObserver' in window) || el.getBoundingClientRect().top < window.innerHeight) return
    el.dataset.reveal = 'pending'
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        el.dataset.reveal = ''
        observer.disconnect()
      },
      { rootMargin: '0px 0px -8% 0px' },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])
  return ref
}

// Soft lights circling behind the headline. Each is a radial gradient moved only by transform, so the
// browser composites them without repainting. Sizes are in px, the orbit is flattened into an ellipse.
const LIGHTS = [
  { size: 760, orbit: 300, seconds: 46, start: 0, tone: 'bg-[radial-gradient(closest-side,rgb(91_155_255/0.34),transparent)]' },
  { size: 680, orbit: 400, seconds: 61, start: -24, tone: 'bg-[radial-gradient(closest-side,rgb(43_85_200/0.5),transparent)]' },
  { size: 560, orbit: 230, seconds: 37, start: -11, tone: 'bg-[radial-gradient(closest-side,rgb(163_206_255/0.2),transparent)]', reverse: true },
  { size: 420, orbit: 440, seconds: 83, start: -52, tone: 'bg-[radial-gradient(closest-side,rgb(238_245_255/0.12),transparent)]', reverse: true },
] as const

function Aurora() {
  const lights = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const node = lights.current
    if (!node || !('IntersectionObserver' in window)) return
    // Stop painting the glint and moving the four lights below the fold.
    const observer = new IntersectionObserver(([entry]) => {
      node.toggleAttribute('data-paused', !entry.isIntersecting)
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return (
    <div ref={lights} aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 h-[660px] overflow-hidden data-paused:**:[animation-play-state:paused] [mask-image:linear-gradient(#000_62%,transparent)]">
      <div className="absolute top-[250px] left-1/2 scale-y-[0.42]">
        {LIGHTS.map((light) => (
          <i
            key={light.size}
            style={{ '--orbit': `${light.orbit}px`, width: light.size, height: light.size, margin: -light.size / 2, animationDuration: `${light.seconds}s`, animationDelay: `${light.start}s`, animationDirection: 'reverse' in light ? 'reverse' : undefined } as CSSProperties}
            className={`absolute animate-orbit rounded-full ${light.tone} will-change-transform`}
          />
        ))}
      </div>
      <svg viewBox="0 0 1200 560" preserveAspectRatio="xMidYMin slice" className="absolute top-0 left-0 h-[560px] w-full">
        <defs>
          <filter id="aurora-blur" x="-10%" y="-40%" width="120%" height="220%">
            <feGaussianBlur stdDeviation="16" />
          </filter>
          <radialGradient id="aurora-fade" cx="50%" cy="0%" r="75%">
            <stop offset="0" stopColor="#fff" />
            <stop offset="0.55" stopColor="#fff" stopOpacity="0.75" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </radialGradient>
          <mask id="aurora-mask">
            <rect width="1200" height="560" fill="url(#aurora-fade)" />
          </mask>
        </defs>
        <g mask="url(#aurora-mask)" fill="none">
          <g filter="url(#aurora-blur)" strokeWidth="30">
            <circle cx="600" cy="1560" r="1500" className="stroke-ice/45" strokeWidth="10" />
            <circle cx="600" cy="1560" r="1472" className="stroke-sky/60" />
            <circle cx="600" cy="1560" r="1438" className="stroke-azure/60" />
            <circle cx="600" cy="1560" r="1402" className="stroke-royal/70" />
            <circle cx="600" cy="1560" r="1362" className="stroke-navy/90" strokeWidth="44" />
          </g>
          <circle cx="600" cy="1560" r="1502" className="stroke-ice/45" strokeWidth="1.2" />
          <circle cx="600" cy="1560" r="1456" className="stroke-sky/30" strokeWidth="1" />
        </g>
      </svg>
      {/* Glints travelling along the arch. Its own layer, so only this thin stroke repaints. */}
      <svg viewBox="0 0 1200 560" preserveAspectRatio="xMidYMin slice" className="absolute top-0 left-0 h-[560px] w-full [mask-image:radial-gradient(60%_100%_at_50%_0,#000_45%,transparent)]">
        <circle cx="600" cy="1560" r="1502" fill="none" strokeWidth="1.8" strokeLinecap="round" strokeDasharray="150 1423" className="animate-glint stroke-white drop-shadow-[0_0_6px_rgb(163_206_255/0.9)]" />
      </svg>
    </div>
  )
}

type FeatureProps = { title: string; lead: string; ask: string; action: string; send?: string; flip?: boolean; onAsk: (text: string) => void; children: ReactNode }

// One idea per section: the question someone would ask, the answer as something to look at or operate,
// and a way to carry on with it in the chat.
function Feature({ title, lead, ask, action, send = ask, flip = false, onAsk, children }: FeatureProps) {
  const ref = useReveal()
  return (
    <section ref={ref} data-reveal="" className={`grid items-center gap-7 py-11 lg:gap-16 lg:py-[68px] ${flip ? 'lg:grid-cols-[minmax(0,8fr)_minmax(0,4fr)]' : 'lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]'}`}>
      <div className={`grid max-w-[460px] justify-items-start gap-3.5 ${flip ? 'lg:order-2' : ''}`}>
        <h2 className="type-h2">{title}</h2>
        <p className="type-lead">{lead}</p>
        <Button onClick={() => onAsk(send)} className={button.link}>
          {action}
          <Icon name="arrow" />
        </Button>
      </div>
      <div className="relative grid min-w-0 gap-[18px] *:relative before:pointer-events-none before:absolute before:-inset-x-[16%] before:-inset-y-[14%] before:glow-pool">
        <p className="surface-bubble max-w-[86%] justify-self-end rounded-[24px] px-[18px] py-2.5 [overflow-wrap:anywhere]">{ask}</p>
        {children}
      </div>
    </section>
  )
}

// `spectrumRows` are the trait spectrums of the example type, read from the same data the chat uses.
export function Landing({ spectrumRows }: { spectrumRows: readonly SpectrumRow[] }) {
  const navigate = useNavigate()
  const nav = useLandingNav()
  const closing = useReveal()
  // The question goes to the chat store in memory. It never touches the URL, history or storage.
  const ask = (text: string) => {
    if (!chat.ask(text)) return false
    void navigate({ to: '/chat/$threadId', params: { threadId: chat.getState().activeId! } })
    return true
  }

  return (
    <div className="relative overflow-clip bg-linear-[180deg,var(--color-night)_0,var(--color-abyss)_900px] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]">
      <Aurora />
      {/* The header keeps one height, so the page never moves. Only the bar inside it changes: full width
          and clear at the top of the page, a narrower floating glass capsule once the page scrolls. */}
      <header className="pointer-events-none sticky top-[env(safe-area-inset-top)] z-40 h-[68px] px-3 md:px-5">
        <div
          ref={nav}
          data-landing-nav=""
          suppressHydrationWarning
          className="pointer-events-auto mx-auto flex h-14 max-w-full translate-y-1.5 items-center justify-between gap-3 rounded-full px-2 md:px-5 data-scrolled:surface-glass data-scrolled:max-w-[760px] data-scrolled:translate-y-2.5 data-scrolled:pr-1.5 data-scrolled:pl-5 data-ready:transition-[max-width,translate,padding,background-color,box-shadow,backdrop-filter] data-ready:duration-500 data-ready:ease-strong"
        >
          <Link to="/" aria-label="Personality Academy, home" className="flex min-h-11 min-w-11 items-center">
            <Brand compact className="text-lg/6" />
          </Link>
          <nav aria-label="Main" className="flex shrink-0 items-center gap-0.5 md:gap-4">
            <a href={DISCORD} target="_blank" rel="noopener noreferrer" className={`${FOOT_LINK} px-1.5 whitespace-nowrap max-md:gap-1 max-md:text-sm max-[359px]:px-0.5 max-[359px]:text-[13px]`}>
              Join the Discord
              <Icon name="external" className="size-4 max-md:size-3.5" />
            </a>
            <Link to="/chat" className={`${button.ghost} max-md:!px-3.5 max-[359px]:!px-3`}>
              Open app
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative mx-auto max-w-[1200px] px-5 md:px-10">
        {/* The hero fills the first screen under the header, however tall the screen, so the first
            feature begins below it and never peeks in. Its content stays at the top, where it was: the
            extra room goes underneath. The tallest the screen can be is used, so a phone's toolbar
            sliding away reveals nothing. */}
        <section className="min-h-[calc(100vh-68px)] pt-14 pb-[72px] max-[375px]:pt-8 text-center md:pt-[88px] supports-[min-height:100lvh]:min-h-[calc(100lvh-68px)]">
          <div className="mx-auto grid max-w-[820px] justify-items-center gap-[18px]">
            <h1 className="type-display max-[375px]:text-[9.8vw]">Personality Theory Made Simple</h1>
            <p className="type-lead max-w-[640px]">Unfold the Spectrum of Personality Through a Scientific Perspective</p>
            <div className="mt-[18px] grid w-full justify-items-center">
              <Composer variant="hero" label="Your question" placeholder="Ask anything about personality" onSend={ask} />
            </div>
            <StarterPills onPick={ask} />
          </div>
        </section>

        <Feature
          title="Dive Deep into Personality Theory"
          lead="A whole type in one diagram. Four functions, the Animals that join them, and the order they come in."
          ask="Show me MF Ti/Ne CP/S(B) #3."
          action="Take this type apart in chat"
          onAsk={ask}
        >
          <TypeCard type={EXAMPLE} />
        </Feature>
        <Feature
          flip
          title="Analyze Personality Patterns"
          lead="Compare people on each trait. Select a trait to see its opposite."
          ask="How do Will Smith and Keanu Reeves compare on traits?"
          send="Compare Will Smith and Keanu Reeves on Extroversion, Thinking, Gather and Intuition using spectrum cards."
          action="Explore these traits in chat"
          onAsk={ask}
        >
          {/* On a wide screen the names and cards sit a little left of centre, 56 over, so they do not
              crowd the right edge under the question. The question itself stays where it is. */}
          <div className="lg:pr-28">
            <Spectra rows={spectrumRows} center />
          </div>
        </Feature>
        <Feature
          title="Understand Personality Through Real People"
          lead="The same diagram, for people you already know from the screen."
          ask="Who has been typed?"
          action="Compare Kristen Stewart and Will Smith"
          send="Compare Kristen Stewart and Will Smith."
          onAsk={ask}
        >
          <PeopleGallery />
        </Feature>
        <Feature
          flip
          title="Learn to Type"
          lead="Work a real call. Weigh three things someone did, and see which read they support."
          ask="Walk me through typing someone."
          action="Work this case in chat"
          onAsk={ask}
        >
          <TypingExercise />
        </Feature>

        <section
          ref={closing}
          data-reveal=""
          className="relative pb-36 text-center before:pointer-events-none before:absolute before:top-0 before:left-1/2 before:h-[360px] before:w-[min(900px,100%)] before:-translate-x-1/2 before:bg-[radial-gradient(closest-side,rgb(43_85_200/0.42),transparent)] md:pb-44"
        >
          <div className="relative mx-auto grid max-w-[680px] gap-[26px]">
            <h2 className="type-display">What do you want to understand?</h2>
            <Composer variant="inline" label="Your question" placeholder="Ask anything about personality" onSend={ask} />
          </div>
        </section>
      </main>

      <footer className="mx-auto max-w-[1200px] px-5 md:px-10">
        <div className="grid gap-7 border-t border-sky/14 pt-12 pb-16 md:flex md:items-center md:justify-between md:pt-14 md:pb-24">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <Brand className="text-lg/6" />
            <span className="type-small text-haze">© 2026</span>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-x-7">
            <Link to="/chat" className={FOOT_LINK}>
              Open app
            </Link>
            <a href={DISCORD} target="_blank" rel="noopener noreferrer" className={FOOT_LINK}>
              Join the Discord
              <Icon name="external" className="size-4" />
            </a>
          </nav>
        </div>
      </footer>
    </div>
  )
}
