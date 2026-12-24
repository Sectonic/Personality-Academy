import { expect, test } from 'bun:test'
import { allTypes, parseType } from './codec'
import { codeOf } from './ops'
import { history } from './transport'
import type { Thread } from './threads'

test('all 512 legal types round-trip with optional Social Type', () => {
  const types = allTypes()
  expect(types.size).toBe(512)
  for (const t of types.values()) {
    const code = codeOf(t)
    expect(parseType(code)).toEqual(t)
    expect(parseType(code.replaceAll(' ', '-') + ' #4')).toEqual({ ...t, social: 4 })
  }
  expect(parseType('MF Ti/Ti CP/S(B)')).toBeNull()
  expect(parseType('MF Ti/Ne BP/S(C)')).toBeNull()
  expect(parseType('MF Ti/Ne CP/S(B) #5')).toBeNull()
})

test('queued messages never leak ahead into a model turn and filters follow the conversation', () => {
  const thread: Thread = {
    id: 'a',
    title: 'first',
    busy: true,
    pinned: false,
    messages: [
      { role: 'user', text: 'first', id: '1', seq: 1, queued: false },
      {
        role: 'bot',
        text: 'found',
        id: '2',
        seq: 2,
        status: 'done',
        visual: { kind: 'results', page: { query: { first: 'Ni', second: 'Te' }, people: [], total: 0, next: null } },
      },
      { role: 'user', text: 'second', id: '3', seq: 3, queued: false },
      { role: 'user', text: 'third', id: '4', seq: 4, queued: false },
      { role: 'user', text: 'fourth', id: '5', seq: 5, queued: true },
      { role: 'bot', text: 'answer', id: '6', seq: 6, status: 'done' },
    ],
  }
  const turns = history(thread).messages
  expect(turns.map((m) => m.content.split('\n')[0])).toEqual(['first', 'found', 'second', 'answer', 'third'])
  expect(turns[1].content).toContain('"match":[{"anyOf":["Ni/Te"]}]')
})
