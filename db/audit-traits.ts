// Read-only diagnostic. Change one independent code choice at a time, holding
// the other eight fixed. This describes the legacy tables, not empirical effects.
import { strict as assert } from 'node:assert'
import { allTypes } from '../src/codec'
import { stackOf } from '../src/ops'
import ranks from '../src/server/rank'
import { axes } from '../src/server/spectra'

const table: Record<string, number[]> = ranks
const codes = new Map<string, string>()
const choices = ['Decider lead', 'Oe', 'De', 'N', 'T', 'Second repeats observer', 'Info last', 'M sensory', 'M De']
for (const [key, type] of allTypes()) {
  const [first, second] = stackOf(type)
  const bits = [
    first.decider === type.saviors[0],
    first.observer[1] === 'e',
    first.decider[1] === 'e',
    first.observer[0] === 'N',
    first.decider[0] === 'T',
    first.observer === second.observer,
    'CB'.includes(type.order[3]),
    type.mod[0] === 'M',
    type.mod[1] === 'M',
  ].map(Number).join('')
  codes.set(bits, key)
}
assert.equal(codes.size, 512)
for (const [col, axis] of axes.entries()) {
  const values = [...codes.values()].map((key) => table[key][col])
  const center = (Math.max(...values) + Math.min(...values)) / 2
  console.log(axis, new Set(values).size, 'distinct ranks')
  for (const [i, choice] of choices.entries()) {
    const changes = []
    for (const [bits, key] of codes) {
      if (bits[i] !== '0') continue
      const other = codes.get(bits.slice(0, i) + '1' + bits.slice(i + 1))!
      const a = table[key][col]
      const b = table[other][col]
      changes.push({ delta: a - b, extreme: Math.abs(b - center) - Math.abs(a - center) })
    }
    assert.equal(changes.length, 256)
    const moved = changes.filter((c) => c.delta !== 0)
    const outward = moved.filter((c) => c.extreme > 0).length
    const inward = moved.filter((c) => c.extreme < 0).length
    console.log(' ', choice, 'changed', moved.length, 'outward', outward, 'inward', inward, 'max rank shift', Math.max(...changes.map((c) => Math.abs(c.delta))))
  }
}

// Research only. Compare the two energy rules on all legal one-swap pairs.
const candidate = 'SCBP CSBP SCPB SBCP BSCP CSPB CPSB PCSB SBPC BSPC CPBS PCBS BPSC PBSC BPCS PBCS'.split(' ')
const outward = 'SCBP'
const direction = (stack: string) => 'SC'.includes(stack[3]) ? 1 : -1
const legacy = [...new Set([...codes.values()].sort((a,b) => table[b][0] - table[a][0]).map((code) => code.slice(-4)))]
assert.deepEqual(new Set(legacy), new Set(candidate))
const reversals: string[] = []
let legal = 0
for (const stack of legacy) {
  for (let i = 0; i < 3; i++) {
    for (let j = i + 1; j < 4; j++) {
      if (outward.indexOf(stack[i]) > outward.indexOf(stack[j])) continue
      const swapped = [...stack]
      ;[swapped[i], swapped[j]] = [swapped[j], swapped[i]]
      const other = swapped.join('')
      if (!legacy.includes(other)) continue
      legal++
      if (legacy.indexOf(other) < legacy.indexOf(stack)) reversals.push(stack + ' → ' + other)
      assert.ok(candidate.indexOf(other) > candidate.indexOf(stack))
    }
  }
}
console.log(legal, 'legal outward swaps. PA-old reversals:', reversals)
const profiles = new Map<number, number>()
for (const [bits, code] of codes) {
  const stack = code.slice(-4)
  const middle = 2 * candidate.indexOf(stack) - 15
  const lead = bits[0] === '1' ? 1 : -1
  const score = 2 * middle + direction(stack) * lead
  assert.equal(Math.sign(score), direction(stack))
  assert.equal(Math.abs(score) - Math.abs(2 * middle), lead)
  profiles.set(score, (profiles.get(score) ?? 0) + 1)
}
assert.equal(profiles.size, 32)
assert.ok([...profiles.values()].every((n) => n === 16))
console.log('Candidate A passed all swaps and lead checks across 32 profiles of 16 codes.')

// The first Animal contains both Saviors. The same function recurs exactly
// once in the remaining three Animals. These tests encode proposals only.
const entries = [...allTypes()]
for (const axis of ['gathering', 'perception', 'judgment'] as const) {
  const scores = new Map<string, number>()
  for (const [key, type] of entries) {
    const stack = stackOf(type)
    const functions = stack.map((pair) => axis === 'judgment' ? pair.decider : pair.observer)
    const first = functions[0]
    const right = axis === 'gathering' ? first[1] === 'e' : first[0] === (axis === 'perception' ? 'N' : 'T')
    const recurrence = functions.lastIndexOf(first)
    assert.ok(recurrence > 0 && functions.filter((fn) => fn === first).length === 2)
    const lead = type.saviors[0] === first
    const strength = (lead ? 3 : 0) + 4 - recurrence
    scores.set(key, right ? strength : -strength)
  }
  const distinct = new Set(scores.values())
  assert.equal(distinct.size, 12)
  let leads = 0
  for (const [bits, key] of codes) {
    const score = scores.get(key)!
    // Flipping just Oe or De exchanges Energy and Info Animals. Mirror
    // the last Animal's category too to hold the recurrence slot constant.
    const flip = (i: number) => {
      const next = bits.split('')
      for (const j of i === 1 || i === 2 ? [i, 6] : [i]) next[j] = next[j] === '0' ? '1' : '0'
      return scores.get(codes.get(next.join(''))!)!
    }
    const target = axis === 'gathering' ? 1 : axis === 'perception' ? 3 : 4
    assert.equal(flip(target), -score)
    for (const i of [1,2,3,4,7,8]) if (i !== target) assert.equal(flip(i), score)
    if (bits[0] === (axis === 'judgment' ? '1' : '0')) {
      assert.ok(Math.abs(score) > Math.abs(flip(0)))
      leads++
    }
  }
  const col = axes.indexOf(axis)
  const splits = [...distinct].map((score) => new Set([...scores].filter(([,n]) => n === score).map(([key]) => table[key][col])).size)
  console.log(axis, leads, 'lead checks, 12 proposed levels, legacy ranks per level:', Math.min(...splits), 'to', Math.max(...splits))
}

// Two different constructs. Count M on S and De, or compare the order of
// the MM and FF Animals. Flipping both modalities must mirror either result.
const modalities = new Map<string, [number, number]>()
for (const [key, type] of entries) {
  const stack = stackOf(type)
  const mm = stack.findIndex((p) => p.mods === 'MM')
  const ff = stack.findIndex((p) => p.mods === 'FF')
  assert.ok(mm >= 0 && ff >= 0 && mm !== ff)
  modalities.set(key, [type.mod === 'MM' ? 1 : type.mod === 'FF' ? -1 : 0, ff - mm])
}
for (const [key, scores] of modalities) {
  const inverse = key.slice(0,2).replace(/[MF]/g, (m) => m === 'M' ? 'F' : 'M') + key.slice(2)
  const other = modalities.get(inverse)!
  scores.forEach((n, i) => assert.equal(n + other[i], 0))
}
for (const mod of ['MM','MF','FM','FF']) {
  const subset = [...modalities].filter(([key]) => key.startsWith(mod))
  const earlier = subset.filter(([, [, gap]]) => gap > 0)
  console.log(mod, earlier.length, 'MM earlier,', subset.length - earlier.length, 'FF earlier')
}
console.log('Distinct MM vs FF position gaps:', [...new Set([...modalities.values()].map(([,n]) => n))].sort((a,b) => a-b))
