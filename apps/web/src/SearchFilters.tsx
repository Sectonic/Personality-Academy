import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'

import { CoinSwitch } from './ChartWorkspace'
import { COINS, settled } from './coins'
import type { Coin } from './coins'
import { SocialMark } from './diagrams'
import { ANIMALS } from './ops'
import { NAME_MAX, SOCIAL, STACK, chipsOf, chosenIn, typesOf } from './search-filter'
import type { Filter, FilterId } from './search-filter'
import type { Layout } from './layout-lab'
import { Icon, Smooth, button } from './ui'

const TYPING_PAUSE = 250

// The field keeps what is being typed and passes it on at a pause. A name that arrives from outside,
// as when a link or Back changes the address, replaces it. The echo of what was just passed on does not.
// `onEnter` is for what else Enter does once the name has been passed on.
function NameField({ name, onName, onEnter }: { name?: string; onName: (name?: string) => void; onEnter?: (field: HTMLInputElement) => void }) {
  const [draft, setDraft] = useState(name ?? '')
  const [sent, setSent] = useState(name)
  const [seen, setSeen] = useState(name)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  if (name !== seen) {
    setSeen(name)
    if (name !== sent) {
      setSent(name)
      setDraft(name ?? '')
    }
  }
  const pass = (value: string) => {
    clearTimeout(timer.current)
    const next = value.trim() || undefined
    setSent(next)
    onName(next)
  }
  return (
    <InputGroup className="flex h-11 min-w-0 flex-1 items-center rounded-full bg-sky/8 pl-3.5 text-haze inset-ring inset-ring-sky/14 transition-[background-color,box-shadow] duration-150 focus-within:inset-ring-2 focus-within:inset-ring-sky hover:bg-sky/12">
      <Icon name="search" />
      <Input
        value={draft}
        onValueChange={(value) => {
          setDraft(value)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => pass(value), TYPING_PAUSE)
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.nativeEvent.isComposing) return
          // Or the button that has the cursor next would take the same press.
          event.preventDefault()
          pass(draft)
          onEnter?.(event.currentTarget)
        }}
        aria-label="Search by name"
        placeholder="Search by name"
        maxLength={NAME_MAX}
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        enterKeyHint="search"
        className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base text-ice placeholder:text-haze focus-visible:outline-none"
      />
      <InputClear aria-label="Clear name" className="grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors duration-150 hover:text-ice">
        <Icon name="close" className="size-4" />
      </InputClear>
    </InputGroup>
  )
}

type PickProps<T extends string | number> = {
  label: string
  options: readonly T[]
  value?: T
  implied?: T
  open?: (option: T) => boolean
  // A picture keeps its own colours, so choosing it lights a ring instead of a white pill.
  picture?: boolean
  show: (option: T) => ReactNode
  name: (option: T) => string
  onChange: (value?: T) => void
}
// One choice of four, in the track the coin switches use. Pressing the chosen one again clears it.
function Pick<T extends string | number>({ label, options, value, implied, open = () => true, picture, show, name, onChange }: PickProps<T>) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-4 rounded-full bg-abyss/30 p-0.5">
      {options.map((option) => {
        const possible = open(option)
        const on = value === option
        const note = !possible ? 'Not possible with the other filters' : implied === option ? 'Follows from the other filters' : undefined
        const state = on ? (picture ? 'bg-sky/20 inset-ring-2 inset-ring-ice' : 'bg-ice text-abyss') : !possible ? 'text-haze/35' : implied === option ? 'bg-sky/20 text-ice' : picture ? 'hover:bg-sky/12' : 'text-mist hover:text-ice'
        return (
          <Button
            key={option}
            aria-label={name(option)}
            aria-pressed={on}
            title={note ?? name(option)}
            disabled={!possible}
            onClick={() => onChange(on ? undefined : option)}
            className={`grid h-11 min-w-0 place-items-center rounded-full text-sm/5 font-semibold transition-[background-color,color,box-shadow] duration-150 disabled:cursor-not-allowed @max-[320px]:text-[13px] ${state}`}
          >
            {show(option)}
          </Button>
        )
      })}
    </div>
  )
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="grid content-start gap-1.5">
    <h3 className="type-small pl-5 text-haze @max-[320px]:pl-4">{title}</h3>
    {children}
  </section>
)

type FiltersProps = {
  filter: Filter
  // How many people match, once known.
  total?: number
  open: boolean
  onOpen: (open: boolean) => void
  // Changes are made to the latest filter, since a name can still be on its way when a button is pressed.
  onChange: (change: (latest: Filter) => Filter) => void
  onClear: () => void
  // Goes up on every Clear all, for a new field: a name still being typed is dropped with the rest.
  clears: number
  // The button that opens the panel. The cursor goes to it when the button just pressed is removed.
  toggle: RefObject<HTMLButtonElement | null>
  layout?: Layout
  bar?: HTMLElement | null
}

const people = (n: number) => `${n.toLocaleString('en')} ${n === 1 ? 'person' : 'people'}`

// Layout A's name field and Filters button before the page has come to life, in the same place and size.
export const BarGhost = () => (
  <div aria-hidden="true" className="flex gap-2">
    <span className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full bg-sky/8 pl-3.5 text-haze inset-ring inset-ring-sky/14">
      <Icon name="search" />
      Search by name
    </span>
    <span className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-sky/8 px-4 text-[15px]/5 font-semibold text-mist inset-ring inset-ring-sky/14">
      <Icon name="settings" />
      Filters
    </span>
  </div>
)

// The name field, the filter panel, and one line saying what is on. An answer the other filters rule
// out cannot be pressed, and one they settle is tinted, just as on the Type Chart.
export function SearchFilters({ filter, total, open, onOpen, onChange, onClear, clears, toggle, layout, bar }: FiltersProps) {
  // Layout B counts the name as one more filter, and keeps its field in the panel.
  const folded = layout === 'b'
  const id = useId()
  const chosen = chosenIn(filter)
  const matches = typesOf(filter)
  const set = (key: keyof Filter, value?: Filter[keyof Filter]) =>
    onChange((latest) => ({ ...latest, [key]: value }))
  const fits = (key: FilterId, value: string) => typesOf({ ...filter, [key]: value }).length > 0
  const count = chosen.length + (folded && filter.name ? 1 : 0)
  const chips: { label: string; code?: boolean; ids: (keyof Filter)[] }[] = open ? [] : [...(folded && filter.name ? [{ label: filter.name, ids: ['name' as const] }] : []), ...chipsOf(filter)]
  const close = () => {
    onOpen(false)
    toggle.current?.focus({ preventScroll: true })
  }
  const drop = (ids: (keyof Filter)[]) => {
    onChange((latest) => ({ ...latest, ...Object.fromEntries(ids.map((id) => [id, undefined])) }))
    toggle.current?.focus()
  }

  const coins = (group: Coin['group']) =>
    COINS.filter((coin) => coin.group === group).map((coin) => (
      <CoinSwitch
        key={coin.id}
        coin={coin}
        value={filter[coin.id]}
        implied={filter[coin.id] ? undefined : settled(matches, coin)}
        open={coin.options.map((option) => fits(coin.id, option)) as [boolean, boolean]}
        onChange={(value) => set(coin.id, value)}
      />
    ))
  const animal = (key: 'first' | 'last', at: 0 | 3) => (
    <Pick
      label={`${key === 'first' ? 'First' : 'Last'} Animal`}
      options={STACK}
      value={filter[key]}
      implied={filter[key] || matches.some((t) => t.order[at] !== matches[0].order[at]) ? undefined : matches[0]?.order[at] as (typeof STACK)[number] | undefined}
      open={(option) => fits(key, option)}
      show={(option) => ANIMALS[option].name}
      name={(option) => `${ANIMALS[option].name} ${key}`}
      onChange={(value) => set(key, value)}
    />
  )

  const nameField = (
    <NameField
      key={clears}
      name={filter.name}
      onName={(name) => set('name', name)}
      // B shows what was found. A lets a touch keyboard go, which would cover it.
      onEnter={folded ? close : layout === 'a' ? (field) => matchMedia('(hover: hover)').matches || field.blur() : undefined}
    />
  )
  const label = folded ? 'Filter by name or type' : 'Filters'
  const filtersButton = (
    <Button
      ref={toggle}
      aria-expanded={open}
      aria-controls={id}
      aria-label={`${label}${count ? `, ${count} on` : ''}`}
      onClick={() => {
        onOpen(!open)
        // One press and the name can be typed. On a touch screen that would raise the keyboard over the panel.
        if (folded && !open && matchMedia('(hover: hover)').matches) requestAnimationFrame(() => document.getElementById(id)?.querySelector('input')?.focus({ preventScroll: true }))
      }}
      className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px]/5 font-semibold inset-ring transition-[background-color,color,scale,box-shadow] duration-150 ease-strong active:scale-96 ${open ? 'bg-sky/18 text-ice inset-ring-sky/40' : 'bg-sky/8 text-mist inset-ring-sky/14 hover:bg-sky/15 hover:text-ice'}`}
    >
      {/* The count takes the icon's place, so the button keeps its width. */}
      {count ? <span className="grid size-5 place-items-center rounded-full bg-ice text-xs/none font-bold text-abyss tabular-nums">{count}</span> : <Icon name="settings" />}
      {folded ? <><span className="@max-[300px]:hidden">{label}</span><span className="hidden @max-[300px]:inline">Filters</span></> : label}
    </Button>
  )
  const row = folded ? (
    <div className="flex items-center justify-between gap-3">
      <p className="text-[15px]/5 font-semibold whitespace-nowrap text-ice tabular-nums">{total === undefined ? '' : people(total)}</p>
      {filtersButton}
    </div>
  ) : (
    <div className="flex gap-2">
      {nameField}
      {filtersButton}
    </div>
  )

  return (
    <div role={layout === 'a' ? undefined : 'search'} aria-label={layout === 'a' ? undefined : 'People'} className="grid grid-cols-1 gap-3">
      {layout !== 'a' ? row : bar && createPortal(<div role="search" aria-label="People">{row}</div>, bar)}
      <Smooth>
        <div className="grid grid-cols-1 gap-3">
          <div id={id} hidden={!open} className="surface-panel animate-word rounded-[26px] p-3 pb-4 @[560px]:p-5">
            {folded && <div className="mb-4 flex">{nameField}</div>}
            {/* Each pair of groups has the same number of rows, so headings and tracks line up across. */}
            <div className="grid grid-cols-1 gap-x-5 gap-y-4 @[560px]:grid-cols-2">
              <Group title="Needs">{coins('Needs')}</Group>
              <Group title="Animals">{coins('Animals')}</Group>
              <Group title="First Animal">{animal('first', 0)}</Group>
              <Group title="Last Animal">{animal('last', 3)}</Group>
              <Group title="Letters">{coins('Letters')}</Group>
              <Group title="Modality">{coins('Modality')}</Group>
              <div className="@[560px]:col-span-2">
                <Group title="Social Type">
                  <Pick label="Social Type" options={SOCIAL} value={filter.social} picture show={(level) => <SocialMark level={level} />} name={(level) => `Social Type ${level}`} onChange={(value) => set('social', value)} />
                </Group>
              </div>
            </div>
            {folded && (
              <div className="mt-4 flex items-center justify-between gap-3 pl-5">
                <Button onClick={onClear} className={`${button.link} ${count ? '' : 'invisible'}`}>
                  Clear all
                </Button>
                <Button onClick={close} className={button.ghost}>
                  {total ? `Show ${people(total)}` : 'Done'}
                </Button>
              </div>
            )}
          </div>
          {(folded ? count > 0 && !open : chosen.length > 0 || filter.name) && (
            // The count and Clear all hold the two ends of one line. Chips sit between them where there is
            // room, wrapping among themselves, and otherwise take the line below.
            <div className="flex flex-wrap items-start gap-2">
              {!folded && <p className="text-sm/9 font-semibold text-ice tabular-nums">{total === undefined ? '\u00a0' : people(total)}</p>}
              {chips.length > 0 && (
                <div className={`flex min-w-0 flex-wrap gap-2 ${folded ? 'flex-1' : 'order-last basis-full'} ${chips.length === 1 ? '@[310px]:order-none @[310px]:flex-1' : '@[560px]:order-none @[560px]:flex-1'}`}>
                  {chips.map(({ label, code, ids }) => (
                    <Button
                      key={label}
                      aria-label={`Remove ${label}`}
                      onClick={() => drop(ids)}
                      className="relative inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky/18 pr-2.5 pl-3 text-[13px]/5 font-semibold whitespace-nowrap text-ice inset-ring inset-ring-sky/40 transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-sky/25"
                    >
                      {ids[0] === 'name' && <Icon name="search" className="size-3.5 text-mist" />}
                      {ids[0] === 'social' ? <SocialMark level={filter.social!} size="sm" /> : <span className={code ? 'font-mono font-medium tracking-[-0.02em]' : ids[0] === 'name' ? 'max-w-[20ch] truncate' : ''}>{label}</span>}
                      <Icon name="close" className="size-3.5 text-mist" />
                    </Button>
                  ))}
                </div>
              )}
              <Button onClick={onClear} className="relative ml-auto min-h-9 rounded-md text-sm/5 font-semibold text-sky transition-colors duration-150 after:absolute after:-inset-x-2 after:-inset-y-1 hover:text-ice">
                Clear all
              </Button>
            </div>
          )}
        </div>
      </Smooth>
    </div>
  )
}
