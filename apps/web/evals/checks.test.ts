import { expect, test } from 'bun:test'
import { check, inspect, type Turn } from './checks'
import { cases } from './cases'

function turn(text: string): Turn {
  return {
    question: cases[0].turns[0],
    text,
    visuals: [],
    steps: [],
    ok: true,
    recalled: 0,
    microUsd: 0,
    display: inspect(text),
  }
}

test('review the rendered example, without prescribing wording or punishing a helpful contrast', () => {
  const reply = turn('Try this.\n\n::combine[Se,Te]\n\n:animal[P] in action.')
  expect(check(cases[0], [reply])).toEqual({ errors: [], review: [] })
  const bad = turn('::combine[Se,Te]\n\n::combine[Se,Te]')
  expect(check(cases[0], [bad]).errors).toContain('Repeated Play pill in a single example')
  const contrast = turn('::combine[Se,Te]\n\n::combine[Ni,Te]')
  expect(check(cases[0], [contrast])).toEqual({ errors: [], review: [] })
})

test('flag invalid notation for review and fail missing output or tools against instructions', () => {
  expect(check(cases[0], [turn('::combine[Ni,Se]')]).review).toHaveLength(1)
  expect(check(cases[0], [turn('')]).errors).toContain('Empty reply')
  expect(check(cases[0], []).errors).toHaveLength(1)
  expect(check(cases[0], [turn('Here\n<!--visual-->')]).errors).toContain('Unmatched visual marker')
  const answer = { ...turn('A short explanation.'), steps: ['Searching the web'] }
  expect(check({ ...cases[0], noTools: true }, [answer]).errors).toContain('Unexpected lookup')
  expect(check(cases[0], [answer]).errors).toEqual([])
})
