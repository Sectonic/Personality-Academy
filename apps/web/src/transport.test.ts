import { expect, test } from 'bun:test'
import { parseType } from './codec'
import type { Profile } from './contracts'
import { displayed, history } from './transport'
import type { Visual } from './script'

const person = (name: string, code: string): Profile => {
  const type = parseType(code)!
  return { id: name.length, name, code: code.replace(/ #\d$/, ''), type, photo: 'https://example.test/private.jpg', links: [{ name: 'Wiki', url: 'https://example.test' }], source: 'archive' }
}
const ellen = person('Ellen DeGeneres', 'MM Ne/Fe PC/B(S)')
const neil = person('Neil Patrick Harris', 'MF Ni/Ti SC/P(B) #3')
const said = {
  ellen: { name: 'Ellen DeGeneres', code: 'MM Ne/Fe PC/B(S)', social: null },
  neil: { name: 'Neil Patrick Harris', code: 'MF Ni/Ti SC/P(B)', social: 3 },
}
const pole = (low: number, best: number) => ({ low, high: low, best, worst: best, total: 512, bins: [3] })
const chart = { title: 'Families', dimension: 'family', labels: ['NF', 'ST'], series: [{ label: 'Everyone', total: 10, counts: [6, 4] }], ranked: true, ranks: [1, 2] }

// One entry for each kind. A kind without one does not compile.
const cards: { [K in Visual['kind']]: [Extract<Visual, { kind: K }>, unknown] } = {
  results: [{ kind: 'results', page: { query: { name: 'e' }, total: 9, people: [ellen, neil], next: 2 } }, { query: { name: 'e' }, total: 9, people: [said.ellen, said.neil] }],
  types: [{ kind: 'types', subjects: [{ kind: 'person', person: neil }, { kind: 'type', type: ellen.type! }, { kind: 'animals', order: 'CPBS' }] }, [said.neil, { code: ellen.code, social: null }, { order: 'CP/B(S)' }]],
  profile: [{ kind: 'profile', person: neil }, said.neil],
  pair: [{ kind: 'pair', people: [ellen, neil] }, { people: [said.ellen, said.neil] }],
  diagram: [{ kind: 'diagram', type: neil.type! }, { code: neil.code, social: 3 }],
  analytics: [{ kind: 'analytics', chart }, chart],
  spectra: [
    { kind: 'spectra', rows: [{ left: 'Organize', right: 'Gather', points: [{ label: 'Neil Patrick Harris', low: 20, high: 20, leftPole: pole(80, 100), rightPole: pole(20, 410) }, { label: 'Old', low: 1, high: 9 }] }] },
    [{ left: 'Organize', right: 'Gather', points: [{ label: 'Neil Patrick Harris', low: 20, high: 20, Organize: { percent: [80, 80], rank: [100, 100], of: 512 }, Gather: { percent: [20, 20], rank: [410, 410], of: 512 } }, { label: 'Old', low: 1, high: 9 }] }],
  ],
  practice: [
    { kind: 'practice', exercise: { clues: [{ text: 'Asks around', prompted: false }], steps: [{ clue: 0, question: 'Which need?', options: ['Di', 'De'], answer: 'De', why: 'It is for the group.' }], read: 'One clue is not a type.' } },
    { steps: [{ observation: 'Asks around', prompted: false, question: 'Which need?', options: ['Di', 'De'], answer: 'De', why: 'It is for the group.' }], read: 'One clue is not a type.' },
  ],
  webSources: [{ kind: 'webSources', links: [{ title: 'Interview', url: 'https://example.test/a' }], suggestions: ['<b>widget</b>'] }, { sources: [{ title: 'Interview', url: 'https://example.test/a' }] }],
  type: [{ kind: 'type', of: 'keanu-reeves' }, { name: 'Keanu Reeves', code: 'FF Ti/Se CS/P(B)', social: 4 }],
  compare: [{ kind: 'compare', a: 'will-smith', b: 'keanu-reeves' }, [{ name: 'Will Smith', code: 'MF Fe/Se PB/C(S)', social: 2 }, { name: 'Keanu Reeves', code: 'FF Ti/Se CS/P(B)', social: 4 }]],
  people: [{ kind: 'people' }, { people: expect.arrayContaining([{ name: 'Ryan Gosling', code: 'FF Fi/Si SC/B(P)', social: 1 }]) }],
  stack: [{ kind: 'stack', order: 'CPSB' }, { order: 'CP/S(B)' }],
  spectrum: [{ kind: 'spectrum', order: 'SCBP' }, { order: 'SC/B(P)', energy: 'Position 1 of 16' }],
  case: [{ kind: 'case' }, { steps: expect.arrayContaining([expect.objectContaining({ question: 'And who is it for?', answer: 'For themselves' })]), read: expect.stringContaining('Consume') }],
}

for (const [kind, [visual, shown]] of Object.entries(cards))
  test(`a ${kind} card is remembered as it was shown`, () => {
    expect(displayed(visual)).toEqual(shown as object)
    expect(JSON.stringify(displayed(visual))).not.toMatch(/private\.jpg|widget/)
  })
test('the example type is remembered too', () => expect(displayed({ kind: 'type', of: 'example' })).toEqual({ code: 'MF Ti/Ne CP/S(B)', social: 3 }))

test('a long reply and all of its cards go with the next question, and a stopped turn does not', () => {
  const text = 'A long explanation. '.repeat(400)
  const runs = ['11111111-1111-4111-8111-111111111111', '22222222-2222-4222-8222-222222222222']
  const { messages } = history({
    id: crypto.randomUUID(), title: '', busy: false, pinned: false,
    messages: [
      { id: '1', seq: 1, role: 'user', text: 'Who?', queued: false },
      { id: '2', seq: 2, role: 'bot', text, status: 'done', run: runs[0], visuals: [cards.results[0], cards.stack[0]] },
      { id: '3', seq: 3, role: 'user', text: 'Never mind', queued: false },
      { id: '4', seq: 4, role: 'bot', text: 'Par', status: 'stopped', run: runs[1] },
      { id: '5', seq: 5, role: 'user', text: 'And the second one?', queued: false },
    ],
  })
  expect(messages.map(({ role, run }) => [role, run])).toEqual([['user', runs[0]], ['assistant', undefined], ['user', undefined]])
  const [answer, data] = messages[1].content.split('\nDisplayed: ')
  expect(answer).toBe(text)
  expect(JSON.parse(data)).toEqual([cards.results[1], cards.stack[1]])
})
