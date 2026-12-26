import { checklistSeed, shapeOf, sketchOf } from './coins'
import type { Selection } from './coins'
import type { ParsedType } from './contracts'
import { ANIMALS, LETTERS, ORDERS, demonOf } from './ops'
import type { Animal, Fn, Letter, SpectrumOrder } from './ops'

// The visual words a reply can use, on top of Markdown. `:name[value]` is a mark inside a sentence.
// `::name[values]` alone on a line is a figure. Every value is read against the closed lists below,
// so a reply can only ever name a real letter, need, function, Animal, family or Social Type. Nothing
// it writes is run, styled or measured.
export type Mod = 'm' | 'f'
export type Need = 'O' | 'D' | 'Oi' | 'Oe' | 'Di' | 'De'
export type Token =
  | { kind: 'letter'; letter: Letter; mod?: Mod }
  // `O` and `D` alone are a need whose direction is not known.
  | { kind: 'need'; need: Need; mod?: Mod }
  | { kind: 'function'; fn: Fn; mod?: Mod }
  | { kind: 'animal'; animal: Animal; last: boolean }
  | { kind: 'social'; level: 1 | 2 | 3 | 4 }
  | { kind: 'family'; letters: readonly [Letter, Letter] }
export type Figure =
  // One axis, or two: the outer axis first, then the doubled pair in the middle of the stack.
  | { kind: 'axis'; axes: readonly (readonly [Token, Token])[] }
  | { kind: 'combine'; parts: readonly [Token, Token]; result: Token }
  | { kind: 'checklist'; selection: Selection }
  | { kind: 'spectrum'; order: SpectrumOrder }
  // A type diagram that shows only what is being taught, drawn from every type it stands for.
  | { kind: 'diagram'; types: readonly ParsedType[] }
  // An Animal stack, with its functions when the types agree on them.
  | { kind: 'stack'; order: SpectrumOrder; types?: readonly ParsedType[] }
  | { kind: 'pyramid'; levels: readonly (1 | 2 | 3 | 4)[] }

export const MARKS = ['letter', 'need', 'function', 'animal', 'social', 'family'] as const
export const FIGURES = ['axis', 'combine', 'diagram', 'stack', 'pyramid', 'spectrum', 'checklist'] as const
// The energy scale and the checklist take the whole width. Every other figure can share a line.
const WIDE: readonly FigureName[] = ['spectrum', 'checklist']
export type MarkName = (typeof MARKS)[number]
export type FigureName = (typeof FIGURES)[number]
export const isMark = (name: string): name is MarkName => (MARKS as readonly string[]).includes(name)
export const isFigure = (name: string): name is FigureName => (FIGURES as readonly string[]).includes(name)

const mod = (m: string): { mod?: Mod } => (m ? { mod: m as Mod } : {})
const ANIMAL_BY_NAME = Object.fromEntries((Object.keys(ANIMALS) as Animal[]).flatMap((a) => [[a, a], [ANIMALS[a].name.toLowerCase(), a]])) as Record<string, Animal>

const READ: Record<MarkName, (arg: string) => Token | null> = {
  letter: (arg) => {
    const m = /^([mf]?)([TNSF])$/.exec(arg)
    return m && { kind: 'letter', letter: m[2] as Letter, ...mod(m[1]) }
  },
  need: (arg) => {
    const m = /^([mf]?)([OD][ie]?)$/.exec(arg)
    return m && { kind: 'need', need: m[2] as Need, ...mod(m[1]) }
  },
  function: (arg) => {
    const m = /^([mf]?)([TNSF][ie])$/.exec(arg)
    return m && { kind: 'function', fn: m[2] as Fn, ...mod(m[1]) }
  },
  // By name or by letter. In brackets it is the last Animal, as on every diagram.
  animal: (arg) => {
    const m = /^(\(?)([A-Za-z]+)(\)?)$/.exec(arg)
    if (!m || !m[1] !== !m[3]) return null
    const key = m[2].length === 1 ? m[2] : m[2].toLowerCase()
    const animal = Object.hasOwn(ANIMAL_BY_NAME, key) && ANIMAL_BY_NAME[key]
    return animal ? { kind: 'animal', animal, last: !!m[1] } : null
  },
  social: (arg) => (/^[1-4]$/.test(arg) ? { kind: 'social', level: Number(arg) as 1 | 2 | 3 | 4 } : null),
  // The observer letter first, as the Academy writes it: NF, NT, SF, ST.
  family: (arg) => (/^[NS][TF]$/.test(arg) ? { kind: 'family', letters: [arg[0] as Letter, arg[1] as Letter] } : null),
}

// One mark's value, or null when it names nothing real.
export const readToken = (name: MarkName, arg: string): Token | null => READ[name](arg.trim())

// Inside a figure a value says what it is by its shape: `Ni` is a function, `Oi` a need, `N` a letter,
// `NF` a family, and an Animal is written by name, since `S` alone is the Sensory letter.
const guess = (arg: string): Token | null => {
  const value = arg.trim()
  return READ.function(value) ?? READ.need(value) ?? READ.letter(value) ?? READ.family(value) ?? (/^\(?[A-Za-z]{4,}\)?$/.test(value) ? READ.animal(value) : null)
}

export const say = (t: Token): string =>
  t.kind === 'letter' ? (t.mod ?? '') + t.letter
  : t.kind === 'need' ? (t.mod ?? '') + t.need
  : t.kind === 'function' ? (t.mod ?? '') + t.fn
  : t.kind === 'animal' ? (t.last ? `(${ANIMALS[t.animal].name})` : ANIMALS[t.animal].name)
  : t.kind === 'social' ? String(t.level)
  : t.letters.join('')

const DIRECTION = { i: 'introverted', e: 'extroverted' } as const
const MOD = { m: 'masculine ', f: 'feminine ' } as const
// A mark's name in full, for someone who cannot see it.
export const nameOf = (t: Token): string => {
  const m = 'mod' in t && t.mod ? MOD[t.mod] : ''
  if (t.kind === 'letter') return `${m}${LETTERS[t.letter]}`
  if (t.kind === 'need') return `${m}${t.need[1] ? `${DIRECTION[t.need[1] as 'i' | 'e']} ` : ''}${t.need[0] === 'O' ? 'Observer' : 'Decider'}${t.need[1] ? ` (${t.need})` : ''}`
  if (t.kind === 'function') return `${m}${DIRECTION[t.fn[1] as 'i' | 'e']} ${LETTERS[t.fn[0] as Letter]} (${t.fn})`
  if (t.kind === 'animal') return t.last ? `${ANIMALS[t.animal].name}, the last Animal` : ANIMALS[t.animal].name
  if (t.kind === 'social') return `Social Type ${t.level} of 4`
  return `${t.letters.join('')}, ${LETTERS[t.letters[0]]} and ${LETTERS[t.letters[1]]}`
}

const FLIP: Record<string, string> = { N: 'S', S: 'N', T: 'F', F: 'T', i: 'e', e: 'i', m: 'f', f: 'm' }
// What sits across the axis from a letter, a need or a function. The other end takes the other
// modality. A need with no direction, an Animal, a family and a Social Type have no opposite.
export function opposite(t: Token): Token | null {
  const other = 'mod' in t && t.mod ? { mod: FLIP[t.mod] as Mod } : {}
  if (t.kind === 'letter') return { kind: 'letter', letter: FLIP[t.letter] as Letter, ...other }
  if (t.kind === 'need' && t.need[1]) return { kind: 'need', need: (t.need[0] + FLIP[t.need[1]]) as Need, ...other }
  if (t.kind === 'function') return { kind: 'function', fn: demonOf(t.fn), ...other }
  return null
}

const observes = (letter: string) => letter === 'N' || letter === 'S'
// O or D: which of the two human needs a letter, a need or a function serves.
export const sideOf = (t: Token) => (t.kind === 'need' ? t.need[0] : t.kind === 'letter' ? (observes(t.letter) ? 'O' : 'D') : t.kind === 'function' ? (observes(t.fn[0]) ? 'O' : 'D') : null)
const needOf = (t: Token) => (t.kind === 'need' ? t.need : t.kind === 'function' ? sideOf(t)! + t.fn[1] : null)
const ANIMAL_BY_PARTS = Object.fromEntries((Object.keys(ANIMALS) as Animal[]).map((a) => [ANIMALS[a].parts, a])) as Record<string, Animal>

// What two parts make together, or null when they make nothing:
// a letter and its need make a function, an observer and a decider make an Animal (as two needs or as
// two functions), and an observer letter and a decider letter make a family.
export function combine(a: Token, b: Token): Token | null {
  if (!sideOf(a) || sideOf(a) === sideOf(b)) {
    // The one pair that shares a side: a letter with the need it is used through.
    const [letter, need] = a.kind === 'letter' ? [a, b] : [b, a]
    if (letter.kind !== 'letter' || need.kind !== 'need' || !need.need[1] || sideOf(letter) !== need.need[0]) return null
    if (letter.mod && need.mod && letter.mod !== need.mod) return null
    return { kind: 'function', fn: (letter.letter + need.need[1]) as Fn, ...mod(letter.mod ?? need.mod ?? '') }
  }
  const [o, d] = sideOf(a) === 'O' ? [a, b] : [b, a]
  if (o.kind === 'letter' && d.kind === 'letter') return { kind: 'family', letters: [o.letter, d.letter] }
  if (o.kind !== d.kind || !needOf(o)?.[1] || !needOf(d)?.[1]) return null
  return { kind: 'animal', animal: ANIMAL_BY_PARTS[`${needOf(o)} + ${needOf(d)}`], last: false }
}

const same = (a: Token | null, b: Token) => !!a && say({ ...a, mod: undefined } as Token) === say({ ...b, mod: undefined } as Token) && a.kind === b.kind
// Two ends of one axis: opposites, and where both say a modality, opposite ones. Two bare `O` or two
// bare `D` are an axis whose ends are not known yet.
const onAxis = (a: Token, b: Token) => {
  const mods = !('mod' in a && 'mod' in b && a.mod && b.mod) || a.mod !== b.mod
  if (a.kind === 'need' && b.kind === 'need' && !a.need[1]) return a.need === b.need && mods
  return same(opposite(a), b) && mods
}

type Read<T> = { ok: T } | { error: string }

function figure(name: FigureName, arg: string): Read<Figure> {
  const args = arg.split(',').map((part) => part.trim())
  if (name === 'checklist') {
    const selection = checklistSeed(arg)
    return selection ? { ok: { kind: 'checklist', selection } } : { error: 'Use a valid type code or compatible coin choices for the checklist.' }
  }
  if (name === 'pyramid') {
    const ok = args.length <= 4 && new Set(args).size === args.length && args.every((level) => /^[1-4]$/.test(level))
    return ok ? { ok: { kind: 'pyramid', levels: args.map(Number) as (1 | 2 | 3 | 4)[] } } : { error: `"${arg}" is not a list of Social Types. Write one to four levels, such as 3 or 1,2,3,4.` }
  }
  const order = arg.replace(/[\s/()]/g, '').toUpperCase() as SpectrumOrder
  if (name === 'stack') {
    if (ORDERS.includes(order)) return { ok: { kind: 'stack', order } }
    const types = sketchOf(arg)
    const settled = types && shapeOf(types).rows.every((row) => row.animals.length === 1)
    return settled ? { ok: { kind: 'stack', order: types[0].order as SpectrumOrder, types } } : { error: `"${arg}" is not an Animal stack. Write an order such as CPSB, two Saviors with an order that fits them such as Ni,Te,BPCS, or a complete type code.` }
  }
  if (name === 'spectrum') {
    return ORDERS.includes(order) ? { ok: { kind: 'spectrum', order } } : { error: `"${arg}" is not an Animal order. Write all four Animals, such as PBCS or PB/C(S).` }
  }
  if (name === 'diagram') {
    const types = sketchOf(arg)
    return types ? { ok: { kind: 'diagram', types } } : { error: `"${arg}" is not a type diagram. Give the first Savior and the second, one Observer and one Decider, each as a need, letter or function with m or f in front if it is known, such as Oi,De or N,T or Oi,mF, then an Animal order that fits them if you want one.` }
  }
  const tokens = args.map(guess)
  const unknown = args.find((_, i) => !tokens[i])
  if (unknown !== undefined) return { error: `"${unknown}" is not a letter, need, function, family or Animal name.` }
  const [a, b, c, d] = tokens as Token[]
  if (name === 'axis') {
    if (tokens.length !== 2 && tokens.length !== 4) return { error: 'An axis takes two ends, or four for two axes: outer pair first, then the middle pair.' }
    if (!onAxis(a, b)) return { error: `${say(a)} and ${say(b)} are not two ends of one axis.` }
    if (tokens.length === 2) return { ok: { kind: 'axis', axes: [[a, b]] } }
    if (!onAxis(c, d)) return { error: `${say(c)} and ${say(d)} are not two ends of one axis.` }
    if (a.kind !== c.kind || sideOf(a) === sideOf(c)) return { error: 'Two axes together must be one observer axis and one decider axis of the same kind.' }
    return { ok: { kind: 'axis', axes: [[a, b], [c, d]] } }
  }
  if (tokens.length !== 2 && tokens.length !== 3) return { error: 'A combination takes two parts, and optionally what they make.' }
  const result = combine(a, b)
  if (!result) return { error: `${say(a)} and ${say(b)} do not combine.` }
  if (c && !same(result, c)) return { error: `${say(a)} and ${say(b)} make ${say(result)}, not ${say(c)}.` }
  return { ok: { kind: 'combine', parts: [a, b], result } }
}

// A figure's values, or null when they do not hold together.
export function readFigure(name: FigureName, arg: string): Figure | null {
  const read = figure(name, arg)
  return 'ok' in read ? read.ok : null
}

// Every `:name[value]` in a run of words. Never after a letter, a digit or another colon, so the
// colon of a time, an address or a `key:value` is not one.
const DIRECTIVE = /(?<![\w:])(::?)([A-Za-z]+)\[([^\]\n]{0,48})\]/g
const names = [...MARKS, ...FIGURES]

// While a reply is arriving, its last characters may be the start of a mark whose end is not here
// yet. Leave that start out until the rest arrives, so its colons and brackets never show.
export function hold(text: string): string {
  const m = /(?<![\w:])::?([a-z]*)(\[[^\]\n]*)?$/.exec(text)
  if (!m) return text
  return (m[2] ? names.includes(m[1] as MarkName) : names.some((name) => name.startsWith(m[1]))) ? text.slice(0, m.index) : text
}

// The small form of a figure too big for a table or a sentence: a stack as its four Animals, and
// Social Types as their marks. Null when the figure has no such form.
function small(name: FigureName, arg: string): Token[] | null {
  const read = name === 'stack' || name === 'pyramid' ? readFigure(name, arg) : null
  if (read?.kind === 'stack') return [...read.order].map((animal, i) => ({ kind: 'animal', animal: animal as Animal, last: i === 3 }))
  if (read?.kind === 'pyramid') return read.levels.map((level) => ({ kind: 'social', level }))
  return null
}

// What a run of words holds, in order: plain words, marks, and figures. A figure is only a figure
// alone on its line (`alone`). Anywhere else, and whenever its values do not hold together, it falls
// back to the marks it names. A mark that names nothing real falls back to its value as plain words.
// A name that is not one of ours is left exactly as written.
export type Piece = string | { mark: MarkName; arg: string; token: Token } | { figure: FigureName; arg: string }
export function pieces(text: string, alone = false): Piece[] {
  if (alone) {
    const m = /^::([a-z]+)\[([^\]\n]{0,48})\]$/.exec(text.trim())
    if (m && isFigure(m[1]) && readFigure(m[1], m[2])) return [{ figure: m[1], arg: m[2] }]
    // Two to four figures on one line stand side by side.
    const row = [...text.trim().matchAll(/::([a-z]+)\[([^\]\n]{0,48})\]/g)]
    const only = !text.trim().replace(/::[a-z]+\[[^\]\n]{0,48}\]/g, '').trim()
    if (only && row.length > 1 && row.length < 5 && row.every(([, name, arg]) => isFigure(name) && !WIDE.includes(name) && readFigure(name, arg)))
      return row.map(([, name, arg]) => ({ figure: name as FigureName, arg }))
  }
  const out: Piece[] = []
  let at = 0
  for (const m of text.matchAll(DIRECTIVE)) {
    const [raw, , name, arg] = m
    if (!isMark(name) && !isFigure(name)) continue
    out.push(text.slice(at, m.index))
    at = m.index + raw.length
    if (isMark(name)) {
      // A real symbol under the wrong name, such as a need called a letter, is drawn as what it is.
      const token = readToken(name, arg) ?? guess(arg)
      out.push(token ? { mark: token.kind, arg: say(token), token } : arg)
    } else if (small(name, arg)) {
      out.push(...small(name, arg)!.flatMap((token, i): Piece[] => [i ? ' ' : '', { mark: token.kind, arg: say(token), token }]))
    } else if (name === 'spectrum' || name === 'checklist') {
      out.push(arg)
    } else {
      for (const [i, part] of arg.split(',').entries()) {
        const token = guess(part)
        out.push(i ? ' ' : '', token ? { mark: token.kind, arg: say(token), token } : part.trim())
      }
    }
  }
  out.push(text.slice(at))
  return out.filter((piece) => piece !== '')
}

// Code, links and raw HTML are never read for marks. For checking, blank them out and keep every
// other character where it was.
// shortcut: found by pattern, not by parsing Markdown, so an unusual fence or link may be misread; read the parsed tree if the linter ever disagrees with what is drawn.
const blank = (text: string) =>
  text.replace(/^ {0,3}(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:^ {0,3}\1[`~]*[ \t]*$|(?![\s\S]))|(`+)[\s\S]*?\2|<[^>\n]*>|\[(?:[^\][\n]|\[[^\][\n]*\])*\]\([^)\n]*\)|https?:\/\/\S+/gm, (found) => found.replace(/[^\n]/g, ' '))

export type Issue = { index: number; raw: string; message: string }

// Checks a whole reply before or after it is shown: every mark and figure that would not draw as
// written, where it is, and why, in words the writer can act on. An empty list means all of it draws.
export function lint(text: string): Issue[] {
  const clean = blank(text)
  const issues: Issue[] = []
  for (const m of clean.matchAll(DIRECTIVE)) {
    const [raw, colons, name, arg] = m
    const index = m.index
    const issue = (message: string) => issues.push({ index, raw, message })
    if (!isMark(name) && !isFigure(name)) {
      if (names.includes(name.toLowerCase() as MarkName)) issue(`Write "${name.toLowerCase()}" in lower case.`)
      continue
    }
    if (isMark(name)) {
      if (colons !== ':') issue(`"${name}" is a mark inside a sentence: write it with one colon.`)
      else if (!readToken(name, arg)) issue(`"${arg}" is not a ${name} this notation knows.`)
      continue
    }
    const read = figure(name, arg)
    const start = clean.lastIndexOf('\n', index - 1) + 1
    const end = clean.indexOf('\n', index)
    const line = clean.slice(start, end < 0 ? undefined : end).replace(/^[\s>]*(?:[-*+]|\d+[.)])?\s*/, '').trim()
    if (colons !== '::') issue(`"${name}" is a figure: write it with two colons, alone on its own line.`)
    else if ('error' in read) issue(read.error)
    else if (line !== raw && !pieces(line, true).every((piece) => typeof piece !== 'string' && 'figure' in piece)) issue(`A figure stands alone on its own line. Move ${raw} out of the sentence.`)
  }
  return issues
}

// The lines of a reply that hold a figure where it cannot be drawn: any figure in a table, and a big
// one in a sentence, a heading or with values that do not hold together. While a reply is arriving its
// last line is judged only once it is a table row, since a row of figures may not be finished.
const BIG: readonly FigureName[] = ['diagram', 'stack', 'pyramid', 'spectrum', 'checklist']
export function misplacedFigures(text: string, done: boolean): string[] {
  const written = text.split('\n')
  return blank(text).split('\n').flatMap((line, i, lines) => {
    const names = [...line.matchAll(DIRECTIVE)].flatMap(([, , name]) => (isFigure(name) ? [name] : []))
    const table = /^\s*\|/.test(line)
    if (!names.length || (!done && !table && i === lines.length - 1)) return []
    const alone = line.replace(/^[\s>]*(?:[-*+]|\d+[.)])?\s*/, '')
    const drawn = pieces(alone, true).every((piece) => typeof piece !== 'string' && 'figure' in piece)
    return table || (!drawn && names.some((name) => BIG.includes(name))) ? [written[i].trim()] : []
  })
}
