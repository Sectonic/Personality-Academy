import { afterEach, beforeEach, expect, test } from 'bun:test'
import { prepare, seek, soundOf, toggle, watch } from './sound'

// Just enough of an <audio> to be told what to do.
class FakeAudio extends EventTarget {
  static made: FakeAudio[] = []
  paused = true
  currentTime = 0
  duration = Number.NaN
  error: unknown = null
  src = ''
  preload = ''
  constructor() {
    super()
    FakeAudio.made.push(this)
  }
  say = (type: string) => this.dispatchEvent(new Event(type))
  async play() {
    this.paused = false
    this.say('play')
  }
  pause() {
    if (this.paused) return
    this.paused = true
    this.say('pause')
  }
  load() {}
  removeAttribute() {
    this.src = ''
  }
}
const real = globalThis.Audio
const stops: (() => void)[] = []
const show = (src: string) => {
  const stop = watch(src, () => {})
  stops.push(stop)
  return stop
}
const settle = () => new Promise((done) => setTimeout(done, 1))

beforeEach(() => {
  FakeAudio.made = []
  globalThis.Audio = FakeAudio as unknown as typeof Audio
})
afterEach(async () => {
  stops.splice(0).forEach((stop) => stop())
  await settle()
  globalThis.Audio = real
})

test('every place that shows a recording works one player, which outlives any of them but not all', async () => {
  const chip = show('a.mp3')
  expect(FakeAudio.made).toHaveLength(0)
  toggle('a.mp3')
  const [audio] = FakeAudio.made
  audio.duration = 60
  audio.say('durationchange')
  audio.currentTime = 12
  audio.say('timeupdate')
  // The list of files opens on the same recording, then the chip is squeezed out of the row.
  const list = show('a.mp3')
  prepare('a.mp3')
  chip()
  await settle()
  expect(FakeAudio.made).toHaveLength(1)
  expect(soundOf('a.mp3')).toEqual({ playing: true, at: 12, length: 60, failed: false })
  seek('a.mp3', 40)
  expect(audio.currentTime).toBe(40)
  expect(soundOf('a.mp3').at).toBe(40)
  // The composer hands its recording to the bubble in one moment, and it plays on.
  list()
  const bubble = show('a.mp3')
  await settle()
  expect(audio.paused).toBe(false)
  bubble()
  await settle()
  expect(audio.paused).toBe(true)
  expect(soundOf('a.mp3')).toEqual({ playing: false, at: 0, length: 0, failed: false })
})

test('one recording plays at a time, and each keeps its place', () => {
  show('a.mp3')
  show('b.mp3')
  toggle('a.mp3')
  seek('a.mp3', 9)
  toggle('b.mp3')
  expect([soundOf('a.mp3').playing, soundOf('b.mp3').playing]).toEqual([false, true])
  expect(soundOf('a.mp3').at).toBe(9)
  toggle('b.mp3')
  expect(soundOf('b.mp3').playing).toBe(false)
})

test('a recording that ends goes back to its start, and an endless length counts as unknown', () => {
  show('a.webm')
  toggle('a.webm')
  const [audio] = FakeAudio.made
  audio.duration = Infinity
  audio.say('durationchange')
  expect(soundOf('a.webm').length).toBe(0)
  seek('a.webm', 5)
  audio.say('ended')
  expect(soundOf('a.webm')).toMatchObject({ playing: false, at: 0 })
  audio.say('error')
  expect(soundOf('a.webm').failed).toBe(true)
})
