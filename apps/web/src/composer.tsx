import { useEffect, useState, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Textarea } from '@ui-sdk/react/textarea'

import { Icon, calm, round } from './ui'

type Props = {
  variant: 'hero' | 'inline'
  label: string
  // One hint, or a few examples shown in turn.
  placeholder: string | readonly string[]
  // Returns whether the text was taken, so the field only clears when it was.
  onSend: (text: string) => boolean
  busy?: boolean
  onStop?: () => void
  // Sits at the foot of the big composer, across from its button.
  tools?: ReactNode
}

// What the one button does right now. With nothing running it sends. While a reply is running it
// stops that reply, unless there is something typed: then it adds what is typed to the queue.
export const actionOf = (busy: boolean, text: string): 'send' | 'stop' | 'queue' => (!busy ? 'send' : text.trim() ? 'queue' : 'stop')

const ACTION_ICON = 'col-start-1 row-start-1 transition-[opacity,scale] duration-150 ease-strong'

export function Composer({ variant, label, placeholder, onSend, busy = false, onStop, tools }: Props) {
  const [text, setText] = useState('')
  const hero = variant === 'hero'
  // Examples take turns, slowly: one fades out, the next fades in, in the same place. They hold still
  // while the field has the cursor or anything in it, and for a reader who asked for less motion.
  const examples = typeof placeholder === 'string' ? [placeholder] : placeholder
  const [shown, setShown] = useState({ list: examples, at: 0, out: false })
  if (shown.list !== examples && shown.list.join() !== examples.join()) setShown({ list: examples, at: 0, out: false })
  const [held, setHeld] = useState(false)
  const turning = examples.length > 1 && !held && !text
  useEffect(() => {
    if (!turning || calm()) return
    let swap = 0
    const turn = window.setInterval(() => {
      setShown((s) => ({ ...s, out: true }))
      swap = window.setTimeout(() => setShown((s) => ({ ...s, at: (s.at + 1) % s.list.length, out: false })), 320)
    }, 4800)
    return () => {
      window.clearInterval(turn)
      window.clearTimeout(swap)
      setShown((s) => (s.out ? { ...s, out: false } : s))
    }
  }, [turning, shown.list])
  const hint = examples[shown.at % examples.length]
  const type = hero ? 'pt-2.5 pb-1 text-lg/7' : 'py-[9px] text-base/[26px]'
  const action = actionOf(busy, text)
  const name = { send: hero ? 'Ask' : 'Send message', stop: 'Stop', queue: 'Add to queue' }[action]
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        // Enter in an empty field while a reply is running does nothing. It never stops the reply.
        if (action === 'stop') return
        if (onSend(text)) setText('')
        else event.currentTarget.querySelector('textarea')?.focus()
      }}
      className={
        hero
          ? 'composer-surface composer-hero grid w-full max-w-[680px] rounded-[32px] py-2.5 pr-2.5 pl-[22px] text-left'
          : 'composer-surface grid min-h-14 grid-cols-[minmax(0,1fr)_auto] items-end gap-2 rounded-[28px] py-1.5 pr-1.5 pl-5 text-left'
      }
    >
      <span className="relative grid min-w-0">
      {/* The hint the eye sees. The field keeps the same words as its own placeholder, unseen, so they are still read out. */}
      {!text && (
        <span aria-hidden="true" className={`pointer-events-none absolute inset-x-0 top-0 text-haze transition-[opacity,translate] duration-300 ease-strong ${hero ? 'line-clamp-2' : 'truncate'} ${type} ${shown.out ? 'translate-y-1 opacity-0' : ''}`}>
          {hint}
        </span>
      )}
      <Textarea
        aria-label={label}
        placeholder={hint}
        onFocus={() => setHeld(true)}
        onBlur={() => setHeld(false)}
        rows={hero ? 2 : 1}
        autoResize
        value={text}
        onValueChange={setText}
        onKeyDown={(event) => {
          // Enter sends where there is a real keyboard. On touch keyboards it stays a new line.
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing && matchMedia('(hover: hover)').matches) {
            event.preventDefault()
            event.currentTarget.form?.requestSubmit()
          }
        }}
        className={`max-h-[130px] w-full min-w-0 resize-none bg-transparent text-ice placeholder:text-transparent focus-visible:outline-none ${hero ? 'min-h-[70px]' : ''} ${type}`}
      />
      </span>
      {/* One button, one place, one size. Only as Stop is it not the form's submit, so stopping can
          never send, and sending can never stop. */}
      <div className={hero ? 'flex items-center justify-between gap-2' : 'contents'}>
      {hero && <div className="-ml-2.5 min-w-0">{tools}</div>}
      <Button
        type={action === 'stop' ? 'button' : 'submit'}
        aria-label={name}
        title={name}
        data-action={action}
        onClick={action === 'stop' ? onStop : undefined}
        className={`relative grid min-h-11 shrink-0 place-items-center justify-self-end rounded-full bg-sky/8 inset-ring inset-ring-sky/30 transition-[color,scale] duration-150 ease-strong active:scale-96 ${round} ${action === 'stop' ? 'text-ice' : 'text-abyss'}`}
      >
        {/* The white of Send and Queue fades out for Stop, over the quieter button beneath. */}
        <i aria-hidden="true" className={`absolute inset-0 rounded-full bg-linear-to-b from-white to-[#cfe3ff] shadow-[0_8px_26px_-8px_rgb(163_206_255/0.75),inset_0_1px_0_#fff] transition-opacity duration-150 ${action === 'stop' ? 'opacity-0' : ''}`} />
        <span aria-hidden="true" className="relative grid">
          {(['send', 'queue', 'stop'] as const).map((icon) => (
            <Icon key={icon} name={icon} className={`size-5 ${ACTION_ICON} ${icon === action ? '' : 'scale-75 opacity-0'}`} />
          ))}
        </span>
      </Button>
      </div>
    </form>
  )
}
