import { createContext, useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import { matchesSheet } from '@ui-sdk/core'

const btn =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full text-[15px]/5 font-semibold whitespace-nowrap transition-[background-color,box-shadow,scale,color] duration-150 ease-strong active:scale-96'

export const button = {
  primary: `${btn} bg-linear-to-b from-white to-[#cfe3ff] px-5 text-abyss shadow-[0_8px_26px_-8px_rgb(163_206_255/0.75),inset_0_1px_0_#fff] hover:shadow-[0_10px_34px_-6px_rgb(163_206_255/0.95),inset_0_1px_0_#fff]`,
  ghost: `${btn} bg-sky/8 px-5 text-ice inset-ring inset-ring-sky/30 hover:bg-sky/15`,
  danger: `${btn} bg-coral px-5 text-[#2a0600]`,
  bare: `${btn} w-11 text-mist hover:bg-sky/15 hover:text-ice`,
  // The bare icons in the composer: Attach and My type.
  tool: 'grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors duration-150 hover:bg-sky/12 hover:text-ice',
  link: 'inline-flex min-h-11 items-center gap-1.5 text-[15px]/5 font-semibold text-sky transition-colors duration-150 hover:text-ice [&_svg]:transition-transform [&_svg]:duration-240 [&_svg]:ease-strong hover:[&_svg]:translate-x-1',
  pill: 'relative min-h-[38px] rounded-full bg-sky/8 px-4 text-sm/5 font-medium whitespace-nowrap text-mist inset-ring inset-ring-sky/14 transition-[background-color,color,scale,box-shadow] duration-150 ease-strong after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-sky/15 hover:text-ice hover:inset-ring-sky/30 active:scale-96',
} as const

// A text field: a faint well with a thin line, and a soft ring while it has the cursor.
export const field =
  'min-h-12 w-full min-w-0 rounded-2xl border border-sky/20 bg-abyss/40 px-4 text-base text-ice transition-[border-color,box-shadow] duration-150 placeholder:text-haze hover:border-sky/40 focus:border-sky/60 focus:ring-2 focus:ring-sky/20 focus-visible:outline-none aria-invalid:border-coral/70'

export const round = 'w-11 !px-0'

// Whether a dialog opened now should be a bottom sheet: on a phone-width screen, or wherever the
// SDK itself would choose one. Read it at the moment of opening. Always false on the server.
export const sheetNow = () => typeof window !== 'undefined' && (matchesSheet() || window.matchMedia('(max-width: 699.98px)').matches)

// Whether the reader has asked for less motion. Read it at the moment of moving. False on the server.
export const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches

// Only one visual in a thread is open in full at a time. The thread owns which one: a visual claims
// the place when the reader opens it, and gives it up with null. Any other visual that was open sees
// it is no longer the owner and closes itself. Outside a thread there is no owner and nothing to ask.
export type Expansion = { owner: string | null; claim: (id: string | null) => void }
export const Expanded = createContext<Expansion | null>(null)

// Content whose height changes. The change becomes a movement: this box eases to the new height, so
// whatever sits below slides to its place instead of jumping. `height` holds the box at a given
// content height while something inside is on its way out. The 8px bleed keeps focus rings whole.
export function Smooth({ height, children }: { height?: number | null; children: ReactNode }) {
  const outer = useRef<HTMLDivElement>(null)
  const inner = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const box = outer.current!
    const content = inner.current!
    let width = content.offsetWidth
    const fit = () => {
      // A new width means the window changed, not the content. Follow that at once.
      box.style.transitionDuration = content.offsetWidth === width ? '' : '0s'
      width = content.offsetWidth
      box.style.height = `${height == null ? content.offsetHeight : height + 16}px`
    }
    fit()
    const observer = new ResizeObserver(fit)
    observer.observe(content)
    return () => observer.disconnect()
  }, [height])
  return (
    <div ref={outer} className="-m-2 overflow-clip transition-[height] duration-420 ease-strong">
      <div ref={inner} className="p-2">
        {children}
      </div>
    </div>
  )
}

// What a dialog adds when it presents as a sheet: full width, rounded at the top only, as tall as
// it needs up to 12 below the top of the screen or its notch, the page dimmed behind it, and room for
// the home indicator.
// The dialog itself places and moves the sheet, so none of the centred-card positioning may apply.
export const sheet = 'group/dialog sheet:w-full sheet:max-h-[calc(100dvh-12px-env(safe-area-inset-top))] sheet:rounded-t-[28px] sheet:pb-[env(safe-area-inset-bottom)] sheet:[--sheet-backdrop:var(--color-scrim)]'

// The grab handle. It shows only on a sheet, where a swipe down closes it. It centres itself, whether
// the sheet lays its content out as a grid or as a column.
export const MODAL = `${sheet} grid gap-4 bg-raised p-[26px] text-ice shadow-[0_40px_100px_rgb(0_0_0/0.6)] inset-ring inset-ring-sky/30 backdrop:bg-scrim card:fixed card:inset-0 card:m-auto card:h-fit card:w-[min(420px,calc(100%-40px))] card:rounded-[28px] card:transition-[opacity,scale] card:duration-240 card:ease-strong card:data-ending-style:scale-95 card:data-ending-style:opacity-0 card:data-starting-style:scale-95 card:data-starting-style:opacity-0 sheet:overflow-y-auto sheet:pt-3 sheet:pb-[max(26px,env(safe-area-inset-bottom))]`

export function SheetHandle({ className = '' }: { className?: string }) {
  return <span aria-hidden="true" className={`mx-auto hidden h-[5px] w-10 shrink-0 self-center justify-self-center rounded-full bg-ice/40 group-data-[presentation=sheet]/dialog:block ${className}`} />
}

const ICONS = {
  attach: <path d="M15.8 9.3l-5.9 5.9a3.7 3.7 0 0 1-5.2-5.2l6.3-6.3a2.5 2.5 0 0 1 3.5 3.5l-6.2 6.2a1.2 1.2 0 0 1-1.7-1.7l5.4-5.4" />,
  file: <path d="M5 3h6.5L15 6.5V17H5zM11.5 3v3.5H15M7.5 10.5h5M7.5 13.5h3.5" />,
  send: <path d="M10 16V4M5 9l5-5 5 5" />,
  stop: <rect x="5.5" y="5.5" width="9" height="9" rx="2" fill="currentColor" />,
  share: <path d="M10 12.5V3.5M6.5 6.5L10 3l3.5 3.5M4.5 10.5v5.5h11v-5.5" />,
  image: <path d="M3.5 4.5h13v11h-13zM3.5 13l3.7-3.7 3.3 3.3 2-2 4 4M12.7 7.6h.01" />,
  pdf: <path d="M5 3h6.5L15 6.5V17H5zM11.5 3v3.5H15M7.6 14.4c1.7-1.2 2.7-3.3 2.6-4.9 0-.8-.9-.8-.9 0 .1 1.9 1.3 3.4 3.3 3.6.9.1.9-.7 0-.8-1.8-.1-3.8.6-5 2.1Z" />,
  audio: <path d="M7.5 14.5V5l8-1.5V13M7.5 14.5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM15.5 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z" />,
  pause: <path d="M7 5v10M13 5v10" strokeWidth="2.6" />,
  copy: <path d="M7.5 7.5h8.5V16H7.5zM4 12.5V4h8.5" />,
  queue: <path d="M3.5 5.5h10M3.5 10h6M3.5 14.5h6M14.5 9.5v6M11.5 12.5h6" />,
  plus: <path d="M10 4v12M4 10h12" />,
  more: <path d="M4.5 10h.01M10 10h.01M15.5 10h.01" strokeWidth="2.4" />,
  menu: <path d="M3.5 6.5h13M3.5 13.5h9" />,
  pin: <path d="M7.5 3.5h5l-.8 5 2.3 2.5H6l2.3-2.5zM10 11v5.5" />,
  unpin: <path d="M7.5 3.5h5l-.8 5 2.3 2.5H6l2.3-2.5zM10 11v5.5M3.5 3.5l13 13" />,
  edit: <path d="M4 16l.6-3.2L13.2 4.2a1.4 1.4 0 0 1 2 0l.6.6a1.4 1.4 0 0 1 0 2L7.2 15.4zM12 5.5l2.5 2.5" />,
  trash: <path d="M4 6h12M8 6V4h4v2M5.5 6l.7 10h7.6l.7-10M8.5 9v4.5M11.5 9v4.5" />,
  search: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="M13 13l3.5 3.5" />
    </>
  ),
  chevron: <path d="M5.5 8l4.5 4.5L14.5 8" />,
  settings: <path d="M3 6h3m4 0h7M3 14h7m4 0h3M10 6a2 2 0 1 1-4 0 2 2 0 1 1 4 0Zm4 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z" />,
  logout: <path d="M9 3H4a1 1 0 0 0-1 1v12a1 1 0 0 0 1 1h5M8 10h9m-3.5-3.5L17 10l-3.5 3.5" />,
  arrow: <path d="M4 10h12M11.5 5.5L16 10l-4.5 4.5" />,
  close: <path d="M5 5l10 10M15 5L5 15" />,
  check: <path d="M4.5 10.5l3.5 3.5 7.5-8" />,
  help: <path d="M7.4 7.6a2.7 2.7 0 1 1 4 2.4c-.9.5-1.4 1-1.4 2M10 14.6v.1M17.5 10a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0Z" />,
  download: <path d="M10 3.5v9M6.5 9l3.5 3.5L13.5 9M4 16h12" />,
  external: <path d="M8 4.5H4.5v11h11V12M11 4.5h4.5V9M15.5 4.5l-7 7" />,
  play: <path d="M7 4.8v10.4L15.2 10z" fill="currentColor" />,
  prev: <path d="M12 5l-5 5 5 5" />,
  next: <path d="M8 5l5 5-5 5" />,
  expand: <path d="M11.5 3.5h5v5M16.5 3.5L11 9M8.5 16.5h-5v-5M3.5 16.5L9 11" />,
  collapse: <path d="M16.5 8.5h-5v-5M11.5 8.5L17 3M3.5 11.5h5v5M8.5 11.5L3 17" />,
  person: <path d="M13 6.8a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM4.2 16.5c.5-3.2 2.8-5 5.8-5s5.3 1.8 5.8 5Z" />,
  swap: <path d="M4.5 7.5h11M12.5 4.5l3 3-3 3M15.5 12.5h-11M7.5 9.5l-3 3 3 3" />,
} as const

export function Icon({ name, className = 'size-5' }: { name: keyof typeof ICONS; className?: string }) {
  return (
    <svg viewBox="0 0 20 20" aria-hidden="true" className={`shrink-0 fill-none stroke-current ${className}`} strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      {ICONS[name]}
    </svg>
  )
}

// The brand mark is the type chart reduced to four sized circles on two crossing axes.
// `compact` drops the wordmark below 520px and leaves the mark, for places that run short of room.
export function Brand({ className = '', compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 font-bold tracking-[-0.03em] text-ice ${className}`}>
      {/* The mark is one file, public/logo.svg, also used as the tab icon. Its size is fixed here, so
          nothing moves while it loads. It says nothing to a screen reader: the name beside it does. */}
      <img src="/logo.svg" alt="" width="30" height="30" decoding="async" className="size-[30px] shrink-0" />
      <span className={compact ? 'max-[519px]:hidden' : undefined}>Personality Academy</span>
    </span>
  )
}

export function DiscordMark({ className = 'size-5' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={'shrink-0 ' + className}>
      <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.865-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.028C.533 9.046-.32 13.58.099 18.058a.082.082 0 0 0 .031.056 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128c.126-.094.252-.192.372-.291a.074.074 0 0 1 .078-.011c3.927 1.793 8.18 1.793 12.061 0a.074.074 0 0 1 .079.01c.12.099.246.198.373.292a.077.077 0 0 1-.007.128 12.299 12.299 0 0 1-1.873.891.077.077 0 0 0-.04.107c.36.698.772 1.363 1.225 1.993a.076.076 0 0 0 .084.029 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.055c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.029zM8.02 15.331c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.956 2.419-2.157 2.419zm7.975 0c-1.183 0-2.157-1.086-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.095 2.157 2.419 0 1.333-.946 2.419-2.157 2.419z" />
    </svg>
  )
}
