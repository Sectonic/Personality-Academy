import { expect, test } from 'bun:test'

import { TYPES } from './coins'
import { entryContext } from './entry'
import { codeOf } from './ops'
import { carry, dress, plain, runsOf } from './pills'
import type { Mark } from './pills'
import { lettersOff, nearestName } from './server/names'
import { pagination } from './server/people'
import { readQuery } from './server/read-query'
import { modelMessages } from './server/turn'
import { TRAITS, chipsOf, combine, readPlace, resolve } from './type-query'
import type { Wish } from './type-query'

// `!last_B 0.9` rules Blast last out, and the model was 0.9 sure.
const wishes = (...said: string[]): Wish[] =>
  said.map((one) => {
    const [key, p = '0.99'] = one.split(' ')
    return { id: key.replace('!', ''), not: key[0] === '!', p: Number(p) }
  })
const keys = (list: Wish[]) => list.map((w) => (w.not ? '!' : '') + w.id).sort()
const kept = (...said: string[]) => keys(combine(wishes(...said)).wishes)
const doubted = (...said: string[]) => keys(combine(wishes(...said)).doubts)
const codes = (...said: string[]) => resolve(wishes(...said)).types.map(codeOf)
const labels = (...said: string[]) => chipsOf(wishes(...said)).map((c) => (c.not ? 'not ' : '') + c.label)

test('every trait is had by someone, and no type has two of one slot', () => {
  expect(new Set(TRAITS.map((t) => t.id)).size).toBe(TRAITS.length)
  for (const a of TRAITS) {
    if (!a.fits) continue
    expect(TYPES.some(a.fits)).toBe(true)
    for (const b of TRAITS) if (a !== b && a.slot === b.slot && b.fits) expect([a.id, b.id, TYPES.filter((t) => a.fits!(t) && b.fits!(t)).length]).toEqual([a.id, b.id, 0])
  }
})

test('the sixteen Myers-Briggs types and the community words mean what the Academy means by them', () => {
  const having = (id: string) => TYPES.filter(TRAITS.find((t) => t.id === id)!.fits!)
  expect(TRAITS.filter((t) => t.slot === 'mbti').map((t) => having(t.id).length)).toEqual(Array(16).fill(32))
  // An INTJ leads with Ni and has Te, or as a Jumper Fi, for the other Savior.
  expect(new Set(having('INTJ').map((t) => t.saviors.join('/')))).toEqual(new Set(['Ni/Te', 'Ni/Fi']))
  expect(new Set(having('ENFP').map((t) => t.saviors.join('/')))).toEqual(new Set(['Ne/Fi', 'Ne/Te']))
  // FM Te/Se PC/S(B) saves its 1st and 3rd function, and is double activated on Fi, its 4th.
  const lizard = having('glass_lizard').map(codeOf)
  expect(lizard).toContain('FM Te/Se PC/S(B)')
  expect(lizard).not.toContain('MF Ni/Fi SB/P(C)')
  expect(having('jumper').map(codeOf)).toContain('FM Te/Se PC/S(B)')
  expect(having('double_Fi').map(codeOf)).toContain('FM Te/Se PC/S(B)')
})

test('what is said once becomes one filter, however many traits the model saw in it', () => {
  expect(kept('NT', 'N', 'T', 'last_B', 'demon_B', 'energy 0.8')).toEqual(['NT', 'last_B'])
  expect(kept('NT', '!last_B', '!demon_B 0.7')).toEqual(['!last_B', 'NT'])
  expect(kept('jumper', '!standard')).toEqual(['jumper'])
  // “not feelers” is not taken for a wish for thinkers.
  expect(kept('T 0.79', '!F 0.97', '!savior_Fi 0.78')).toEqual(['!F'])
  // “no feelers” rules out Fi leads too, but Feeling is what was said.
  expect(kept('!F 0.97', '!lead_Fi 0.93', '!second_Fe 0.95')).toEqual(['!F'])
  expect(kept()).toEqual([])
})

test('two that cannot be together are both kept, one of them to be believed only for words of its own', () => {
  // “sleep first and sleep last” means both, and “FM” does not mean feminine De. The words tell them apart.
  expect(kept('last_S', 'first_S 0.89', 'demon_S')).toEqual(['first_S', 'last_S'])
  expect(doubted('last_S', 'first_S 0.89')).toEqual(['first_S'])
  expect(doubted('FM', 'f_de 0.96')).toEqual(['f_de'])
  expect(codes('first_S', 'last_S')).toEqual([])
})

test('ruling out a Savior is not asking for its Demon', () => {
  // As the model answers “no savior Te”. A Te Demon only follows from it.
  expect(kept('!savior_Te 0.999', 'demon_Te 0.94', '!lead_Te 0.93')).toContain('!savior_Te')
  expect(doubted('!savior_Te 0.999', 'demon_Te 0.94', '!lead_Te 0.93')).toEqual(['demon_Te'])
  // Three of the four functions a Savior Decider can be are left: Fi, Fe and Ti.
  expect(codes('!savior_Te')).toHaveLength(384)
  expect(codes('demon_Te')).toHaveLength(128)
  // Both said outright: neither follows from the other's words, and the narrower one is the answer.
  expect(kept('INTJ 0.98', '!INFJ 0.99')).toEqual(['!INFJ', 'INTJ'])
})

test('filters hold together, and two for the same place are alternatives', () => {
  for (const code of codes('NT', '!last_B')) expect(code).not.toEndWith('(B)')
  expect(codes('NT', '!last_B').length + codes('NT', 'last_B').length).toBe(codes('NT').length)
  expect(codes('INTJ', 'INFJ')).toHaveLength(64)
  expect(codes('INTJ', 'INFJ', '!MM')).toHaveLength(48)
  // The second function and the second Animal are different places.
  expect(codes('FF', 'lead_Ni', 'second_Te', 'second_P', 'last_S')).toEqual(['FF Ni/Te BP/C(S)'])
  expect(codes('first_S', 'last_S')).toEqual([])
  expect(resolve(wishes('social_1', 'social_2')).social).toEqual([1, 2])
  expect(resolve(wishes('!social_4')).social).toEqual([1, 2, 3])
  expect(resolve(wishes('NT')).social).toEqual([])
})

test('parts of a code are one filter to look at', () => {
  expect(labels('NT', '!last_B')).toEqual(['NT', 'not Blast last'])
  expect(labels('lead_Ni', 'second_Te')).toEqual(['Ni/Te'])
  expect(labels('FF', 'lead_Ni', 'second_Te', 'second_P', 'last_S', 'social_2')).toEqual(['FF Ni/Te BP/C(S)', 'Social Type 2'])
  expect(labels('first_C', 'second_P')).toEqual(['Consume first', 'Play second'])
  expect(chipsOf(wishes('lead_Ni', 'second_Te'))[0].keys).toEqual(['lead_Ni', 'second_Te'])
  expect(labels()).toEqual([])
})

test('an address keeps the query and the page, and nothing that is not real', () => {
  expect(readPlace({ q: ' nt blast last ', drop: 'NT', page: 2 })).toEqual({ q: 'nt blast last', page: 2 })
  expect(readPlace({ q: 4 })).toEqual({ q: '4' })
  expect(readPlace({ page: -1, lead: 'Observer' })).toEqual({})
  expect(readPlace({ q: 'a'.repeat(900) }).q).toHaveLength(200)
})

test('the people API takes the filters that exist and no others', () => {
  const sent = (list: object[]) => pagination.safeParse({ query: {}, wishes: list }).success
  expect(sent([{ id: 'NT', not: false }, { id: 'last_B', not: true }])).toBe(true)
  expect(sent([{ id: 'boss', not: false }])).toBe(false)
  expect(sent([{ id: 'NT' }])).toBe(false)
})

test('a name a letter or two off finds the person, and a strange one is left alone', () => {
  const names = ['Keanu Reeves', 'Will Smith', 'Beyoncé Knowles']
  expect(lettersOff('reevs', 'reeves')).toBe(1)
  expect(lettersOff('kaenu', 'keanu')).toBe(1)
  expect(nearestName('keanu reevs', names)).toBe('Keanu Reeves')
  expect(nearestName('beyonce', names)).toBe('beyonce')
  expect(nearestName('smth', names)).toBe('Smith')
  expect(nearestName('gandalf', names)).toBe('gandalf')
})

test('without a key a query is still looked up as a name', async () => {
  const key = process.env.GEMINI_API_KEY
  delete process.env.GEMINI_API_KEY
  try {
    expect(await readQuery('will smith', new AbortController().signal)).toEqual({ wishes: [], name: { text: 'will smith', words: [0, 1] }, ask: false, reduced: true })
  } finally {
    if (key !== undefined) process.env.GEMINI_API_KEY = key
  }
})

const upTo = (letters: number) => (text: string) => text.length <= letters
const MARKS: Mark[] = [{ key: 'NT', not: false, words: [0] }, { key: '!last_B', not: true, words: [1, 2, 3] }]
const pillsIn = (text: string, marks: readonly Mark[]) => runsOf(text, marks).flatMap(({ text, mark }) => (mark ? [`${mark.key}: ${plain(text)}`] : []))

test('neighbouring words of one filter are one pill', () => {
  expect(pillsIn('nt not blast last', MARKS)).toEqual(['NT: nt', '!last_B: not blast last'])
  expect(pillsIn('why are jumpers hard to type?', [{ key: 'jumper', not: false, words: [2] }])).toEqual(['jumper: jumpers'])
  expect(pillsIn('blast is last', [{ key: 'last_B', not: false, words: [0, 2] }])).toEqual(['last_B: blast', 'last_B: last'])
  expect(pillsIn('', MARKS)).toEqual([])
})

test('the room round a pill never moves a letter, and typed text comes back as it was', () => {
  const jumpers: Mark[] = [{ key: 'jumper', not: false, words: [2] }]
  for (const [text, marks] of [['nt not blast last', MARKS], ['nt not blast last ', MARKS], [' nt  not blast last', MARKS], ['why are jumpers hard to type?', jumpers], ['why are jumpers ', jumpers], ['', MARKS]] as const) {
    const dressed = dress(text, marks, upTo(24))
    expect(dressed).toHaveLength(text.length)
    expect(plain(dressed)).toBe(text)
    // Doing it again changes nothing, or the field would be written to for ever.
    expect(dress(dressed, marks, upTo(24))).toBe(dressed)
  }
  expect(dress('nt not blast last', MARKS, upTo(24))).toBe('nt\u2003not\u00a0blast\u00a0last')
  // A pill too long for one line may break.
  expect(dress('nt not blast last', MARKS, upTo(8))).toBe('nt\u2003not blast last')
  expect(dress('why are jumpers hard', jumpers, upTo(24))).toBe('why are\u2002jumpers\u2002hard')
  expect(dress('nt blast', [], upTo(24))).toBe('nt blast')
})

test('editing keeps the pills of the words left alone, and takes away the one that was changed', () => {
  const read = { q: 'nt not blast last', marks: MARKS }
  const after = (text: string) => pillsIn(text, carry(read, text))
  expect(after('nt not blast last j')).toEqual(['NT: nt', '!last_B: not blast last'])
  expect(after('all nt not blast last')).toEqual(['NT: nt', '!last_B: not blast last'])
  expect(after('nt blast last')).toEqual(['NT: nt'])
  expect(after('nf not blast last')).toEqual(['!last_B: not blast last'])
  expect(after('nt and not blast last')).toEqual(['NT: nt', '!last_B: not blast last'])
  expect(after('')).toEqual([])
})

test('a question taken to a chat brings the filters in words, with a search that repeats them', () => {
  const about = (said: Wish[], name?: string) => {
    const entry = entryContext.parse({ kind: 'search', page: 1, people: ['Jo A'], total: 4, asked: { q: 'typed words', wishes: said.map(({ id, not }) => ({ id, not })), ...(name && { name }) } })
    const words = String(modelMessages([{ role: 'user', content: 'What do these people share?' }], entry)[0].content)
    return JSON.parse(words.slice(words.indexOf('{'), words.indexOf('\n\nQuestion'))).filters
  }
  // Leading with Ni and Blast last leaves one Animal order.
  expect(about(wishes('lead_Ni', 'last_B'), 'jo')).toMatchObject({ typed: 'typed words', name: 'jo', wanted: ['Ni lead', 'Blast last'], ruledOut: [], searchPeople: { name: 'jo', first: 'Ni', animals: 'SCPB' }, exact: true })
  // The assistant's own search cannot rule anything out, and says it is broader.
  expect(about(wishes('NT', '!last_B'))).toMatchObject({ wanted: ['NT'], ruledOut: ['Blast last'], exact: false })
})
