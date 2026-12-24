import { Link } from '@tanstack/react-router'

// Two trial layouts for Type Search, chosen in the address: `/app/search?layout=a`.
// `a` puts search at the top and the chat composer at the foot. `b` folds the name into Filters.
// With neither, Type Search is as it was.
export type Layout = 'a' | 'b'
export const readLayout = (value: unknown): Layout | undefined => (value === 'a' || value === 'b' ? value : undefined)

const CHOICES = [
  { layout: undefined, label: 'Now', name: 'Current layout' },
  { layout: 'a', label: 'A', name: 'Search on top, chat at the foot' },
  { layout: 'b', label: 'B', name: 'Name inside Filters' },
] as const

// Moves between the three, keeping the filters. It stands in the empty margin beside the results, so it
// only shows where there is one.
export function LayoutSwitch({ layout }: { layout?: Layout }) {
  return (
    <nav aria-label="Layout preview" className="absolute top-1/2 right-5 z-20 hidden -translate-y-1/2 flex-col rounded-full bg-abyss/40 p-0.5 opacity-80 transition-opacity duration-150 focus-within:opacity-100 hover:opacity-100 min-[1180px]:flex">
      {CHOICES.map((choice) => (
        <Link
          key={choice.label}
          to="/app/search"
          search={(latest) => ({ ...latest, layout: choice.layout })}
          replace
          resetScroll={false}
          title={choice.name}
          aria-label={choice.name}
          aria-current={layout === choice.layout ? 'true' : undefined}
          className={`grid size-11 place-items-center rounded-full text-xs/none font-semibold transition-colors duration-150 ${layout === choice.layout ? 'bg-sky/18 text-ice' : 'text-mist hover:text-ice'}`}
        >
          {choice.label}
        </Link>
      ))}
    </nav>
  )
}
