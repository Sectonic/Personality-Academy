import { parseType } from '../src/codec'
import { COINS } from '../src/coins'
import {
  ANIMALS,
  LETTERS,
  chartOf,
  codeOf,
  demonOf,
  modalityOf,
  orderCode,
  stackOf,
  type Animal,
  type Fn,
  type TypeSpec,
} from '../src/ops'

const observes = (fn: Fn) => fn[0] === 'N' || fn[0] === 'S'
const needOf = (fn: Fn) => ((observes(fn) ? 'O' : 'D') + fn[1]) as 'Oi' | 'Oe' | 'Di' | 'De'
const NEED_NAME = { Oi: 'Organize', Oe: 'Gather', Di: 'Self', De: 'Tribe' } as const
const ANIMAL_NAME = { S: 'Sleep', C: 'Consume', B: 'Blast', P: 'Play' } as const
const SOCIAL = {
  1: { flex: 'Flexing', tribe: 'Responsibility', label: '#1 Flexing + Responsibility' },
  2: { flex: 'Friends', tribe: 'Responsibility', label: '#2 Friends + Responsibility' },
  3: { flex: 'Flexing', tribe: 'Specialize', label: '#3 Flexing + Specialize' },
  4: { flex: 'Friends', tribe: 'Specialize', label: '#4 Friends + Specialize' },
} as const
const PRIMARY_MODALITY = { MM: 'Kinesthetic', MF: 'Audio', FF: 'Tester', FM: 'Visual' } as const
const MODALITY_ORDER = {
  MM: ['Kinesthetic', 'Audio', 'Visual', 'Tester'],
  MF: ['Audio', 'Kinesthetic', 'Tester', 'Visual'],
  FF: ['Tester', 'Visual', 'Audio', 'Kinesthetic'],
  FM: ['Visual', 'Tester', 'Kinesthetic', 'Audio'],
} as const

export type LeadNeed = 'IxxJ' | 'IxxP' | 'ExxJ' | 'ExxP'

export type TypeFacts = {
  code: string
  social: 1 | 2 | 3 | 4 | null
  lead: 'Observer' | 'Decider'
  leadNeed: LeadNeed
  singleDouble: string
  observerNeed: 'Oi' | 'Oe'
  deciderNeed: 'Di' | 'De'
  observerLetter: string
  deciderLetter: string
  family: 'NT' | 'NF' | 'ST' | 'SF'
  functions: readonly [Fn, Fn, Fn, Fn]
  demons: readonly [Fn, Fn]
  jumper: boolean
  animals: readonly [Animal, Animal, Animal, Animal]
  animalCode: string
  infoSavior: string
  energySavior: string
  dominant: 'Info' | 'Energy'
  temperament: 'Introverted' | 'Extroverted'
  lastAnimal: string
  doubleActivated: readonly [Fn, Fn]
  glassLizard: boolean
  bothSaviorsDouble: boolean
  modalities: Record<Fn, 'M' | 'F'>
  primaryModality: string
  modalityOrder: readonly string[]
  quadra: 'Alpha' | 'Beta' | 'Gamma' | 'Delta'
  coins: Record<string, string>
}

export function parseEvalType(code: string): TypeSpec | null {
  return parseType(code)
}

export function functionStack(type: TypeSpec): readonly [Fn, Fn, Fn, Fn] {
  const lead = type.saviors[0]
  const fourth = demonOf(lead)
  const rest = chartOf(type).corners.filter((fn) => fn !== lead && fn !== fourth)
  const slot2 = rest.find((fn) => fn[1] !== lead[1] && observes(fn) !== observes(lead))
  const slot3 = rest.find((fn) => fn !== slot2)
  if (!slot2 || !slot3) throw Error('Could not derive function stack for ' + codeOf(type))
  return [lead, slot2, slot3, fourth]
}

export function leadNeedOf(type: TypeSpec): LeadNeed {
  const fn = type.saviors[0]
  if (observes(fn) && fn[1] === 'i') return 'IxxJ'
  if (!observes(fn) && fn[1] === 'i') return 'IxxP'
  if (!observes(fn) && fn[1] === 'e') return 'ExxJ'
  return 'ExxP'
}

export function quadraOf(type: TypeSpec): TypeFacts['quadra'] {
  const fns = new Set(chartOf(type).corners)
  if (fns.has('Si') && fns.has('Ne') && fns.has('Ti') && fns.has('Fe')) return 'Alpha'
  if (fns.has('Ni') && fns.has('Se') && fns.has('Ti') && fns.has('Fe')) return 'Beta'
  if (fns.has('Ni') && fns.has('Se') && fns.has('Fi') && fns.has('Te')) return 'Gamma'
  if (fns.has('Si') && fns.has('Ne') && fns.has('Fi') && fns.has('Te')) return 'Delta'
  throw Error('Unknown Quadra for ' + codeOf(type))
}

export function factsOf(code: string): TypeFacts {
  const type = parseType(code)
  if (!type) throw Error('Illegal OPS code: ' + code)
  const observer = type.saviors.find(observes)!
  const decider = type.saviors.find((fn) => !observes(fn))!
  const functions = functionStack(type)
  const animals = type.order.split('') as [Animal, Animal, Animal, Animal]
  const last = stackOf(type)[3]
  const doubleActivated = chartOf(type).corners.filter((fn) => fn !== last.observer && fn !== last.decider) as [Fn, Fn]
  const lastKind = ANIMALS[animals[3]].kind
  const lastIntroverted = animals[3] === 'S' || animals[3] === 'C'
  const family = ((observer[0] === 'N' ? 'N' : 'S') + (decider[0] === 'T' ? 'T' : 'F')) as TypeFacts['family']
  const modalities = Object.fromEntries(chartOf(type).corners.map((fn) => [fn, modalityOf(fn, type.mod)])) as Record<Fn, 'M' | 'F'>
  return {
    code: codeOf(type) + (type.social ? ' #' + type.social : ''),
    social: type.social,
    lead: observes(type.saviors[0]) ? 'Observer' : 'Decider',
    leadNeed: leadNeedOf(type),
    singleDouble: observes(type.saviors[0]) ? 'Single Observer = Double Decider' : 'Single Decider = Double Observer',
    observerNeed: ('O' + observer[1]) as 'Oi' | 'Oe',
    deciderNeed: ('D' + decider[1]) as 'Di' | 'De',
    observerLetter: LETTERS[observer[0] as 'N' | 'S'],
    deciderLetter: LETTERS[decider[0] as 'T' | 'F'],
    family,
    functions,
    demons: [demonOf(type.saviors[0]), demonOf(type.saviors[1])],
    jumper: type.saviors[1] === functions[2],
    animals,
    animalCode: orderCode(type.order),
    infoSavior: ANIMALS[animals[0]].kind === 'Info' ? ANIMALS[animals[0]].name : ANIMALS[animals[1]].name,
    energySavior: ANIMALS[animals[0]].kind === 'Energy' ? ANIMALS[animals[0]].name : ANIMALS[animals[1]].name,
    dominant: lastKind === 'Energy' ? 'Info' : 'Energy',
    temperament: lastIntroverted ? 'Extroverted' : 'Introverted',
    lastAnimal: ANIMALS[animals[3]].name,
    doubleActivated,
    glassLizard: doubleActivated.includes(functions[3]),
    bothSaviorsDouble: doubleActivated.every((fn) => type.saviors.includes(fn)),
    modalities,
    primaryModality: PRIMARY_MODALITY[type.mod],
    modalityOrder: MODALITY_ORDER[type.mod],
    quadra: quadraOf(type),
    coins: Object.fromEntries(COINS.map((coin) => [coin.id, coin.read(type)])),
  }
}

export function describeType(code: string): string[] {
  const f = factsOf(code)
  const type = parseType(code)!
  const [a, b, c, d] = f.functions
  return [
    `${f.code} is a ${f.lead}-lead type (${f.leadNeed}): ${f.singleDouble}.`,
    `Observer need ${f.observerNeed} (${NEED_NAME[f.observerNeed]}); Decider need ${f.deciderNeed} (${NEED_NAME[f.deciderNeed]}).`,
    `Letters: ${f.observerLetter} observer, ${f.deciderLetter} decider; family ${f.family}.`,
    `Saviors ${type.saviors[0]}/${type.saviors[1]}; Demons ${f.demons[0]}/${f.demons[1]}.`,
    `Function stack ${a}-${b}-${c}-${d}; ${f.jumper ? 'Jumper (second Savior is slot 3)' : 'Standard (second Savior is slot 2)'}.`,
    `Animal order ${f.animalCode}: ${f.animals.map((animal) => ANIMAL_NAME[animal]).join(', ')}.`,
    `Info Savior ${f.infoSavior}; Energy Savior ${f.energySavior}; last Animal ${f.lastAnimal}.`,
    `${f.dominant} dominant and ${f.temperament} dominant, opposite of A4's kinds.`,
    `Double activated: ${f.doubleActivated.join(' and ')}. Glass Lizard: ${f.glassLizard ? 'yes' : 'no'}.`,
    `Modalities: ${Object.entries(f.modalities)
      .map(([fn, mod]) => `${mod.toLowerCase()} ${fn}`)
      .join(', ')}. Primary modality ${f.primaryModality} (${f.modalityOrder.join('/')}).`,
    `Quadra ${f.quadra}.`,
    ...(f.social ? [`Social Type ${SOCIAL[f.social].label}.`] : []),
  ]
}

export function animalKind(animal: Animal) {
  return {
    name: ANIMALS[animal].name,
    parts: ANIMALS[animal].parts,
    kind: ANIMALS[animal].kind,
    attitude: animal === 'S' || animal === 'C' ? 'Introverted' : 'Extroverted',
  }
}

export { NEED_NAME, needOf, SOCIAL, PRIMARY_MODALITY }
