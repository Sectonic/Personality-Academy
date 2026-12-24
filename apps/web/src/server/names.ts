// Finding a person by a name that is not quite right.
export const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

// How many letters have to be added, dropped, changed or swapped with their neighbour.
export function lettersOff(a: string, b: string): number {
  const rows = [Array.from({ length: b.length + 1 }, (_, j) => j)]
  for (let i = 1; i <= a.length; i++) {
    rows[i] = [i]
    for (let j = 1; j <= b.length; j++) {
      rows[i][j] = Math.min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) rows[i][j] = Math.min(rows[i][j], rows[i - 2][j - 2] + 1)
    }
  }
  return rows[a.length][b.length]
}

// The name as typed when the directory has it. Otherwise the closest run of as many words in anyone's
// name, a letter off for a short one and two for a longer one. With nothing that close, as typed.
export function nearestName(typed: string, names: readonly string[]): string {
  const wanted = plain(typed)
  if (names.some((name) => plain(name).includes(wanted))) return typed
  const count = wanted.split(' ').length
  let best = { off: wanted.length > 5 ? 2.5 : 1.5, text: typed }
  for (const name of names) {
    const words = name.split(' ')
    for (let i = 0; i + count <= words.length; i++) {
      const text = words.slice(i, i + count).join(' ')
      const off = lettersOff(wanted, plain(text))
      if (off < best.off) best = { off, text }
    }
  }
  return best.text
}
