import { ANIMALS, LETTERS, orderCode } from './ops'
import type { Order } from './ops'

// Checks the OPS types a reply gives to named people against the directory, as the reply is written.
// It reads only what the assistant wrote. What the person asked never decides which tool runs.

export type Listed = { name: string; code: string; social: number | null }
export const listedCode = ({ code, social }: Listed) => code + (social ? ` #${social}` : '')

const MARKUP = String.raw`[\s*_\x60|,·-]{0,8}`
const PAIR = String.raw`(?<first>[NSTF][ie])\s?\/\s?(?<second>[NSTF][ie])`
const ANIMAL_ORDER = String.raw`(?<order>[SCBP]{2}\s?\/\s?[SCBP]\s?\([SCBP]\)|(?<=[ie]${MARKUP})[SCBP]{4})(?![\p{L}\p{N}])`
// A whole code, part of one, or an Animal order alone.
const CLAIM = new RegExp(
  String.raw`(?<![\p{L}\p{N}/])(?:(?:(?<mod>[MF]{2})${MARKUP})?${PAIR}(?:${MARKUP}${ANIMAL_ORDER})?|${ANIMAL_ORDER.replaceAll('?<order>', '?<alone>')})(?:${MARKUP}#\s?(?<social>[1-4])(?!\d))?`,
  'dgu',
)
// The start of a code whose rest has not arrived yet, down to its first letter.
const PART_OF_PAIR = String.raw`[NSTF](?:[ie]\s?(?:\/\s?(?:[NSTF][ie]?)?)?)?`
const PART_OF_ORDER = String.raw`[SCBP]{1,2}\s?(?:\/\s?(?:[SCBP]\s?(?:\([SCBP]?)?)?)?`
const STARTED = new RegExp(String.raw`(?<![\p{L}\p{N}/])(?=[MFNSTCBP])(?:[MF]|(?:[MF]{2}${MARKUP})?(?:${PART_OF_PAIR})?${MARKUP}(?:${PART_OF_ORDER})?)$`, 'u')

type Part = 'mod' | 'first' | 'second' | 'order' | 'alone' | 'social'
type Claim = { start: number; end: number; parts: Partial<Record<Part, { text: string; start: number; end: number }>>; full: boolean; pair: boolean; code: string }

const squash = (text: string) => text.replace(/[\s*_`|,·-]/g, '')
const letters = (order: string) => order.replace(/[^SCBP]/g, '')

function claimsIn(line: string): Claim[] {
  return [...line.matchAll(CLAIM)].flatMap((match) => {
    const parts: Claim['parts'] = {}
    for (const [name, text] of Object.entries(match.groups!)) {
      if (text === undefined) continue
      const [start, end] = match.indices!.groups![name]
      parts[name as Part] = { text, start, end }
    }
    const order = parts.order ?? parts.alone
    // Two Saviors are an observer and a decider. Ni/Se is an axis.
    const observes = (fn: string) => /^[NS]/.test(fn)
    if (parts.first && observes(parts.first.text) === observes(parts.second!.text)) return []
    if (order && new Set(letters(order.text)).size !== 4) return []
    const start = match.index
    return [{ start, end: start + match[0].length, parts, full: !!(parts.mod && parts.first && order), pair: !parts.mod && !order, code: squash(match[0]).replace(/#\d$/, '') }]
  })
}

// What the directory has in the place of each part of a claim.
function recorded(person: Listed): Record<Part, string> {
  const [mod, pair, order] = person.code.split(' ')
  const [first, second] = pair.split('/')
  return { mod, first, second, order, alone: order, social: person.social ? String(person.social) : '' }
}
function agrees(claim: Claim, person: Listed) {
  const right = recorded(person)
  return Object.entries(claim.parts).every(([part, { text }]) => (part === 'order' || part === 'alone' ? letters(text) === letters(right.order) : text === right[part as Part]))
}

// Leaves out every whole code the person did not give, for notes that must not become a source of types.
export function withoutCodes(text: string, theirs: readonly string[]) {
  const given = new Set(theirs.flatMap((each) => each.split('\n').flatMap(claimsIn)).map(({ code }) => code))
  const claims = claimsIn(text).filter(({ full, code }) => full && !given.has(code))
  return claims.reverse().reduce((kept, { start, end }) => kept.slice(0, start) + '[look it up]' + kept.slice(end), text)
}

type Word = { key: string; text: string; start: number; end: number }
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').replace(/['’.]/g, '').toLowerCase()
const wordsIn = (text: string): Word[] =>
  Array.from(text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}.'’]*/gu), (match) => {
    const word = match[0].replace(/['’]s?$|\.$/u, '')
    return { key: plain(word), text: word, start: match.index, end: match.index + word.length }
  })
const capital = (word?: Word) => !!word && /^[\p{Lu}\p{N}]/u.test(word.text)

// Words that start a label in a lesson, not a name.
const ORDINARY = new Set(
  [
    ...Object.values(ANIMALS).map(({ name }) => name),
    ...Object.values(LETTERS),
    ...'a an the and or for with without in on at of to is was are if so but not no yes this that these those here there it its his her their your my our you i we they he she who what when where why how as by from'.split(' '),
    ...'type types typed typing twin twins code codes full official opposite same similar close closest match matches result results answer note notes tip example examples sample case option options step part summary breakdown comparison compare versus vs first second third fourth last next one two three four five'.split(' '),
    ...'ops objective personality academy celebrity archive directory record records recorded person people name names celebrity saved social coin coins need needs observer decider observing deciding function functions savior saviors demon demons lead stack order animal animals modality modalities sexual sexuals tester visual audio kinesthetic masculine feminine double single activated activation glass lizard jumper standard dominant dominance info energy introverted extroverted introvert extrovert family quadra alpha beta gamma delta temperament organize gather self tribe flex friends responsibility specialize specialist mbti grant'.split(' '),
    ...'oi oe di de ni ne si se ti te fi fe nf nt sf st ff fm mf mm intj intp entj entp infj infp enfj enfp istj isfj estj esfj istp isfp estp esfp'.split(' '),
    ...'however meanwhile also now then current correct actual final overall key main short quick given hypothetical fictional'.split(' '),
  ].map((word) => word.toLowerCase()),
)

// A line whose only words before the code say that it is a type.
const TYPE_LABEL = /^[^\p{L}\p{N}]*(?:[\p{L}'’ ]{0,24}\b(?:type|code)\b[\p{L} ]{0,12})?[^\p{L}\p{N}]*$/iu

export type Roster = { find: (words: readonly Word[], at: number) => { person: Listed; length: number } | undefined }
const LONGEST = 6
// Joins two words of one name: a space, a hyphen, or the quotes and brackets around a nickname.
const joined = (text: string, a: Word, b: Word) => /^[\s\-"“”(&.]{1,4}$/.test(text.slice(a.end, b.start))

export function roster(rows: readonly Listed[]): Roster {
  const byName = new Map<string, Listed>()
  const key = (name: string) => wordsIn(name).map((word) => word.key).join(' ')
  for (const row of rows) byName.set(key(row.name), row)
  // “Trixie Mattel (Brian Firkus)” is found by either name, when it has more than one word.
  for (const row of rows)
    for (const name of row.name.match(/[^()]+/g) ?? []) if (key(name).includes(' ') && !byName.has(key(name))) byName.set(key(name), row)
  return {
    find(words, at) {
      for (let length = Math.min(LONGEST, words.length - at); length > 0; length--) {
        const person = byName.get(words.slice(at, at + length).map((word) => word.key).join(' '))
        if (person && (length > 1 || capital(words[at]) || person.name.startsWith(words[at].text))) return { person, length }
      }
    },
  }
}

type Subject = { start: number; end: number; people: Listed[]; name: string }

export type TypeGuard = ReturnType<typeof typeGuard>

// `theirs` is what the person wrote, which is theirs to have repeated. `earlier` is what past replies said.
// `names` turns off the check on people outside the directory, for a chat whose files may list them.
export function typeGuard(people: Roster, { theirs = [], earlier = [], names = true }: { theirs?: readonly string[]; earlier?: readonly string[]; names?: boolean } = {}) {
  const codesOf = (texts: readonly string[]) => new Set(texts.flatMap((text) => text.split('\n').flatMap((line) => claimsIn(line).map((claim) => claim.code))))
  const given = codesOf(theirs)
  const said = codesOf(earlier)
  const theirWords = new Set(theirs.flatMap(wordsIn).map((word) => word.key))
  // Whether the person gave this code and named who it is for. A code they gave for themselves is not proof about anyone else.
  const proposed = (claim: Claim, { people: candidates, name }: Subject) =>
    given.has(claim.code) &&
    (candidates.length ? candidates.some((person) => wordsIn(person.name).some(({ key }) => key.length > 2 && theirWords.has(key))) : wordsIn(name).every(({ key }) => theirWords.has(key)))
  const evidence = new Set<string>()
  // Everyone this reply names, and the first and last names of everyone who has come up in the chat.
  const named = new Set<Listed>()
  const aliases = new Map<string, Set<Listed>>()
  const stated = new Set<Listed>()
  const wrong = new Set<Listed>()
  const unlisted = new Set<string>()
  const flagged: string[] = []
  let line = ''
  let released = 0
  let held = false
  // The one person the lines above are about, the names over a table's columns, and a code whose names follow it.
  let about: Listed | undefined
  let columns: (Listed | undefined)[] = []
  let heading: Claim | undefined
  // Someone the directory lacks, when the lines above are about them.
  let outsider: string | undefined
  // Whether this list or table is one of people.
  let among = false

  function meet(person: Listed) {
    const parts = wordsIn(person.name)
    if (parts.length < 2) return
    for (const { key } of [parts[0], parts.at(-1)!]) if (key.length > 2 && key !== 'will' && !ORDINARY.has(key)) aliases.set(key, (aliases.get(key) ?? new Set()).add(person))
  }
  function subjectsIn(text: string): Subject[] {
    const words = wordsIn(text)
    const found: Subject[] = []
    const taken = new Set<number>()
    const beside = (from: number, to: number) =>
      [[from - 1, from], [to, to + 1]].some(([a, b]) => words[a] && words[b] && text.slice(words[a].end, words[b].start) === ' ' && capital(words[a]) && capital(words[b]) && !ORDINARY.has(words[a === from - 1 ? a : b].key))
    for (let i = 0; i < words.length; i++) {
      const hit = people.find(words, i)
      if (!hit) continue
      const last = i + hit.length - 1
      // “Prince” is not in “Prince Harry”, and the words of a name stand together.
      if (hit.length === 1 && (beside(i, i) || ORDINARY.has(words[i].key))) continue
      if (words.slice(i, last).some((word, n) => !joined(text, word, words[i + n + 1]))) continue
      meet(hit.person)
      for (let n = i; n <= last; n++) taken.add(n)
      found.push({ start: words[i].start, end: words[last].end, people: [hit.person], name: hit.person.name })
      i = last
    }
    // “Ellen” alone, once Ellen DeGeneres has come up. More than one person can share it.
    words.forEach((word, i) => {
      const same = aliases.get(word.key)
      if (same && !taken.has(i) && capital(word) && !beside(i, i)) found.push({ start: word.start, end: word.end, people: [...same], name: word.text })
    })
    return found.sort((a, b) => a.start - b.start)
  }
  for (const text of [...earlier, ...theirs]) for (const row of text.split('\n')) subjectsIn(row)

  // A name nobody in the directory has: capitalized words just before the code.
  function stranger(text: string, from: number, claim: Claim): Subject | undefined {
    const words = wordsIn(text.slice(from, claim.start)).map((word) => ({ ...word, start: word.start + from, end: word.end + from }))
    for (let end = words.length; end > 0; end--) {
      let start = end
      while (start > 0 && capital(words[start - 1]) && !ORDINARY.has(words[start - 1].key) && end - start < 4 && (start === end || joined(text, words[start - 1], words[start]))) start--
      if (start === end) continue
      const subject = { start: words[start].start, end: words[end - 1].end, people: [], name: words.slice(start, end).map((word) => word.text).join(' ') }
      if (!direct(text, subject, claim)) continue
      if (end - start > 1) return claim.pair && !among ? undefined : subject
      // One capitalized word can be any label. It counts as a name only with a code that nothing supplied,
      // among other people or as in “Madonna’s type is”.
      const person = (labels(text, subject) && named.size > 0) || /^['’]s\s/.test(text.slice(subject.end))
      return person && !claim.pair && !evidence.has(claim.code) ? subject : undefined
    }
  }

  // Two to four capitalized words that could be somebody’s full name.
  function fullName(text: string) {
    const words = wordsIn(text)
    return words.length > 1 && words.length < 5 && words.every((word) => capital(word) && !ORDINARY.has(word.key)) ? words.map((word) => word.text).join(' ') : undefined
  }
  const stranded = (name: string): Subject => ({ start: 0, end: 0, people: [], name })

  const labels = (text: string, subject: Subject) => /^[\s>#|*_`+\-\d.)[\]]*$/.test(text.slice(0, subject.start)) && /^[*_`\])]*\s*(?:\([^)]*\)|,[^:|]{0,60})?[*_`]*\s*[:|–—-]/.test(text.slice(subject.end))
  // The code is said to be this person's, with nothing between them that could mean otherwise.
  const direct = (text: string, subject: Subject, claim: Claim) =>
    labels(text, subject) || /^(?:['’]s?)?[^\p{L}\p{N}]*(?:(?:is|was|as|are|has|typed|recorded|listed|official|OPS|type|code|full|the|an?|in|directory|archive)[^\p{L}\p{N}]+)*$/iu.test(text.slice(subject.end, claim.start))

  function review(text: string): string {
    const claims = claimsIn(text)
    const subjects = subjectsIn(text)
    for (const { people: [person, another] } of subjects) if (!another) named.add(person)
    const row = /^\s*\|/.test(text)
    const listed = /^\s*(?:[-*+]|\d+[.)])\s/.test(text)
    const title = /^\s*#{1,6}\s/.test(text) || /^\s*\*\*[^*]+\*\*:?\s*$/.test(text)
    const edits: { start: number; end: number; text: string }[] = []
    if (listed || row) among ||= subjects.some((subject) => subject.people.length === 1 && labels(text, subject))
    else if (text.trim()) among = false
    const cell = (at: number) => text.slice(0, at).split('|').length - 1

    const only = subjects.length === 1 && subjects[0].people.length === 1 ? subjects[0].people[0] : undefined
    if (row && !claims.length && subjects.length > 1) {
      columns = []
      for (const { start, people } of subjects) if (people.length === 1) columns[cell(start)] = people[0]
    } else if (!row) columns = []

    // Past the marks that close around a code, so a note never lands inside them.
    const after = (claim: Claim) => claim.end + /^[`*_)]*/.exec(text.slice(claim.end))![0].length
    const note = (claim: Claim, words: string) => edits.push({ start: after(claim), end: after(claim), text: ` (${words})` })
    const lists = (person: Listed) => `the OPS directory lists ${person.name} as \`${listedCode(person)}\``
    // Whatever follows a wrong code on its line explains that code.
    const tail = (claim: Claim) => (row || claims.at(-1) !== claim ? [] : [{ start: after(claim), end: text.length, text: '' }])

    const judge = (claim: Claim, subject: Subject, sure: boolean) => {
      const { people: candidates } = subject
      const match = candidates.find((person) => agrees(claim, person))
      if (match) return void (claim.full && stated.add(match))
      // The right code is on the same line or already given, so this one is a contrast.
      if (candidates.some((person) => stated.has(person) && !sure) || candidates.some((person) => claims.some((other) => Object.keys(other.parts).length >= Object.keys(claim.parts).length && agrees(other, person)))) return
      if (proposed(claim, subject)) return void note(claim, 'not what the OPS directory lists')
      // Their own type beside someone’s name, unless the two are said to match.
      if (given.has(claim.code) && !sure && !/\b(?:shar|same|twin|match|identical|include)/i.test(text)) return
      for (const person of candidates) wrong.add(person)
      const [person, another] = candidates
      if (another || !sure || said.has(claim.code)) return void note(claim, another ? 'not verified in the OPS directory' : lists(person))
      const right = recorded(person)
      for (const [part, { start, end }] of Object.entries(claim.parts)) {
        if (part === 'social' && !right.social) edits.push({ start: start - /\s*#\s?$/.exec(text.slice(0, start))![0].length, end, text: '' })
        else edits.push({ start, end, text: part === 'order' || part === 'alone' ? orderCode(letters(right.order) as Order) : right[part as Part] })
      }
      if (labels(text, subject)) edits.push(...tail(claim))
      stated.add(person)
    }

    const reject = (claim: Claim, subject: Subject, explained: boolean) => {
      if (proposed(claim, subject)) return
      unlisted.add(subject.name)
      const [open, close] = [/`*$/.exec(text.slice(0, claim.start))![0].length, /^`*/.exec(text.slice(claim.end))![0].length]
      edits.push({ start: claim.start - open, end: claim.end + close, text: 'no verified type in the OPS directory' }, ...(explained ? tail(claim) : []))
    }

    claims.forEach((claim, i) => {
      const from = i ? claims[i - 1].end : 0
      const before = subjects.filter((subject) => subject.end <= claim.start && subject.start >= from)
      const nearest = before.at(-1)
      const alone = names && (!nearest || !direct(text, nearest, claim)) ? stranger(text, Math.max(from, nearest?.end ?? 0), claim) : undefined
      if (alone) reject(claim, alone, labels(text, alone))
      else if (row && subjects.length === 1) judge(claim, subjects[0], true)
      else if (nearest) {
        // “A and B are both …” speaks for each of them.
        const group = [nearest]
        for (const subject of before.slice(0, -1).reverse()) {
          if (!/^[\s*_`]*(?:,|&|\/|and|, and)[\s*_`]*$/i.test(text.slice(subject.end, group[0].start))) break
          group.unshift(subject)
        }
        // Functions alone come up in any lesson, so they count only when they are given as the person's type.
        if (claim.pair && !direct(text, nearest, claim)) return
        for (const subject of group) judge(claim, subject, group.length === 1 && direct(text, subject, claim))
      } else if (row && columns[cell(claim.start)]) {
        const person = columns[cell(claim.start)]!
        judge(claim, { start: 0, end: 0, people: [person], name: person.name }, true)
      } else if (!claim.pair) {
        // “Type: …” under somebody’s name.
        const typed = TYPE_LABEL.test(text.slice(0, claim.start))
        const next = subjects.filter((subject) => subject.start >= claim.end && subject.end <= (claims[i + 1]?.start ?? text.length) && !/[.!?;][*_`)”"]*\s/.test(text.slice(claim.end, subject.start)))
        if (next.length) for (const subject of next) judge(claim, subject, false)
        else if (outsider && names && typed) reject(claim, stranded(outsider), false)
        else if (about && claim.full && !stated.has(about) && !evidence.has(claim.code) && !given.has(claim.code)) judge(claim, { start: 0, end: 0, people: [about], name: about.name }, typed)
        else if (about && claim.full && agrees(claim, about)) stated.add(about)
      }
    })

    // Names listed under a code they are said to share.
    if (heading && !claims.length && (listed || row)) {
      const missed = subjects.filter(({ people: [person, another] }) => !another && !agrees(heading!, person)).map(({ people: [person] }) => person)
      for (const person of missed) wrong.add(person)
      const notes = missed.map(lists)
      // An entry that is only a name, or a name in a list of people.
      const entry = /^\s*(?:[-*+]|\d+[.)]|\|)\s*([^:|–—(]+)(.*)$/u.exec(text)
      const name = names && !subjects.length && entry && (among || /^\s*(?:\([^)]*\))?[\s|]*$/.test(entry[2])) && !entry[2].startsWith(':') ? fullName(entry[1]) : undefined
      if (name && !proposed(heading, stranded(name))) {
        unlisted.add(name)
        notes.push('not verified in the OPS directory')
      }
      // Inside the last cell of a table row, or at the end of a line.
      const end = row ? Math.max(text.lastIndexOf('|'), 0) : text.length
      if (notes.length) edits.push({ start: end, end, text: ` (${notes.join('; ')})` })
    } else if (text.trim() && !listed && !row) heading = undefined
    if (claims.length === 1 && claims[0].full && !subjects.length && !about && (title || /:[\s*_]*$/.test(text))) heading = claims[0]

    const above = /^\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|(?=\*\*))\s*([^:|–—(]+)(?:\([^)]*\))?[\s*_:]*$/u.exec(text)
    if (subjects.length || title) outsider = undefined
    if (above && !subjects.length && !claims.length) outsider = fullName(above[1])
    if (only) about = only
    else if (subjects.length > 1 || /^\s*#{1,6}\s/.test(text)) about = undefined

    let result = text
    for (const edit of edits.sort((a, b) => b.start - a.start || b.end - a.end)) result = result.slice(0, edit.start) + edit.text + result.slice(edit.end)
    return result
  }

  // What can be shown of the current line. A code waits for the end of its line, since a name can follow it.
  function ready() {
    if (held || (heading && /^\s*\|/.test(line))) return released
    // Everything before this was already looked at.
    const from = Math.max(0, released - 1)
    const rest = line.slice(from)
    const [claim] = claimsIn(rest)
    held = !!claim
    const start = from + Math.min(claim?.start ?? rest.length, STARTED.exec(rest)?.index ?? rest.length)
    // The marks that open a code go with it.
    return Math.max(released, start - /[`*_]*$/.exec(line.slice(from, start))![0].length)
  }

  return {
    // People the reply gave a wrong type, names it gave a type that the directory lacks, and everyone it named.
    wrong,
    unlisted,
    named,
    // The lines they were in, as written. For evaluation only, never for a log.
    flagged,
    get failed() {
      return wrong.size + unlisted.size > 0
    },
    // What a tool returned this turn.
    allow(result: unknown) {
      for (const code of codesOf([JSON.stringify(result) ?? ''])) evidence.add(code)
    },
    // What the person wrote earlier in the chat, found again this turn.
    recall(texts: readonly string[]) {
      for (const code of codesOf(texts)) given.add(code)
      for (const word of texts.flatMap(wordsIn)) theirWords.add(word.key)
    },
    push(chunk: string, end = false) {
      let out = ''
      const lines = (line + chunk).split('\n')
      line = lines.pop()!
      const finish = (text: string) => {
        const before = wrong.size + unlisted.size
        const fixed = review(text)
        if (wrong.size + unlisted.size > before) flagged.push(text)
        // Nothing before the first code has changed, and only that much was shown.
        out += fixed.slice(released)
        released = 0
        held = false
      }
      for (const text of lines) {
        finish(text)
        out += '\n'
      }
      if (end) {
        finish(line)
        line = ''
        return out
      }
      const next = ready()
      out += line.slice(released, next)
      released = next
      return out
    },
  }
}
