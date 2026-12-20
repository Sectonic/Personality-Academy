import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { accountLink, changeSession, post } from './account'
import { PLACES, PlaceIcon, type View } from './home'
import { Icon, button } from './ui'
import { useChatView } from './useChatState'

const row =
  'flex min-h-11 flex-1 items-center gap-3 rounded-[14px] px-3 text-[14.5px]/5 font-semibold text-mist hover:bg-sky/8 hover:text-ice data-[status=active]:bg-sky/15 data-[status=active]:text-ice'
const pinKey = 'pa:places'
export function Places({ onGo, inLesson }: { onGo: (view: View) => void; inLesson: boolean }) {
  const view = useChatView()
  const [pins, setPins] = useState<string[]>([])
  const [open, show] = useState(false)
  const openedByHover = useRef(false)
  const toggle = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const restore = () => {
      try {
        setPins((localStorage.getItem(pinKey) ?? '').split(',').filter(Boolean))
      } catch {
        /* Session only */
      }
    }
    restore()
    window.addEventListener('storage', restore)
    window.addEventListener('places', restore)
    return () => {
      window.removeEventListener('storage', restore)
      window.removeEventListener('places', restore)
    }
  }, [])
  function pin(id: View) {
    const next = pins.includes(id) ? pins.filter((p) => p !== id) : [...pins, id]
    setPins(next)
    try {
      localStorage.setItem(pinKey, next.join(','))
      window.dispatchEvent(new Event('places'))
    } catch {
      /* Session only */
    }
  }
  const placeLink = (place: (typeof PLACES)[number]) => (
    <Link
      to={place.to}
      activeOptions={{ exact: true }}
      onClick={() => {
        show(false)
        onGo(place.view)
      }}
      className={row}
    >
      <PlaceIcon view={place.view} />
      {place.label}
    </Link>
  )
  return (
    <nav aria-label="Places" className="mb-1.5 grid max-h-[50dvh] shrink-0 gap-0.5 overflow-y-auto">
      {placeLink(PLACES[0])}
      <div
        className="grid gap-0.5"
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse' && !e.currentTarget.contains(document.activeElement)) show(false)
        }}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) show(false)
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            show(false)
            toggle.current?.focus()
          }
        }}
      >
        <button
          ref={toggle}
          className={row}
          aria-expanded={open}
          onPointerEnter={(e) => {
            if (e.pointerType === 'mouse' && !open) {
              openedByHover.current = true
              show(true)
            }
          }}
          onClick={(e) => {
            show(e.detail && openedByHover.current ? true : !open)
            openedByHover.current = false
          }}
        >
          <Icon name="more" />
          More
          <Icon name="chevron" className={'ml-auto size-4 transition-transform ' + (open ? 'rotate-180' : '')} />
        </button>
        {PLACES.slice(1).map((place) => {
          const pinned = pins.includes(place.view)
          if (!open && !pinned && place.view !== (inLesson ? 'learn' : view)) return null
          return (
            <div className="flex items-center" key={place.view}>
              {placeLink(place)}
              <button
                className={button.bare + (pinned ? ' text-sky' : ' text-mist')}
                title={(pinned ? 'Unpin ' : 'Pin ') + place.label}
                aria-pressed={pinned}
                onClick={() => pin(place.view)}
                aria-label={(pinned ? 'Unpin ' : 'Pin ') + place.label}
              >
                <Icon
                  name="pin"
                  className={'size-5 transition-transform ' + (pinned ? '[&_path]:fill-current' : 'rotate-45')}
                />
              </button>
            </div>
          )
        })}
      </div>
    </nav>
  )
}

export function AccountMenu({ email, children }: { email: string; children: ReactNode }) {
  const [error, setError] = useState(false)
  return (
    <details className="group mt-auto flex flex-col-reverse rounded-2xl bg-sky/5">
      <summary className="flex min-h-12 cursor-pointer items-center gap-2 px-3 text-sm font-semibold">
        <span className="truncate">{email}</span>
        <Icon name="chevron" className="ml-auto size-4 shrink-0 rotate-180 group-open:rotate-0" />
      </summary>
      {children}
      <button
        className="flex min-h-11 w-full items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-coral transition-colors hover:bg-coral/10"
        onClick={() =>
          post('sign-out')
            .then(() => changeSession('/app'))
            .catch(() => setError(true))
        }
      >
        <Icon name="logout" className="size-[18px]" />
        {error ? 'Try logging out again' : 'Log out'}
      </button>
    </details>
  )
}

export function SavePrompt() {
  const [visible, show] = useState(false)
  useEffect(() => {
    try {
      show(!localStorage.getItem('pa:dismiss-save'))
    } catch {
      show(true)
    }
  }, [])
  if (!visible) return null
  return (
    <aside className="mt-4 flex items-start gap-2 rounded-2xl bg-sky/8 py-2 pr-1 pl-4 text-sm text-mist">
      <p className="py-2">
        Guest chats and lessons stay in this browser and can disappear if you clear cookies.{' '}
        <a className="font-semibold text-sky hover:underline" href={accountLink(true)}>
          Save them across devices for free
        </a>
      </p>
      <button
        className={button.bare + ' shrink-0'}
        aria-label="Dismiss reminder"
        onClick={() => {
          show(false)
          try {
            localStorage.setItem('pa:dismiss-save', '1')
          } catch {
            /* Session only */
          }
        }}
      >
        <Icon name="close" className="size-4" />
      </button>
    </aside>
  )
}
