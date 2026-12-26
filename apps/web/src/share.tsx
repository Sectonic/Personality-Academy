import { OriginLabel } from './ChatDetails'
import { MessageView } from './chat'
import type { Snapshot } from './sharing'
import { Brand, button } from './ui'

const PAGE =
  'flex min-h-dvh flex-col bg-linear-[180deg,var(--color-night)_0,var(--color-abyss)_900px] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] text-ice'

function Top() {
  return (
    <header className="mx-auto flex h-[68px] w-full max-w-[800px] items-center justify-between gap-3 px-5 pt-[env(safe-area-inset-top)]">
      <a href="/" aria-label="Personality Academy, home" className="flex min-h-11 min-w-11 items-center">
        <Brand compact className="text-lg/6" />
      </a>
      <a href="/app" className={button.ghost}>
        Open app
      </a>
    </header>
  )
}

// A shared chat, for anyone with its link. It is the same conversation the owner saw, drawn by the
// same renderer, and it is only for reading: no composer, no retry, nothing that writes or that
// belongs to the owner. Cards still work, since looking through a search or turning a card over
// changes nothing for anyone else.
export function SharedConversation({ snapshot }: { snapshot: Snapshot }) {
  return (
    <div className={PAGE}>
      <Top />
      <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col px-5 pt-6 pb-16">
        <p className="type-small text-haze">
          Shared on{' '}
          <time dateTime={snapshot.createdAt}>
            {new Date(snapshot.createdAt).toLocaleDateString('en-US', { dateStyle: 'long', timeZone: 'UTC' })}
          </time>
        </p>
        <h1 className="type-h2 mt-1.5 [overflow-wrap:anywhere]">{snapshot.title || 'A shared chat'}</h1>
        <div className="mt-8 grid gap-[22px]">
          {snapshot.messages.map((message, index) => (
            <div key={message.id} className="grid min-w-0">
              {!index && snapshot.entry && <OriginLabel origin={snapshot.entry} />}
              {(index > 0 || snapshot.entry?.place !== 'Lesson') && <MessageView message={message} fresh={false} readOnly />}
            </div>
          ))}
        </div>
        {/* Pushed to the foot of the screen under a short chat. Under a long one it follows at a comfortable distance. */}
        <div className="mt-auto grid justify-items-center gap-3 pt-24 text-center">
          <p className="type-h3">Ask your own question</p>
          <a href="/app" className={button.primary}>
            Open Personality Academy
          </a>
        </div>
      </main>
    </div>
  )
}

// What a link shows once it has been taken back, or never existed.
export function SharedUnavailable() {
  return (
    <div className={`relative isolate ${PAGE}`}>
      <div aria-hidden="true" className="silk-ground top-0 -z-10" />
      <Top />
      <main className="mx-auto grid max-w-[520px] justify-items-center gap-3 px-5 pt-[16vh] pb-24 text-center">
        <h1 className="type-h2">This link no longer works</h1>
        <p className="type-lead">The chat it showed has been taken back by the person who shared it.</p>
        <a href="/app" className={`${button.primary} mt-3`}>
          Ask your own question
        </a>
      </main>
    </div>
  )
}
