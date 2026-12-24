import { allTypes, normalizeCode, parseType } from '../codec'
import { ANIMALS, ORDERS, codeOf, orderCode } from '../ops'
import type { Profile, SpectrumRow, Subject } from '../contracts'
import { previewPeople } from './people'
import { axes, pole, scales, traitRow, type Group } from '../traits'

const types = [...allTypes().values()]

// The one person a name means: an exact match, or the only one it could be.
export async function personNamed(input: string): Promise<Profile | null> {
  const { people, total } = await previewPeople({ name: input.trim() })
  const [person] = people
  return person && (total === 1 || person.name.toLowerCase() === input.trim().toLowerCase()) ? person : null
}

export async function resolveSubject(input: string): Promise<Subject | null> {
  const type = parseType(input)
  if (type) return { kind: 'type', type }
  const order = ORDERS.find((o) => o === normalizeCode(input))
  if (order) return { kind: 'animals', order }
  const person = await personNamed(input)
  return person && { kind: 'person', person }
}

function partialGroup(input: string): Group | null | undefined {
  const code = normalizeCode(input)
  const animal = Object.entries(ANIMALS).find(([letter, a]) => letter === code || a.name.toUpperCase() === code)
  if (animal) return { label: animal[1].name + ' first', matches: types.filter((t) => t.order[0] === animal[0]) }
  // Partial codes describe the entire set of legal completions. No default modality or
  // Animal order is silently inserted to produce a single point.
  const parts = /^([MF]{2})?((?:[NSFT][EI]){0,2})([PCBS]{0,4})$/.exec(code)
  if (parts && code && !parseType(input)) {
    const [, mod, functions, order] = parts
    const matches = types.filter((t) =>
      (!mod || t.mod === mod) &&
      t.saviors.join('').toUpperCase().startsWith(functions) &&
      t.order.startsWith(order),
    )
    const stack = ORDERS.find((o) => o === code)
    return matches.length ? { label: stack ? orderCode(stack) : input, matches } : null
  }
  // Unrecognized syntax can still be a name or full code.
  return undefined
}

export async function spectrumGroup(input: string): Promise<Group | null> {
  const partial = partialGroup(input)
  if (partial !== undefined) return partial
  const subject = await resolveSubject(input)
  if (!subject) return null
  if (subject.kind === 'animals') return null // Complete orders were handled by partialGroup.
  if (subject.kind === 'person') return subject.person.type ? { label: subject.person.name, matches: [subject.person.type] } : null
  return { label: codeOf(subject.type), matches: [subject.type] }
}

// Saved replies used 0–100 coordinates scaled by (total - 1). Recover exact ranks
// without looking up people again. Partial codes need the legal gaps restored.
export function restoreSpectrum(row: SpectrumRow): SpectrumRow {
  const axis = axes.find((key) => scales[key][1] === row.right)
  if (!axis || row.points.every((p) => p.rightPole && p.leftPole)) return row
  const total = scales[axis][2]
  const points = row.points.map((p) => {
    if (p.leftPole && p.rightPole) return p
    if (p.low !== p.high) {
      const group = partialGroup(p.label.replace(/ first$/, ''))
      if (!group) return p
      return traitRow(axis, [group]).points[0]
    }
    const rank = total - Math.round((p.low / 100) * (total - 1))
    const rightPole = pole([rank], total)
    return { label: p.label, low: rightPole.low, high: rightPole.high, rightPole, leftPole: pole([total + 1 - rank], total) }
  })
  return { ...row, points }
}
