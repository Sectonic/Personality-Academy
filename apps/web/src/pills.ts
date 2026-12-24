// Pills inside a plain text field. A field can only hold text, so the room round a pill is text too: a
// wider space where a pill meets another or meets other words, and one that does not break inside it. Each
// stands for one ordinary space, so every letter keeps its place and `plain` gives back what was typed.
const BETWEEN = '\u2003'
const BESIDE = '\u2002'
const WITHIN = '\u00a0'
// Punctuation after a pill is not in it. It is written as its full-width twin, which the same font draws as
// the ordinary mark with room for the pill's end before it.
const MARKS = ',.;:!?'
const WIDE = '\uff0c\uff0e\uff1b\uff1a\uff01\uff1f'
const widen = (marks: string) => marks && WIDE[MARKS.indexOf(marks[0])] + marks.slice(1)
export const plain = (text: string) => text.replace(/[\u2002\u2003\u00a0]/g, ' ').replace(/[\uff0c\uff0e\uff1b\uff1a\uff01\uff1f]/g, (mark) => MARKS[WIDE.indexOf(mark)])
const TRAILING = /[,.;:!?\uff0c\uff0e\uff1b\uff1a\uff01\uff1f]+$/

// A filter and the words it came from, as places in the query.
export type Mark = { key: string; not: boolean; words: readonly number[] }

type Piece = { text: string; word?: number }
function piecesOf(text: string): Piece[] {
  let word = 0
  return (text.match(/\s+|\S+/g) ?? []).map((text) => (/\s/.test(text) ? { text } : { text, word: word++ }))
}
const wordsOf = (text: string) => text.match(/\S+/g) ?? []
// Which pill each word is in. A word that several filters claim, as each “not” may be, goes with the one that
// has the word beside it, unless there is punctuation between them.
function ownersOf(text: string, marks: readonly Mark[]) {
  const words = wordsOf(text)
  const joined = (word: number) => word >= 0 && word + 1 < words.length && words[word].search(TRAILING) < 0
  return words.map((_, word) => {
    const claims = marks.filter((mark) => mark.words.includes(word))
    return claims.find((mark) => joined(word) && mark.words.includes(word + 1)) ?? claims.find((mark) => joined(word - 1) && mark.words.includes(word - 1)) ?? claims[0]
  })
}

// The text cut where a pill starts or ends. Neighbouring words of one filter are one pill, with the space
// between them.
export function runsOf(text: string, marks: readonly Mark[]): { text: string; mark?: Mark }[] {
  const runs: { text: string; mark?: Mark }[] = []
  const pieces = piecesOf(text)
  const owners = ownersOf(text, marks)
  const ownerOf = (piece?: Piece) => (piece?.word === undefined ? undefined : owners[piece.word])
  pieces.forEach((piece, i) => {
    const before = ownerOf(pieces[i - 1])
    // A pill never runs across punctuation.
    const goesOn = before && before === ownerOf(pieces[i + 1]) && pieces[i - 1].text.search(TRAILING) < 0
    const mark = piece.word === undefined ? (goesOn ? before : undefined) : ownerOf(piece)
    const last = runs.at(-1)
    if (last && last.mark === mark) last.text += piece.text
    else runs.push({ text: piece.text, mark })
  })
  return runs.flatMap((run, i) => {
    const end = run.mark ? run.text.search(TRAILING) : -1
    // The mark after a pill belongs with what follows it, up to the next pill.
    const before = runs[i - 1]
    const lead = !run.mark && before?.mark && before.text.search(TRAILING) > 0 ? before.text.slice(before.text.search(TRAILING)) : ''
    if (end > 0) return [{ ...run, text: run.text.slice(0, end) }, ...(i === runs.length - 1 ? [{ text: run.text.slice(end) }] : [])]
    return [{ ...run, text: lead + run.text }]
  })
}

// The same text with the spaces its pills need. A pill that `fits` on one line is kept on one.
export function dress(text: string, marks: readonly Mark[], fits: (text: string) => boolean): string {
  const runs = runsOf(plain(text), marks)
  return runs
    .map((run, i) => {
      // Between two pills there is nothing but the space. Beside one there are other words too.
      const [before, after] = [runs[i - 1]?.mark, runs[i + 1]?.mark]
      const [, stop, rest] = /^([,.;:!?]*)([^]*)$/.exec(run.mark ? (runs[i + 1]?.text ?? '') : run.text)!
      // A pill and the punctuation after it stay together.
      if (run.mark) return fits(run.text + widen(stop)) ? run.text.replace(/ /g, WITHIN) : run.text
      if (!before) return run.text.replace(/(\S.*) $/, after ? `$1${BESIDE}` : '$1 ')
      if (after && !rest.trim()) return widen(stop) + (stop ? BESIDE : BETWEEN) + rest.slice(1)
      return widen(stop) + rest.replace(/^ /, stop ? ' ' : BESIDE).replace(/(\S.*) $/, after ? `$1${BESIDE}` : '$1 ')
    })
    .join('')
}

// The filters of the last query that was read, put on what is in the field now. Words before and after the
// place being edited keep their pill. A pill with a word changed is gone until the text is read again.
export function carry(read: { q: string; marks: readonly Mark[] }, text: string): Mark[] {
  const [was, now] = [read.q, text].map((text) => wordsOf(plain(text)).map((word) => word.replace(TRAILING, '') || word))
  const short = Math.min(was.length, now.length)
  let head = 0
  while (head < short && was[head] === now[head]) head++
  let tail = 0
  while (tail < short - head && was.at(-1 - tail) === now.at(-1 - tail)) tail++
  const shift = now.length - was.length
  const place = (word: number) => (word < head ? word : word >= was.length - tail ? word + shift : undefined)
  return read.marks.flatMap((mark) => {
    const words = mark.words.flatMap((word) => place(word) ?? [])
    return words.length && words.length === mark.words.length ? [{ ...mark, words }] : []
  })
}
