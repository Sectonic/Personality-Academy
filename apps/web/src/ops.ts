export type Letter = 'T' | 'N' | 'S' | 'F'
export type Fn = 'Ti' | 'Te' | 'Fi' | 'Fe' | 'Si' | 'Se' | 'Ni' | 'Ne'
export type Animal = 'S' | 'C' | 'B' | 'P'
export type Order = `${Animal}${Animal}${Animal}${Animal}`
export type Modality = 'MM' | 'MF' | 'FM' | 'FF'
export type Rank = 0 | 1 | 2 | 3

export type TypeSpec = {
  mod: Modality
  saviors: readonly [Fn, Fn]
  order: Order
  social: 1 | 2 | 3 | 4 | null
}

export const ANIMALS: Record<Animal, { name: string; parts: string; kind: 'Energy' | 'Info' }> = {
  S: { name: 'Sleep', parts: 'Oi + Di', kind: 'Energy' },
  C: { name: 'Consume', parts: 'Oe + Di', kind: 'Info' },
  B: { name: 'Blast', parts: 'Oi + De', kind: 'Info' },
  P: { name: 'Play', parts: 'Oe + De', kind: 'Energy' },
}

export const LETTERS: Record<Letter, string> = { T: 'Thinking', N: 'Intuition', S: 'Sensory', F: 'Feeling' }
export const RANKS = ['first', 'second', 'third', 'last'] as const

export const letterOf = (fn: Fn) => fn[0] as Letter
const isObserver = (fn: Fn) => fn[0] === 'N' || fn[0] === 'S'
const needOf = (fn: Fn) => (isObserver(fn) ? 'O' : 'D') + fn[1]

const flip: Record<string, string> = { N: 'S', S: 'N', T: 'F', F: 'T', i: 'e', e: 'i' }
export const demonOf = (fn: Fn) => (flip[fn[0]] + flip[fn[1]]) as Fn

const BY_NEEDS: Record<string, Animal> = { OiDi: 'S', OeDi: 'C', OiDe: 'B', OeDe: 'P' }

// "MF": the first letter is the sensory function's modality, the second is the De function's.
// The function across each axis takes the other one.
export function modalityOf(fn: Fn, mod: Modality): 'M' | 'F' {
  const other = (m: string) => (m === 'M' ? 'F' : 'M')
  if (fn[0] === 'S') return mod[0] as 'M' | 'F'
  if (fn[0] === 'N') return other(mod[0])
  return needOf(fn) === 'De' ? (mod[1] as 'M' | 'F') : other(mod[1])
}

export type Pair = { animal: Animal; rank: Rank; observer: Fn; decider: Fn; mods: string }

// The chart's four corners in drawing order (first, second, then each one's opposite, clockwise),
// and the Animal on each side between them: top, right, bottom, left.
export function chartOf(t: TypeSpec): { corners: readonly [Fn, Fn, Fn, Fn]; sides: readonly Pair[] } {
  const [a, b] = t.saviors
  const corners = [a, b, demonOf(a), demonOf(b)] as const
  const sides = corners.map((fn, i) => {
    const next = corners[(i + 1) % 4]
    const observer = isObserver(fn) ? fn : next
    const decider = observer === fn ? next : fn
    const animal = BY_NEEDS[needOf(observer) + needOf(decider)]
    return { animal, rank: t.order.indexOf(animal) as Rank, observer, decider, mods: modalityOf(observer, t.mod) + modalityOf(decider, t.mod) }
  })
  return { corners, sides }
}

export const stackOf = (t: TypeSpec) => [...chartOf(t).sides].sort((x, y) => x.rank - y.rank)

export const orderCode = (o: Order) => `${o[0]}${o[1]}/${o[2]}(${o[3]})`
export const possibleOrders = (types: readonly Pick<TypeSpec, 'order'>[]) =>
  [...new Set(types.map(t => orderCode(t.order)))].sort()
export const codeOf = (t: TypeSpec) => `${t.mod} ${t.saviors[0]}/${t.saviors[1]} ${orderCode(t.order)}`
// With the Social Type, when it is known.
export const fullCode = (t: TypeSpec) => codeOf(t) + (t.social ? ` #${t.social}` : '')

// Whether a chat still has the type it started with after the saved one was changed or removed.
export const keepsEarlier = ({ saved, kept }: { saved: { type: TypeSpec } | null; kept: { type: TypeSpec } | null }) =>
  !!kept && (!saved || fullCode(saved.type) !== fullCode(kept.type))

// A stack is legal when the lead function sits in the first Animal and the first two Animals
// are one energy and one info. The last two may come in either order.
export function validStack(t: TypeSpec) {
  const [a, b] = t.order
  return ANIMALS[a as Animal].parts.includes(needOf(t.saviors[0])) && ANIMALS[a as Animal].kind !== ANIMALS[b as Animal].kind
}

// Personality Academy's energy ranking of the sixteen Animal orders, most introverted first.
// It is an order, not a measurement: every order has its own rank and none are tied.
export const ORDERS = ['SCBP', 'CSBP', 'SCPB', 'BSCP', 'SBCP', 'CSPB', 'PCSB', 'CPSB', 'BSPC', 'SBPC', 'BPSC', 'PCBS', 'CPBS', 'PBSC', 'BPCS', 'PBCS'] as const satisfies readonly Order[]
export type SpectrumOrder = (typeof ORDERS)[number]

export const energyRank = (o: SpectrumOrder) => ORDERS.indexOf(o) + 1

// Shore's approximation of the normal quantile, good to about 0.01.
const normalScore = (p: number): number => (p < 0.5 ? -normalScore(1 - p) : 5.5556 * (1 - ((1 - p) / p) ** 0.1186))

// The ranking laid on a bell curve: each rank's normal score, scaled so the two ends are 100. Most orders
// sit near the middle and few at the edges. Minus is introverted. These figures are derived from the
// rank order alone. They are not measurements.
export const energyOf = (o: SpectrumOrder) => {
  const score = (rank: number) => normalScore((rank - 0.5) / ORDERS.length)
  return Math.round((score(energyRank(o)) / score(ORDERS.length)) * 100)
}
// Where an order is drawn along the bar, 0 to 100.
export const spectrumAt = (o: SpectrumOrder) => 50 + energyOf(o) / 2

// The Animal double activated by a stack: the opposite of the last one. Both of its functions work twice
// in the first three.
export const twiceOf = (last: Animal) => (Object.keys(ANIMALS) as Animal[]).find((a) => a !== last && ANIMALS[a].kind === ANIMALS[last].kind)!

// The four social needs of each Social Type, first to last. The first two are its Saviors.
export type SocialNeed = 'Flex' | 'Friends' | 'Responsibility' | 'Specialize'
export const SOCIAL_NEEDS: Record<1 | 2 | 3 | 4, readonly [SocialNeed, SocialNeed, SocialNeed, SocialNeed]> = {
  1: ['Flex', 'Responsibility', 'Specialize', 'Friends'],
  2: ['Responsibility', 'Friends', 'Flex', 'Specialize'],
  3: ['Specialize', 'Flex', 'Friends', 'Responsibility'],
  4: ['Friends', 'Specialize', 'Responsibility', 'Flex'],
}

export const placeOf = (o: SpectrumOrder) => `Position ${energyRank(o)} of ${ORDERS.length}`

// A generic worked example for teaching the notation. It is not anyone's typing.
export const EXAMPLE: TypeSpec = { mod: 'MF', saviors: ['Ti', 'Ne'], order: 'CPSB', social: 3 }

export const PERSON_IDS = ['ryan-gosling', 'will-smith', 'kristen-stewart', 'keanu-reeves'] as const
export type PersonId = (typeof PERSON_IDS)[number]
export type Person = TypeSpec & {
  id: PersonId
  name: string
  // focus is the centre of the face, as percentages of the photo, so any crop can keep it framed.
  photo: { src: string; thumb: string; card: string; width: number; height: number; focus: readonly [number, number] }
  interview: string
  wikipedia: string
}

const person = (id: PersonId, name: string, type: TypeSpec, height: number, photo: Pick<Person['photo'], 'focus'>, interview: string, wiki: string): Person => ({
  ...type,
  id,
  name,
  photo: { ...photo, src: `/api/people?featured=${id}&size=profile`, thumb: `/api/people?featured=${id}&size=thumb`, card: `/api/people?featured=${id}&size=card`, width: 720, height },
  interview: `https://www.youtube.com/watch?v=${interview}`,
  wikipedia: `https://en.wikipedia.org/wiki/${wiki}`,
})

// Personality Academy class typings. Add a person only from a verified record, never from a guess.
export const PEOPLE: Record<PersonId, Person> = {
  'ryan-gosling': person('ryan-gosling', 'Ryan Gosling', { mod: 'FF', saviors: ['Fi', 'Si'], order: 'SCBP', social: 1 }, 959,
    { focus: [52, 34] }, 'aNJ_JPkbH2M', 'Ryan_Gosling'),
  'will-smith': person('will-smith', 'Will Smith', { mod: 'MF', saviors: ['Fe', 'Se'], order: 'PBCS', social: 2 }, 974,
    { focus: [48, 29] }, 'rL73erU76M0', 'Will_Smith'),
  'kristen-stewart': person('kristen-stewart', 'Kristen Stewart', { mod: 'FM', saviors: ['Te', 'Se'], order: 'PCSB', social: 3 }, 900,
    { focus: [50, 32] }, 'Mjg6FsQ_FHo', 'Kristen_Stewart'),
  'keanu-reeves': person('keanu-reeves', 'Keanu Reeves', { mod: 'FF', saviors: ['Ti', 'Se'], order: 'CSPB', social: 4 }, 960,
    { focus: [50, 36] }, 'fl0x9Swgfgw', 'Keanu_Reeves'),
}

// People a question mentions by surname, in the order they are listed.
export const peopleIn = (text: string) => PERSON_IDS.filter((id) => text.toLowerCase().includes(PEOPLE[id].name.split(' ')[1].toLowerCase()))
