import { useId } from 'react'

import type { Mod } from './notation'

// What a modality looks like, everywhere one is drawn: Masculine stands on straight upright bars,
// Feminine on waves that run across. It is only the ground inside a coin, so the coin's outline still
// says letter, need or function, and its ring still says Savior or Demon. Three broad bands on a 100
// wide box, so they hold when the coin is 16px.
const BAND = 15
const GROUND: Record<Mod, string> = {
  m: 'M18 -5V105M50 -5V105M82 -5V105',
  f: [18, 51, 84].map((y) => `M-6 ${y}q14 -20 28 0t28 0t28 0t28 0`).join(''),
}
export type AnyMod = Mod | Uppercase<Mod>
const lower = (mod: AnyMod) => mod.toLowerCase() as Mod

// Behind the label of a coin made of HTML. The coin names its tones as --ground-m and --ground-f.
export const Ground = ({ mod, className = '' }: { mod: AnyMod; className?: string }) => (
  <svg viewBox="0 0 100 100" aria-hidden="true" data-mod={lower(mod)} className={`mod-ground ${className}`}>
    <path d={GROUND[lower(mod)]} strokeWidth={BAND} />
  </svg>
)

// The same on a coin of a type diagram, held inside the coin's ring. `tone` is
// the mod-* class that colours it.
export function ChartGround({ mod, x, y, r, savior, tone, className = '' }: { mod: AnyMod; x: number; y: number; r: number; savior: boolean; tone: string; className?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, '')
  const inside = savior ? r * 0.968 : r - 1.1
  return (
    <g data-mod={lower(mod)} className={`${tone} ${className}`}>
      <clipPath id={id}>
        <circle cx={x} cy={y} r={inside} />
      </clipPath>
      <g clipPath={`url(#${id})`}>
        <path d={GROUND[lower(mod)]} transform={`translate(${x - r} ${y - r}) scale(${r / 50})`} strokeWidth={BAND} className={`fill-none ${lower(mod) === 'm' ? 'stroke-(--ground-m)' : 'stroke-(--ground-f)'}`} />
      </g>
    </g>
  )
}
