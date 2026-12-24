import { expect, test } from 'bun:test'
import { roster, typeGuard, withoutCodes } from './type-claims'
import type { Listed } from './type-claims'

const rows: Listed[] = [
  { name: 'Ellen DeGeneres', code: 'MM Ne/Fe PC/B(S)', social: null },
  { name: 'Neil Patrick Harris', code: 'MF Ni/Ti SC/P(B)', social: 3 },
  { name: 'Wanda Sykes', code: 'MF Ne/Fi CP/B(S)', social: null },
  { name: 'Taylor Swift', code: 'FM Fi/Se CP/S(B)', social: null },
  { name: 'Keanu Reeves', code: 'FF Ti/Se CS/P(B)', social: 4 },
  { name: 'Will Smith', code: 'MF Fe/Se PB/C(S)', social: 2 },
  { name: 'Beyonce', code: 'FM Se/Fi CP/S(B)', social: null },
  { name: 'Prince', code: 'FM Ne/Fi CP/B(S)', social: null },
  { name: 'Trixie Mattel (Brian Firkus)', code: 'FF Ti/Ne CP/B(S)', social: null },
]
const people = roster(rows)

// The reply as it is shown, fed a few characters at a time to prove that no split changes it.
function read(text: string, options?: Parameters<typeof typeGuard>[1], tools: unknown[] = []) {
  const shown = [1, 7, text.length].map((size) => {
    const guard = typeGuard(people, options)
    for (const result of tools) guard.allow(result)
    let out = ''
    for (let i = 0; i < text.length; i += size) out += guard.push(text.slice(i, i + size))
    return { out: out + guard.push('', true), failed: guard.failed, wrong: [...guard.wrong].map((p) => p.name), unlisted: [...guard.unlisted] }
  })
  expect(shown[1]).toEqual(shown[0])
  expect(shown[2]).toEqual(shown[0])
  return shown[0]
}
const untouched = (text: string, options?: Parameters<typeof typeGuard>[1], tools?: unknown[]) => expect(read(text, options, tools)).toEqual({ out: text, failed: false, wrong: [], unlisted: [] })

test('the types guessed in production are found and replaced by the directory’s', () => {
  const { out, wrong } = read('Here they are:\n\n* **Ellen DeGeneres**: `FM Fe/Se PC/S(B)`\n* **Neil Patrick Harris** (actor): `MM Ne/Ti CP/B(S)`\n* **Wanda Sykes** — `MF Ne/Fi CS/P(B)`\n')
  expect(out).toBe('Here they are:\n\n* **Ellen DeGeneres**: `MM Ne/Fe PC/B(S)`\n* **Neil Patrick Harris** (actor): `MF Ni/Ti SC/P(B)`\n* **Wanda Sykes** — `MF Ne/Fi CP/B(S)`\n')
  expect(wrong).toEqual(['Ellen DeGeneres', 'Neil Patrick Harris', 'Wanda Sykes'])
})

test('right types pass through unchanged in every layout', () => {
  untouched('Ellen DeGeneres is `MM Ne/Fe PC/B(S)`, and Neil Patrick Harris is `MF Ni/Ti SC/P(B) #3`.')
  untouched('| Name | Type |\n| :--- | :--- |\n| **Wanda Sykes** | `MF Ne/Fi CP/B(S)` |\n| Beyoncé | `FM Se/Fi CP/S(B)` |')
  untouched('| Name | Modality | Functions | Animals |\n|---|---|---|---|\n| Taylor Swift | FM | Fi/Se | CP/S(B) |')
  untouched('### Ellen DeGeneres\n- **Type:** `MM Ne/Fe PC/B(S)`\n- **Animals:** Play first (`PC/B(S)`)')
  untouched('`MF Ne/Fi CP/B(S)`: Wanda Sykes\n\nBrian Firkus performs as Trixie Mattel, `FF Ti/Ne CP/B(S)`.')
  untouched('Ellen and Wanda both end with Sleep (`PC/B(S)` and `CP/B(S)`).', { earlier: ['Ellen DeGeneres and Wanda Sykes'] })
})

test('a wrong type is found in tables, under headings, before a name and by a first name', () => {
  expect(read('| Taylor Swift | FM | Fe/Ni | BP/C(S) |').out).toBe('| Taylor Swift | FM | Fi/Se | CP/S(B) |')
  expect(read('| | Ellen DeGeneres | Wanda Sykes |\n|---|---|---|\n| Type | `MM Ne/Fe PC/B(S)` | `MF Ne/Fi CS/P(B)` |').out).toContain('| `MM Ne/Fe PC/B(S)` | `MF Ne/Fi CP/B(S)` |')
  expect(read('### Ellen DeGeneres\n\n- **OPS type:** `FM Fe/Se PC/S(B)`').out).toBe('### Ellen DeGeneres\n\n- **OPS type:** `MM Ne/Fe PC/B(S)`')
  expect(read('`FM Fe/Se PC/S(B)` types include Ellen DeGeneres.').out).toContain('the OPS directory lists Ellen DeGeneres as `MM Ne/Fe PC/B(S)`')
  expect(read('**FM Fe/Se PC/S(B)**\n- Ellen DeGeneres\n').out).toBe('**FM Fe/Se PC/S(B)**\n- Ellen DeGeneres (the OPS directory lists Ellen DeGeneres as `MM Ne/Fe PC/B(S)`)\n')
  expect(read('Ellen is `FM Fe/Se PC/S(B)`.', { earlier: ['You asked about Ellen DeGeneres.'] }).out).toContain('MM Ne/Fe PC/B(S)')
  expect(read('LORDE aside, BEYONCÉ is FM Se/Fi PC/B(S).').out).toContain('BEYONCÉ is FM Se/Fi CP/S(B)')
})

test('Saviors alone count when they are given as someone’s type, and not in a lesson', () => {
  const { out, unlisted } = read('* **Taylor Swift**: `Fe/Ni` (lead Play)\n* **Ricky Martin**: `Fe/Ni` (Play first)\n')
  expect(out).toBe('* **Taylor Swift**: `Fi/Se`\n* **Ricky Martin**: no verified type in the OPS directory\n')
  expect(unlisted).toEqual(['Ricky Martin'])
  untouched('Taylor Swift is Fi/Se. Compare her with Ni/Te types, who meet at Blast.\n* **Rule Follower**: Si/Te\n')
  untouched('Keanu Reeves has a Ti/Fe axis, and Fe/Ni types see him differently.')
})

test('what explained a wrong code goes with it', () => {
  expect(read('* **Taylor Swift**: `FM Fe/Ni BP/C(S)` #1 — Savior Fe and Ni, Blast first.').out).toBe('* **Taylor Swift**: `FM Fi/Se CP/S(B)`')
})

test('a wrong Social Type counts, and one nobody recorded is taken out', () => {
  expect(read('Neil Patrick Harris is MF Ni/Ti SC/P(B) #1.').out).toBe('Neil Patrick Harris is MF Ni/Ti SC/P(B) #3.')
  expect(read('Wanda Sykes is `MF Ne/Fi CP/B(S) #2`.').out).toBe('Wanda Sykes is `MF Ne/Fi CP/B(S)`.')
})

test('someone the directory lacks gets no type, unless the person gave it', () => {
  const guess = '* **Ricky Martin**: `MF Fe/Se PC/S(B)` — Savior Fe and Se.'
  expect(read(guess)).toMatchObject({ out: '* **Ricky Martin**: no verified type in the OPS directory', unlisted: ['Ricky Martin'] })
  expect(read('| Ellen DeGeneres | `MM Ne/Fe PC/B(S)` |\n| Madonna | `FM Se/Fe PB/S(C)` |').out).toEndWith('| Madonna | no verified type in the OPS directory |')
  expect(read('### Elton John\n\n- **OPS type:** `FM Fe/Ni BP/C(S)`')).toMatchObject({ out: '### Elton John\n\n- **OPS type:** no verified type in the OPS directory', unlisted: ['Elton John'] })
  expect(read('- **Elton John** (singer)\n  - Type: `FM Fe/Ni BP/C(S)`').unlisted).toEqual(['Elton John'])
  untouched('### Glass Lizard\n\nExample type: `FF Ni/Te BP/C(S)`\n\n### Worked Example\n- **Type:** `FF Ni/Te BP/C(S)`')
  expect(read('Madonna’s OPS type is FM Se/Fe PB/S(C).').unlisted).toEqual(['Madonna'])
  // Another person's row does not make it theirs.
  expect(read(guess, {}, [{ name: 'Someone Else', code: 'MF Fe/Se PC/S(B)' }]).unlisted).toEqual(['Ricky Martin'])
  untouched('Sarah Lee is `MF Fe/Se PC/S(B)`, as you said.', { theirs: ['My friend Sarah Lee is MF Fe/Se PC/S(B)'] })
  untouched('Sarah Lee is `MF Fe/Se PC/S(B)` in your file.', { names: false })
})

test('a contrast, a challenge and a lesson are not mistaken for claims', () => {
  untouched('Ellen DeGeneres is not `FM Fe/Se PC/S(B)`. The directory lists `MM Ne/Fe PC/B(S)`.')
  untouched('Keanu Reeves is `FF Ti/Se CS/P(B)`.\n\nThe opposite of Keanu Reeves would be `MM Fe/Ne PB/S(C)`.')
  untouched('For example, `FF Ni/Te BP/C(S)` leads with Ni. Prince Harry is not listed, and neither is his Ni/Se axis.')
  untouched('**Glass Lizard**: `FF Ni/Te BP/C(S)`\n**Type Twins**: `MM Fe/Ne PB/S(C)`\nYour type is `MF Ti/Ne CP/S(B)`.')
  untouched('Taylor Swift works on the Ni/Se axis. Will this help? Animals run CP/S(B) here.')
  untouched('::checklist[FF Ni/Te BP/C(S)]\n\n:function[Ni] and :function[Te] make :animal[Blast].')
})

test('a code the person proposed is repeated with a note that keeps the answer hidden', () => {
  const { out, failed } = read('Your guess for Keanu Reeves is `MM Fe/Ne PB/S(C)`. What did you see?', { theirs: ['I think Keanu Reeves is MM Fe/Ne PB/S(C)'] })
  expect(out).toBe('Your guess for Keanu Reeves is `MM Fe/Ne PB/S(C)` (not what the OPS directory lists). What did you see?')
  expect(failed).toBe(false)
})

test('what the person said long ago still counts once it is looked up again', () => {
  const guard = typeGuard(people)
  guard.recall(['My friend Sarah Lee is MF Fe/Se PC/S(B)'])
  const text = 'You told me Sarah Lee is `MF Fe/Se PC/S(B)`.'
  expect(guard.push(text, true)).toBe(text)
  expect(guard.failed).toBe(false)
})

test('notes keep only the codes the person gave', () => {
  const theirs = ['My sister Mara is MF Ti/Ne CP/S(B).']
  expect(withoutCodes('Mara is MF Ti/Ne CP/S(B). Keanu Reeves was shown as FF Ti/Se CS/P(B) #4. Ni/Te makes Blast.', theirs)).toBe('Mara is MF Ti/Ne CP/S(B). Keanu Reeves was shown as [look it up]. Ni/Te makes Blast.')
})

test('the person’s own type is not a pass for the celebrities said to share it', () => {
  const mine = { theirs: ['My type is FF Ni/Te BP/C(S). Which famous people share it?'] }
  expect(read('* **Ricky Martin**: `FF Ni/Te BP/C(S)`', mine)).toMatchObject({ out: '* **Ricky Martin**: no verified type in the OPS directory', unlisted: ['Ricky Martin'] })
  expect(read('* **Taylor Swift**: `FF Ni/Te BP/C(S)`', mine)).toMatchObject({ out: '* **Taylor Swift**: `FM Fi/Se CP/S(B)`', wrong: ['Taylor Swift'] })
  expect(read('Taylor Swift shares your exact type, `FF Ni/Te BP/C(S)`.', mine)).toMatchObject({ failed: true, out: expect.stringContaining('lists Taylor Swift as `FM Fi/Se CP/S(B)`') })
  const list = read('People who share `FF Ni/Te BP/C(S)`:\n\n- Taylor Swift\n- Ricky Martin (singer)\n', mine)
  expect(list).toMatchObject({ wrong: ['Taylor Swift'], unlisted: ['Ricky Martin'] })
  expect(list.out).toContain('- Taylor Swift (the OPS directory lists Taylor Swift as `FM Fi/Se CP/S(B)`)\n- Ricky Martin (singer) (not verified in the OPS directory)\n')
  // Their own type next to someone else’s name is still theirs.
  untouched('Your type, `FF Ni/Te BP/C(S)`, differs from Taylor Swift in the lead.', mine)
  untouched('Unlike Taylor Swift, you lead with Ni: `FF Ni/Te BP/C(S)`.', mine)
  untouched('**FF Ni/Te BP/C(S)**\n\n- **Core Drive**: organizing\n- Blast comes first\n', mine)
})

test('a code is not paired with someone in the next sentence', () => {
  const chat = { theirs: ['My friend Tobias is FM Se/Fi CP/S(B).', 'What about Ellen DeGeneres and Keanu Reeves?'] }
  untouched('Tobias now identifies as FM Se/Fi CP/S(B). We also discussed Ellen DeGeneres and Keanu Reeves.', chat)
  untouched('A type like `FF Ni/Te BP/C(S)` leads with Ni. Ellen DeGeneres does not.')
})

test('a full name counts however it is capitalized', () => {
  expect(read('taylor swift is `FF Ni/Te BP/C(S)`.').wrong).toEqual(['Taylor Swift'])
})

test('an earlier wrong reply is not evidence', () => {
  const { out, wrong } = read('Ellen DeGeneres is `FM Fe/Se PC/S(B)`.', { earlier: ['* Ellen DeGeneres: `FM Fe/Se PC/S(B)`'] })
  expect(out).toBe('Ellen DeGeneres is `FM Fe/Se PC/S(B)` (the OPS directory lists Ellen DeGeneres as `MM Ne/Fe PC/B(S)`).')
  expect(wrong).toEqual(['Ellen DeGeneres'])
})

test('text without a code is shown as it arrives, and a code waits for its line', () => {
  const guard = typeGuard(people)
  expect(guard.push('Ellen DeGeneres is ')).toBe('Ellen DeGeneres is ')
  expect(guard.push('`FM ')).toBe('')
  expect(guard.push('radio, not a type. ')).toBe('`FM radio, not a type. ')
  expect(guard.push('She is `FM Fe/Se ')).toBe('She is ')
  expect(guard.push('PC/S(B)` here.')).toBe('')
  expect(guard.push('\nNext')).toBe('`FM Fe/Se PC/S(B)` (the OPS directory lists Ellen DeGeneres as `MM Ne/Fe PC/B(S)`) here.\nNext')
})
