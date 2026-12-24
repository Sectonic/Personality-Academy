import { afterAll, afterEach, beforeAll, expect, test } from 'bun:test'
import type { Window } from 'happy-dom'
import type { ReactNode } from 'react'
import type { Root } from 'react-dom/client'

import { SLACK, collapsed, modeFor } from './composer-mode'
import type { Mode } from './composer-mode'

const line = (width: number, room = 200) => ({ text: 'words', width, room })

test('a message is stacked as soon as it is wider than the compact line, or has a second line', () => {
  expect(modeFor('compact', line(200))).toBe('compact')
  expect(modeFor('compact', line(200.5))).toBe('stacked')
  expect(modeFor('compact', { text: 'a\nb', width: 10, room: 200 })).toBe('stacked')
  // A new line with nothing on it yet is a second line too.
  expect(modeFor('compact', { text: 'a\n', width: 10, room: 200 })).toBe('stacked')
  // Not laid out yet: nothing to go by.
  for (const mode of ['compact', 'stacked'] as const) expect(modeFor(mode, line(50, 0))).toBe(mode)
})

test('around the edge the mode holds still, and goes back only once the message is clearly shorter', () => {
  let mode: Mode = 'compact'
  const seen = [199, 201, 199, 201, 195, 201, 200 - SLACK + 1].map((width) => (mode = modeFor(mode, line(width))))
  expect(seen).toEqual(['compact', ...Array(6).fill('stacked')])
  expect(modeFor(mode, line(200 - SLACK))).toBe('compact')
})

test('the mode it gives is one it keeps, so measuring again never changes it', () => {
  for (const mode of ['compact', 'stacked', 'expanded'] as const)
    for (const text of ['', 'words', 'a\nb'])
      for (let width = 0; width <= 260; width += 0.5) {
        const next = modeFor(mode, { text, width, room: 200 })
        expect(modeFor(next, { text, width, room: 200 })).toBe(next)
      }
})

test('only the reader leaves the tall page, unless there is nothing left on it', () => {
  expect(modeFor('expanded', line(10))).toBe('expanded')
  expect(modeFor('expanded', line(900))).toBe('expanded')
  expect(collapsed(line(900))).toBe('stacked')
  expect(collapsed(line(10))).toBe('compact')
  for (const mode of ['compact', 'stacked', 'expanded'] as const) expect(modeFor(mode, { text: '', width: 0, room: 200 })).toBe('compact')
})

// The rest runs in a small stand-in for a browser. It draws nothing, so a letter is taken to be 10 wide
// and the compact line 200: twenty letters.
// Bun has its own of these, which would not fit the stand-in's elements.
const REPLACED = ['Event', 'CustomEvent', 'EventTarget', 'navigator']
let before: (readonly [string, PropertyDescriptor | undefined])[] = []
let page: Window
let root: Root | undefined
let act: typeof import('react').act

beforeAll(async () => {
  const { Window } = await import('happy-dom')
  page = new Window({ url: 'http://localhost/' })
  const own = page as unknown as Record<string, unknown>
  const names = [...Object.getOwnPropertyNames(page).filter((name) => !(name in globalThis)), ...REPLACED]
  before = [...names, 'IS_REACT_ACT_ENVIRONMENT'].map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)])
  for (const name of names) {
    const value = own[name]
    // Its functions only work called on the window. Its classes must stay as they are.
    const loose = typeof value === 'function' && /^[a-z]/.test(name)
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: loose ? (value as () => void).bind(page) : value })
  }
  Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', { configurable: true, value: true })
  const box = (left: number, right: number) => ({ left, right, width: right - left, top: 0, bottom: 0, height: 0, x: left, y: 0 }) as DOMRect
  Element.prototype.getBoundingClientRect = function (this: Element) {
    if (this.className === 'composer-tools') return box(0, 88)
    if (this.hasAttribute('data-action')) return box(296, 340)
    return box(0, this.className.includes('whitespace-pre') ? (this.textContent?.length ?? 0) * 10 : 0)
  }
  Element.prototype.animate = () => ({ cancel() {} }) as Animation
  ;({ act } = await import('react'))
})
afterEach(async () => {
  await act(async () => root?.unmount())
  root = undefined
  document.body.innerHTML = ''
})
afterAll(async () => {
  await page.happyDOM.close()
  for (const [name, own] of before)
    if (own) Object.defineProperty(globalThis, name, own)
    else delete (globalThis as Record<string, unknown>)[name]
})

async function composer(tools?: ReactNode, onSend: (text: string) => boolean = () => true) {
  const [{ createRoot }, { Composer }] = await Promise.all([import('react-dom/client'), import('./composer')])
  const place = document.body.appendChild(document.createElement('div'))
  await act(async () => (root = createRoot(place)).render(<Composer variant="inline" label="Message" placeholder="Ask a follow-up" onSend={onSend} tools={tools} />))
  const field = place.querySelector('textarea')!
  await act(async () => field.focus())
  const named = (name: string) => document.querySelector<HTMLElement>(`[aria-label="${name}"]`)
  return {
    field,
    named,
    mode: () => place.querySelector('form')!.dataset.mode,
    same: () => place.querySelector('textarea') === field,
    write: (text: string) =>
      act(async () => {
        // As a browser does it, so React hears of it.
        Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(field, text)
        field.dispatchEvent(new Event('input', { bubbles: true }))
      }),
    press: (name: string) => act(async () => named(name)!.click()),
    key: (key: string, on: Element = field, more: KeyboardEventInit = {}) => act(async () => void on.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...more }))),
  }
}

test('writing past the line and back keeps the very same field, its focus and its cursor', async () => {
  const { field, named, mode, same, write } = await composer()
  await write('a'.repeat(20))
  expect(mode()).toBe('compact')
  expect(named('Expand message box')).toBeNull()
  await write('a'.repeat(21))
  field.setSelectionRange(4, 9)
  expect(mode()).toBe('stacked')
  expect(named('Expand message box')).not.toBeNull()
  // Still within the slack.
  await write('a'.repeat(18))
  expect(mode()).toBe('stacked')
  await write('a'.repeat(17))
  expect(mode()).toBe('compact')
  expect(same()).toBe(true)
  expect(document.activeElement).toBe(field)
})

test('the button opens the tall page and closes it again, with the words and the selection as they were', async () => {
  const { field, named, mode, same, write, press } = await composer()
  await write('one\ntwo\nthree')
  field.setSelectionRange(2, 6)
  await press('Expand message box')
  expect(mode()).toBe('expanded')
  expect(named('Expand message box')).toBeNull()
  await press('Collapse message box')
  expect(mode()).toBe('stacked')
  expect([field.value, field.selectionStart, field.selectionEnd]).toEqual(['one\ntwo\nthree', 2, 6])
  expect(same()).toBe(true)
  expect(document.activeElement).toBe(field)
  // Closed on a message that now fits the line, the button is gone and the cursor is in the field.
  await press('Expand message box')
  await write('short')
  expect(mode()).toBe('expanded')
  await act(async () => named('Collapse message box')!.focus())
  await press('Collapse message box')
  expect(mode()).toBe('compact')
  expect(document.activeElement).toBe(field)
})

test('Escape closes the tall page, but an open menu first, and never text still being composed', async () => {
  const { ChatType } = await import('./MyType')
  const { named, mode, write, press, key } = await composer(<ChatType state="on" onSettings={() => {}} />)
  await write('one\ntwo')
  await key('Escape')
  expect(mode()).toBe('stacked')
  await press('Expand message box')
  const type = named('My type, on in this chat')!
  await press('My type, on in this chat')
  expect(type.getAttribute('aria-expanded')).toBe('true')
  await key('Escape', type)
  expect(type.getAttribute('aria-expanded')).toBe('false')
  expect(mode()).toBe('expanded')
  await key('Escape', undefined, { isComposing: true })
  expect(mode()).toBe('expanded')
  await key('Escape')
  expect(mode()).toBe('stacked')
})

test('clearing or sending goes back to one line, and a message that was not taken stays as it was', async () => {
  const sent: string[] = []
  let taken = false
  const { field, mode, same, write, press } = await composer(undefined, (text) => (sent.push(text), taken))
  await write('one\ntwo')
  await press('Expand message box')
  await write('')
  expect(mode()).toBe('compact')
  await write('one\ntwo')
  await press('Expand message box')
  await press('Send message')
  expect([mode(), field.value]).toEqual(['expanded', 'one\ntwo'])
  taken = true
  await press('Send message')
  expect([mode(), field.value]).toEqual(['compact', ''])
  expect(sent).toEqual(['one\ntwo', 'one\ntwo'])
  expect(same()).toBe(true)
})

test('the big composer has none of this', async () => {
  const [{ renderToStaticMarkup }, { Composer }] = await Promise.all([import('react-dom/server'), import('./composer')])
  const out = renderToStaticMarkup(<Composer variant="hero" label="Message" placeholder="Ask" onSend={() => true} />)
  expect(out).not.toMatch(/data-mode|message box|composer-dock/)
})
