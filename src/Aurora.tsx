import { useEffect, useRef, type CSSProperties } from 'react'

// Soft lights circling behind the headline. Each is a radial gradient moved only by transform, so the
// browser composites them without repainting. Sizes are in px, the orbit is flattened into an ellipse.
const LIGHTS = [
  { size: 760, orbit: 300, seconds: 46, start: 0, tone: 'bg-[radial-gradient(closest-side,rgb(91_155_255/0.34),transparent)]' },
  { size: 680, orbit: 400, seconds: 61, start: -24, tone: 'bg-[radial-gradient(closest-side,rgb(43_85_200/0.5),transparent)]' },
  { size: 560, orbit: 230, seconds: 37, start: -11, tone: 'bg-[radial-gradient(closest-side,rgb(163_206_255/0.2),transparent)]', reverse: true },
  { size: 420, orbit: 440, seconds: 83, start: -52, tone: 'bg-[radial-gradient(closest-side,rgb(238_245_255/0.12),transparent)]', reverse: true },
] as const

export function Aurora() {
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
