import { useEffect, useRef, useState } from 'react'
import { accountLink, oauthError, post } from './account'
import { DISCORD } from './community'
import type { DiscordAccount, DiscordProblem } from './contracts'
import { discordLimit } from './limits'
import { chat } from './threads'
import { DiscordMark, Icon, button } from './ui'

const problems: Record<DiscordProblem, string> = {
  reconnect: 'Discord didn’t accept your connection. Reconnect it, or try again in a few minutes.',
  busy: 'Discord isn’t answering right now. Try again in a minute.',
  wait: 'We just checked. Give it a few seconds, then try again.',
}

type Actions = { busy: boolean; onConnect: () => void; onCheck: () => void; onUnlink: () => void }

// The picture sits over the Discord mark, which shows when there is none or it no longer loads.
function Avatar({ src }: { src: string | null }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className="relative grid size-11 shrink-0 place-items-center overflow-hidden rounded-full bg-sky/12 text-sky">
      <DiscordMark />
      {src && !broken && <img src={src} alt="" referrerPolicy="no-referrer" onError={() => setBroken(true)} className="absolute inset-0 size-full object-cover" />}
    </span>
  )
}

const compact = ' !px-4'

export function DiscordDetails({ account, problem, busy, onConnect, onCheck, onUnlink }: { account: DiscordAccount; problem?: DiscordProblem } & Actions) {
  if (account.standing === 'unlinked')
    return (
      <>
        <p className="text-sm/6 text-balance text-mist">Unlock {discordLimit} messages/day when you’re in the PA server.</p>
        <button disabled={busy} className={button.primary + ' justify-self-start'} onClick={onConnect}>
          <DiscordMark />
          Connect Discord
        </button>
      </>
    )
  const verified = account.standing === 'verified'
  return (
    <>
      <div className="flex min-w-0 items-center gap-3">
        <Avatar key={account.avatar} src={account.avatar} />
        {/* The status sits opposite a short name and moves under one that needs the width. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="line-clamp-2 min-w-0 font-semibold [overflow-wrap:anywhere]">{account.name ?? 'Discord'}</p>
          <span className={`type-small inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 ${verified ? 'bg-sky/15 text-sky' : 'bg-sky/8 text-mist'}`}>
            {verified && <Icon name="check" className="size-3.5" />}
            {verified ? 'In server' : account.absent ? 'Not in server' : 'Not confirmed'}
          </span>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {problem === 'reconnect' ? (
          <button disabled={busy} className={button.primary + compact} onClick={onConnect}>
            Reconnect
          </button>
        ) : (
          !verified && (
            <a href={DISCORD} target="_blank" rel="noopener noreferrer" className={button.primary + compact}>
              Join server
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          )
        )}
        <button disabled={busy} className={button.ghost + compact} onClick={onCheck}>
          {busy ? 'Checking…' : verified ? 'Re-check membership' : 'Re-check'}
        </button>
        {account.removable && (
          <button disabled={busy} className={button.link + ' px-2'} onClick={onUnlink}>
            Disconnect
          </button>
        )}
      </div>
      {!account.removable && (
        <p className="type-small text-haze">
          <a className="font-semibold text-sky hover:underline" href={accountLink('forgot')}>
            Set a password
          </a>{' '}
          to disconnect. Discord is your only login.
        </p>
      )}
    </>
  )
}

async function readAccount(): Promise<DiscordAccount> {
  const response = await fetch('/api/auth/discord', { cache: 'no-store' })
  if (!response.ok) throw Error('unavailable')
  return (await response.json()).account
}

const failed = 'That didn’t work. Please try again in a moment.'

// `error` is the code Discord or the server sent back after an attempt to connect.
export function DiscordCard({ error }: { error?: string }) {
  const [account, setAccount] = useState<DiscordAccount>()
  const [problem, setProblem] = useState<DiscordProblem>()
  const [note, setNote] = useState(() => oauthError(error))
  const [busy, setBusy] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const show = (next: { account: DiscordAccount; problem?: DiscordProblem }) => {
    setAccount(next.account)
    setProblem(next.problem)
    if (next.problem) setNote(problems[next.problem])
  }
  useEffect(() => {
    readAccount().then(setAccount, () => setNote(failed))
  }, [])
  async function run(action: () => Promise<void>) {
    setBusy(true)
    setNote('')
    try {
      await action()
    } catch {
      setNote(failed)
    } finally {
      setBusy(false)
    }
  }
  const change = (path: string) =>
    run(async () => {
      show(await post(path))
      // The button that was pressed may be gone. Keep the keyboard in this section.
      heading.current?.focus()
      void chat.refreshUsage()
    })
  return (
    <section aria-labelledby="discord-settings" className="grid gap-3 border-t border-sky/15 pt-4">
      <h3 ref={heading} tabIndex={-1} id="discord-settings" className="type-small text-mist outline-none">
        Discord
      </h3>
      {account ? (
        <DiscordDetails
          account={account}
          problem={problem}
          busy={busy}
          onConnect={() =>
            run(async () => {
              const { url } = await post('link-social', { back: location.pathname })
              if (!url) throw Error('unavailable')
              location.assign(url)
            })
          }
          onCheck={() => change('discord/check')}
          onUnlink={() => change('discord/unlink')}
        />
      ) : note === failed ? (
        <button className={button.ghost + ' justify-self-start'} onClick={() => run(async () => setAccount(await readAccount()))}>
          Try again
        </button>
      ) : (
        <div aria-hidden="true" className="h-24 animate-pulse rounded-2xl bg-sky/8 motion-reduce:animate-none" />
      )}
      <p role="status" className="text-sm text-mist empty:hidden">
        {note}
      </p>
    </section>
  )
}
