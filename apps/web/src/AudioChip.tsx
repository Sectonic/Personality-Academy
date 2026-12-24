import { useRef, useState } from 'react'
import { Icon } from './ui'

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

// A recording that plays where it stands. Nothing is fetched until it is first played.
export function AudioPlayer({ src, name, label }: { src: string; name: string; label: string }) {
  const audio = useRef<HTMLAudioElement>(null)
  const [playing, setPlaying] = useState(false)
  const [at, setAt] = useState(0)
  const [length, setLength] = useState(0)
  const [failed, setFailed] = useState(false)
  // Some recordings do not know their length until they have played through.
  const known = Number.isFinite(length) && length > 0
  const toggle = () => {
    const el = audio.current!
    if (el.paused) void el.play().then(() => setFailed(false), () => setFailed(true))
    else el.pause()
  }
  return (
    <>
      <button
        type="button"
        aria-label={`${playing ? 'Pause' : 'Play'} ${name}`}
        onClick={toggle}
        className="relative grid size-9 shrink-0 place-items-center rounded-full bg-sky/15 text-ice transition-[background-color,scale] duration-150 ease-strong after:absolute after:-inset-1.5 hover:bg-sky/25 active:scale-96"
      >
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <span className="grid min-w-0 flex-1">
        <span className="truncate" title={name}>{name}</span>
        <span className="flex h-4 items-center gap-2 text-xs/4 text-haze tabular-nums">
          {failed ? (
            <span role="status" className="text-coral">Can’t play here</span>
          ) : at || playing ? (
            <>
              <input
                type="range"
                aria-label={`Position in ${name}`}
                aria-valuetext={clock(at)}
                min={0}
                max={known ? length : Math.max(at, 1)}
                step="any"
                value={at}
                disabled={!known}
                onChange={(event) => {
                  const next = Number(event.currentTarget.value)
                  audio.current!.currentTime = next
                  setAt(next)
                }}
                // In a composer, Enter here would send the message.
                onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
                className="audio-range min-w-0 flex-1"
              />
              {clock(at)}
            </>
          ) : (
            label
          )}
        </span>
      </span>
      <audio
        ref={audio}
        src={src}
        preload="none"
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setAt(0)}
        onTimeUpdate={(event) => setAt(event.currentTarget.currentTime)}
        onDurationChange={(event) => setLength(event.currentTarget.duration)}
        onError={() => setFailed(true)}
      />
    </>
  )
}
