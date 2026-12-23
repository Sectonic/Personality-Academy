import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Button } from '@ui-sdk/react/button'
import { Textarea } from '@ui-sdk/react/textarea'

import { loadFile } from './attach'
import { accept, fileProblems, maxFiles } from './attachments'
import type { LoadedAttachment } from './attachments'
import { FileChips } from './FileChips'
import { messageMax } from './limits'
import { Icon, calm, round } from './ui'

type Props = {
  variant: 'hero' | 'inline'
  label: string
  // One hint, or a few examples shown in turn.
  placeholder: string | readonly string[]
  // Returns whether the text was taken, so the field only clears when it was.
  onSend: (text: string, files: readonly LoadedAttachment[]) => boolean
  busy?: boolean
  onStop?: () => void
  // Sits at the foot of the big composer, across from its button.
  tools?: ReactNode
}

// What the one button does right now. With nothing running it sends. While a reply is running it
// stops that reply, unless there is something to send: then it adds that to the queue.
export const actionOf = (busy: boolean, text: string, files = 0): 'send' | 'stop' | 'queue' => (!busy ? 'send' : text.trim() || files ? 'queue' : 'stop')

// How close a message is to the longest one that can be sent. Nothing is said until it is near.
const NEAR = messageMax * 0.8
const number = (n: number) => n.toLocaleString('en')
export function lengthNote(text: string): { over: boolean; count: string; advice: string } | null {
  const length = text.trim().length
  if (length < NEAR) return null
  const over = length > messageMax
  return {
    over,
    count: `${number(length)} / ${number(messageMax)}`,
    advice: over ? 'Too long to send. Shorten it, or attach it as a text file.' : 'Close to the longest message you can send.',
  }
}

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
  const [files, setFiles] = useState<readonly LoadedAttachment[]>([])
  const [reading, setReading] = useState(0)
  const [problem, setProblem] = useState('')
  const [over, setOver] = useState(false)
  const picker = useRef<HTMLInputElement>(null)
  const attach = async (chosen: readonly File[]) => {
    const room = Math.max(0, maxFiles - files.length - reading)
    const taken = chosen.slice(0, room)
    setProblem(chosen.length > room ? fileProblems.count : '')
    setReading((n) => n + taken.length)
    for (const file of taken) {
      try {
        const loaded = await loadFile(file)
        setFiles((all) => [...all, loaded])
      } catch (error) {
        setProblem(error instanceof Error ? error.message : fileProblems.read)
      }
      setReading((n) => n - 1)
    }
  }
  const action = actionOf(busy, text, files.length + reading)
  const length = lengthNote(text)
  const blocked = action !== 'stop' && (!!length?.over || reading > 0)
  const name = { send: hero ? 'Ask' : 'Send message', stop: 'Stop', queue: 'Add to queue' }[action]
  const attachButton = (
    <button type="button" aria-label="Attach images or text files" title="Attach images or text files" onClick={() => picker.current?.click()} className="grid size-11 shrink-0 place-items-center rounded-full text-mist transition-colors duration-150 hover:bg-sky/12 hover:text-ice">
      <Icon name="attach" />
    </button>
  )
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        // Enter in an empty field while a reply is running does nothing. It never stops the reply.
        if (action === 'stop') return
        if (!blocked && onSend(text, files)) {
          setText('')
          setFiles([])
          setProblem('')
        } else event.currentTarget.querySelector('textarea')?.focus()
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes('Files')) return
        event.preventDefault()
        setOver(true)
      }}
      onDragLeave={(event) => !event.currentTarget.contains(event.relatedTarget as Node | null) && setOver(false)}
      onDrop={(event) => {
        setOver(false)
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        void attach([...event.dataTransfer.files])
      }}
      data-drop={over || undefined}
      className={
        hero
          ? 'composer-surface composer-hero data-drop:[--fill:#1a3072] grid w-full max-w-[680px] rounded-[32px] py-2.5 pr-2.5 pl-[22px] text-left'
          : 'composer-surface data-drop:[--fill:#1a3072] grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-end gap-x-1 rounded-[28px] p-1.5 text-left'
      }
    >
      <input
        ref={picker}
        type="file"
        multiple
        hidden
        accept={accept}
        onChange={(event) => {
          void attach([...event.currentTarget.files!])
          // The same file can be chosen again after it is removed.
          event.currentTarget.value = ''
        }}
      />
      {(files.length > 0 || reading > 0) && (
        <FileChips files={files} onRemove={(at) => setFiles(files.filter((_, i) => i !== at))} className={`col-span-full ${hero ? 'pt-1.5 pr-2 pb-1' : 'p-1.5 pb-2'}`}>
          {reading > 0 && (
            <li role="status" className="flex h-12 items-center rounded-2xl bg-sky/8 px-4 text-[13px]/5 font-medium text-haze motion-safe:animate-pulse">
              Preparing
            </li>
          )}
        </FileChips>
      )}
      {!hero && attachButton}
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
        aria-invalid={length?.over || undefined}
        onPaste={(event) => {
          // Copied text can carry a picture of itself. Only a picture on its own is a file.
          const pasted = [...event.clipboardData.files]
          if (!pasted.length || event.clipboardData.types.includes('text/plain')) return
          event.preventDefault()
          void attach(pasted)
        }}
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
      {hero && <div className="-ml-3.5 flex min-w-0 items-center gap-1">{attachButton}{tools}</div>}
      <Button
        type={action === 'stop' ? 'button' : 'submit'}
        aria-label={name}
        title={name}
        data-action={action}
        disabled={blocked}
        onClick={action === 'stop' ? onStop : undefined}
        className={`relative grid min-h-11 shrink-0 place-items-center justify-self-end rounded-full bg-sky/8 inset-ring inset-ring-sky/30 transition-[color,scale] duration-150 ease-strong active:scale-96 disabled:pointer-events-none disabled:opacity-40 data-disabled:pointer-events-none data-disabled:opacity-40 ${round} ${action === 'stop' ? 'text-ice' : 'text-abyss'}`}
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
      {(problem || length) && (
        <div className={`type-small col-span-full flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 ${hero ? 'pt-2 pr-3 pb-1' : 'px-3.5 pt-1.5 pb-1'}`}>
          <p role="alert" className="text-coral empty:hidden">{problem}</p>
          {/* The words change only as the limit nears or passes, so they are read out just then. The count is not. */}
          {length && !problem && <p role="status" className={length.over ? 'text-coral' : 'text-haze'}>{length.advice}</p>}
          {length && <p className={`ml-auto font-semibold tabular-nums ${length.over ? 'text-coral' : 'text-mist'}`}>{length.count}</p>}
        </div>
      )}
    </form>
  )
}
