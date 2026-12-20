import { Button } from '@ui-sdk/react/button'

import { Portrait } from './diagrams'
import { PERSON_IDS } from './ops'
import { STARTERS } from './script'
import type { StarterId } from './script'
import { button } from './ui'

const RING = 'fill-none stroke-sky/45'
const DEMON = 'fill-night'

const SIZE = { sm: ['h-5', 'size-5', '-ml-2'], lg: ['h-14', 'size-14', '-ml-5'] } as const

// A small picture for each way in, drawn from the site's own notation, at pill size or card size.
export function StarterArt({ id, size = 'lg' }: { id: StarterId; size?: keyof typeof SIZE }) {
  const [height, face, overlap] = SIZE[size]
  if (id === 'people') {
    return (
      <span aria-hidden="true" className="inline-flex shrink-0 items-center">
        {PERSON_IDS.map((person, i) => (
          <Portrait key={person} id={person} thumbnail={size === 'sm'} className={`${face} rounded-full ring-2 ring-night ${i ? overlap : ''}`} />
        ))}
      </span>
    )
  }
  return (
    <svg viewBox="0 0 72 48" aria-hidden="true" className={`block w-auto shrink-0 overflow-visible ${height}`}>
      {id === 'learn' && (
        <>
          <circle cx="38" cy="26" r="17" strokeWidth="2" className={RING} />
          <path d="M26 16L47 36M47 19L31 36" strokeWidth="1.5" className="stroke-sky/40" />
          <circle cx="26" cy="16" r="11.5" strokeWidth="1.5" className="fill-fn-t stroke-white" />
          <circle cx="47" cy="19" r="7.5" strokeWidth="1.5" className="fill-fn-n stroke-white" />
          <circle cx="47" cy="36" r="4.5" strokeWidth="1.5" className={`${DEMON} stroke-fn-f`} />
          <circle cx="31" cy="36" r="6" strokeWidth="1.5" className={`${DEMON} stroke-fn-s`} />
        </>
      )}
      {id === 'me' && (
        <>
          <circle cx="38" cy="26" r="17" strokeWidth="2" strokeDasharray="0.1 5" strokeLinecap="round" className="fill-none stroke-sky/60" />
          <circle cx="26" cy="16" r="11.5" strokeWidth="1.5" className="fill-ice stroke-white" />
          <path d="M22.4 13.4a3.7 3.7 0 1 1 5.4 3.3c-1.1.6-1.8 1.3-1.8 2.5M26 22.6v.3" strokeWidth="2.4" strokeLinecap="round" className="fill-none stroke-abyss" />
          {[[47, 19, 7.5], [47, 36, 4.5], [31, 36, 6]].map(([x, y, r]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r={r} strokeWidth="1.5" strokeDasharray="2.5 2.5" className={`${DEMON} stroke-ice/55`} />
          ))}
        </>
      )}
      {id === 'compare' && (
        <>
          <circle cx="20" cy="26" r="14" strokeWidth="2" className={RING} />
          <circle cx="52" cy="26" r="14" strokeWidth="2" className={RING} />
          <circle cx="12" cy="18" r="8.5" strokeWidth="1.5" className="fill-fn-t stroke-white" />
          <circle cx="28" cy="20" r="5.5" strokeWidth="1.5" className="fill-fn-s stroke-white" />
          <circle cx="44" cy="18" r="8.5" strokeWidth="1.5" className="fill-fn-f stroke-white" />
          <circle cx="60" cy="20" r="5.5" strokeWidth="1.5" className="fill-fn-s stroke-white" />
          <path d="M32 40h8M37 37l3 3-3 3M35 37l-3 3 3 3" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className="fill-none stroke-ice/70" />
        </>
      )}
    </svg>
  )
}

// The four ways in, as small illustrated pills in a centred two by two grid of equal widths. They sit
// under the big composer, on the landing page and on a blank chat alike. Picking one sends its prompt.
// On a narrow screen a label may run to a second line rather than shrink.
export function StarterPills({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="grid w-full max-w-[460px] grid-cols-2 gap-1.5">
      {STARTERS.map((starter) => (
        <Button key={starter.id} onClick={() => onPick(starter.prompt)} className={`${button.pill} inline-flex !min-h-11 w-full items-center justify-start gap-2 !py-1.5 !pr-3 !pl-2.5 text-left !leading-[1.2] !whitespace-normal max-[375px]:gap-1.5 max-[375px]:!px-2 max-[375px]:!text-[13px] max-[375px]:[&_img:nth-child(n+3)]:hidden`}>
          <StarterArt id={starter.id} size="sm" />
          {starter.label}
        </Button>
      ))}
    </div>
  )
}
