import { expect, test } from 'bun:test'
import { HERO, PLACES, viewOf } from './home'

test('Learn has its own address and no composer, and Home keeps the general prompt', () => {
  expect(viewOf('/app/learn')).toBe('learn')
  expect(HERO).not.toHaveProperty('learn')
  expect(HERO.home.title).toBe('What would you like to ask?')
  for (const { view, to } of PLACES) {
    expect(viewOf(to)).toBe(view)
    expect(viewOf(to + '/')).toBe(view)
  }
  expect(viewOf('/app/unrecognized')).toBe('home')
})
