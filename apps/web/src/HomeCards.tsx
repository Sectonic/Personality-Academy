import { Link } from '@tanstack/react-router'
import type { CSSProperties, ReactNode } from 'react'

import s from './HomeCards.module.css'

type Place = 'learn' | 'search' | 'chart' | 'analytics'

// Shared paint, in the Observatory's manner: light from the upper left, fine edges of light, no outlines.
const globe = (id: string, light: string, base: string, dark: string) => (
  <radialGradient id={id} cx="0.34" cy="0.3" r="0.9">
    <stop offset="0" stopColor={light} />
    <stop offset="0.45" stopColor={base} />
    <stop offset="1" stopColor={dark} />
  </radialGradient>
)
const PAINT = (
  <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
    <defs>
      {globe('hc-world', '#a9ccff', '#5b9bff', '#1a3072')}
      {globe('hc-moon', '#ffffff', '#cfdcf5', '#6f84b8')}
      {globe('hc-disc', '#4a6bc4', '#2a4494', '#14235e')}
      {globe('hc-t', '#b5d0ff', '#4f8fff', '#1f3f9c')}
      {globe('hc-n', '#fff0b0', '#f2cf47', '#96691a')}
      <linearGradient id="hc-edge" x1="0.15" y1="0.1" x2="0.8" y2="0.9">
        <stop offset="0" stopColor="#fff" stopOpacity="0.7" />
        <stop offset="0.6" stopColor="#fff" stopOpacity="0" />
      </linearGradient>
      <linearGradient id="hc-ring" gradientUnits="userSpaceOnUse" x1="58" y1="0" x2="142" y2="0">
        <stop offset="0" stopColor="#a3ceff" stopOpacity="0.2" />
        <stop offset="0.35" stopColor="#eef5ff" stopOpacity="0.95" />
        <stop offset="0.7" stopColor="#a3ceff" stopOpacity="0.6" />
        <stop offset="1" stopColor="#5b9bff" stopOpacity="0.2" />
      </linearGradient>
      <linearGradient id="hc-lens" x1="0.1" y1="0" x2="0.9" y2="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#5b9bff" />
      </linearGradient>
      <linearGradient id="hc-face" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#eef5ff" />
        <stop offset="1" stopColor="#a3ceff" />
      </linearGradient>
      <linearGradient id="hc-bar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#a3ceff" />
        <stop offset="0.45" stopColor="#5b9bff" />
        <stop offset="1" stopColor="#2247b0" />
      </linearGradient>
      <linearGradient id="hc-bar-lit" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stopColor="#fff" />
        <stop offset="1" stopColor="#8fbcff" />
      </linearGradient>
      <clipPath id="hc-world-clip"><circle cx="100" cy="60" r="26" /></clipPath>
      <clipPath id="hc-face-clip"><circle r="19" /></clipPath>
      <clipPath id="hc-floor"><rect x="40" y="0" width="120" height="96" /></clipPath>
    </defs>
  </svg>
)

const ring = (half: 0 | 1) => (
  <path transform="rotate(-16 100 60)" fill="none" stroke="url(#hc-ring)" strokeWidth="3" strokeLinecap="round" opacity={half ? 0.45 : 1} d={`M58 60A42 10.5 0 0 ${half} 142 60`} />
)
const person = (x: number) => (
  <g transform={`translate(${x} 60)`}>
    <circle r="19" fill="url(#hc-disc)" />
    <g clipPath="url(#hc-face-clip)" fill="url(#hc-face)">
      <circle cy="-4" r="6.5" />
      <ellipse cy="17" rx="13" ry="9.5" />
    </g>
    <circle r="18.5" fill="none" stroke="url(#hc-edge)" />
  </g>
)
// Each bar is taller than it shows: it rests sunk below the floor by `sunk` and rises to its full height.
const bar = (x: number, height: number, sunk: number, lit?: boolean) => (
  <rect className={s.bar} style={{ '--sunk': `${sunk}px`, '--i': (x - 49) / 22 } as CSSProperties} x={x} y={96 - height} width="14" height={height + 12} rx="7" fill={`url(#hc-bar${lit ? '-lit' : ''})`} />
)

const ART: Record<Place, ReactNode> = {
  // The Observatory's ringed world. Its moon circles while the card is pointed at.
  learn: (
    <>
      <circle className={s.star} cx="34" cy="26" r="1.3" />
      <circle className={s.star} cx="170" cy="38" r="1" style={{ animationDelay: '0.9s' }} />
      <circle className={s.star} cx="160" cy="98" r="1.3" style={{ animationDelay: '1.7s' }} />
      <circle className={s.hair} cx="100" cy="60" r="46" />
      <g transform="rotate(48 100 60)">
        <circle className={s.moon} cx="100" cy="14" r="5" fill="url(#hc-moon)" />
      </g>
      {ring(1)}
      <circle cx="100" cy="60" r="26" fill="url(#hc-world)" />
      <g clipPath="url(#hc-world-clip)" fill="none" stroke="#fff" strokeOpacity="0.13">
        <path strokeWidth="4" d="M72 50q28 7 56-2" />
        <path strokeWidth="2.5" d="M72 68q28 8 56-1" />
      </g>
      <circle cx="100" cy="60" r="25.5" fill="none" stroke="url(#hc-edge)" />
      {ring(0)}
    </>
  ),
  // Three people, and a lens that moves to the one in the middle.
  search: (
    <>
      {person(52)}
      {person(100)}
      {person(148)}
      <g className={s.lens}>
        <path d="M71 79l12 12" fill="none" stroke="#a3ceff" strokeWidth="5" strokeLinecap="round" />
        <circle cx="52" cy="60" r="26" fill="#a3ceff" fillOpacity="0.14" stroke="url(#hc-lens)" strokeWidth="2.5" />
      </g>
    </>
  ),
  // The type diagram in small: lit Saviors, dark Demons, and the axes that join each function to its opposite.
  chart: (
    <>
      <circle className={s.hair} cx="100" cy="60" r="34" />
      <path className={s.hair} d="M76 36l48 48M124 36l-48 48" />
      <path className={s.axis} pathLength="1" d="M76 36l48 48" />
      <path className={s.axis} pathLength="1" d="M124 36l-48 48" style={{ transitionDelay: '120ms' }} />
      <circle className={s.coin} cx="76" cy="36" r="15" fill="url(#hc-t)" stroke="#fff" strokeOpacity="0.75" />
      <circle className={s.coin} cx="124" cy="36" r="10" fill="url(#hc-n)" stroke="#fff" strokeOpacity="0.75" style={{ transitionDelay: '60ms' }} />
      <circle className={s.coin} cx="76" cy="84" r="8" fill="#0d1a42" stroke="#38c98b" strokeWidth="1.3" style={{ transitionDelay: '120ms' }} />
      <circle className={s.coin} cx="124" cy="84" r="6" fill="#0d1a42" stroke="#ee5a5e" strokeWidth="1.3" style={{ transitionDelay: '180ms' }} />
    </>
  ),
  // Columns that rise to their full count.
  analytics: (
    <>
      <g clipPath="url(#hc-floor)">
        {bar(49, 36, 14)}
        {bar(71, 58, 26)}
        {bar(93, 78, 18, true)}
        {bar(115, 48, 8)}
        {bar(137, 64, 30)}
      </g>
      <path className={s.hair} d="M44 96.5h112" />
    </>
  ),
}

const CARDS = [
  { view: 'learn', to: '/app/learn', title: 'Learn', text: 'Go from the basics to typing people.' },
  { view: 'search', to: '/app/search', title: 'Type Search', text: 'Find people and the types they share.' },
  { view: 'chart', to: '/app/chart', title: 'Type Chart', text: 'Build a type from what you observe.' },
  { view: 'analytics', to: '/app/analytics', title: 'Analytics', text: 'See how common each trait is.' },
] as const

export function HomeCards({ onGo }: { onGo: (view: Place) => void }) {
  return (
    <div className={s.grid}>
      {PAINT}
      {CARDS.map(card => (
        <Link key={card.view} to={card.to} resetScroll={false} onClick={() => onGo(card.view)} className={s.card}>
          <svg className={s.art} viewBox="0 0 200 120" aria-hidden="true">{ART[card.view]}</svg>
          <span className={s.title}>{card.title}</span>
          <span className={s.text}>{card.text}</span>
        </Link>
      ))}
    </div>
  )
}
