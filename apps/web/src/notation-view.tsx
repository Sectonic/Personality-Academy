import { ChartWorkspace, StackSketch, TypeSketch } from './ChartWorkspace'
import { Fragment, memo, useState } from 'react'
import type { ReactNode } from 'react'

import { HUE, SocialMark, SocialPyramids, Spectrum } from './diagrams'
import { Ground } from './modality'
import { combine, isFigure, isMark, nameOf, opposite, pieces, readFigure, readToken, say, sideOf } from './notation'
import type { Figure, Mod, Piece, Token } from './notation'
import type { Letter } from './ops'

// Marks are sized in em. In a sentence they follow its type, share its baseline and sit inside its
// line, so a line with marks is no taller than one without. In a figure they are large enough to press.
type Size = 'inline' | 'md' | 'lg'
const COIN: Record<Size, string> = { inline: 'mx-[0.18em] align-[0.06em] text-[0.74em]', md: 'text-[1.0625rem]', lg: 'text-[1.375rem]' }
const DIAMOND: Record<Size, string> = { inline: 'mx-[0.08em] align-[0.14em] text-[0.74em]', md: 'text-[1.0625rem]', lg: 'text-[1.375rem]' }
const PILL: Record<Size, string> = { inline: 'mx-[0.1em] h-[1.75em] px-[0.7em] text-[0.86em]', md: 'h-[34px] px-4 text-[15px]', lg: 'h-11 px-5 text-[1.0625rem]' }
const BASE = 'inline-grid shrink-0 place-items-center font-sans leading-none font-extrabold tracking-normal whitespace-nowrap'

// A need is a diamond. Its direction is its brightness, as on the energy spectrum: introverted is
// deep blue, extroverted is near white. A need with no direction yet is an empty outline.
const NEED = {
  i: 'text-ice before:bg-linear-to-br before:from-royal before:to-navy before:inset-ring-[1.5px] before:inset-ring-sky/55',
  e: 'text-abyss before:bg-linear-to-br before:from-white before:to-sky before:shadow-[0_0_0.7em_-0.15em_var(--color-sky)]',
  '': 'text-sky before:bg-sky/8 before:inset-ring-[1.5px] before:inset-ring-sky/45',
} as const

// The tones of a need's lines. No need has a function colour, so they are blues.
const NEED_GROUND = {
  i: '[--ground-m:#5b9bff80] [--ground-f:#cfe3ffa6]',
  e: '[--ground-m:#4a8bf5] [--ground-f:#7db4ff]',
  '': '[--ground-m:#5b9bff80] [--ground-f:#cfe3ff8c]',
} as const

// A mark's words, and behind them the lines of its modality.
const label = (text: string, mod?: Mod, diamond = false) => (
  <>
    {mod && <Ground mod={mod} className={diamond ? 'mod-diamond' : ''} />}
    <span className={mod ? 'tracking-[-0.05em]' : ''}>
      {mod && <span className="text-[0.62em] font-bold">{mod}</span>}
      {text}
    </span>
  </>
)

// One mark: a letter is a rounded square, a need is a diamond, a function is a ball, an Animal is a
// pill, a family is its two letters overlapped, and a Social Type is its pyramid. Letters and
// functions wear their function colour. One with a modality has its lines. A mark is a
// picture with its name in full.
export function Mark({ token, size = 'inline', className = '' }: { token: Token; size?: Size; className?: string }) {
  if (token.kind === 'social') return <SocialMark level={token.level} className={`mx-[0.1em] ${className}`} />
  const frame = { role: 'img', 'aria-label': nameOf(token) } as const
  if (token.kind === 'letter') return <span {...frame} className={`${BASE} ${COIN[size]} ${HUE[token.letter]} fn-coin relative isolate size-[2em] rounded-[0.55em] ${className}`}>{label(token.letter, token.mod)}</span>
  if (token.kind === 'function') return <span {...frame} className={`${BASE} ${COIN[size]} ${HUE[token.fn[0] as Letter]} fn-coin relative isolate size-[2em] rounded-full ${className}`}>{label(token.fn, token.mod)}</span>
  if (token.kind === 'need') {
    const direction = (token.need[1] ?? '') as keyof typeof NEED
    return (
      <span {...frame} className={`${BASE} ${DIAMOND[size]} ${NEED[direction]} ${NEED_GROUND[direction]} relative isolate size-[2.2em] before:absolute before:inset-[0.3em] before:-z-10 before:rotate-45 before:rounded-[0.36em] ${className}`}>
        {label(token.need, token.mod, true)}
      </span>
    )
  }
  if (token.kind === 'animal')
    return (
      <span {...frame} className={`${BASE} ${PILL[size]} rounded-full font-bold ${token.last ? 'border-[1.5px] border-dashed border-last/70 text-last' : 'bg-sky/14 text-ice inset-ring inset-ring-sky/25'} ${className}`}>
        {say(token)}
      </span>
    )
  return (
    <span {...frame} className={`inline-flex shrink-0 whitespace-nowrap ${className}`}>
      {token.letters.map((letter, i) => (
        <span key={letter} aria-hidden="true" className={`${BASE} ${COIN[size]} ${HUE[letter]} fn-coin size-[2em] rounded-[0.55em] ${i ? '!ml-[-0.4em]' : '!mr-0'}`}>
          {letter}
        </span>
      ))}
    </span>
  )
}

const FIGURE = 'w-fit max-w-full py-1.5'
const RULE = 'h-[3px] rounded-full bg-sky/45'

// Two opposites joined by a line, as on the type diagram. With two axes the outer one is the long
// first-to-last axis and the other sits under its middle: the doubled pair of the stack.
function Axis({ axes: [outer, inner], className }: { axes: Extract<Figure, { kind: 'axis' }>['axes']; className: string }) {
  const ends = ([a, b]: readonly [Token, Token]) => `${say(a)} to ${say(b)}`
  const name = inner
    ? `Double ${sideOf(inner[0]) === 'O' ? 'observer' : 'decider'}: ${ends(outer)} on the outside, ${ends(inner)} in the middle`
    : `Axis: ${nameOf(outer[0])} opposite ${nameOf(outer[1])}`
  return (
    <div role="img" aria-label={name} className={`grid justify-items-center gap-2 ${FIGURE} ${className}`}>
      <div className="flex items-center gap-2">
        <Mark token={outer[0]} size="lg" />
        <i aria-hidden="true" className={`${RULE} ${inner ? 'w-36' : 'w-16'}`} />
        <Mark token={outer[1]} size="lg" />
      </div>
      {inner && (
        <div className="flex items-center gap-2">
          <Mark token={inner[0]} size="md" />
          <i aria-hidden="true" className={`${RULE} w-9`} />
          <Mark token={inner[1]} size="md" />
        </div>
      )}
    </div>
  )
}

const SIGN = 'text-xl/none font-bold text-haze'

// Two parts and what they make. Pressing a part turns it to its opposite, and the result follows:
// it is worked out from the parts every time, never written down.
function Combine({ parts: written, className }: { parts: readonly [Token, Token]; className: string }) {
  const [turns, setTurns] = useState<readonly [number, number]>([0, 0])
  const parts = written.map((part, i) => (turns[i] % 2 ? opposite(part)! : part))
  const result = combine(parts[0], parts[1])
  return (
    <div role="group" aria-label={`${say(written[0])} and ${say(written[1])} combined`} className={`flex flex-wrap items-center gap-x-2.5 gap-y-2 ${FIGURE} ${className}`}>
      {parts.map((part, i) => (
        <Fragment key={i}>
          {i > 0 && <span aria-hidden="true" className={SIGN}>+</span>}
          <button
            type="button"
            title="Show the opposite"
            aria-label={`${say(part)}: ${nameOf(part)}. Show its opposite, ${nameOf(opposite(part)!)}.`}
            onClick={() => setTurns(turns.map((n, k) => (k === i ? n + 1 : n)) as [number, number])}
            className="grid min-h-11 min-w-11 place-items-center rounded-2xl transition-transform duration-150 ease-strong hover:scale-[1.06] active:scale-[0.96]"
          >
            <Mark key={turns[i]} token={part} size="lg" className={turns[i] ? 'animate-word' : ''} />
          </button>
        </Fragment>
      ))}
      <span aria-hidden="true" className={SIGN}>=</span>
      {/* The widest result is an Animal's name. Its room is kept, so turning a part moves nothing. */}
      <output className="flex min-h-11 min-w-[116px] items-center">
        {result ? (
          <Mark key={turns[0] + turns[1]} token={result} size="lg" className={turns[0] + turns[1] ? 'animate-word' : ''} />
        ) : <span className="text-sm">Modalities must match</span>}
      </output>
    </div>
  )
}

// What a reply's marks and figures are drawn as. The names and values were checked when the reply
// was read. They are checked again here, so nothing unchecked is ever drawn.
type Drawn = { kind?: string; arg?: string; className?: string }
export const notationComponents = {
  'ops-mark': ({ kind = '', arg = '', className }: Drawn) => {
    const token = isMark(kind) ? readToken(kind, arg) : null
    return token ? <Mark token={token} className={className} /> : <>{arg}</>
  },
  // New text after the figure shouldn't rebuild the checklist on each streamed token.
  'ops-figure': memo(function OpsFigure({ kind = '', arg = '', className = '' }: Drawn) {
    const figure = isFigure(kind) ? readFigure(kind, arg) : null
    if (!figure) return <p>{arg}</p>
    if (figure.kind === 'checklist') return <ChartWorkspace key={arg} initial={figure.selection} />
    if (figure.kind === 'diagram') return <TypeSketch types={figure.types} className={className} />
    if (figure.kind === 'stack') return <StackSketch order={figure.order} types={figure.types} className={className} />
    if (figure.kind === 'pyramid') return <SocialPyramids levels={figure.levels} className={className} />
    if (figure.kind === 'axis') return <Axis axes={figure.axes} className={className} />
    if (figure.kind === 'combine') return <Combine parts={figure.parts} className={className} />
    return (
      <div className={`py-1.5 ${className}`}>
        <Spectrum initial={figure.order} />
      </div>
    )
  }, (a, b) => a.kind === b.kind && a.arg === b.arg && a.className === b.className),
  // Figures written on one line, side by side. Diagrams, stacks and pyramids scale, so they share equal
  // columns, two to a row on a phone, unless a stack shows its functions and needs the room. An axis or a combination keeps its size and wraps when it must.
  'ops-row': ({ kind, children }: Drawn & { children?: ReactNode }) => (
    <div className={kind === 'keeps' ? 'flex flex-wrap items-center gap-x-10 gap-y-2' : `grid max-w-[720px] items-center gap-x-6 gap-y-3 ${kind === 'roomy' ? 'grid-cols-[repeat(auto-fit,minmax(min(230px,100%),1fr))]' : 'grid-cols-[repeat(auto-fit,minmax(min(140px,100%),1fr))]'}`}>{children}</div>
  ),
}

const rowKind = (row: readonly Piece[]) => {
  const figures = row.flatMap((piece) => (typeof piece !== 'string' && 'figure' in piece ? [readFigure(piece.figure, piece.arg)!] : []))
  if (!figures.every(({ kind }) => kind === 'diagram' || kind === 'stack' || kind === 'pyramid')) return 'keeps'
  return figures.some((figure) => figure.kind === 'stack' && figure.types) ? 'roomy' : 'scales'
}
type Node = { type: string; value?: string; children?: Node[]; data?: { hName: string; hProperties: { kind: string; arg: string } } }
// Words inside these are never read for marks: code, raw HTML, and anything that is or names a link.
const CLOSED = new Set(['code', 'inlineCode', 'html', 'link', 'linkReference', 'definition', 'image', 'imageReference', 'footnoteReference', 'math', 'inlineMath'])

const drawn = (piece: Piece): Node =>
  typeof piece === 'string'
    ? { type: 'text', value: piece }
    : 'mark' in piece
      ? { type: 'opsMark', data: { hName: 'ops-mark', hProperties: { kind: piece.mark, arg: piece.arg } } }
      : { type: 'opsFigure', data: { hName: 'ops-figure', hProperties: { kind: piece.figure, arg: piece.arg } } }

// A paragraph, cut wherever one of its lines is a figure: the words before it, the figure, the words after.
function cut(paragraph: Node): Node[] {
  const out: Node[] = []
  let words: Node[] = []
  const flush = () => {
    if (words.some((node) => node.type !== 'text' || node.value!.trim())) out.push(read({ ...paragraph, children: words }))
    words = []
  }
  const children = paragraph.children!
  children.forEach((child, i) => {
    // A figure already ends its own line, so a break right after one would leave an empty line.
    if (child.type === 'break' && !words.length && out.length) return
    if (child.type !== 'text') return void words.push(child)
    const opens = i === 0 || children[i - 1].type === 'break'
    const closes = i === children.length - 1 || children[i + 1].type === 'break'
    const lines = child.value!.split('\n')
    lines.forEach((line, k) => {
      const whole = (k > 0 || opens) && (k < lines.length - 1 || closes)
      const found = whole ? pieces(line, true) : []
      if (found.length && found.every((piece) => typeof piece !== 'string' && 'figure' in piece)) {
        flush()
        const figures = found.map(drawn)
        out.push(figures.length > 1 ? { type: 'opsRow', data: { hName: 'ops-row', hProperties: { kind: rowKind(found), arg: '' } }, children: figures } : figures[0])
      } else if (line || k < lines.length - 1) words.push({ type: 'text', value: k < lines.length - 1 ? `${line}\n` : line })
    })
  })
  flush()
  return out
}

function read(parent: Node): Node {
  parent.children = parent.children!.flatMap((child): Node[] => {
    if (CLOSED.has(child.type)) return [child]
    if (child.type === 'text') return pieces(child.value!).map(drawn)
    if (child.type === 'paragraph') return cut(child)
    return [child.children ? read(child) : child]
  })
  return parent
}

// A symbol is drawn once in each paragraph, heading or table cell, so a sentence stays easy to read
// while every list item, heading and column keeps its own. A repeat keeps its written words.
const BLOCKS = new Set(['paragraph', 'heading', 'tableCell'])
function simplifyMarks(node: Node, seen = new Set<string>()): Node {
  if (BLOCKS.has(node.type)) seen = new Set()
  if (node.type === 'opsMark') {
    const { kind, arg } = node.data!.hProperties
    const key = kind + ':' + arg
    if (seen.has(key)) return { type: 'text', value: arg }
    seen.add(key)
  }
  if (node.children) node.children = node.children.map((child) => simplifyMarks(child, seen))
  return node
}

export const notation = () => (tree: unknown) => void simplifyMarks(read(tree as Node))
