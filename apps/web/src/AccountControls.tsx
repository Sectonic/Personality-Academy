import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { accountLink, changeSession, post } from './account'
import { DiscordCard } from './DiscordCard'
import { PLACES, PlaceIcon, type View } from './home'
import { Dialog, DialogContent, DialogClose, DialogTitle } from '@ui-sdk/react/dialog'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogClose,
} from '@ui-sdk/react/alert-dialog'
import { PICKER, TypeEditor, TypeSettings } from './MyType'
import { Icon, button, MODAL, SheetHandle, sheetNow } from './ui'
import { useChatView } from './useChatState'

// Keep the contents mounted so a second press can reverse an in-flight transition.
function Reveal({ open, children }: { open: boolean; children: ReactNode }) {
  return (
    <div
      inert={!open}
      className={`grid transition-[grid-template-rows,opacity] ease-[cubic-bezier(0.25,0.1,0.25,1)] motion-reduce:transition-none ${
        open ? 'grid-rows-[1fr] opacity-100 duration-280' : 'grid-rows-[0fr] opacity-0 duration-220'
      }`}
    >
      <div className="min-h-0 overflow-clip">{children}</div>
    </div>
  )
}

const row =
  'flex min-h-11 flex-1 items-center gap-3 rounded-[14px] px-3 text-[14.5px]/5 font-semibold text-mist -outline-offset-2 transition-colors duration-150 hover:text-ice data-[status=active]:text-ice'
const standalone = row + ' hover:bg-sky/8 data-[status=active]:bg-sky/15'
const pinKey = 'pa:places'
export function Places({ onGo, inLesson }: { onGo: (view: View) => void; inLesson: boolean }) {
  const view = useChatView()
  const [pins, setPins] = useState<string[]>([])
  const [open, show] = useState(false)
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
      // Type Search keeps its filters in the address and is still the same place.
      activeOptions={{ exact: true, includeSearch: false }}
      onClick={() => {
        show(false)
        onGo(place.view)
      }}
      className={place.view === 'home' ? standalone : row}
    >
      <PlaceIcon view={place.view} />
      {place.label}
    </Link>
  )
  return (
    <nav aria-label="Places" className="mb-1.5 grid max-h-[50dvh] shrink-0 gap-0.5 overflow-y-auto">
      {placeLink(PLACES[0])}
      <div
        className="grid"
        onKeyDown={(e) => {
          if (open && e.key === 'Escape') {
            e.preventDefault()
            e.stopPropagation()
            show(false)
            toggle.current?.focus()
          }
        }}
      >
        <button ref={toggle} className={standalone} aria-expanded={open} onClick={() => show((value) => !value)}>
          <Icon name="more" />
          More
          <Icon
            name="chevron"
            className={'ml-auto size-4 transition-transform duration-200 ease-strong ' + (open ? 'rotate-180' : '')}
          />
        </button>
        {PLACES.slice(1).map((place) => {
          const pinned = pins.includes(place.view)
          const visible = open || pinned || place.view === (inLesson ? 'learn' : view)
          return (
            <Reveal key={place.view} open={visible}>
              <div className="mt-0.5 flex items-center overflow-hidden rounded-[14px] transition-colors duration-150 hover:bg-sky/8 has-[[data-status=active]]:bg-sky/15">
                {placeLink(place)}
                <button
                  className={`grid h-11 w-9 place-items-center rounded-xl -outline-offset-2 transition-colors duration-150 hover:bg-sky/15 hover:text-ice focus-visible:bg-sky/15 max-md:w-11 [@media(hover:none)]:w-11 ${pinned ? 'text-sky' : 'text-mist'}`}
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
            </Reveal>
          )
        })}
      </div>
    </nav>
  )
}

export function AccountMenu({ email, discord, children }: { email: string; discord: boolean; children: ReactNode }) {
  const [error, setError] = useState(false)
  const [open, setOpen] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return (
    <div
      className="mt-auto flex min-w-0 shrink-0 flex-col-reverse rounded-2xl bg-sky/5"
      onKeyDown={(event) => {
        if (event.currentTarget.contains(event.target as Node) && open && event.key === 'Escape') {
          event.preventDefault()
          event.stopPropagation()
          setOpen(false)
          toggle.current?.focus()
        }
      }}
    >
      <button
        type="button"
        ref={toggle}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        className="flex min-h-12 items-center gap-2 rounded-2xl px-3 text-sm font-semibold transition-colors hover:bg-sky/5"
      >
        <span className="truncate">{email}</span>
        <Icon
          name="chevron"
          className={'ml-auto size-4 transition-transform duration-200 ease-strong ' + (open ? '' : 'rotate-180')}
        />
      </button>
      <Reveal open={open}>
        {children}
        <Settings email={email} discord={discord} />
        <button
          className="mx-1.5 flex min-h-11 w-[calc(100%-12px)] items-center gap-2 rounded-[10px] px-1.5 text-[15px] font-semibold text-coral transition-colors hover:bg-coral/10"
          onClick={() =>
            post('sign-out')
              .then(() => changeSession('/app'))
              .catch(() => setError(true))
          }
        >
          <Icon name="logout" className="size-[18px]" />
          {error ? 'Try logging out again' : 'Log out'}
        </button>
      </Reveal>
    </div>
  )
}

export function SavePrompt() {
  const [visible, show] = useState(false)
  useEffect(() => {
    try {
      // oxlint-disable-next-line react/set-state-in-effect -- Read browser storage after hydration so the server and first render agree.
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

function Settings({ email, discord }: { email: string; discord: boolean }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button
        className="mx-1.5 flex min-h-11 w-[calc(100%-12px)] items-center gap-2 rounded-[10px] px-1.5 text-[15px] font-semibold text-ice transition-colors hover:bg-sky/10"
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        <Icon name="settings" className="size-[18px]" />
        Settings
      </button>
      <SettingsDialog email={email} discord={discord} open={open} onOpenChange={setOpen} />
    </>
  )
}

export function SettingsDialog({
  email,
  discord,
  error: returned,
  open,
  atType = false,
  onOpenChange,
}: {
  email: string
  discord: boolean
  error?: string
  open: boolean
  // Start at Your type, for someone who came to add one.
  atType?: boolean
  onOpenChange: (open: boolean) => void
}) {
  // Decide between a sheet and a card each time it opens.
  const [shown, setShown] = useState({ open, mobile: sheetNow() })
  const [choosing, setChoosing] = useState(false)
  if (shown.open !== open) {
    setShown({ open, mobile: open ? sheetNow() : shown.mobile })
    if (open) setChoosing(false)
  }
  const [confirm, setConfirm] = useState(false)
  const content = useRef<HTMLDivElement>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  async function remove() {
    setBusy(true)
    setError('')
    try {
      await post('delete-account', { confirm: true, email })
      changeSession('/app')
    } catch (e) {
      setBusy(false)
      setError(e instanceof Error && e.message === 'REAUTH' ? 'login' : 'failed')
    }
  }
  return (
    <Dialog presentation={shown.mobile ? 'sheet' : 'dialog'} open={open} onOpenChange={onOpenChange}>
      <DialogContent initialFocus={atType ? 'section[aria-label="Your type"] button' : 'auto'} className={choosing ? PICKER : MODAL}>
        <SheetHandle />
        {choosing ? (
          <TypeEditor
            onDone={() => {
              setChoosing(false)
              // The button that was pressed is gone. Put the cursor where the choice now shows.
              requestAnimationFrame(() => content.current?.querySelector<HTMLElement>('section button')?.focus())
            }}
          />
        ) : (
          <div ref={content} className="grid gap-4">
            <div className="-mr-2 flex items-center justify-between">
              <DialogTitle className="text-xl font-semibold">Account settings</DialogTitle>
              <DialogClose aria-label="Close settings" className={button.bare}>
                <Icon name="close" />
              </DialogClose>
            </div>
            <div>
              <p className="type-small text-mist">Email</p>
              <p className="mt-1 font-semibold [overflow-wrap:anywhere]">{email}</p>
              <a className={button.link} href={accountLink('forgot')}>
                Forgot password?
              </a>
            </div>
            <TypeSettings onChoose={() => setChoosing(true)} />
            {discord && <DiscordCard error={returned} />}
            <div className="border-t border-sky/15 pt-2">
              <button
                className="-ml-3 flex min-h-11 items-center gap-2 rounded-xl px-3 text-[15px] font-semibold text-coral transition-colors hover:bg-coral/10"
                onClick={() => {
                  setError('')
                  setConfirm(true)
                }}
              >
                <Icon name="trash" className="size-[18px]" />
                Delete account
              </button>
            </div>
          </div>
        )}
        <AlertDialog
          open={confirm}
          onOpenChange={(value) => {
            if (!busy) setConfirm(value)
          }}
        >
          <AlertDialogContent className={MODAL}>
            <AlertDialogTitle className="text-xl font-semibold">Delete your account?</AlertDialogTitle>
            <AlertDialogDescription className="text-mist">
              This permanently deletes your chats and lesson progress. Shared links will stop working. You can’t undo
              this.
            </AlertDialogDescription>
            {error && (
              <p role="alert" className="text-sm text-coral">
                {error === 'login' ? (
                  <a className="underline" href={accountLink()}>
                    Log in again to confirm your identity.
                  </a>
                ) : (
                  'Couldn’t delete your account. Please try again.'
                )}
              </p>
            )}
            <div className="flex flex-wrap justify-end gap-2">
              <AlertDialogClose disabled={busy} className={button.ghost}>
                Cancel
              </AlertDialogClose>
              <button disabled={busy || error === 'login'} className={button.danger} onClick={remove}>
                {busy ? 'Deleting…' : 'Delete account'}
              </button>
            </div>
          </AlertDialogContent>
        </AlertDialog>
      </DialogContent>
    </Dialog>
  )
}
