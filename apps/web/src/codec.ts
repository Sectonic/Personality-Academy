import { ORDERS, codeOf, chartOf, validStack } from './ops'
import type { ParsedType } from './contracts'

export const functions = ['Ni', 'Ne', 'Si', 'Se', 'Ti', 'Te', 'Fi', 'Fe'] as const
export const modalities = ['FF', 'FM', 'MF', 'MM'] as const
export const normalizeCode = (value: string) => value.toUpperCase().replace(/[\s/()#-]/g, '')
// The first Animal is determined by the two Saviors. Its next Animal must be
// of the other kind. Function axes, modalities and remaining coins are derived.
export function allTypes() {
  const types = new Map<string, ParsedType>()
  for (const mod of modalities)
    for (const first of functions)
      for (const second of functions) {
        if (/[NS]/.test(first) === /[NS]/.test(second)) continue
        for (const order of ORDERS) {
          const type: ParsedType = { mod, saviors: [first, second], order, social: null }
          if (validStack(type) && chartOf(type).sides[0].animal === order[0]) types.set(normalizeCode(codeOf(type)), type)
        }
      }
  return types
}
const types = allTypes()
export function parseType(value: string): ParsedType | null {
  const match = /^([MF]{2}[NSTF][IE][NSTF][IE][PCBS]{4})([1-4])?$/.exec(normalizeCode(value))
  const t = match && types.get(match[1])
  return t ? { ...t, social: match[2] ? (Number(match[2]) as ParsedType['social']) : null } : null
}
