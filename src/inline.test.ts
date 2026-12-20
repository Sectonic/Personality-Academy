import { lint } from './notation'
import { expect, test } from 'bun:test'
import { replyBlocks, visualMarker } from './inline'

test('a saved visual can sit between Markdown blocks or follow a legacy reply', () => {
  const text = '**NF** and **SF**'
  expect(replyBlocks(text, false)).toEqual([text])
  expect(replyBlocks([text, visualMarker, '- Look at the percentages.'].join('\n'), false))
    .toEqual([text, '- Look at the percentages.'])
})

test('the visual placement marker stays hidden across every streaming boundary', () => {
  for (let i = 1; i <= visualMarker.length; ++i) {
    expect(replyBlocks('Intro\n' + visualMarker.slice(0, i), true)).toEqual(i === visualMarker.length ? ['Intro', ''] : ['Intro'])
  }
  expect(replyBlocks('1 < 2', true)[0]).toBe('1 < 2')
})

test('examples in code fences stay literal and repeated markers create independent slots', () => {
  for (const fence of ['```', '~~~~']) {
    const code = [fence + 'md', visualMarker, fence].join('\n')
    expect(replyBlocks([code, visualMarker, 'A', visualMarker, 'B'].join('\n'), false))
      .toEqual([code, 'A', 'B'])
  }
})

test('teaching diagrams stay in the prose and do not consume tool card slots', () => {
  const intro = 'Compare :function[Ni] and :function[Se].\n\n::axis[Ni,Se]'
  const example = '::combine[Ni,Te,Blast]'
  const end = 'Where does this stack sit?\n\n::spectrum[PBCS]'
  const reply = [intro, visualMarker, example, visualMarker, end].join('\n')
  expect(lint(reply)).toEqual([])
  for (const streaming of [true, false]) expect(replyBlocks(reply, streaming)).toEqual([intro, example, end])
})
