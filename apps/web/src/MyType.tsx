import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogClose, DialogContent, DialogTitle } from '@ui-sdk/react/dialog'
import { Popover, PopoverClose, PopoverContent, PopoverDescription, PopoverTitle, PopoverTrigger } from '@ui-sdk/react/popover'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/react/tooltip'

import { accountLink } from './account'
import { CoinList } from './ChartWorkspace'
import { normalizeCode } from './codec'
import { matchesOf } from './coins'
import type { ParsedType } from './contracts'
import { SocialMark, TypeId } from './diagrams'
import { fullCode, keepsEarlier } from './ops'
import { readDraft, savedType, useSavedType } from './saved-type'
import type { PillState, SavedTypeState } from './saved-type'
import { Icon, MODAL, SheetHandle, button, field, sheetNow } from './ui'

const HINT = {
  guest: 'Sign in to save your type.',
  unsaved: 'Tailors answers to your type.',
}

// What floats above a composer: a small panel with the composer's own thin rim.
const POP = 'surface-menu z-50 origin-(--transform-origin) rounded-[18px] text-left outline-none transition-[opacity,scale] duration-150 ease-strong data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0'

// Always in the big composer, so people find out that chat can know their type. With nothing saved yet
// it is a quiet way to where a type is added.
export function TypePill({ state, onSettings }: { state: PillState | null; onSettings: () => void }) {
  if (!state || state === 'waiting') return null
  return state === 'on' || state === 'off' ? <TypeSwitch on={state === 'on'} /> : <TypeInvite state={state} onSettings={onSettings} />
}

// It looks like the switch turned off, but it is a link or a button. It is not marked disabled, which
// would tell a screen reader that pressing it does nothing. A tap goes straight there, with no hint.
// `icon` is the same invitation at the size of the icon it turns into, for the composer at the foot of layout A.
export function TypeInvite({ state, onSettings, icon = false }: { state: keyof typeof HINT; onSettings: () => void; icon?: boolean }) {
  return (
    <Tooltip delay={150} closeDelay={150}>
      <TooltipTrigger
        {...(state === 'guest' ? { render: <a href={accountLink()} /> } : { 'aria-haspopup': 'dialog', onClick: onSettings })}
        aria-label={icon ? 'Add my type' : undefined}
        className={icon ? button.tool : 'relative inline-flex h-[34px] items-center gap-2 rounded-full pr-3 pl-2 text-[13px]/5 font-semibold whitespace-nowrap text-haze inset-ring inset-ring-sky/14 transition-[color,box-shadow] duration-150 select-none after:absolute after:inset-x-0 after:-inset-y-[5px] hover:text-mist hover:inset-ring-sky/30'}
      >
        {icon ? <Icon name="person" /> : <><span aria-hidden="true" className="inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full bg-abyss/50 opacity-60 inset-ring inset-ring-sky/35">
          <i className="block size-3 translate-x-[3px] rounded-full bg-haze" />
        </span>
        My type</>}
      </TooltipTrigger>
      <TooltipContent side="top" align="start" sideOffset={10} className={`${POP} px-4 py-2.5 text-[13px]/5 font-medium whitespace-nowrap text-mist`}>
        <span className="block text-sm/5 font-semibold text-ice">Add your type</span>
        {HINT[state]}
      </TooltipContent>
    </Tooltip>
  )
}

const REACH = {
  on: 'New replies in every chat can use it, except in typing practice.',
  off: 'New replies in every chat ignore it until you turn this on.',
}

// One choice for the whole account, wherever it is pressed. Its hit area fills the label around it.
function UseSwitch({ on, className = 'after:inset-0' }: { on: boolean; className?: string }) {
  return (
    <Switch
      checked={on}
      onCheckedChange={(use) => void savedType.edit({ action: 'use', use })}
      aria-label="Use my type in chat"
      className={`inline-flex h-[18px] w-[30px] shrink-0 items-center rounded-full bg-abyss/50 inset-ring inset-ring-sky/35 transition-[background-color,box-shadow] duration-150 after:absolute data-checked:bg-sky data-checked:inset-ring-transparent ${className}`}
    >
      <SwitchThumb className="block size-3 translate-x-[3px] rounded-full bg-mist transition-[translate,background-color] duration-150 ease-strong data-checked:translate-x-[15px] data-checked:bg-abyss motion-reduce:transition-none" />
    </Switch>
  )
}

function UseRow({ on }: { on: boolean }) {
  return (
    <label className="relative flex min-h-11 cursor-pointer items-center justify-between gap-3 text-sm/5 font-semibold text-ice select-none">
      Use my type in chat
      <UseSwitch on={on} />
    </label>
  )
}

// The switch at the foot of the big composer, and what it means.
function TypeSwitch({ on }: { on: boolean }) {
  const [pill, setPill] = useState<HTMLDivElement | null>(null)
  return (
    <div ref={setPill} className={`inline-flex h-[34px] items-center rounded-full text-[13px]/5 font-semibold inset-ring transition-[background-color,color,box-shadow] duration-150 ${on ? 'bg-sky/15 text-ice inset-ring-sky/40' : 'text-haze inset-ring-sky/14 hover:text-mist'}`}>
      {/* The switch's own hit area covers its words too, 44 tall. */}
      <label className="relative flex h-full cursor-pointer items-center gap-2 pl-2 whitespace-nowrap select-none">
        <UseSwitch on={on} className="after:inset-x-0 after:-inset-y-[5px]" />
        My type
      </label>
      <Popover openOnHover delay={150} closeDelay={150}>
        <PopoverTrigger aria-label="What My type does" className="relative grid h-full w-9 place-items-center rounded-full text-mist transition-colors duration-150 after:absolute after:-inset-y-[5px] after:right-0 after:left-0 hover:text-ice data-open:text-ice">
          <Icon name="help" className="size-4" />
        </PopoverTrigger>
        {/* Level with the pill's left edge. Its shadow falls upwards, so the switch below keeps its colour. */}
        <PopoverContent anchor={pill} side="top" align="start" sideOffset={10} className={`${POP} w-[270px] px-4 py-3`}>
          <PopoverTitle className="text-sm/5 font-semibold text-ice">{on ? 'Chat knows your saved type' : 'Chat doesn’t know your saved type'}</PopoverTitle>
          <PopoverDescription className="mt-1 text-[13px]/5 font-medium text-mist">{on ? REACH.on : REACH.off}</PopoverDescription>
        </PopoverContent>
      </Popover>
    </div>
  )
}

// The same choice inside an open chat, as one icon beside Attach, so it takes no height from the thread.
// Only for someone whose type this chat can know. The same bare icon as Attach, lit and filled while it does.
export function ChatType({ state, onSettings }: { state: PillState | null; onSettings: () => void }) {
  const types = useSavedType()
  // When the answer comes after the composer, the icon opens its own room and the field slides over.
  const [late] = useState(state === 'waiting')
  if (state !== 'on' && state !== 'off') return null
  const on = state === 'on'
  return (
    <Popover>
      <PopoverTrigger
        aria-label={on ? 'My type, on in this chat' : 'My type, off in this chat'}
        title="My type"
        className={`${button.tool} ${on ? '!text-azure' : ''} ${late ? '!transition-[width,padding,opacity,color] motion-reduce:!transition-none starting:w-2.5 starting:!pr-0 starting:opacity-0' : ''}`}
      >
        <Icon name="person" className={`size-5 ${on ? '*:fill-current' : ''}`} />
      </PopoverTrigger>
      {/* Its words start level with the icon beneath them. */}
      <PopoverContent side="top" align="start" alignOffset={-11} sideOffset={14} className={`${POP} w-[208px] p-1.5`}>
        <ChatTypeMenu types={types} on={on} onSettings={onSettings} />
      </PopoverContent>
    </Popover>
  )
}

const TOP = 'flex h-8 items-center pl-2.5 text-[12.5px]/5 font-medium whitespace-nowrap'
const ROW = 'relative flex min-h-10 w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-2.5 text-left text-sm/5 font-semibold text-ice transition-colors duration-150 select-none hover:bg-sky/12 pointer-coarse:min-h-11'

// A failed save takes the top line's place, so nothing moves under the finger that pressed the switch.
export function ChatTypeMenu({ types, on, onSettings }: { types: SavedTypeState; on: boolean; onSettings: () => void }) {
  const { saved, failed } = types
  return (
    <>
      <PopoverTitle className={failed ? 'sr-only' : `${TOP} text-mist`}>
        {keepsEarlier(types) || !saved ? (
          'Keeping your earlier type here'
        ) : (
          <>
            <span className="sr-only">My type </span>
            {/* The code on its own. The Social Type mark is too bright for a quiet line, and Settings has it. */}
            <TypeId type={{ ...saved.type, social: null }} size="sm" />
          </>
        )}
      </PopoverTitle>
      {failed && <p role="alert" className={`${TOP} text-coral`}>Couldn’t save. Try again.</p>}
      <label className={ROW}>
        Use my type
        <UseSwitch on={on} />
      </label>
      <PopoverClose onClick={onSettings} aria-haspopup="dialog" aria-label={saved ? 'Change your type' : undefined} className={ROW}>
        {saved ? 'Change' : 'Add your type'}
        <Icon name={saved ? 'settings' : 'plus'} className="mr-1.5 size-[18px] text-mist" />
      </PopoverClose>
    </>
  )
}

const failure = <p role="alert" className="text-sm text-coral">Couldn’t save that. Please try again.</p>

export function TypeSettings({ onChoose }: { onChoose: () => void }) {
  const types = useSavedType()
  const { saved, status, failed } = types
  return (
    <section aria-label="Your type" className="grid gap-2 border-t border-sky/15 pt-4">
      <p className="type-small text-mist">Your type</p>
      {saved ? (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <TypeId type={saved.type} />
          <span className="-mx-3 flex">
            <button type="button" className={`${button.link} px-3`} onClick={onChoose}>
              Change
            </button>
            <button type="button" className={`${button.link} px-3 !text-mist hover:!text-ice`} onClick={() => void savedType.edit({ action: 'clear' })}>
              Remove
            </button>
          </span>
        </div>
      ) : status === 'unavailable' ? (
        <button type="button" className={`${button.ghost} justify-self-start`} onClick={() => void savedType.load()}>
          Didn’t load. Try again
        </button>
      ) : (
        <button type="button" disabled={status === 'loading'} className={`${button.ghost} justify-self-start disabled:opacity-50`} onClick={onChoose}>
          <Icon name="plus" className="size-4" />
          Add your type
        </button>
      )}
      {saved && <UseRow on={saved.use} />}
      {keepsEarlier(types) && <p role="status" className="text-sm/5 text-mist">The open chat keeps your earlier type. This starts with your next chat.</p>}
      {failed && failure}
    </section>
  )
}

// The assistant's offer to save a type, where its reply made it. Once there is one, it says so instead.
export function TypeOffer({ onOpen }: { onOpen: () => void }) {
  const { saved } = useSavedType()
  if (saved)
    return (
      <p className="flex min-h-11 items-center gap-2 text-sm/5 font-medium text-mist">
        <Icon name="check" className="size-4 text-sky" />
        Your type is saved
      </p>
    )
  return (
    <button type="button" onClick={onOpen} className={`${button.ghost} justify-self-start`}>
      Put in your type
    </button>
  )
}

// Wide enough on a desktop for the coins to stand in two columns, so all of it shows at once.
export const PICKER = `${MODAL} card:!w-[min(680px,calc(100%-40px))] card:max-h-[calc(100dvh-40px)] card:overflow-y-auto scroll-pb-24 [--foot:26px] sheet:!gap-2.5 sheet:[--foot:max(26px,env(safe-area-inset-bottom))]`

// The picker on its own, for the button in a reply.
export function TypeDialog({ open, onOpenChange, onSaved }: { open: boolean; onOpenChange: (open: boolean) => void; onSaved: () => void }) {
  // Decide between a sheet and a card each time it opens.
  const [shown, setShown] = useState({ open, mobile: false })
  if (shown.open !== open) setShown({ open, mobile: open ? sheetNow() : shown.mobile })
  return (
    <Dialog presentation={shown.mobile ? 'sheet' : 'dialog'} open={open} onOpenChange={onOpenChange}>
      <DialogContent className={PICKER}>
        <SheetHandle />
        <TypeEditor
          onDone={(saved) => {
            onOpenChange(false)
            if (saved) onSaved()
          }}
        />
      </DialogContent>
    </Dialog>
  )
}

const LEVELS = [1, 2, 3, 4] as const

// Type a code or flip the coins. Either one fills in the other. It heads the dialog it is in.
export function TypeEditor({ onDone }: { onDone: (saved: boolean) => void }) {
  const { saved, failed } = useSavedType()
  const [text, setText] = useState(saved ? fullCode(saved.type) : '')
  const [selection, setSelection] = useState(() => readDraft(text)?.selection ?? {})
  const [social, setSocial] = useState<ParsedType['social']>(saved?.type.social ?? null)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  // Start at the title, which names the dialog. No field is lit and no keyboard comes up.
  const title = useRef<HTMLHeadingElement>(null)
  useEffect(() => title.current?.focus(), [])
  // Whether the dialog has more below the buttons at its foot.
  const foot = useRef<HTMLDivElement>(null)
  const [more, setMore] = useState(false)
  useEffect(() => {
    const box = foot.current?.closest('dialog, [role="dialog"]')
    if (!box) return
    const look = () => setMore(box.scrollHeight - box.scrollTop - box.clientHeight > 12)
    const sized = new ResizeObserver(look)
    sized.observe(box)
    box.addEventListener('scroll', look, { passive: true })
    return () => {
      sized.disconnect()
      box.removeEventListener('scroll', look)
    }
  }, [])

  const matches = matchesOf(selection)
  const readable = !text || !!readDraft(text)
  const impossible = !readable && normalizeCode(text).length >= 10
  const type: ParsedType | null = matches.length === 1 && readable ? { ...matches[0], social } : null
  const flip = (next: typeof selection, level: ParsedType['social']) => {
    const left = matchesOf(next)
    setSelection(next)
    setSocial(level)
    setText(left.length === 1 ? fullCode({ ...left[0], social: level }) : '')
  }
  return (
    <form
      className="@container grid gap-[inherit]"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!type || busy) return
        setBusy(true)
        setTried(true)
        if (await savedType.edit({ action: 'save', code: fullCode(type) })) onDone(true)
        else setBusy(false)
      }}
    >
      <div className="-mr-2 flex items-center justify-between">
        <DialogTitle ref={title} tabIndex={-1} className="text-xl font-semibold outline-none">
          Choose your type
        </DialogTitle>
        <DialogClose aria-label="Close" className={button.bare}>
          <Icon name="close" />
        </DialogClose>
      </div>
      <label className="grid gap-1.5">
        <span className="type-small !leading-5 text-mist">Type code</span>
        <input
          value={text}
          placeholder="MF Ti/Ne CP/S(B) #3"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          aria-invalid={impossible}
          onChange={(event) => {
            setText(event.target.value)
            const draft = readDraft(event.target.value)
            if (!draft) return
            setSelection(draft.selection)
            setSocial(draft.social)
          }}
          className={field}
        />
      </label>
      <CoinList selection={selection} onChange={(next) => flip(next, social)} className="grid gap-px @[560px]:grid-flow-col @[560px]:grid-cols-2 @[560px]:grid-rows-5 @[560px]:gap-x-4 @[560px]:gap-y-1.5" />
      <div role="group" aria-label="Social Type" className="grid gap-1.5">
        <span aria-hidden="true" className="type-small !leading-5 text-mist">Social Type</span>
        <div className="grid grid-cols-4 gap-1.5">
          {LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={social === level}
              title={`Social Type ${level}`}
              onClick={() => flip(selection, social === level ? null : level)}
              className="grid min-h-11 place-items-center rounded-full bg-abyss/30 transition-[background-color,box-shadow] duration-150 hover:bg-sky/10 aria-pressed:bg-sky/20 aria-pressed:inset-ring aria-pressed:inset-ring-sky/60"
            >
              <SocialMark level={level} size="lg" />
            </button>
          ))}
        </div>
      </div>
      {tried && failed && failure}
      {/* Always in view, however short the screen. It covers the dialog's foot, so it carries the dialog's
          line on round it. Whole-pixel heights above keep the two lines one. While there is more to scroll to, what goes under it fades out. */}
      <div
        ref={foot}
        className={`sticky -bottom-(--foot) -mx-[26px] -mb-(--foot) flex items-center justify-between gap-3 bg-raised px-[26px] pt-3 pb-[max(12px,env(safe-area-inset-bottom))] inset-ring inset-ring-sky/30 before:pointer-events-none before:absolute before:inset-x-px before:bottom-full before:h-10 before:bg-linear-to-t before:from-raised before:to-transparent before:transition-opacity before:duration-150 group-data-[presentation=dialog]/dialog:rounded-b-[28px] ${more ? '' : 'before:opacity-0'}`}
      >
        <p role="status" className="min-w-0 text-sm/5 text-mist">
          {impossible && 'That code isn’t a possible type.'}
        </p>
        <span className="flex shrink-0 gap-2">
          <button type="button" className={`${button.ghost} !px-4`} onClick={() => onDone(false)}>
            Cancel
          </button>
          <button disabled={!type || busy} title={type ? undefined : 'Set every coin first'} className={`${button.primary} disabled:opacity-40`}>
            Save
          </button>
        </span>
      </div>
    </form>
  )
}
