import { useEffect } from 'react'
import { prepare, seek, toggle, useSound } from './sound'
import { Icon } from './ui'

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`

// Plays a recording where it stands. `roomy` is the list of a message's files, which shows the track
// and the length from the start. Elsewhere nothing is fetched until it is first played.
export function AudioPlayer({ src, name, label, roomy = false }: { src: string; name: string; label: string; roomy?: boolean }) {
  const { playing, at, length, failed } = useSound(src)
  const known = length > 0
  useEffect(() => {
    if (roomy) prepare(src)
  }, [roomy, src])
  const track = (at > 0 || playing || roomy) && (
    <input
      type="range"
      aria-label={`Position in ${name}`}
      aria-valuetext={known ? `${clock(at)} of ${clock(length)}` : clock(at)}
      min={0}
      max={known ? length : Math.max(at, 1)}
      step="any"
      value={at}
      disabled={!known}
      onChange={(event) => seek(src, Number(event.currentTarget.value))}
      // In a composer, Enter here would send the message.
      onKeyDown={(event) => event.key === 'Enter' && event.preventDefault()}
      // A sheet follows a finger. This one is moving the track.
      onPointerDown={(event) => event.stopPropagation()}
      onTouchStart={(event) => event.stopPropagation()}
      className={`audio-range min-w-0 flex-1 ${roomy ? 'audio-range-roomy' : ''}`}
    />
  )
  return (
    <>
      <button
        type="button"
        aria-label={`${playing ? 'Pause' : 'Play'} ${name}`}
        onClick={() => toggle(src)}
        className={`relative grid shrink-0 place-items-center rounded-full bg-sky/15 text-ice transition-[background-color,scale] duration-150 ease-strong after:absolute after:-inset-1.5 hover:bg-sky/25 active:scale-96 ${roomy ? 'size-10' : 'size-9'}`}
      >
        <Icon name={playing ? 'pause' : 'play'} />
      </button>
      <span className="grid min-w-0 flex-1">
        <span className={`truncate ${roomy ? 'text-ice' : ''}`} title={name}>{name}</span>
        <span className={`flex items-center gap-2 text-xs/4 text-haze tabular-nums ${roomy ? 'h-5' : 'h-4'}`}>
          {failed ? (
            <span role="status" className="text-coral">Can’t play here</span>
          ) : track ? (
            <>
              {track}
              {roomy && known ? `${clock(at)} / ${clock(length)}` : clock(at)}
            </>
          ) : (
            label
          )}
        </span>
      </span>
    </>
  )
}
