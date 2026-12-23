import { useEffect, useRef, useState } from 'react'
import { Switch, SwitchThumb } from '@ui-sdk/react/switch'

import { CoinList } from './ChartWorkspace'
import { normalizeCode } from './codec'
import { matchesOf } from './coins'
import type { ParsedType } from './contracts'
import { SocialMark, TypeId } from './diagrams'
import { codeOf, fullCode } from './ops'
import { readDraft, savedType, useSavedType } from './saved-type'
import { button } from './ui'

const TRACK =
  'inline-flex shrink-0 items-center rounded-full bg-abyss/50 inset-ring inset-ring-sky/35 transition-[background-color,box-shadow] duration-150 data-checked:bg-sky data-checked:inset-ring-transparent'
const THUMB = 'block rounded-full bg-mist transition-[translate,background-color] duration-150 ease-strong data-checked:bg-abyss motion-reduce:transition-none'
const use = (on: boolean) => void savedType.edit({ action: 'use', use: on })

// Whether replies may use the saved type, one press from the composer. Nothing at all without a saved type.
export function TypePill({ className = '' }: { className?: string }) {
  const { saved } = useSavedType()
  if (!saved) return null
  // The switch's own hit area covers the whole pill, 44 tall.
  return (
    <label
      title={saved.use ? 'Replies can use your type' : 'Replies ignore your type'}
      className={`relative inline-flex min-h-[34px] max-w-full min-w-0 cursor-pointer items-center gap-2 rounded-full pr-3.5 pl-2 text-[13px]/5 font-semibold whitespace-nowrap inset-ring transition-[background-color,color,box-shadow] duration-150 select-none ${saved.use ? 'bg-sky/15 text-ice inset-ring-sky/40' : 'bg-transparent text-haze inset-ring-sky/14 hover:text-mist'} ${className}`}
    >
      <Switch checked={saved.use} onCheckedChange={use} aria-label="Use my type in chat" className={`${TRACK} h-[18px] w-[30px] after:absolute after:inset-x-0 after:-inset-y-[5px]`}>
        <SwitchThumb className={`${THUMB} size-3 translate-x-[3px] data-checked:translate-x-[15px]`} />
      </Switch>
      My type
      <span className={`truncate font-mono font-medium tracking-[-0.02em] max-[359.98px]:hidden ${saved.use ? 'text-mist' : 'opacity-70'}`}>{codeOf(saved.type)}</span>
    </label>
  )
}

const failure = <p role="alert" className="text-sm text-coral">Couldn’t save that. Please try again.</p>

export function TypeSettings({ onChoose }: { onChoose: () => void }) {
  const { saved, status, failed } = useSavedType()
  return (
    <section aria-label="Your type" className="grid gap-3 border-t border-sky/15 pt-4">
      <div>
        <p className="type-small text-mist">Your type</p>
        {saved ? (
          <div className="mt-1 flex flex-wrap items-center justify-between gap-x-3">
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
        ) : (
          <p className="mt-1 text-[15px]/6">Save your OPS type so chat can explain ideas in terms of it.</p>
        )}
      </div>
      {saved ? (
        <label className="flex cursor-pointer items-start justify-between gap-4">
          <span>
            <span className="block text-[15px]/6 font-semibold">Use my type in chat</span>
            <span id="use-type-note" className="mt-0.5 block text-sm/5 text-mist">
              On, replies can relate ideas to your type. Turn it off to ask neutrally, such as about other people or for practice.
            </span>
          </span>
          <Switch checked={saved.use} onCheckedChange={use} aria-label="Use my type in chat" aria-describedby="use-type-note" className={`${TRACK} mt-0.5 h-[26px] w-11`}>
            <SwitchThumb className={`${THUMB} size-[18px] translate-x-1 data-checked:translate-x-[22px]`} />
          </Switch>
        </label>
      ) : status === 'unavailable' ? (
        <button type="button" className={`${button.ghost} justify-self-start`} onClick={() => void savedType.load()}>
          Didn’t load. Try again
        </button>
      ) : (
        <button type="button" disabled={status === 'loading'} className={`${button.ghost} justify-self-start disabled:opacity-50`} onClick={onChoose}>
          Choose your type
        </button>
      )}
      {failed && failure}
    </section>
  )
}

const LEVELS = [1, 2, 3, 4] as const

// Type a code or flip the coins. Either one fills in the other.
export function TypeEditor({ onDone }: { onDone: () => void }) {
  const { saved, failed } = useSavedType()
  const [text, setText] = useState(saved ? fullCode(saved.type) : '')
  const [selection, setSelection] = useState(() => readDraft(text)?.selection ?? {})
  const [social, setSocial] = useState<ParsedType['social']>(saved?.type.social ?? null)
  const [busy, setBusy] = useState(false)
  const [tried, setTried] = useState(false)
  const field = useRef<HTMLInputElement>(null)
  // On a touch screen this would raise the keyboard over the coins.
  useEffect(() => {
    if (window.matchMedia('(hover: hover)').matches) field.current?.focus()
  }, [])

  const matches = matchesOf(selection)
  const readable = !text || !!readDraft(text)
  const type: ParsedType | null = matches.length === 1 && readable ? { ...matches[0], social } : null
  const flip = (next: typeof selection, level: ParsedType['social']) => {
    const left = matchesOf(next)
    setSelection(next)
    setSocial(level)
    setText(left.length === 1 ? fullCode({ ...left[0], social: level }) : '')
  }
  return (
    <form
      className="@container grid gap-4"
      onSubmit={async (event) => {
        event.preventDefault()
        if (!type || busy) return
        setBusy(true)
        setTried(true)
        if (await savedType.edit({ action: 'save', code: fullCode(type) })) onDone()
        else setBusy(false)
      }}
    >
      <label className="grid gap-2">
        <span className="type-small text-mist">Type code</span>
        <input
          ref={field}
          value={text}
          placeholder="MF Ti/Ne CP/S(B) #3"
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          maxLength={40}
          aria-invalid={!readable && normalizeCode(text).length >= 10}
          onChange={(event) => {
            setText(event.target.value)
            const draft = readDraft(event.target.value)
            if (!draft) return
            setSelection(draft.selection)
            setSocial(draft.social)
          }}
          className="min-h-12 w-full min-w-0 rounded-2xl bg-abyss px-4 font-mono text-base text-ice inset-ring inset-ring-sky/30 placeholder:text-haze focus-visible:inset-ring-2 focus-visible:inset-ring-sky focus-visible:outline-none aria-invalid:inset-ring-2 aria-invalid:inset-ring-coral"
        />
      </label>
      <CoinList selection={selection} onChange={(next) => flip(next, social)} className="grid gap-1" />
      <fieldset>
        <legend className="type-small text-mist">Social Type, if you know it</legend>
        <div className="mt-2 grid grid-cols-4 gap-1.5">
          {LEVELS.map((level) => (
            <button
              key={level}
              type="button"
              aria-pressed={social === level}
              onClick={() => flip(selection, social === level ? null : level)}
              className="grid min-h-11 place-items-center rounded-full bg-abyss/30 transition-[background-color,box-shadow] duration-150 hover:bg-sky/10 aria-pressed:bg-sky/20 aria-pressed:inset-ring aria-pressed:inset-ring-sky/60"
            >
              <SocialMark level={level} />
            </button>
          ))}
        </div>
      </fieldset>
      {tried && failed && failure}
      {/* Always in view, however short the screen: what will be saved, and the button that saves it. */}
      <div className="sticky -bottom-[26px] -mx-[26px] -mb-[26px] flex items-center justify-between gap-3 border-t border-sky/15 bg-raised px-[26px] py-3.5">
        <p role="status" className="min-w-0 text-sm/5 text-mist">
          {!readable && normalizeCode(text).length >= 10 ? 'That code isn’t a possible type.' : type ? 'Ready to save.' : 'Set every coin to save.'}
        </p>
        <span className="flex shrink-0 gap-2">
          <button type="button" className={`${button.ghost} !px-4`} onClick={onDone}>
            Cancel
          </button>
          <button disabled={!type || busy} className={`${button.primary} disabled:opacity-40`}>
            Save
          </button>
        </span>
      </div>
    </form>
  )
}
