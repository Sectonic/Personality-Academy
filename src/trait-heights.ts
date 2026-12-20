import counts from './trait-counts.json'

export const traitCounts: Record<string, number[]> = counts
// One vertical scale across the directory. Adding another card never rescales a bar.
const peak = Math.max(...Object.values(counts).flat())
export const traitHeights: Record<string, number[]> = Object.fromEntries(
  Object.entries(counts).map(([trait, bins]) => [trait, bins.map((count) => count / peak)]),
)
