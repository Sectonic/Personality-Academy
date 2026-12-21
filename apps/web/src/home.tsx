import { Icon } from './ui'

// The places in the app that are not a conversation, each at its own address.
export const PLACES = [
  { view: 'home', to: '/app', label: 'Home' },
  { view: 'learn', to: '/app/learn', label: 'Learn' },
  { view: 'search', to: '/app/search', label: 'Type Search' },
  { view: 'chart', to: '/app/chart', label: 'Type Chart' },
  { view: 'analytics', to: '/app/analytics', label: 'Analytics' },
] as const

export type View = (typeof PLACES)[number]['view']
export const viewOf = (path: string): View => PLACES.find(place => place.to === path.replace(/\/$/, ''))?.view ?? 'home'

// The heading over the big composer in each place, and the examples its empty field shows in turn.
export const HERO: Record<Exclude<View, 'learn'>, { title: string; examples: readonly string[] }> = {
  home: { title: 'What would you like to ask?', examples: ['Ask anything about personality', 'What is a Savior function?', 'Compare Will Smith and Keanu Reeves'] },
  search: { title: 'Discover People and Their Types', examples: ['What personality type is Keanu Reeves?', 'Show me famous people with Ni/Te.', 'Who shares the same type as Will Smith?'] },
  chart: { title: 'Analyze Personality Types', examples: ['What does this chart say about a person?', 'Which famous people share this type?', 'What changes if the last Animal moves up?'] },
  analytics: { title: 'Explore Personality Trends', examples: ['How common is Play among NT types?', 'Which first Animal is the rarest?', 'What do the five most common types share?'] },
}

export function PlaceIcon({ view }: { view: View }) {
  if (view === 'search') return <Icon name="search" />
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className="size-5 shrink-0 fill-none stroke-current" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {view === 'home' ? (
        <path d="M3.5 9.5L10 4l6.5 5.5M5.5 8.5V16h9V8.5" />
      ) : view === 'learn' ? (
        <path d="M2 7 10 3.5 18 7 10 10.5 2 7ZM5 9v4.5q5 4 10 0V9M18 7v5" />
      ) : view === 'analytics' ? (
        <path d="M4.5 16V11M10 16V4.5M15.5 16V8" strokeWidth="2.6" />
      ) : (
        // The type diagram in small: a ring with its two leading coins.
        <>
          <circle cx="10.5" cy="10.5" r="5.5" />
          <circle cx="6.5" cy="6.5" r="2.4" fill="currentColor" />
          <circle cx="14.6" cy="7.4" r="1.4" fill="currentColor" />
        </>
      )}
    </svg>
  )
}
