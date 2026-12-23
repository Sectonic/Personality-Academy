import { useEffect, useId, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Input, InputClear, InputGroup } from '@ui-sdk/react/input'

import { CoinSwitch } from './ChartWorkspace'
import { COINS, settled } from './coins'
import type { Coin } from './coins'
import { ANIMALS } from './ops'
import { NAME_MAX, SOCIAL, STACK, chosenIn, labelOf, typesOf } from './search-filter'
import type { Filter, FilterId } from './search-filter'
import { Icon, Smooth } from './ui'

const TYPING_PAUSE = 250

// The field keeps what is being typed and passes it on at a pause. A name that arrives from outside,
// as when a link or Back changes the address, replaces it. The echo of what was just passed on does not.
function NameField({ name, onName }: { name?: string; onName: (name?: string) => void }) {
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
          if (event.key === 'Enter' && !event.nativeEvent.isComposing) pass(draft)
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
  show?: (option: T) => string
  name: (option: T) => string
  onChange: (value?: T) => void
}
// One choice of four, in the track the coin switches use. Pressing the chosen one again clears it.
function Pick<T extends string | number>({ label, options, value, implied, open = () => true, show = String, name, onChange }: PickProps<T>) {
  return (
    <div role="group" aria-label={label} className="grid grid-cols-[4.5rem_minmax(0,1fr)] items-center">
      <span aria-hidden="true" className="pl-5 text-sm/5 font-semibold text-mist">{label}</span>
      <div className="grid grid-cols-4 rounded-full bg-abyss/30 p-0.5">
        {options.map((option) => {
          const possible = open(option)
          const note = !possible ? 'Not possible with the other filters' : implied === option ? 'Follows from the other filters' : undefined
          return (
            <Button
              key={option}
              aria-label={name(option)}
              aria-pressed={value === option}
              title={note ?? name(option)}
              disabled={!possible}
              onClick={() => onChange(value === option ? undefined : option)}
              className={`h-11 rounded-full text-sm/5 font-semibold tabular-nums transition-colors duration-150 disabled:cursor-not-allowed ${value === option ? 'bg-ice text-abyss' : !possible ? 'text-haze/35' : implied === option ? 'bg-sky/20 text-ice' : 'text-mist hover:text-ice'}`}
            >
              {show(option)}
            </Button>
          )
        })}
      </div>
    </div>
  )
}

const Group = ({ title, children }: { title: string; children: ReactNode }) => (
  <section aria-label={title} className="grid gap-1">
    <h3 className="type-small pl-5 text-haze">{title}</h3>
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
}

// The name field, the filter panel, and one line saying what is on. An answer the other filters rule
// out cannot be pressed, and one they settle is tinted, just as on the Type Chart.
export function SearchFilters({ filter, total, open, onOpen, onChange, onClear, clears, toggle }: FiltersProps) {
  const id = useId()
  const chosen = chosenIn(filter)
  const matches = typesOf(filter)
  const set = (key: keyof Filter, value?: Filter[keyof Filter]) =>
    onChange((latest) => ({ ...latest, [key]: value }))
  const fits = (key: FilterId, value: string) => typesOf({ ...filter, [key]: value }).length > 0
  const drop = (key: FilterId) => {
    set(key)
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
      label={key === 'first' ? 'First' : 'Last'}
      options={STACK}
      value={filter[key]}
      implied={filter[key] || matches.some((t) => t.order[at] !== matches[0].order[at]) ? undefined : matches[0]?.order[at] as (typeof STACK)[number] | undefined}
      open={(option) => fits(key, option)}
      show={(option) => (key === 'last' ? `(${option})` : option)}
      name={(option) => `${ANIMALS[option].name} ${key}`}
      onChange={(value) => set(key, value)}
    />
  )

  return (
    <div role="search" aria-label="People" className="grid grid-cols-1 gap-3">
      <div className="flex gap-2">
        <NameField key={clears} name={filter.name} onName={(name) => set('name', name)} />
        <Button
          ref={toggle}
          aria-expanded={open}
          aria-controls={id}
          aria-label={chosen.length ? `Filters, ${chosen.length} on` : 'Filters'}
          onClick={() => onOpen(!open)}
          className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[15px]/5 font-semibold inset-ring transition-[background-color,color,scale,box-shadow] duration-150 ease-strong active:scale-96 ${open ? 'bg-sky/18 text-ice inset-ring-sky/40' : 'bg-sky/8 text-mist inset-ring-sky/14 hover:bg-sky/15 hover:text-ice'}`}
        >
          {/* The count takes the icon's place, so the button keeps its width. */}
          {chosen.length ? <span className="grid size-5 place-items-center rounded-full bg-ice text-xs/none font-bold text-abyss tabular-nums">{chosen.length}</span> : <Icon name="settings" />}
          Filters
        </Button>
      </div>
      <Smooth>
        <div className="grid grid-cols-1 gap-3">
          <div id={id} hidden={!open} className="surface-panel animate-word rounded-[26px] p-3 @[560px]:p-4">
            <div className="grid grid-cols-1 gap-x-6 gap-y-4 @[560px]:grid-cols-2">
              <div className="grid content-start gap-4">
                <Group title="Needs">{coins('Needs')}</Group>
                <Group title="Letters">{coins('Letters')}</Group>
                <Group title="Modality">{coins('Modality')}</Group>
              </div>
              <div className="grid content-start gap-4">
                <Group title="Animals">
                  {animal('first', 0)}
                  {animal('last', 3)}
                  {coins('Animals')}
                </Group>
                <Group title="Social Type">
                  <Pick label="Level" options={SOCIAL} value={filter.social} name={(level) => `Social Type ${level}`} onChange={(value) => set('social', value)} />
                </Group>
              </div>
            </div>
          </div>
          {(chosen.length > 0 || filter.name) && (
            <div className="flex min-h-11 flex-wrap items-center gap-x-2 gap-y-1">
              <p className="pr-1 text-sm/5 font-semibold text-ice tabular-nums">{total === undefined ? ' ' : `${total.toLocaleString('en')} ${total === 1 ? 'person' : 'people'}`}</p>
              {!open &&
                chosen.map((key) => (
                  <Button
                    key={key}
                    aria-label={`Remove ${labelOf(key, filter)}`}
                    onClick={() => drop(key)}
                    className="relative inline-flex min-h-9 items-center gap-1.5 rounded-full bg-sky/18 pr-2.5 pl-3 text-[13px]/5 font-semibold whitespace-nowrap text-ice inset-ring inset-ring-sky/40 transition-colors duration-150 after:absolute after:inset-x-0 after:-inset-y-1 hover:bg-sky/25"
                  >
                    {labelOf(key, filter)}
                    <Icon name="close" className="size-3.5 text-mist" />
                  </Button>
                ))}
              <Button onClick={onClear} className="ml-auto min-h-11 rounded-full px-3 text-sm/5 font-semibold text-sky transition-colors duration-150 hover:text-ice">
                Clear all
              </Button>
            </div>
          )}
        </div>
      </Smooth>
    </div>
  )
}
