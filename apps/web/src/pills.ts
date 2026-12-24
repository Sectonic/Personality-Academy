// Pills inside a plain text field. A field can only hold text, so the room round a pill is text too: a
// wider space where a pill meets another or meets other words, and one that does not break inside it. Each
// stands for one ordinary space, so every letter keeps its place and `plain` gives back what was typed.
const BETWEEN = '\u2003'
const BESIDE = '\u2002'
const WITHIN = '\u00a0'
export const plain = (text: string) => text.replace(/[\u2002\u2003\u00a0]/g, ' ')

// A filter and the words it came from, as places in the query.
export type Mark = { key: string; not: boolean; words: readonly number[] }

type Piece = { text: string; word?: number }
function piecesOf(text: string): Piece[] {
  let word = 0
  return (text.match(/\s+|\S+/g) ?? []).map((text) => (/\s/.test(text) ? { text } : { text, word: word++ }))
}
const wordsOf = (text: string) => text.match(/\S+/g) ?? []
const markAt = (marks: readonly Mark[], word?: number) => (word === undefined ? undefined : marks.find((mark) => mark.words.includes(word)))

// The text cut where a pill starts or ends. Neighbouring words of one filter are one pill, with the space
// between them.
export function runsOf(text: string, marks: readonly Mark[]): { text: string; mark?: Mark }[] {
  const runs: { text: string; mark?: Mark }[] = []
  const pieces = piecesOf(text)
  pieces.forEach((piece, i) => {
    const before = markAt(marks, pieces[i - 1]?.word)
    const mark = piece.word === undefined ? (before && before === markAt(marks, pieces[i + 1]?.word) ? before : undefined) : markAt(marks, piece.word)
    const last = runs.at(-1)
    if (last && last.mark === mark) last.text += piece.text
    else runs.push({ text: piece.text, mark })
  })
  return runs
}

// The same text with the spaces its pills need. A pill that `fits` on one line is kept on one.
export function dress(text: string, marks: readonly Mark[], fits: (text: string) => boolean): string {
  const runs = runsOf(plain(text), marks)
  return runs
    .map((run, i) => {
      if (run.mark) return fits(run.text) ? run.text.replace(/ /g, WITHIN) : run.text
      // Between two pills there is nothing but the space. Beside one there are other words too.
      const [before, after] = [runs[i - 1]?.mark, runs[i + 1]?.mark]
      if (before && after && !run.text.trim()) return BETWEEN + run.text.slice(1)
      return run.text.replace(/^ /, before ? BESIDE : ' ').replace(/(\S.*) $/, after ? `$1${BESIDE}` : '$1 ')
    })
    .join('')
}

// The filters of the last query that was read, put on what is in the field now. Words before and after the
// place being edited keep their pill. A pill with a word changed is gone until the text is read again.
export function carry(read: { q: string; marks: readonly Mark[] }, text: string): Mark[] {
  const [was, now] = [wordsOf(read.q), wordsOf(text)]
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
