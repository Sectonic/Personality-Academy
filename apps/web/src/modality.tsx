import { useId } from 'react'

import type { Mod } from './notation'

// What a modality looks like, everywhere one is drawn: Masculine is fine straight lines standing
// upright, Feminine is fine waves running across. It is only the ground inside a coin, so the coin's
// outline still says letter, need or function, and its ring still says Savior or Demon.
const every = (from: number, gap: number, line: (at: number) => string) => Array.from({ length: 8 }, (_, i) => line(from + i * gap)).join('')
const GROUND: Record<Mod, string> = {
  m: every(-6, 14, (x) => `M${x} -5V105`),
  f: every(-7.5, 15, (y) => `M-40 ${y}q10 -9 20 0t20 0t20 0t20 0t20 0t20 0t20 0`),
}
export type AnyMod = Mod | Uppercase<Mod>
const lower = (mod: AnyMod) => mod.toLowerCase() as Mod

// The lines on a box 100 wide, in the tone the coin names as --ground-m or --ground-f. They ease off
// toward the middle, where the label stands.
function Lines({ mod }: { mod: Mod }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const tone = { stopColor: `var(--ground-${mod})` }
  return (
    <>
      <radialGradient id={id} gradientUnits="userSpaceOnUse" cx="50" cy="50" r="50" gradientTransform="translate(0 15) scale(1 0.7)">
        <stop offset="0.3" style={tone} stopOpacity="0.4" />
        <stop offset="1" style={tone} />
      </radialGradient>
      <path d={GROUND[mod]} fill="none" stroke={`url(#${id})`} strokeWidth="4.5" />
    </>
  )
}

// Behind the label of a coin made of HTML.
export const Ground = ({ mod, className = '' }: { mod: AnyMod; className?: string }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true" data-mod={lower(mod)} className={`mod-ground ${className}`}>
    <Lines mod={lower(mod)} />
  </svg>
)

// The same on a coin of a type diagram, held inside the coin's ring. `tone` is the mod-* class that
// colours it.
export function ChartGround({ mod, x, y, r, savior, tone, className = '' }: { mod: AnyMod; x: number; y: number; r: number; savior: boolean; tone: string; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  return (
    <g data-mod={lower(mod)} className={`${tone} ${className}`}>
      <clipPath id={id}>
        <circle cx={x} cy={y} r={savior ? r * 0.968 : r - 1.1} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <g transform={`translate(${x - r} ${y - r}) scale(${r / 50})`}>
          <Lines mod={lower(mod)} />
        </g>
      </g>
    </g>
  )
}
