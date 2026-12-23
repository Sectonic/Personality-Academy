import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { wrapLanguageModel, type LanguageModelMiddleware } from 'ai'
import { parseType } from '../codec'
import { ORDERS, fullCode } from '../ops'

// Every repeat is bounded, so a long message costs no more than its length.
const GAP = String.raw`[ \t/,(-]{1,4}`
const START = String.raw`(?<![\p{L}\p{N}_/.@-])(?:OPS (?:type|Animals) )?`
const FUNCTIONS = String.raw`(([MF]{2})(?:${GAP})?([NSTF][IE])(?:${GAP})?([NSTF][IE])(?:${GAP})?)?`
const ANIMALS = String.raw`([PCBS]{2})(${GAP})?([PCBS])(?:(${GAP})?([PCBS])(?:[ \t]?\))?)?`
const END = String.raw`(?:[ \t]?#[ \t]?([1-4]))?(?![\p{L}\p{N}_]|[/.-][\p{L}\p{N}])`
const CODE = new RegExp(START + FUNCTIONS + ANIMALS + END, 'giu')

// Gemini refuses a prompt outright (PROHIBITED_CONTENT, which no setting turns off) when it reads the
// Animals C and P as an unrelated abbreviation. “i am MM Se/Fi CP/S(B)” is refused in any case, so
// capitals alone are not enough. Saying what the code is, in plain sight, is. Only what the table of
// legal types confirms is a code gets the label. A lone “cp” could mean anything and is left alone.
export function labelCodes(text: string) {
  return text.replace(CODE, (match, head, mod, first, second, pair: string, gap: string | undefined, third: string, lastGap: string | undefined, last: string | undefined, social?: string) => {
    const animals = (pair + third + (last ?? '')).toUpperCase()
    const type = head && last && parseType(mod + first + second + animals + (social ?? ''))
    if (type) return 'OPS type ' + fullCode(type)
    // Four letters run together, or three with a space, can be ordinary words and abbreviations.
    const written = last ? gap && lastGap : gap?.includes('/')
    if (!written || !ORDERS.some((order) => order.startsWith(animals))) return match
    return `${head ?? ''}OPS Animals ${animals.slice(0, 2)}/${animals[2]}${last ? `(${animals[3]})` : ''}${social ? ' #' + social : ''}`
  })
}

// Changes only what is sent. The filter reads the person's words, so replies and tool results stay as they are.
export const labelling: LanguageModelMiddleware = {
  specificationVersion: 'v4',
  transformParams: async ({ params }) => ({
    ...params,
    prompt: params.prompt.map((message) =>
      message.role === 'user'
        ? { ...message, content: message.content.map((part) => (part.type === 'text' ? { ...part, text: labelCodes(part.text) } : part)) }
        : message,
    ),
  }),
}

// Every Gemini text request goes through here.
export const gemini = (model: string) =>
  wrapLanguageModel({ model: createGoogleGenerativeAI({ apiKey: process.env.GEMINI_API_KEY })(model), middleware: labelling })

// Which side Gemini refused and why, such as “input PROHIBITED_CONTENT” or “output RECITATION”. Only its
// own category names get through, never any text.
export function refusal({ finishReason, rawFinishReason, providerMetadata }: { finishReason: string; rawFinishReason?: string; providerMetadata?: unknown }) {
  if (finishReason !== 'content-filter') return
  const input = (providerMetadata as { google?: { promptFeedback?: { blockReason?: unknown } | null } } | undefined)?.google?.promptFeedback?.blockReason
  const reason = input ?? rawFinishReason
  return (input ? 'input ' : 'output ') + (typeof reason === 'string' && /^[A-Z_]{1,40}$/.test(reason) ? reason : 'unknown')
}
