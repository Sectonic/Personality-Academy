import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { Markdown } from './markdown'
import { combine, hold, lint, misplacedFigures, opposite, pieces, readFigure, readToken, say } from './notation'
import type { MarkName, Token } from './notation'
import { notationGuide } from './notation-guide'
import { ANIMALS, chartOf, codeOf, twiceOf } from './ops'
import type { Animal } from './ops'
import { TYPES } from './coins'

const html = (text: string, props: { live?: boolean; streaming?: boolean } = {}) => renderToStaticMarkup(<Markdown text={text} {...props} />)
const words = (out: string) => out.replace(/<[^>]*>/g, '')
const labels = (out: string) => [...out.matchAll(/aria-label="([^"]*)"/g)].map((m) => m[1])
const token = (name: MarkName, arg: string) => readToken(name, arg)!

test('a mark names only what is real, and anything else is refused', () => {
  expect(token('letter', 'F')).toEqual({ kind: 'letter', letter: 'F' })
  expect(token('letter', 'mF')).toEqual({ kind: 'letter', letter: 'F', mod: 'm' })
  expect(token('function', 'fFe')).toEqual({ kind: 'function', fn: 'Fe', mod: 'f' })
  expect(token('need', 'mDi')).toEqual({ kind: 'need', need: 'Di', mod: 'm' })
  expect(token('need', 'O')).toEqual({ kind: 'need', need: 'O' })
  expect(token('animal', 'Blast')).toEqual({ kind: 'animal', animal: 'B', last: false })
  expect(token('animal', '(consume)')).toEqual({ kind: 'animal', animal: 'C', last: true })
  expect(token('social', '3')).toEqual({ kind: 'social', level: 3 })
  expect(token('family', 'NF')).toEqual({ kind: 'family', letters: ['N', 'F'] })
  for (const [name, arg] of [['letter', 'Q'], ['letter', 'f'], ['letter', 'xF'], ['function', 'ni'], ['function', 'Nx'], ['function', 'mmNi'], ['need', 'Oo'], ['need', 'Ni'], ['animal', 'Dog'], ['animal', 'constructor'], ['animal', '(Blast'], ['social', '5'], ['social', '0'], ['family', 'FN'], ['family', 'NS'], ['function', 'Ni" onload="x'], ['letter', '']] as const)
    expect(readToken(name, arg)).toBeNull()
})

test('opposites follow the Academy: the other letter, the other direction, the other modality', () => {
  expect(say(opposite(token('function', 'Ni'))!)).toBe('Se')
  expect(say(opposite(token('function', 'mTe'))!)).toBe('fFi')
  expect(say(opposite(token('letter', 'T'))!)).toBe('F')
  expect(say(opposite(token('need', 'fOi'))!)).toBe('mOe')
  for (const none of [token('need', 'D'), token('animal', 'Play'), token('family', 'ST'), token('social', '1')]) expect(opposite(none)).toBeNull()
})

test('two parts make what the Academy says they make, for every one of the 512 types', () => {
  const made = (a: Token, b: Token) => say(combine(a, b)!)
  expect(made(token('letter', 'N'), token('need', 'Oe'))).toBe('Ne')
  expect(made(token('need', 'Di'), token('letter', 'mT'))).toBe('mTi')
  expect(made(token('letter', 'S'), token('letter', 'T'))).toBe('ST')
  expect(made(token('letter', 'F'), token('letter', 'N'))).toBe('NF')
  expect(made(token('need', 'De'), token('need', 'Oi'))).toBe('Blast')
  for (const [a, b] of [['letter:N', 'need:De'], ['letter:N', 'need:O'], ['letter:N', 'letter:S'], ['function:Ni', 'function:Se'], ['need:Oi', 'need:Oe'], ['need:O', 'need:D'], ['function:Ni', 'need:De'], ['animal:Play', 'function:Ni'], ['letter:mT', 'need:fDi']])
    expect(combine(token(...(a.split(':') as [MarkName, string])), token(...(b.split(':') as [MarkName, string])))).toBeNull()
  // Every Animal on every legal chart is what its two functions combine to, and the chart's two axes
  // draw together as one observer axis and one decider axis.
  for (const type of TYPES) {
    const { corners, sides } = chartOf(type)
    for (const side of sides) expect(made(token('function', side.decider), token('function', side.observer))).toBe(ANIMALS[side.animal].name)
    expect(readFigure('axis', `${corners[0]},${corners[2]},${corners[1]},${corners[3]}`)).not.toBeNull()
  }
})

test('a figure is read only when its values hold together', () => {
  for (const ok of [['axis', 'Ni,Se'], ['axis', 'Se, Ni'], ['axis', 'N,S'], ['axis', 'T,F'], ['axis', 'Oi,Oe'], ['axis', 'Di,De'], ['axis', 'O,O'], ['axis', 'mTi,fFe'], ['axis', 'Oi,Oe,Di,De'], ['axis', 'Ti,Fe,Ne,Si'], ['axis', 'T,F,N,S'], ['axis', 'O,O,D,D'], ['combine', 'N,Oe,Ne'], ['combine', 'Ni,Te,Blast'], ['combine', 'Oi,De,Blast'], ['combine', 'N,F,NF'], ['combine', 'Ni,Te'], ['spectrum', 'PBCS'], ['spectrum', 'PB/C(S)']] as const)
    expect(readFigure(ok[0], ok[1])).not.toBeNull()
  for (const bad of [['axis', 'Ni,Te'], ['axis', 'Ni,Si'], ['axis', 'Ni,Ne'], ['axis', 'N,F'], ['axis', 'Oi,Di'], ['axis', 'O,D'], ['axis', 'Ni'], ['axis', 'Ni,Se,Ti'], ['axis', 'mTi,mFe'], ['axis', 'Ni,Se,Si,Ne'], ['axis', 'Ni,Se,T,F'], ['axis', 'Sleep,Play'], ['combine', 'N,Oe,Ni'], ['combine', 'Ni,Te,Play'], ['combine', 'Ni,Se'], ['combine', 'N'], ['combine', 'Ni,Te,Blast,Play'], ['combine', 'Ni,Te,(Blast)'], ['spectrum', 'PBC'], ['spectrum', 'PPCS'], ['spectrum', 'Ni']] as const)
    expect(readFigure(bad[0], bad[1])).toBeNull()
  expect(readFigure('spectrum', 'PB/C(S)')).toEqual({ kind: 'spectrum', order: 'PBCS' })
  expect(readFigure('combine', 'Te,Ni,Blast')).toMatchObject({ result: { kind: 'animal', animal: 'B' } })
})

test('marks are drawn inside a sentence, several to a reply, each with its name in full', () => {
  const out = html('Lead with :function[Ni], a :letter[mF] type with :need[De] and :need[O], in :animal[Blast] then :animal[(Play)], :family[NF], Social :social[3].')
  expect(labels(out)).toEqual(['introverted Intuition (Ni)', 'masculine Feeling', 'extroverted Decider (De)', 'Observer', 'Blast', 'Play, the last Animal', 'NF, Intuition and Feeling', 'Social Type 3 of 4'])
  expect(out.match(/role="img"/g)).toHaveLength(8)
  // A letter is a rounded square, a function a ball, a need a diamond, each in its own colour.
  expect(out).toMatch(/aria-label="introverted Intuition \(Ni\)" class="[^"]*fn-hue-n fn-coin[^"]*rounded-full/)
  expect(out).toMatch(/aria-label="masculine Feeling" class="[^"]*fn-hue-f fn-coin[^"]*rounded-\[0\.55em\]/)
  expect(out).toMatch(/aria-label="extroverted Decider \(De\)" class="[^"]*before:rotate-45/)
  // Only the one with a modality has bars or waves behind it.
  expect(out.match(/data-mod="\w"/g)).toEqual(['data-mod="m"'])
  // Nothing of the syntax is left showing, and the sentence around the marks is untouched.
  expect(words(out)).toBe('Lead with Ni, a mF type with De and O, in Blast then (Play), NF, Social 3.')
  expect(out.match(/<p>/g)).toHaveLength(1)
})

test('a modality shows behind every kind of mark and at both ends of an axis', () => {
  const grounds = (text: string) => [...html(text).matchAll(/data-mod="(\w)"/g)].map((m) => m[1])
  expect(grounds('A :letter[mF] :letter[fF] :function[mSe] :function[fSe] :need[mDe] :need[fDi] :need[fO].')).toEqual(['m', 'f', 'm', 'f', 'm', 'f', 'f'])
  expect(grounds('| M | F |\n| --- | --- |\n| :function[mSe] | :function[fSe] |')).toEqual(['m', 'f'])
  expect(grounds('::axis[mSe,fNi]')).toEqual(['m', 'f'])
  expect(grounds('::combine[fN,Oe,fNe]')).toEqual(['f', 'f'])
  // One known modality settles the coin across the axis and nothing else.
  expect(grounds('::diagram[Oi,mF]')).toEqual(['m', 'f'])
  expect(grounds('::diagram[Oi,F] ::stack[Ni,Te,BPCS]')).toEqual([])
})

test('figures stand between the words around them: an axis, two axes, a combination and the spectrum', () => {
  const out = html('Before.\n::axis[Ni,Se]\nBetween.\n\n::axis[Oi,Oe,Di,De]\n\n::combine[Ni,Te,Blast]\n\n- In a list:\n  ::axis[T,F]\n\n> ::combine[N,Oe]\n\n::spectrum[PBCS]\n\nAfter.')
  expect(labels(out).filter((l) => /^(Axis|Double)/.test(l))).toEqual([
    'Axis: introverted Intuition (Ni) opposite extroverted Sensory (Se)',
    'Double decider: Oi to Oe on the outside, Di to De in the middle',
    'Axis: Thinking opposite Feeling',
  ])
  expect(html('::axis[Ti,Fe,Ne,Si]')).toContain('aria-label="Double observer: Ti to Fe on the outside, Ne to Si in the middle"')
  // A combination works its result out, shows it in an output, and each part can be pressed for its opposite.
  expect(out).toMatch(/<output[^>]*><span role="img" aria-label="Blast"/)
  expect(out).toMatch(/<output[^>]*><span role="img" aria-label="extroverted Intuition \(Ne\)"/)
  expect(out).toContain('<button type="button" title="Show the opposite" aria-label="Ni: introverted Intuition (Ni). Show its opposite, extroverted Sensory (Se)."')
  expect(out.match(/<button type="button" title="Show the opposite"/g)).toHaveLength(4)
  expect(out).toMatch(/<button[^>]*class="[^"]*min-h-11 min-w-11/)
  // The spectrum is the site's own, opened on the order that was asked for.
  expect(out).toContain('aria-label="Animal order on the energy spectrum"')
  expect(out).toContain('PB/C(S)')
  // The words on either side of a figure keep their own paragraphs, and no figure sits in a card.
  expect(out).toMatch(/<p>Before\.\s*<\/p>\s*<div role="img"/)
  expect(out).toMatch(/<p>Between\.<\/p>/)
  expect(out).toMatch(/<p>After\.<\/p>/)
  expect(out).not.toContain('surface-panel')
  expect(words(out)).not.toMatch(/::|\[/)
})

test('code, links, addresses and raw HTML keep every character they had', () => {
  const out = html('`:function[Ni]` and [see :letter[F]](https://a.test/x) and https://a.test/:need[De] and <b title=":letter[F]">.\n\n```\n::axis[Ni,Se]\n:function[Ni]\n```\n\nA time 10:30, a ratio 1:letter[F], a key:function[Ni] and ::: are left alone.')
  expect(out).not.toContain('role="img"')
  expect(out).toMatch(/<code[^>]*>:function\[Ni\]<\/code>/)
  expect(out).toContain('::axis[Ni,Se]\n:function[Ni]\n')
  expect(out).toContain('href="https://a.test/x"')
  expect(words(out)).toContain('see :letter[F]')
  expect(words(out)).toContain('&lt;b title=&quot;:letter[F]&quot;&gt;')
  expect(words(out)).toContain('a key:function[Ni] and ::: are left alone.')
})

test('what cannot be drawn falls back to plain words or plain marks, never to syntax', () => {
  // A value that names nothing real is shown as the words it was. A name that is not ours is untouched.
  expect(words(html('A :function[Xx] and :letter[] and :emoji[x] here.'))).toBe('A Xx and  and :emoji[x] here.')
  // A figure whose values disagree, or that sits inside a sentence, a heading or a table, is its marks.
  const wrong = html('::axis[Ni,Te]')
  expect(labels(wrong)).toEqual(['introverted Intuition (Ni)', 'extroverted Thinking (Te)'])
  expect(wrong).not.toMatch(/Axis|<i /)
  const inside = html('The axis ::axis[Ni,Se] matters.\n\n## ::combine[N,Oe,Ne]\n\n| a |\n| - |\n| ::axis[T,F] |')
  expect(labels(inside)).toEqual(['introverted Intuition (Ni)', 'extroverted Sensory (Se)', 'Intuition', 'extroverted Observer (Oe)', 'extroverted Intuition (Ne)', 'Thinking', 'Feeling'])
  expect(inside).not.toMatch(/<output|<button|::/)
  expect(words(html('See ::spectrum[PBCS] and ::spectrum[nope] and ::combine[Ni,Dog].'))).toBe('See PBCS and nope and Ni Dog.')
  // Nothing a reply writes reaches an attribute or a style.
  expect(html(':function[Ni" onclick="x] ::axis[Ni,Se" style="x]')).not.toMatch(/ onclick="| style="/)
})

test('a mark that is still arriving never shows its colons or brackets', () => {
  const whole = 'Lead :function[Ni] then\n\n::axis[Ni,Se]'
  for (let n = 0; n <= whole.length; n++) {
    const out = html(whole.slice(0, n), { streaming: true, live: true })
    expect(words(out)).not.toMatch(/:|\[|\]/)
  }
  expect(hold('Lead :fun')).toBe('Lead ')
  expect(hold('Lead :function[N')).toBe('Lead ')
  expect(hold('Lead :function[Ni]')).toBe('Lead :function[Ni]')
  expect(hold('Then\n\n::')).toBe('Then\n\n')
  expect(hold('Then\n\n::axis[Ni,')).toBe('Then\n\n')
  // Ordinary colons are never held back.
  for (const plain of ['Here are the four:', 'At 10:', 'See https:', 'A :smile', 'A :emoji[x', 'key:fun']) expect(hold(plain)).toBe(plain)
  // A reply read back from history is taken as written.
  expect(words(html('Ends with :fun'))).toBe('Ends with :fun')
  // Marks and figures arrive like the words around them, and are still when read back.
  const live = html('A :function[Ni]\n\n::axis[Ti,Fe]', { live: true })
  expect(live).toMatch(/aria-label="introverted Intuition \(Ni\)" class="[^"]*animate-word/)
  expect(live).toMatch(/aria-label="Axis:[^"]*" class="[^"]*animate-rise/)
  expect(html('A :function[Ni]\n\n::axis[Ti,Fe]')).not.toMatch(/animate-/)
})

test('pieces reads a run of words into words, marks and figures', () => {
  expect(pieces('a :function[fNi] b')).toEqual(['a ', { mark: 'function', arg: 'fNi', token: { kind: 'function', fn: 'Ni', mod: 'f' } }, ' b'])
  expect(pieces('::axis[Ni,Se]', true)).toEqual([{ figure: 'axis', arg: 'Ni,Se' }])
  expect(pieces('  ::spectrum[PBCS] ', true)).toEqual([{ figure: 'spectrum', arg: 'PBCS' }])
  expect(pieces('plain words')).toEqual(['plain words'])
})

test('a type diagram shows only the level it is given, for every way of saying each of the 512 types', () => {
  const label = (arg: string) => labels(html(`::diagram[${arg}]`)).find((l) => l.startsWith('Type diagram'))
  expect(label('Oi,De')).toBe('Type diagram: Saviors Oi and De, Demons Di and Oe. Animals: first Blast.')
  expect(label('N,T')).toBe('Type diagram: Saviors N and T, Demons F and S.')
  expect(label('O,D')).toBe('Type diagram: Saviors O and D, Demons D and O.')
  expect(label('Oi')).toBe('Type diagram: Saviors Oi and D, Demons D and Oe.')
  expect(label('Ni,Te')).toBe('Type diagram: Saviors Ni and Te, Demons Fi and Se. Animals: first Blast.')
  expect(label('Oi,De,BP/C(S)')).toContain('Animals: first Blast, second Play, third Consume, last Sleep')
  // Nothing about a function shows when only needs are taught.
  expect(words(html('::diagram[Oi,De]'))).not.toMatch(/[NSTF][ie]/)
  for (const type of TYPES) {
    const [a, b] = type.saviors
    const need = (fn: string) => (/[NS]/.test(fn[0]) ? 'O' : 'D') + fn[1]
    for (const arg of [`${a},${b},${type.order}`, `${need(a)},${need(b)},${type.order}`, `${a[0]},${b[0]}`, codeOf(type)]) expect(readFigure('diagram', arg)).not.toBeNull()
  }
    // Each Savior keeps its own level, and a modality gives its opposite the other one.
  expect(label('Oi,F')).toBe('Type diagram: Saviors Oi and F, Demons T and Oe.')
  expect(label('Oi,mF')).toBe('Type diagram: Saviors Oi and mF, Demons fT and Oe.')
  expect(label('fSe,D')).toBe('Type diagram: Saviors fSe and D, Demons D and mNi.')
  for (const bad of ['Oi,Oe', 'Ni,Oe', 'N,S', 'xF,O', 'Oi,De,SCBP', 'Ni,Te,PPCS', 'Oi,De,Di', 'X', '']) expect(readFigure('diagram', bad)).toBeNull()
})

test('a real symbol under the wrong name is drawn as what it is', () => {
  expect(labels(html('Masculine :letter[mDe], :need[Fi] and :letter[Zz].'))).toEqual(['masculine extroverted Decider (De)', 'introverted Feeling (Fi)'])
})

test('a stack or pyramid that lands in a table or a sentence is shown small', () => {
  for (const colons of [':', '::']) {
    const cell = html(`| Order |\n| --- |\n| ${colons}stack[CPSB] |`)
    expect(labels(cell)).toEqual(['Consume', 'Play', 'Sleep', 'Blast, the last Animal'])
    expect(cell).not.toContain('<ol')
  }
  expect(labels(html('Think of ::pyramid[1,3] here.'))).toEqual(['Social Type 1 of 4', 'Social Type 3 of 4'])
})

test('every stack marks 2x on the Animal whose two functions are both double activated', () => {
  for (const type of TYPES) {
    const { sides } = chartOf(type)
    const top = sides.filter((side) => side.rank < 3)
    const count = (fn: string) => top.filter((side) => side.observer === fn || side.decider === fn).length
    const [both] = sides.filter((side) => count(side.observer) === 2 && count(side.decider) === 2)
    expect(both.animal).toBe(twiceOf(type.order[3] as Animal))
  }
  expect(words(html('::stack[BPCS]'))).toBe('1Blast2Play2x3Consume4(Sleep)')
  expect(words(html('::stack[Ni,Te,BPCS]'))).toMatch(/2Play2x.*3Consume/)
})

test('Animal stacks and Social Types draw in full, and figures on one line stand side by side', () => {
  expect(words(html('::stack[CPSB]'))).toBe('1Consume2x2Play3Sleep4(Blast)')
  expect(words(html('::stack[Ni,Te,BPCS]'))).toContain('NiTe')
  for (const bad of ['PPCS', 'Ni,Te', 'Oi,De,SCBP']) expect(readFigure('stack', bad)).toBeNull()
  expect(words(html('::pyramid[3]'))).toBe('3SpecializeFlexFriendsResponsibility')
  expect(labels(html('::pyramid[1,2,3,4]')).filter((l) => l.endsWith('of 4'))).toHaveLength(4)
  for (const bad of ['5', '1,1', '1,2,3,4,1', '']) expect(readFigure('pyramid', bad)).toBeNull()
  const row = '::diagram[Oi,De] ::diagram[Oe,Di]'
  expect(html(row)).toContain('repeat(auto-fit,')
  expect(labels(html(row)).filter((l) => l.startsWith('Type diagram'))).toHaveLength(2)
  expect(lint(row)).toEqual([])
  for (const both of ['::combine[Oe,Di,Consume] ::combine[Oi,De,Blast]', '::axis[Fi,Te] ::axis[Ti,Fe]', '::diagram[Oi,De] ::axis[Oi,Oe]']) {
    expect(lint(both)).toEqual([])
    expect(html(both)).toContain('flex flex-wrap items-center gap-x-10')
    expect(html(both.split(' ::')[0])).not.toContain('gap-x-10')
  }
  // Wide figures and words keep their own line.
  expect(lint('::diagram[Oi,De] beside ::diagram[Oe,Di]')).toHaveLength(2)
  expect(lint('::spectrum[PBCS] ::spectrum[SCBP]')).toHaveLength(2)
})

test('the linter says what would not draw as written, and why', () => {
  expect(lint('Lead :function[Ni] and :letter[mF].\n\n::axis[Ni,Se]\n\n- ::combine[N,Oe,Ne]\n\n> ::spectrum[PB/C(S)]\n\n`:function[Xx]` [:letter[Q]](https://a.test/:need[Zz])\n\n```\n::axis[Ni,Te]\n```\n\nAt 10:30, :emoji[x].')).toEqual([])
  const found = (text: string) => lint(text).map((issue) => issue.message)
  expect(found(':function[Xx]')).toEqual(['"Xx" is not a function this notation knows.'])
  expect(found('::axis[Ni,Te]')).toEqual(['Ni and Te are not two ends of one axis.'])
  expect(found('::axis[mTi,mFe]')).toEqual(['mTi and mFe are not two ends of one axis.'])
  expect(found('::axis[Ni,Se,Si,Ne]')).toEqual(['Two axes together must be one observer axis and one decider axis of the same kind.'])
  expect(found('::combine[N,Oe,Ni]')).toEqual(['N and Oe make Ne, not Ni.'])
  expect(found('::combine[Ni,Se]')).toEqual(['Ni and Se do not combine.'])
  expect(found('::combine[Ni,S,Play]')).toEqual(['Ni and S do not combine.'])
  expect(found('::combine[Ni,Dog]')).toEqual(['"Dog" is not a letter, need, function, family or Animal name.'])
  expect(found('::spectrum[PPCS]')).toEqual(['"PPCS" is not an Animal order. Write all four Animals, such as PBCS or PB/C(S).'])
  expect(found('The ::axis[Ni,Se] axis.')).toEqual(['A figure stands alone on its own line. Move ::axis[Ni,Se] out of the sentence.'])
  expect(found(':axis[Ni,Se]')).toEqual(['"axis" is a figure: write it with two colons, alone on its own line.'])
  expect(found('::function[Ni]')).toEqual(['"function" is a mark inside a sentence: write it with one colon.'])
  expect(found(':Function[Ni]')).toEqual(['Write "function" in lower case.'])
  expect(lint('ok :letter[Q] and\n::axis[N,F]')).toMatchObject([{ index: 3, raw: ':letter[Q]' }, { index: 18, raw: '::axis[N,F]' }])
})

test('every example in the guide draws as written, and the guide stays brief', () => {
  expect(lint(notationGuide).map((issue) => `${issue.raw}: ${issue.message}`).filter((line) => !line.includes('stands alone'))).toEqual([])
  const examples = [...notationGuide.matchAll(/(?<![\w:])::?[a-z]+\[[^\]]*\]/g)].map((m) => m[0])
  expect(examples.length).toBeGreaterThan(20)
  for (const example of examples) expect(words(html(example))).not.toMatch(/:|\[/)
  for (const name of ['letter', 'need', 'function', 'animal', 'social', 'family', 'axis', 'combine', 'diagram', 'stack', 'pyramid', 'spectrum', 'checklist']) expect(notationGuide).toContain(`${name}[`)
  expect(notationGuide.length).toBeLessThan(5000)
})

test('editable checklists accept partial evidence, refuse contradictions, and survive Markdown streaming', () => {
  expect(readFigure('checklist', 'Oi,De')).toEqual({kind:'checklist', selection:{observing:'Oi', deciding:'De'}})
  expect(readFigure('checklist', 'Ni/Te')).toMatchObject({selection:{lead:'Observer', observing:'Oi', deciding:'De', perception:'Intuition', judgment:'Thinking'}})
  expect(lint('::checklist[Oi,Oe]')).toHaveLength(1)
  expect(lint('::checklist[Ni/Te CP/S(B)]')).toHaveLength(1)
  expect(hold('Try this.\n\n::checklist[Ni/')).toBe('Try this.\n\n')
  expect(html('::checklist[blank]')).toContain('nothing chosen yet')
  const out = html('Change one coin.\n\n::checklist[FF Ni/Te BP/C(S)]\n\nWhat changed?')
  expect(out.match(/type="radio"/g)).toHaveLength(20)
  expect(out).toContain('FF Ni/Te BP/C(S)')
  expect(out).not.toContain('Extroversion')
  expect(html('~~~\n::checklist[blank]\n~~~')).not.toContain('fieldset')
})

test('a symbol is drawn once in a sentence, and again in each heading, list item and table cell', () => {
  for (const props of [{}, { streaming: true, live: true }]) {
    const out = html('### :animal[Play]\n\n**:animal[P]** uses :function[Se], and :animal[Play] is loud.\n\n::combine[Se,Te]\n\n- :animal[Play] at work\n- :animal[Play] at home, not :animal[(Play)]\n\n| :animal[Play] | :animal[Sleep] |\n| - | - |\n| :function[Se] | :function[Si] |', props)
    // The heading, the sentence, the figure's result, two list items and one column.
    expect(labels(out).filter((label) => label === 'Play')).toHaveLength(6)
    expect(labels(out)).toContain('Play, the last Animal')
    expect(words(out)).toContain('Play uses Se, and Play is loud.')
    expect(out.match(/Show the opposite/g)).toHaveLength(2)
  }
})

test('distinct combinations may share a function and separate replies may reuse marks', () => {
  const out = html('::combine[Se,Te]\n\n::combine[Ni,Te]')
  expect(labels(out).filter(label => label === 'extroverted Thinking (Te)')).toHaveLength(2)
  expect(labels(html(':animal[P] then :animal[Play]'))).toEqual(['Play'])
  expect(labels(html(':animal[Play]'))).toEqual(['Play'])
})

test('turning one of two matching modalities temporarily leaves no valid function', () => {
  const letter = token('letter', 'mN')
  const need = token('need', 'mOi')
  expect(say(combine(letter, need)!)).toBe('mNi')
  expect(combine(opposite(letter)!, need)).toBeNull()
  expect(say(combine(opposite(letter)!, opposite(need)!)!)).toBe('fSe')
})

test('misplaced figures are found in tables and sentences, and a line still arriving is not judged early', () => {
  const found = (text: string, done = true) => misplacedFigures(text, done)
  for (const bad of ['| ::stack[CPSB] |', '| :axis[Ni,Se] | a |', 'She is :diagram[Di,Oe] here.', '### ::pyramid[3]?', '::diagram[Oi,Oe]', ':diagram[Oi,De]']) expect(found(bad)).toEqual([bad])
  for (const good of ['::diagram[Oi,De]', '- ::stack[CPSB]', '::diagram[Oi,De] ::stack[BPCS]', '| :need[Oi] | `CP/S(B)` |', 'Like `::stack[CPSB]`.', '```\n| ::stack[CPSB] |\n```', '::checklist[blank]']) expect(found(good)).toEqual([])
  expect(found('::diagram[Oi,De] ::dia', false)).toEqual([])
  expect(found('| ::stack[CPSB]', false)).toEqual(['| ::stack[CPSB]'])
})
