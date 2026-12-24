import { z } from 'zod'
import { SURE, TRAIT, TRAITS, combine, keyOf } from '../type-query'
import type { Reading, Wanted, Wish } from '../type-query'
import { db } from './db'
import { spare, spend } from './guards'
import { nearestName, plain } from './names'

// Reads what someone typed into Type Search with one Decisions request. Every trait is asked about on its
// own, as wanted, ruled out or not said, so “nt not blast last” needs no grammar here. No word is ever
// matched against a list: typos, slang and word order are the model's to read.
const GUIDE = `Objective Personality (OPS) shorthand, for reading a search box query. Case and spelling do not matter.
Letters: N Intuition, S Sensory, T Thinking, F Feeling. Two together (NT, NF, ST, SF) name both Savior letters. A letter with i or e (Ni, Ne, Si, Se, Ti, Te, Fi, Fe) is one function, introverted or extroverted.
Needs: Oi, Oe, Di, De. Observers (single observers, double deciders) lead with N or S. Deciders (single deciders, double observers) lead with T or F.
A pair like Ni/Te is the lead function, then the second Savior function. Saviors are strong functions, Demons weak ones.
Animals: Sleep S, Consume C, Blast B, Play P, stacked first to last. "Blast last" means only that Blast is the 4th Animal. In a code like CP/S(B), Consume is first, Play second, Sleep third, Blast last.
Modality is two letters, M masculine or F feminine: the first for Sensory, the second for De. FF is double feminine, MM double masculine.
Myers-Briggs types such as INTJ, also called Grant types, are four letters.
Jumpers have the 1st and 3rd function as Saviors, standard types the 1st and 2nd. Glass lizards are double activated on the 4th function.
Info dominant: Consume and Blast in the first three. Energy dominant: Sleep and Play in the first three.
Social Types are numbered 1 to 4, as in #2 or type 2.
Read only what the query says. A Myers-Briggs type names only itself, never its letters as Saviors. Masculine or feminine Sensory or De says only the modality. Naming a Savior does not say it leads. Double or single activated does not say Savior.`
const inputOf = (q: string) => `${GUIDE}\n\nSearch box query: ${q}`

const TRAIT_QUESTIONS = Object.fromEntries(
  TRAITS.map((t) => [
    t.id,
    {
      type: 'choice',
      instructions: `Does the search box query ask for people ${t.asks}?`,
      criteria: {
        include: 'Yes, the query says this.',
        exclude: 'The query rules this out with a word like not, no, without or except.',
        not_mentioned: 'The query does not say this.',
      },
    },
  ]),
)
const noul = (instructions: string) => ({ type: 'noul', instructions })

// How sure the model has to be. Set on 55 labelled queries, where anything from 0.7 to 0.85 did as well.
const CUT = 0.7
const SPLIT = 0.12
const MAX_WORDS = 24

const reply = z.object({
  answers: z.record(
    z.string(),
    z.union([z.object({ type: z.literal('choice'), probabilities: z.record(z.string(), z.number()) }), z.object({ type: z.literal('noul'), noul: z.number() })]),
  ),
  usage: z.object({ total_input_tokens: z.number().int().nonnegative() }),
})

async function decide(input: string, questions: object, signal: AbortSignal) {
  const response = await fetch('https://generativelanguage.googleapis.com/v1beta/decisions', {
    method: 'POST',
    redirect: 'error',
    headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY!, 'Content-Type': 'application/json' },
    body: JSON.stringify({ model: 'gemini-decision-2', input, questions }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  })
  if (!response.ok) throw Error(`decisions ${response.status}`)
  const { answers, usage } = reply.parse(await response.json())
  await spend(usage.total_input_tokens)
  return {
    yes: (id: string) => {
      const answer = answers[id]
      return answer?.type === 'noul' ? answer.noul : 0
    },
    of: (id: string) => {
      const answer = answers[id]
      return answer?.type === 'choice' ? answer.probabilities : {}
    },
  }
}

// The same words always read the same, so each query is paid for once while this server runs.
function remember<T>(size: number) {
  const kept = new Map<string, T>()
  return {
    get(key: string) {
      const value = kept.get(key)
      if (value !== undefined) {
        kept.delete(key)
        kept.set(key, value)
      }
      return value
    },
    set(key: string, value: T) {
      kept.set(key, value)
      if (kept.size > size) kept.delete(kept.keys().next().value!)
      return value
    },
  }
}
const readings = remember<Reading>(1000)
const weights = remember<Map<string, number[]>>(1000)

const wordsOf = (q: string) => q.split(/\s+/)
const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|(?:['’]s)?[^\p{L}\p{N}]*$/gu, '')

let directory: { at: number; names: string[] } | undefined
async function names() {
  if (!directory || Date.now() - directory.at > 600_000) {
    const rows = await db()<{ name: string }[]>`select name from person where listed`
    directory = { at: Date.now(), names: rows.map((row) => row.name) }
  }
  return directory.names
}

// Without the model, or once today's budget is gone, a query can still be a name.
const nameOnly = (q: string): Reading => ({ wishes: [], name: { text: q, words: wordsOf(q).map((_, i) => i) }, ask: false, reduced: true })

export async function readQuery(q: string, signal: AbortSignal): Promise<Reading> {
  const known = readings.get(q)
  if (known) return known
  if (!process.env.GEMINI_API_KEY || !(await spare())) return nameOnly(q)
  const words = wordsOf(q).slice(0, MAX_WORDS)
  const [answers, listed] = await Promise.all([
    decide(
      inputOf(q),
      {
        ...TRAIT_QUESTIONS,
        person: noul('Does the search box query contain the name of a person?'),
        question: noul(
          'Is the search box query a question or request that needs an explanation written in words, such as why, how or what something means, rather than a description of people to list?',
        ),
        // Asked along with the rest: which words the name is made of, for when there is one.
        ...Object.fromEntries(words.map((word, i) => [`word_${i}`, noul(`In the search box query, is word ${i + 1}, "${word}", used as part of a person's name?`)])),
      },
      signal,
    ),
    names(),
  ])
  // The model gives one answer for a trait, so one that is asked for and ruled out, as in “blast last not blast
  // last”, comes back split between the two. It counts as both only when each has a word the other lacks.
  const split = TRAITS.flatMap(({ id }) => {
    const { include = 0, exclude = 0 } = answers.of(id)
    return Math.min(include, exclude) > SPLIT && include + exclude > 0.5 ? [id] : []
  })
  const either = split.length ? await weigh(q, split.flatMap((id) => [{ id, not: false }, { id, not: true }]), signal).catch(() => undefined) : undefined
  const torn = new Set(
    split.filter((id) => {
      const [yes, no] = [either?.get(id), either?.get('!' + id)]
      const more = (a?: number[], b?: number[]) => !!a?.some((p, word) => p > 0.5 && !(b![word] > 0.5))
      return yes && no && more(yes, no) && more(no, yes)
    }),
  )
  const { wishes: found, doubts } = combine(
    TRAITS.flatMap(({ id }): Wish[] => {
      const { include = 0, exclude = 0 } = answers.of(id)
      if (torn.has(id)) return [{ id, not: false, p: include }, { id, not: true, p: exclude }]
      return include > CUT ? [{ id, not: false, p: include }] : exclude > CUT ? [{ id, not: true, p: exclude }] : []
    }),
  )
  // A doubt is believed only for words that nothing surer explains. “FM” is not also feminine De, while
  // “sleep first and sleep last” does say both, and then no one matches. Asking which words are whose takes
  // another 150 ms, so it is only asked first when there is a doubt.
  const from = doubts.length ? await weigh(q, found, signal).catch(() => undefined) : undefined
  const said = (wish: Wish) => (from?.get(keyOf(wish)) ?? []).flatMap((p, word) => (p > 0.5 ? [word] : []))
  const explained = new Set(found.flatMap((wish) => (doubts.includes(wish) ? [] : said(wish))))
  const believed = doubts.filter((wish) => {
    const own = said(wish).some((word) => !explained.has(word))
    if (own) for (const word of said(wish)) explained.add(word)
    return own
  })
  const trusted = from ? found.filter((wish) => !doubts.includes(wish) || believed.includes(wish)) : found.filter((wish) => !doubts.includes(wish) || wish.p >= SURE)
  // A query that says one thing is not left with nothing because no single word of it says so: “double
  // deciders” are Observers.
  const best = found.filter((wish) => !torn.has(wish.id)).sort((a, b) => b.p - a.p)[0]
  const wishes = trusted.length || !best ? trusted : [best]
  const ask = answers.yes('question') > 0.5
  let named: number[] = []
  if (answers.yes('person') > 0.5) {
    const sure = words.map((_, i) => answers.yes(`word_${i}`))
    const least = Math.min(0.5, Math.max(...sure))
    named = words.flatMap((_, i) => (sure[i] >= least ? [i] : []))
  } else if (!wishes.length && !ask && listed.some((name) => plain(name).includes(plain(q)))) {
    // It says nothing about types, and the directory knows it.
    named = words.map((_, i) => i)
  }
  const text = named.map((i) => bare(words[i])).filter(Boolean).join(' ')
  return readings.set(q, { wishes, ...(text && { name: { text: nearestName(text, listed), words: named } }), ask })
}

// How likely each word is to be what says each filter. One small request about only the filters that were
// found: every word is asked about for every filter. Leaving words out one at a time and reading the query
// again was tried too. It took a request per word and was right less often, since “glass” alone still says
// glass lizard.
async function weigh(q: string, wishes: readonly Wanted[], signal: AbortSignal): Promise<Map<string, number[]>> {
  const words = wordsOf(q)
  if (!process.env.GEMINI_API_KEY || !wishes.length || words.length > MAX_WORDS) return new Map()
  // A query of one word came from that word.
  if (words.length === 1) return new Map(wishes.map((wish) => [keyOf(wish), [1]]))
  const known = weights.get(q)
  if (known && wishes.every((wish) => known.has(keyOf(wish)))) return known
  if (!(await spare())) return new Map()
  const answers = await decide(
    inputOf(q),
    Object.fromEntries(
      wishes.flatMap((wish, k) =>
        words.map((word, i) => [`${k}_${i}`, noul(`The query ${wish.not ? 'rules out' : 'asks for'} people with ${TRAIT.get(wish.id)!.label}. Is word ${i + 1} of the query, "${word}", one of the words that say so?`)]),
      ),
    ),
    signal,
  )
  return weights.set(q, new Map([...(known ?? []), ...wishes.map((wish, k) => [keyOf(wish), words.map((_, i) => answers.yes(`${k}_${i}`))] as const)]))
}

// Which words each filter came from. A filter is only seen by its words, so each has at least its likeliest.
export async function traceQuery(q: string, wishes: readonly Wanted[], signal: AbortSignal): Promise<Record<string, number[]>> {
  const weighed = await weigh(q, wishes, signal)
  return Object.fromEntries(
    wishes.flatMap((wish) => {
      const chances = weighed.get(keyOf(wish))
      if (!chances) return []
      const least = Math.min(0.5, Math.max(...chances))
      return [[keyOf(wish), chances.flatMap((p, word) => (p >= least ? [word] : []))]]
    }),
  )
}
