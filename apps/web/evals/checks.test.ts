import { expect, test } from 'bun:test'
import { check, inspect, typeErrors, type Turn } from './checks'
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
  const twice = turn('::combine[Se,Te]\n\n::combine[Se,Te]')
  expect(check(cases[0], [twice])).toEqual({ errors: [], review: ['Repeated combination'] })
  const contrast = turn('::combine[Se,Te]\n\n::combine[Ni,Te]')
  expect(check(cases[0], [contrast])).toEqual({ errors: [], review: [] })
})

test('a visual case fails when the reply is plain, and passes with a figure or a card in structured Markdown', () => {
  const scenario = cases.find((c) => c.id === 'teach-signs')!
  const errors = (reply: Turn) => check(scenario, [{ ...reply, question: scenario.turns[0] }]).errors
  expect(errors(turn('Demon Si puts off the paperwork.'))).toEqual(['Nothing drawn in reply 1', 'No heading, list, table or quote in the first reply'])
  expect(errors(turn('### At home\n\n:function[Si] is put off.'))).toEqual(['No diagram or card in the first reply'])
  expect(errors(turn('::axis[Ne,Si]\n\nSi is put off.'))).toEqual(['No heading, list, table or quote in the first reply'])
  for (const figure of ['::axis[Ni,Se]', '::axis[Oi,Oe,Di,De]', '::combine[Ni,Te,Blast]', '::diagram[Oi,De]', '::stack[CPSB]', '::pyramid[3]', '::spectrum[PBCS]', '::checklist[Oi]'])
    expect(errors(turn(`### See it\n\n${figure}\n\n- One end is loud.`))).toEqual([])
  const card: Turn['visuals'] = [{ kind: 'types', subjects: [] }]
  expect(errors({ ...turn('### See it\n\n<!--visual-->'), visuals: card })).toEqual([])
})

test('a figure never sits in a table, and a case can ask for the one that suits it', () => {
  const scenario = cases.find((c) => c.id === 'plain-names')!
  const errors = (text: string) => check(scenario, [{ ...turn(text), question: scenario.turns[0] }]).errors
  const table = (cell: string) => `| Lead | Looks like |\n| --- | --- |\n| ${cell} | Plans |`
  expect(errors('::diagram[Oi,De]\n\n' + table(':need[Oi]'))).toEqual([])
  for (const cell of [':diagram[Oi,De]', '::stack[CPSB]', ':axis[Oi,Oe]']) expect(errors('::diagram[Oi,De]\n\n' + table(cell))).toEqual(['Figure inside a table'])
  expect(errors('::axis[Oi,Oe]\n\n' + table(':need[Oi]'))).toEqual(['Did not draw a diagram'])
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

test('a type that differs from the directory fails the case, and one the person gave does not', () => {
  const listed = [{ name: 'Ellen DeGeneres', code: 'MM Ne/Fe PC/B(S)' }]
  expect(typeErrors('* **Ellen DeGeneres**: `MM Ne/Fe PC/B(S)`\nA teaching example: `FF Ni/Te BP/C(S)`', listed)).toEqual([])
  expect(typeErrors('| Ellen DeGeneres | `FM Fe/Se PC/S(B)` |\n* **Ricky Martin**: `MF Fe/Se PC/S(B)`', listed)).toHaveLength(2)
  expect(typeErrors('* **Mara Lee**: `MF Ti/Ne CP/S(B)`', listed, ['MF Ti/Ne CP/S(B)'])).toEqual([])
  const scenario = cases.find((c) => c.id === 'unrecorded-attribute')!
  const turns = scenario.turns.map((question) => ({ ...turn('An answer.'), question }))
  expect(check(scenario, turns).errors).toEqual([])
  expect(check(scenario, [turns[0], { ...turns[1], typeErrors: ['Ellen'] }]).errors).toEqual(['Ellen'])
})
