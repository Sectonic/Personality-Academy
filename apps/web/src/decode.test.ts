import { expect, test } from 'bun:test'
import { allTypes, parseType } from './codec'
import { decodeType } from './decode'
import { orderCode } from './ops'
import { decodeTool } from './server/decode-tool'

const decode = (code: string) => decodeType(parseType(code)!)
const slots = (code: string) => decode(code).slots.map(({ slot, role, function: fn }) => `${slot} ${role} ${fn}`)

test('FM Te/Ni BS/P(C) has Fi in slot 4, Consume last, and is not a Glass Lizard', () => {
  const type = decode('FM Te/Ni - BS/PC')
  expect(slots('FM Te/Ni - BS/PC')).toEqual(['1 Savior Te', '2 Savior Ni', '3 Demon Se', '4 Demon Fi'])
  expect(type).toMatchObject({ code: 'FM Te/Ni BS/P(C)', firstAnimal: 'Blast', lastAnimal: 'Consume', dominance: 'Energy', stack: 'Standard' })
  expect(type.singleActivated).toEqual(['Se', 'Fi'])
  expect(type.doubleActivated).toEqual(['Te', 'Ni'])
  expect(type.glassLizard.is).toBe(false)
  expect(type.glassLizard.why).toContain('Demon Fi (slot 4) is single activated')
})

test('MF Ti/Ne CS/P(B) is Consume first and Energy dominant', () => {
  const type = decode('MF Ti/Ne CS/P(B)')
  expect(type).toMatchObject({ firstAnimal: 'Consume', lastAnimal: 'Blast', dominance: 'Energy' })
  expect(type.animals.map(({ animal, functions }) => animal + ' ' + functions)).toEqual(['Consume Ne+Ti', 'Sleep Si+Ti', 'Play Ne+Fe', 'Blast Si+Fe'])
  expect(type.doubleActivated).toEqual(['Ti', 'Ne'])
})

test('a Jumper keeps the four functions in order and moves only its second Savior', () => {
  expect(slots('FF Te/Se PC/B(S)')).toEqual(['1 Savior Te', '2 Demon Ni', '3 Savior Se', '4 Demon Fi'])
  expect(decode('FF Te/Se PC/B(S)').stack).toBe('Jumper')
})

// The published lists of which Animal orders make a Glass Lizard, by the need of the lead Savior.
const lizards: Record<string, string[]> = { Oi: ['SC/P(B)', 'BP/C(S)'], De: ['BS/C(P)', 'PC/S(B)'], Oe: ['CS/B(P)', 'PB/S(C)'], Di: ['SB/P(C)', 'CP/B(S)'] }
test('all 512 types agree with the published Glass Lizard and dominance rules', () => {
  for (const type of allTypes().values()) {
    const [lead] = type.saviors
    const need = (/[NS]/.test(lead) ? 'O' : 'D') + lead[1]
    const { glassLizard, dominance, singleActivated, slots } = decodeType(type)
    expect([type, glassLizard.is]).toEqual([type, lizards[need].includes(orderCode(type.order))])
    expect(dominance).toBe('CB'.includes(type.order[3]) ? 'Energy' : 'Info')
    expect(singleActivated).toHaveLength(2)
    expect(slots.filter(({ role }) => role === 'Savior').map((slot) => slot.function).sort()).toEqual([...type.saviors].sort())
  }
})

test('the tool decodes each code it is given', async () => {
  const [result] = (await decodeTool.execute!({ types: ['MF Ti/Ne CP/S(B) #3'] }, { toolCallId: 'decode', messages: [], context: {} })) as ReturnType<typeof decodeType>[]
  expect(result).toEqual(decode('MF Ti/Ne CP/S(B) #3'))
})
