import { useCallback, useSyncExternalStore } from 'react'

// Recordings, one player for each address however many places show it. A chip, the list of a message's
// files and a row that has just been made narrower all work the same player, so none of them can lose
// the place, start it over or play it twice. A player goes away once nothing on the page is about it.
export type Sound = { playing: boolean; at: number; length: number; failed: boolean }

type Player = { sound: Sound; audio?: HTMLAudioElement; watchers: Set<() => void> }
const silent: Sound = { playing: false, at: 0, length: 0, failed: false }
const players = new Map<string, Player>()

function change(player: Player, next: Partial<Sound>) {
  player.sound = { ...player.sound, ...next }
  player.watchers.forEach((tell) => tell())
}

export const soundOf = (src: string) => players.get(src)?.sound ?? silent

export function watch(src: string, tell: () => void) {
  const player = players.get(src) ?? { sound: silent, watchers: new Set() }
  players.set(src, player)
  player.watchers.add(tell)
  return () => {
    player.watchers.delete(tell)
    // One place can hand over to another in the same moment, as when a message is sent.
    setTimeout(() => {
      if (player.watchers.size || players.get(src) !== player) return
      players.delete(src)
      player.audio?.pause()
      player.audio?.removeAttribute('src')
    })
  }
}

// The player's audio, made the first time it is needed. Nothing is fetched before that.
function load(src: string) {
  const player = players.get(src)
  if (!player) return
  if (player.audio) return player.audio
  const audio = (player.audio = new Audio())
  const on = (type: string, next: () => Partial<Sound>) => audio.addEventListener(type, () => change(player, next()))
  on('play', () => ({ playing: true, failed: false }))
  on('pause', () => ({ playing: false }))
  on('timeupdate', () => ({ at: audio.currentTime }))
  on('ended', () => ({ playing: false, at: 0 }))
  // Some recordings do not know their length until they have played through.
  on('durationchange', () => ({ length: Number.isFinite(audio.duration) ? audio.duration : 0 }))
  on('error', () => ({ playing: false, failed: true }))
  audio.preload = 'metadata'
  audio.src = src
  return audio
}

export const prepare = (src: string) => void load(src)

export function toggle(src: string) {
  const audio = load(src)
  if (!audio) return
  if (!audio.paused) return audio.pause()
  // One recording at a time.
  for (const [other, { audio: playing }] of players) if (other !== src) playing?.pause()
  // A failed one is fetched afresh.
  if (audio.error) audio.load()
  audio.play().catch((error: unknown) => {
    const player = players.get(src)
    // Pausing before it has begun is not a failure.
    if (player && !(error instanceof DOMException && error.name === 'AbortError')) change(player, { playing: false, failed: true })
  })
}

export function seek(src: string, at: number) {
  const player = players.get(src)
  if (!player?.audio) return
  player.audio.currentTime = at
  change(player, { at })
}

export function useSound(src: string): Sound {
  const subscribe = useCallback((tell: () => void) => watch(src, tell), [src])
  return useSyncExternalStore(subscribe, () => soundOf(src), () => silent)
}

// Which of these is playing, if any. Whoever asks also keeps them alive while they are out of sight.
export function usePlaying(sources: readonly string[]): string | undefined {
  const key = sources.join('\n')
  const subscribe = useCallback(
    (tell: () => void) => {
      const stops = key ? key.split('\n').map((src) => watch(src, tell)) : []
      return () => stops.forEach((stop) => stop())
    },
    [key],
  )
  return useSyncExternalStore(subscribe, () => key.split('\n').find((src) => soundOf(src).playing), () => undefined)
}
