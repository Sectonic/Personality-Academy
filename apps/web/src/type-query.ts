import { functions, modalities } from './codec'
import { TYPES } from './coins'
import type { ParsedType } from './contracts'
import { ANIMALS, LETTERS, codeOf, demonOf, possibleOrders } from './ops'
import type { Animal, Fn, Letter } from './ops'

// What a sentence typed into Type Search can ask for. Each trait is one question for the model and one
// rule over the 512 legal types. The model only says which traits are wanted or ruled out. Who has them
// is always read off the types, so a new trait needs no new SQL.
export type Trait = {
  id: string
  // The one place in a type it speaks about. No type can have two of the same slot, so two wanted
  // there, such as INTJ and INFJ, are alternatives.
  slot: string
  label: string
  // Finishes “Does the search ask for people …”, in words that do not assume the reader knows OPS.
  asks: string
  // Undefined for the Social Type, which is not part of the 512.
  fits?: (t: ParsedType) => boolean
  social?: 1 | 2 | 3 | 4
}

const isObserver = (fn: string) => 'NS'.includes(fn[0])
const need = (fn: string) => (isObserver(fn) ? 'O' : 'D') + fn[1]
const LONG = { Oi: 'introverted Observer: Ni or Si', Oe: 'extroverted Observer: Ne or Se', Di: 'introverted Decider: Ti or Fi', De: 'extroverted Decider: Te or Fe' } as const
const NEEDS = ['Oi', 'Oe', 'Di', 'De'] as const
const TEMPERAMENT = { Oi: 'IxxJ', Oe: 'ExxP', Di: 'IxxP', De: 'ExxJ' } as const
const STACK = ['S', 'C', 'B', 'P'] as const satisfies readonly Animal[]
const PLACES = ['first', 'second', 'third', 'last'] as const
// How each place looks in a type code. A code can be typed in part: SB, or (S) alone.
const BESIDE = { S: 'B', C: 'P', B: 'S', P: 'C' } as const
const WRITTEN: readonly ((a: Animal) => string)[] = [
  (a) => `, like the ${a} in ${a}${BESIDE[a]}`,
  (a) => `, like the ${a} in ${BESIDE[a]}${a}`,
  () => '',
  (a) => `, which (${a}) in parentheses also says`,
]
const fnName = (fn: Fn) => `${fn} (${fn[1] === 'i' ? 'introverted' : 'extroverted'} ${LETTERS[fn[0] as Letter]})`

// The Animals carry the two needs they join. A function is pinged by the first three Animals only, so one
// that is in the last Animal is pinged once, and one that is not is pinged twice.
const inLast = (t: ParsedType, fn: string) => ANIMALS[t.order[3] as Animal].parts.includes(need(fn))
const has = (t: ParsedType, fn: string) => t.saviors.some((s) => s === fn || demonOf(s) === fn)

// The sixteen Myers-Briggs types: the first function, and which Decider or Observer axis goes with it.
const MBTI = (['I', 'E'] as const).flatMap((attitude) =>
  (['N', 'S'] as const).flatMap((seen) =>
    (['T', 'F'] as const).flatMap((judged) =>
      (['J', 'P'] as const).map((order) => {
        // J shows the Decider outwards and P the Observer. Introverts lead with the other one.
        const observer = (seen + (order === 'P' ? 'e' : 'i')) as Fn
        const decider = (judged + (order === 'J' ? 'e' : 'i')) as Fn
        const [first, second] = (observer[1] === (attitude === 'I' ? 'i' : 'e') ? [observer, decider] : [decider, observer])
        return { code: attitude + seen + judged + order, first, second }
      }),
    ),
  ),
)

const trait = (slot: string, id: string, label: string, asks: string, fits: Trait['fits']): Trait => ({ id, slot, label, asks, fits })
// Whether it sees or decides. A type has one Savior of each.
const side = (fn: string) => (isObserver(fn) || fn[0] === 'O' ? 'O' : 'D')
const kind = (a: Animal) => ANIMALS[a].kind

export const TRAITS: readonly Trait[] = [
  // Wholes come before their parts, so a whole is the one kept when both say the same.
  ...MBTI.map(({ code, first, second }) =>
    trait('mbti', code, code, `with the Myers-Briggs or Grant type ${code}, written as those four letters`, (t) => t.saviors[0] === first && (t.saviors[1] === second || t.saviors[1] === demonOf(second))),
  ),
  trait('jump', 'jumper', 'Jumper', 'who are Jumpers, whose two Savior functions are the 1st and 3rd of the function stack', (t) => t.saviors[0][1] === t.saviors[1][1]),
  trait('jump', 'standard', 'Standard', 'who are Standard types, the opposite of Jumpers', (t) => t.saviors[0][1] !== t.saviors[1][1]),
  trait('glass', 'glass_lizard', 'Glass lizard', 'who are “glass lizards”, double activated on the 4th or inferior function', (t) => inLast(t, t.saviors[0])),
  ...modalities.map((m) =>
    trait('mod', m, m, `with the modality ${m}, ${m[0] === m[1] ? `also called double ${m === 'MM' ? 'masculine' : 'feminine'}` : `${m[0] === 'M' ? 'masculine' : 'feminine'} Sensory with ${m[1] === 'M' ? 'masculine' : 'feminine'} De`}`, (t) => t.mod === m),
  ),
  trait('mod sensory', 'm_sensory', 'Masculine Sensory', 'with masculine Sensory (M Se, M Si, M sensory), or feminine Intuition', (t) => t.mod[0] === 'M'),
  trait('mod sensory', 'f_sensory', 'Feminine Sensory', 'with feminine Sensory (F Se, F Si, F sensory), or masculine Intuition', (t) => t.mod[0] === 'F'),
  trait('mod de', 'm_de', 'Masculine De', 'with masculine De (M De, M Te, M Fe), or feminine Di', (t) => t.mod[1] === 'M'),
  trait('mod de', 'f_de', 'Feminine De', 'with feminine De (F De, F Te, F Fe), or masculine Di', (t) => t.mod[1] === 'F'),
  ...(['NT', 'NF', 'ST', 'SF'] as const).map((two) =>
    trait('quad', two, two, `who are ${two}, meaning both ${LETTERS[two[0] as Letter]} and ${LETTERS[two[1] as Letter]} Saviors`, (t) => [...two].every((l) => t.saviors.some((fn) => fn[0] === l))),
  ),
  ...functions.map((fn) => trait('lead', `lead_${fn}`, `${fn} lead`, `whose first or lead function is ${fnName(fn)}`, (t) => t.saviors[0] === fn)),
  ...functions.map((fn) => trait('second function', `second_${fn}`, `${fn} second`, `whose second Savior function is ${fnName(fn)}, as after the slash in a pair like Xx/${fn}`, (t) => t.saviors[1] === fn)),
  ...functions.map((fn) => trait('savior ' + side(fn), `savior_${fn}`, `${fn} Savior`, `with ${fnName(fn)} as a Savior function, in either place`, (t) => t.saviors.includes(fn))),
  ...functions.map((fn) => trait('demon ' + side(fn), `demon_${fn}`, `${fn} Demon`, `with ${fnName(fn)} as a Demon function`, (t) => t.saviors.includes(demonOf(fn)))),
  ...NEEDS.map((n) => trait('lead need', `lead_${n}`, `${n} lead`, `led by ${n}, also called ${TEMPERAMENT[n]} types`, (t) => need(t.saviors[0]) === n)),
  ...NEEDS.map((n) => trait('need ' + side(n), `savior_${n}`, `${n} Savior`, `with ${n} (${LONG[n]}) as a Savior need`, (t) => t.saviors.some((fn) => need(fn) === n))),
  trait('lead side', 'observer', 'Observer lead', 'who lead with an Observer function, also called Observers, Single Observers or Double Deciders', (t) => isObserver(t.saviors[0])),
  trait('lead side', 'decider', 'Decider lead', 'who lead with a Decider function, also called Deciders, Single Deciders or Double Observers', (t) => !isObserver(t.saviors[0])),
  ...(['N', 'S', 'T', 'F'] as const).map((l) => trait('letter ' + side(l), l, LETTERS[l], `who are ${LETTERS[l]} types, with a Savior ${l}`, (t) => t.saviors.some((fn) => fn[0] === l))),
  ...PLACES.flatMap((name, i) => STACK.map((a) => trait(name, `${name}_${a}`, `${ANIMALS[a].name} ${name}`, `with ${ANIMALS[a].name} (${a}) as the ${name}${i === 3 ? ' or 4th' : i === 0 ? ' or lead' : ''} Animal${WRITTEN[i](a)}`, (t) => t.order[i] === a))),
  ...([['S', 'C'], ['S', 'B'], ['C', 'P'], ['B', 'P']] as const).map(([a, b]) =>
    trait('pair', a + b, `${ANIMALS[a].name} and ${ANIMALS[b].name}`, `whose two Savior Animals, the first two in either order, are ${ANIMALS[a].name} and ${ANIMALS[b].name}`, (t) => [a, b].includes(t.order[0] as Animal) && [a, b].includes(t.order[1] as Animal)),
  ),
  ...STACK.map((a) => trait('savior ' + kind(a), `savior_${a}`, `${ANIMALS[a].name} Savior`, `with ${ANIMALS[a].name} as a Savior Animal, one of the first two`, (t) => t.order.indexOf(a) < 2)),
  ...STACK.map((a) => trait('demon ' + kind(a), `demon_${a}`, `${ANIMALS[a].name} Demon`, `with ${ANIMALS[a].name} as a Demon Animal, one of the last two`, (t) => t.order.indexOf(a) > 1)),
  trait('dominant', 'info', 'Info dominant', 'who are Info dominant, with both Consume and Blast in the first three Animals', (t) => ANIMALS[t.order[3] as Animal].kind === 'Energy'),
  trait('dominant', 'energy', 'Energy dominant', 'who are Energy dominant, with both Sleep and Play in the first three Animals', (t) => ANIMALS[t.order[3] as Animal].kind === 'Info'),
  ...([['C', 'B'], ['B', 'C'], ['S', 'P'], ['P', 'S']] as const).map(([a, b]) =>
    trait('over ' + kind(a), `${a}_over_${b}`, `${ANIMALS[a].name} over ${ANIMALS[b].name}`, `who prefer ${ANIMALS[a].name} over ${ANIMALS[b].name}`, (t) => t.order.indexOf(a) < t.order.indexOf(b)),
  ),
  ...functions.map((fn) => trait('double ' + side(fn), `double_${fn}`, `Double activated ${fn}`, `who are double activated on ${fn}`, (t) => has(t, fn) && !inLast(t, fn))),
  ...functions.map((fn) => trait('single ' + side(fn), `single_${fn}`, `Single activated ${fn}`, `who are single activated on ${fn}`, (t) => has(t, fn) && inLast(t, fn))),
  ...([['S', 'P'], ['C', 'B'], ['B', 'C'], ['P', 'S']] as const).map(([a, last]) =>
    trait('double animal', `double_${a}`, `Double activated ${ANIMALS[a].name}`, `who are double activated on the Animal ${ANIMALS[a].name}`, (t) => t.order[3] === last),
  ),
  ...([1, 2, 3, 4] as const).map((level): Trait => ({ id: `social_${level}`, slot: 'social', label: `Social Type ${level}`, asks: `with Social Type ${level}, also written #${level}`, social: level })),
]
export const TRAIT = new Map(TRAITS.map((t) => [t.id, t]))

// One trait the search asks for, or with `not` rules out, and how sure the model was.
export type Wanted = { id: string; not: boolean }
export type Wish = Wanted & { p: number }
// `last_B`, or `!last_B` when it is ruled out.
export const keyOf = ({ id, not }: Wanted) => (not ? '!' : '') + id
// A query as it was understood. `words` are places in the query, for the name in it. `ask` is a question
// better put to the assistant. `reduced` means it could only be taken as a name.
export type Reading = { wishes: Wish[]; name?: { text: string; words: number[] }; ask: boolean; reduced?: boolean }
// The types that are left. Two wanted for one place in a type are alternatives.
export function typesFor(wishes: readonly Wanted[]): ParsedType[] {
  const read = wishes.flatMap(({ id, not }) => (TRAIT.get(id)?.fits ? [{ not, ...TRAIT.get(id)! }] : []))
  const barred = read.filter((t) => t.not)
  const asked = read.filter((t) => !t.not)
  const slots = [...new Set(asked.map((t) => t.slot))].map((slot) => asked.filter((t) => t.slot === slot))
  return TYPES.filter((type) => slots.every((slot) => slot.some((t) => t.fits!(type))) && !barred.some((t) => t.fits!(type)))
}

// A filter less sure than this is checked against the words before it is believed.
export const SURE = 0.9
const HAVE = new Map(TRAITS.filter((t) => t.fits).map((t) => [t.id, new Set(TYPES.filter(t.fits!))]))
const within = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>) => [...a].every((x) => b.has(x))

const apart = <T>(a: ReadonlySet<T>, b: ReadonlySet<T>) => ![...a].some((x) => b.has(x))

// The model judges every trait alone, so “NT” also brings Intuition, and “jumper” brings not Standard.
// The surest is taken first. After it, a trait is left out when it is the same thing said more or less
// exactly, or when it changes nothing.
// `doubts` are the ones among them to believe only if words of the query are theirs alone: any the model was
// less sure of, one that no type could have along with the rest, and one wanted that only follows from
// something ruled out more surely, as Te Demon does from “no savior Te”.
export function combine(wishes: readonly Wish[]): { wishes: Wish[]; doubts: Wish[] } {
  const follows = (w: Wish) => !w.not && wishes.some((x) => x.not && x.p > w.p && HAVE.has(x.id) && HAVE.has(w.id) && apart(HAVE.get(x.id)!, HAVE.get(w.id)!))
  // “SB” is one word that says two places. Each may be a little unsure alone, but the first Animal, the
  // second and the two as a pair bear each other out. Any two of the three say the whole.
  const asked = new Set(wishes.filter((w) => !w.not).map((w) => w.id))
  const backed = (w: Wish) =>
    !w.not &&
    STACK.some((a) => STACK.some((b) => {
      const three = [`first_${a}`, `second_${b}`, asked.has(a + b) ? a + b : b + a]
      return a !== b && three.includes(w.id) && three.filter((id) => asked.has(id)).length > 1
    }))
  // What it is sure of comes first, wanted before ruled out. Among wanted ones it is sure of, the narrower
  // says more, since that high its figures no longer tell two traits apart. Anything else goes by how sure
  // it is: “no feelers” rules out Fi leads too, but Feeling is what was said.
  const rank = (w: Wish) => (follows(w) ? -8 : 0) + (w.p >= SURE ? 4 : 0) + (w.not ? w.p : 2 + Math.min(w.p, 0.96) - (HAVE.get(w.id)?.size ?? 0) / 5120)
  const kept: Wish[] = []
  const clashes: Wish[] = []
  const doubts: Wish[] = []
  for (const wish of [...wishes].sort((a, b) => rank(b) - rank(a))) {
    const mine = HAVE.get(wish.id)
    let into = kept
    if (mine) {
      const before = typesFor(kept).length
      const after = typesFor([...kept, wish]).length
      if (!after) into = clashes
      const same = into.some((k) => {
        const theirs = k.not === wish.not && HAVE.get(k.id)
        return theirs && (within(mine, theirs) || within(theirs, mine))
      })
      if (same || after === before) continue
    }
    into.push(wish)
    if (into === clashes || (wish.p < SURE && !backed(wish)) || follows(wish)) doubts.push(wish)
  }
  return { wishes: [...kept, ...clashes].sort((a, b) => ORDER.get(a.id)! - ORDER.get(b.id)!), doubts }
}
const ORDER = new Map(TRAITS.map((t, i) => [t.id, i]))

export type Chip = { label: string; code?: boolean; not: boolean; keys: string[] }
// One chip for each filter, except where several spell out one part of a type code. A whole type is one
// chip, the two Saviors in order are one, and so is an Animal order that has only one way left to go.
export function chipsOf(wishes: readonly Wanted[]): Chip[] {
  const wanted = wishes.filter((w) => !w.not)
  const types = typesFor(wishes)
  const whole = wanted.filter((w) => TRAIT.get(w.id)?.fits)
  if (types.length === 1 && whole.length > 1)
    return [{ label: codeOf(types[0]), code: true, not: false, keys: wishes.filter((w) => TRAIT.get(w.id)?.fits).map(keyOf) }, ...wishes.filter((w) => !TRAIT.get(w.id)?.fits).map(single)]
  const at = (slots: readonly string[]) => wanted.filter((w) => slots.includes(TRAIT.get(w.id)!.slot))
  const saviors = at(['lead', 'second function'])
  const places = at(PLACES)
  const orders = possibleOrders(types)
  const joined: [readonly Wanted[], string | false][] = [
    [saviors, saviors.length === 2 && saviors.map((w) => w.id.slice(-2)).join('/')],
    [places, places.length > 1 && orders.length === 1 && orders[0]],
  ]
  const used = new Set<string>()
  return wishes.flatMap((wish): Chip[] => {
    if (used.has(keyOf(wish))) return []
    const [group, label] = joined.find(([group, label]) => label && group.includes(wish)) ?? [[wish], false]
    for (const w of group) used.add(keyOf(w))
    return [label ? { label, code: true, not: false, keys: group.map(keyOf) } : single(wish)]
  })
}
const single = (wish: Wanted): Chip => ({ label: TRAIT.get(wish.id)!.label, not: wish.not, keys: [keyOf(wish)] })

export const QUERY_MAX = 200
export const SIZE = 12
// What Type Search is showing. It is the page's address (`/app/search?q=nt+blast+last&page=2`), so a reload
// and a copied link return to it.
export type Place = { q?: string; page?: number }
export function readPlace(raw: Record<string, unknown>): Place {
  // The router reads `q=50` as a number.
  const q = typeof raw.q === 'string' || typeof raw.q === 'number' ? String(raw.q).trim().slice(0, QUERY_MAX).trim() : ''
  const page = Number(raw.page)
  return { ...(q && { q }), ...(Number.isInteger(page) && page > 1 && page <= 5000 && { page }) }
}
