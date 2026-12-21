import { useState } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog'

import type { Profile, Subject } from './contracts'
import { AnimalStack, Photo, TypeChart, TypeId } from './diagrams'
import { PEOPLE, codeOf } from './ops'
import type { Order, PersonId, TypeSpec } from './ops'
import { Icon, SheetHandle, button, sheet, sheetNow } from './ui'

// One person as every card and the profile show them, whether they come from the archive or from
// the four the site features. A record can lack a photo, a full type or any links.
export type Shown = {
  key: string
  name: string
  thumbPhoto?: string
  photo: string | null
  cardPhoto?: string
  focus?: readonly [number, number]
  code: string
  type: TypeSpec | null
  links: readonly { name: string; url: string }[]
}

// Records come from the server. Only ordinary web addresses are ever used as a link or a picture.
const web = (url: string | null | undefined) => (url && /^(https?:\/\/|\/(?!\/))/i.test(url) ? url : null)

export const fromRecord = (p: Profile): Shown => ({
  key: `r${p.id}`,
  name: p.name,
  photo: web(p.photo),
  cardPhoto:web(p.cardPhoto)??undefined,
  thumbPhoto:web(p.thumbPhoto)??undefined,
  code: p.code,
  type: p.type,
  links: (p.links ?? []).filter((link) => web(link.url)),
})

export function fromFeatured(id: PersonId): Shown {
  const p = PEOPLE[id]
  return { key: id, name: p.name, photo: p.photo.src, thumbPhoto:p.photo.thumb, cardPhoto: p.photo.card, focus: p.photo.focus, code: codeOf(p), type: p, links: [{ name: 'Interview', url: p.interview }, { name: 'Wikipedia', url: p.wikipedia }] }
}

export const describe = (p: Shown) => `${p.name}, ${p.code}${p.type?.social ? `, Social Type ${p.type.social}` : ''}`

// A person's type identifier: the parsed code with its Social Type when the type is complete,
// otherwise the code exactly as recorded.
export function Identifier({ person, size = 'sm', pill = false, className = '' }: { person: Shown; size?: 'xs' | 'sm' | 'md'; pill?: boolean; className?: string }) {
  if (person.type) return <TypeId type={person.type} size={size} pill={pill} className={className} />
  const text = { xs: 'text-[11px]', sm: 'text-[13px]', md: 'text-[15px]' }[size]
  return <span className={`inline-block max-w-full truncate font-mono leading-none font-medium tracking-[-0.02em] ${text} ${pill ? 'rounded-full bg-sky/8 px-4 py-2.5 inset-ring inset-ring-sky/20' : 'py-[0.15em]'} ${className}`}>{person.code}</span>
}

const LINK = 'relative inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky/8 px-3 text-[13px]/5 font-semibold whitespace-nowrap text-ice inset-ring inset-ring-sky/30 transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-sky/15'

export function Links({ person, className = '' }: { person: Shown; className?: string }) {
  if (!person.links.length) return null
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {person.links.map((link) => {
        const video = /interview|video|youtube|watch/i.test(`${link.name} ${link.url}`)
        return (
          <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className={LINK}>
            {video && <Icon name="play" className="size-3.5" />}
            {link.name}
            {!video && <Icon name="external" className="size-3.5" />}
          </a>
        )
      })}
    </div>
  )
}

// Opens one person's full profile: a centred card on a wide screen, a bottom sheet on a phone.
// Returns the function that opens it and the dialog to render once.
export function useProfile() {
  const [shown, setShown] = useState<{ person: Shown; open: boolean; sheet: boolean }>()
  const person = shown?.person
  const dialog = (
    <Dialog presentation={shown?.sheet ? 'sheet' : 'dialog'} open={!!shown?.open} onOpenChange={(open) => !open && setShown((s) => s && { ...s, open: false })}>
      <DialogContent
        initialFocus="content"
        className={`${sheet} flex flex-col overflow-hidden bg-linear-to-b from-popover to-[#0f1d4b] text-ice shadow-[0_40px_120px_rgb(0_0_0/0.7)] inset-ring inset-ring-sky/25 backdrop:bg-scrim card:fixed card:inset-0 card:m-auto card:h-fit card:max-h-[calc(100dvh-24px)] card:w-[min(900px,calc(100%-24px))] card:rounded-[28px] card:transition-[opacity,scale] card:duration-240 card:ease-strong card:data-ending-style:scale-95 card:data-ending-style:opacity-0 card:data-starting-style:scale-95 card:data-starting-style:opacity-0`}
      >
        {person && (
          <>
            <SheetHandle className="absolute top-2 left-1/2 z-10 -translate-x-1/2 bg-ice/70 shadow-[0_1px_6px_rgb(2_5_16/0.6)]" />
            {/* The scrolling happens in here, so on a sheet a downward drag scrolls first and closes only from the top. */}
            <div className="grid min-h-0 flex-1 overflow-y-auto md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
              <div className="relative h-[clamp(200px,28dvh,260px)] md:h-auto md:min-h-[420px]">
                <Photo key={person.key} src={person.photo} name={person.name} focus={person.focus} className="absolute inset-0" />
                <span className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-abyss/85 via-abyss/45 to-transparent md:h-36" />
                <span className="absolute inset-x-0 bottom-0 h-10 bg-linear-to-t from-[#162a6b] to-transparent md:hidden" />
                <DialogTitle className="absolute top-4 right-16 left-4 truncate text-[1.625rem]/[1.2] font-semibold tracking-[-0.03em] [text-shadow:0_1px_14px_rgb(2_5_16/0.8)] md:top-5 md:right-5 md:left-6 md:text-[2rem]">{person.name}</DialogTitle>
              </div>
              <div className="grid content-start gap-3 p-4 pb-6 md:gap-4 md:p-6">
                <div className="flex min-h-11 items-center justify-center md:justify-start md:pr-12">
                  <Identifier person={person} size="md" pill />
                </div>
                {person.type ? (
                  <>
                    <TypeChart type={person.type} className="mx-auto w-full max-w-[220px] md:max-w-[250px]" />
                    <AnimalStack order={person.type.order} type={person.type} dense />
                  </>
                ) : (
                  <p className="text-mist">Only part of this type is on record, so there is no diagram to draw yet.</p>
                )}
                <Links person={person} className="justify-end" />
              </div>
            </div>
            <DialogClose aria-label="Close" className={`${button.bare} absolute top-2 right-2 bg-abyss/45 backdrop-blur-md md:top-6 md:right-4 md:bg-transparent md:backdrop-blur-none`}>
              <Icon name="close" />
            </DialogClose>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
  return [(next: Shown) => setShown({ person: next, open: true, sheet: sheetNow() }), dialog] as const
}

// The person card, the same in search results and on the homepage: the photo inset in the card, then
// the name and identifier beneath it. Pressing it opens that person's full type.
export function PersonTile({ person, onOpen }: { person: Shown; onOpen: (person: Shown) => void }) {
  return (
    <Button
      aria-label={`${describe(person)}. Open full type`}
      onClick={() => onOpen(person)}
      className="group grid w-full gap-2 rounded-[20px] bg-sky/6 p-1.5 pb-2.5 text-left inset-ring inset-ring-sky/12 transition-[background-color,box-shadow,scale] duration-150 ease-strong hover:bg-sky/12 hover:inset-ring-sky/35 active:scale-98"
    >
      <Photo src={person.cardPhoto ?? person.photo} name={person.name} focus={person.focus} className="aspect-[4/5] w-full rounded-[15px]" />
      <span aria-hidden="true" className="grid min-w-0 gap-0.5 px-1.5">
        <span className="truncate text-sm/[1.3] font-bold tracking-[-0.01em]">{person.name}</span>
        <Identifier person={person} size="xs" className="w-full justify-between !gap-1.5 text-sky" />
      </span>
    </Button>
  )
}

// What a type view shows in one place: a person, a type with nobody attached, or an Animal order on
// its own.
export type Side = { person: Shown } | { type: TypeSpec } | { order: Order }
export const sideOf = (subject: Subject): Side => (subject.kind === 'person' ? { person: fromRecord(subject.person) } : subject.kind === 'type' ? { type: subject.type } : { order: subject.order })
