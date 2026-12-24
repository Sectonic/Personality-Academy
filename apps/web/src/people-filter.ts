import { functions, modalities } from './codec'
import { TYPES } from './coins'
import type { Condition, ParsedType, Search } from './contracts'
import { ANIMALS, LETTERS, ORDERS, orderCode } from './ops'
import type { Animal, Letter } from './ops'
import { TRAIT, TRAITS } from './type-query'
import type { Trait, Wanted } from './type-query'

// Who a search of the directory finds, in one form for the bar in Type Search and for the assistant. Someone
// has to meet every condition. A condition is met by any one of its traits, or with `not` by none of them.
// So “INTJ or INFJ, not Blast last” is [{ anyOf: ['INTJ', 'INFJ'] }, { anyOf: ['Blast last'], not: true }].
type Term = Pick<Trait, 'label' | 'fits' | 'social'>
const BY_LABEL = new Map<string, Term>(TRAITS.map((t) => [t.label.toLowerCase(), t]))
// A letter alone names the letter, as it does in NT.
for (const letter of ['N', 'S', 'T', 'F'] as const) BY_LABEL.set(letter.toLowerCase(), TRAIT.get(letter)!)

const CODE = new RegExp(String.raw`^(?:(${modalities.join('|')})\s*)?(?:(${functions.join('|')})\s*/\s*(${functions.join('|')})\s*)?(?:([SCBP]{2})(?:\s*/?\s*([SCBP])(?:\s*\(?([SCBP])\)?)?)?)?(?:\s*#[1-4])?$`, 'i')
const LAST = /^\(([SCBP])\)$/i
// Part of a type code as it is written: FF Ni/Te BP/C(S), Ni/Te, BP/C, CP or (S). A Social Type at its end
// is not part of the 512 and is left out. A code no type has is not one.
function codeTerm(text: string): Term | undefined {
  const last = LAST.exec(text)
  if (last) return TRAIT.get('last_' + last[1].toUpperCase())
  const match = CODE.exec(text)
  if (!match) return
  const [, mod, first, second, pair, third, fourth] = match
  const fn = (name?: string) => name && name[0].toUpperCase() + name[1].toLowerCase()
  const order = [pair, third, fourth].filter(Boolean).join('').toUpperCase()
  const [m, a, b] = [mod?.toUpperCase(), fn(first), fn(second)]
  const fits = (t: ParsedType) => (!m || t.mod === m) && (!a || (t.saviors[0] === a && t.saviors[1] === b)) && t.order.startsWith(order)
  if (!(m || a || order) || !TYPES.some(fits)) return
  const stack = order.length === 4 ? orderCode(ORDERS.find((o) => o === order)!) : order.slice(0, 2) + (order[2] ? '/' + order[2] : '')
  return { label: [m, a && `${a}/${b}`, stack].filter(Boolean).join(' '), fits }
}

const known = new Map<string, Term | undefined>()
export function termOf(text: string): Term | undefined {
  const key = text.trim().replace(/\s+/g, ' ').toLowerCase()
  if (!known.has(key)) {
    if (known.size > 2000) known.clear()
    known.set(key, BY_LABEL.get(key) ?? codeTerm(key))
  }
  return known.get(key)
}

// The same conditions with every trait spelled one way, or the ones that name nothing.
export function normalize(match: readonly Condition[]): { match: Condition[] } | { unknown: string[] } {
  const unknown = match.flatMap(({ anyOf }) => anyOf.filter((text) => !termOf(text)))
  if (unknown.length) return { unknown }
  return { match: match.map(({ anyOf, not }) => ({ anyOf: [...new Set(anyOf.map((text) => termOf(text)!.label))], ...(not && { not }) })) }
}

// Whether someone of this type meets them all. A Social Type nobody recorded neither is nor is not #4, so a
// condition that turns on one is not met.
export function meets(match: readonly Condition[], type: ParsedType, social: number | null): boolean {
  return match.every(({ anyOf, not }) => {
    const terms = anyOf.map((text) => termOf(text)!)
    const has = terms.some((term) => (term.fits ? term.fits(type) : term.social === social))
    return not ? !has && (social !== null || terms.every((term) => term.fits)) : has
  })
}
const LEVELS = [null, 1, 2, 3, 4] as const
// Whether any type at all could meet them.
export const possible = (match: readonly Condition[]) => TYPES.some((t) => LEVELS.some((level) => meets(match, t, level)))

const isSocial = (text: string) => !!termOf(text)?.social
export const usesSocial = (match: readonly Condition[]) => match.some(({ anyOf }) => anyOf.some(isSocial))
export const withoutSocial = (match: readonly Condition[]) =>
  match.map((condition) => ({ ...condition, anyOf: condition.anyOf.filter((text) => !isSocial(text)) })).filter(({ anyOf }) => anyOf.length)

// What was read from the bar. Two wanted for one place in a type, such as INTJ and INFJ, are alternatives.
export function conditionsOf(wishes: readonly Wanted[]): Condition[] {
  const read = wishes.flatMap(({ id, not }) => (TRAIT.has(id) ? [{ not, ...TRAIT.get(id)! }] : []))
  const slots = [...new Set(read.filter((t) => !t.not).map((t) => t.slot))]
  return [
    ...slots.map((slot) => ({ anyOf: read.filter((t) => !t.not && t.slot === slot).map((t) => t.label) })),
    ...read.filter((t) => t.not).map((t) => ({ anyOf: [t.label], not: true })),
  ]
}

// A search saved when each kind of filter had a field of its own, in the form used now.
export function upgraded({ name, match = [], ...old }: Search): Pick<Search, 'name' | 'match'> {
  const coin = (c: string) => (c === 'Observer' || c === 'Decider' ? `${c} lead` : c.length === 1 ? LETTERS[c as Letter] : `${c} Savior`)
  const labels = [
    old.mod,
    ...(old.coins ?? []).map(coin),
    old.family,
    ...(old.first && old.second ? [`${old.first}/${old.second}`] : [old.first && `${old.first} lead`, old.second && `${old.second} second`]),
    old.savior && `${old.savior} Savior`,
    old.animals && (old.animals.length === 1 ? `${ANIMALS[old.animals as Animal].name} first` : old.animals),
    old.lastAnimal && `${ANIMALS[old.lastAnimal].name} last`,
    old.social && `Social Type ${old.social}`,
  ].filter((label): label is string => !!label)
  const all = normalize([...labels.map((label) => ({ anyOf: [label] })), ...match])
  return { ...(name && { name }), ...('match' in all && all.match.length > 0 && { match: all.match }) }
}

// The conditions in words, for the line over a set of cards.
export const wordsOf = (match: readonly Condition[]) => match.map(({ anyOf, not }) => (not ? 'not ' + anyOf.join(' or ') : anyOf.join(' or '))).join(' · ')
