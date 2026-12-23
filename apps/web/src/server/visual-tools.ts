import { tool } from 'ai'
import { z } from 'zod'
import { codeOf, possibleOrders, stackOf } from '../ops'
import { decodeType } from '../decode'
import type { AgentVisual as Visual, Profile } from '../contracts'
import { analyticsInput, analyze } from './analytics'
import { filters, previewPeople } from './people'
import { rate } from './guards'
import { requestedRows, traitChoices } from '../traits'
import { resolveSubject, spectrumGroup } from './spectra'
import { exerciseFrom, practiceSchema } from './practice'

const subjectInput = z.string().trim().min(1).max(100)
function details(type: NonNullable<Profile['type']>) {
  return {
    code: codeOf(type),
    social: type.social,
    animals: stackOf(type).map(({ animal, observer, decider, mods }) =>
      [animal, mods[0] + observer, mods[1] + decider].join(' '),
    ),
  }
}
const summary = (p: Profile) => ({ name: p.name, ...(p.type ? details(p.type) : { code: p.code }) })
export function visualTools(
  show: (card: Visual, toolCallId: string) => void,
  scope?: { network: string; visitor: string },
) {
  return {
    analytics: tool({
      description:
        'Renders a visible bar/distribution chart of OPS directory counts and shares, unless display is false, which returns numbers only with no card. Plot counts and shares of people from the OPS directory. type = full 512 code, pair = ordered Savior functions, family = NF/NT/SF/ST, stack = full Animal order, firstAnimal/secondAnimal/thirdAnimal/lastAnimal = position, first/second = Savior functions, lead = Observer vs Decider, social includes unrecorded. Prefer categories for shares of a common total. Use cohorts only to restrict the denominator. Use bottom for least common, top for most common. For a specific rank use offset = rank minus one and top 1. For a named category use categories directly. Ties are ordered alphabetically. When comparing cohorts categories are ordered by summed counts across cohorts. Never generate numbers yourself.',
      inputSchema: analyticsInput,
      execute: async ({ display, ...query }, { toolCallId }) => {
        if (scope && !(await rate(scope.network, 'analytics', scope.visitor)).allowed)
          return { error: 'Chart limit reached. Do not retry this turn.' }
        const chart = await analyze(query)
        if ('error' in chart) return chart
        if (display !== false) show({ kind: 'analytics', chart }, toolCallId)
        return {
          display:
            display === false
              ? 'Text only. Answer directly without referring to a visual or listing examples.'
              : 'Chart shown',
          title: chart.title,
          labels: chart.labels,
          ranks: chart.ranks,
          ...(chart.offset ? { firstPosition: chart.offset + 1 } : {}),
          ...(chart.startTie && { startTie: chart.startTie }),
          ...(chart.cutoffTie && {
            tie: chart.cutoffTie.categories + ' categories tie at ' + chart.cutoffTie.count + ' people each.',
          }),
          series: chart.series.map((s) => ({
            ...s,
            percentages: s.counts.map((n) => Number(((n / s.total) * 100).toFixed(1))),
          })),
          source: 'OPS directory. Each percentage uses its series total, including omitted categories.',
        }
      },
    }),
    searchPeople: tool({
      description:
        'Find people in the OPS Celebrity Archive and show them as a gallery, or a single profile card. Each card shows the name, photo and full OPS type code directly to the user. Set display to false to look someone up without showing a card, for a text-only request or while coaching someone who is still guessing. Omit filters the user did not ask for. Repeat the filters of an earlier search when the user narrows it. Use first and second for an ordered function pair. For MBTI shorthand search the corresponding pair (INTJ: first Ni, second Te) and label it as an approximation. People who share a type, or type twins, match on the 512 code: pass mod, first, second and animals from it and nothing else. Social Type is not part of that code and most people have none on record, so a social filter hides real matches. Pass social only when the user asks for a Social Type in so many words, never because a saved or quoted code ends in #1–4.',
      inputSchema: filters.extend({ display: z.boolean().optional().describe('False returns the matches to you with no card.') }),
      execute: async ({ display, ...query }, { toolCallId }) => {
        if (scope && !(await rate(scope.network, 'people', scope.visitor)).allowed)
          return { error: 'Search limit reached. Do not retry this turn.' }
        const page = await previewPeople(query)
        const { social, ...rest } = query
        // Say what a Social Type filter leaves out, so a short list is never mistaken for everyone.
        const unfiltered = social ? { totalWithoutSocialFilter: (await previewPeople(rest)).total } : {}
        if (!page.total) return { query, total: 0, ...unfiltered, instruction: 'No matches. Do not silently drop constraints.' }
        if (display !== false)
          show(
            // A profile card has no room for filters. A Social Type filter always stays on show.
            page.total === 1 && !social
              ? { kind: 'types', subjects: [{ kind: 'person', person: page.people[0] }] }
              : { kind: 'results', page },
            toolCallId,
          )
        return {
          query,
          total: page.total,
          ...unfiltered,
          display: display === false ? 'No card. Answer in text.' : 'Card shown',
          preview: page.people.map(summary),
          instruction:
            'Use total for the count. This is only a preview. To count a subgroup, query it with all filters including mod. If social was used, say so.',
        }
      },
    }),
    showTypes: tool({
      description:
        'Renders a visible card showing each subject\'s full OPS type code (Modalities, Savior Functions, Animal order, Social Type if present), full 4-Function diagram, and Animal stack directly to the user. Never call showTypes when keeping a person\'s type hidden or coaching spoiler-free; it will immediately reveal their type on screen. Display one to six subjects together, in the order requested. Each subject can be a real full name, a full OPS code including modality (optionally social), or a four-letter Animal stack. Never fill in missing coins of a person.',
      inputSchema: z.object({ subjects: z.array(subjectInput).min(1).max(6) }),
      execute: async ({ subjects }, { toolCallId }) => {
        const resolved = await Promise.all(subjects.map(resolveSubject))
        const missing = subjects.filter((_, i) => !resolved[i])
        if (missing.length)
          return { error: 'Ask for unambiguous names, complete codes or legal Animal orders.', missing }
        const items = resolved.filter((s) => s !== null)
        const keys = items.map((s) =>
          s.kind === 'person' ? s.person.id : s.kind === 'animals' ? s.order : codeOf(s.type) + '#' + s.type.social,
        )
        if (new Set(keys).size !== items.length) return { error: 'Choose distinct subjects.' }
        show({ kind: 'types', subjects: items }, toolCallId)
        return items.map((s) =>
          s.kind === 'animals'
            ? { order: s.order }
            : s.kind === 'type'
              ? decodeType(s.type)
              : { name: s.person.name, ...(s.person.type ? decodeType(s.person.type) : { code: s.person.code }) },
        )
      },
    }),
    spectrum: tool({
      description:
        'Renders a visible trait-axis spectrum chart plotting each subject\'s range/position on the selected axes. For Animal stack energy order alone, write ::spectrum directly instead of calling this tool. Place up to four subjects on Academy trait axes. energy = Introversion to Extroversion, gathering = Organize to Gather, perception = Sensory to Intuition, judgment = Feeling to Thinking, modality = Feminine to Masculine. For a specific pole use its name (e.g. introversion) so that card opens first. Use the five general axes for a trait overview. Subjects may be archive names, complete OPS codes, Animal orders like CPBS, individual Animals (lead), function pairs like Ni/Te, lead functions, modalities or partial codes like Ni/Te BP or MF CP. Copy partial pairs literally as a single subject such as Ni/Te, without adding words, wildcards, modality or stacks. Never supply scores.',
      inputSchema: z.object({
        axes: z.array(z.enum(traitChoices)).min(1).max(5),
        subjects: z.array(subjectInput).min(1).max(4),
      }),
      execute: async ({ axes: requested, subjects }, { toolCallId }) => {
        const groups = await Promise.all(subjects.map(spectrumGroup))
        const missing = subjects.filter((_, i) => !groups[i])
        if (missing.length) return { error: 'Could not resolve these subjects. Ask for clarification.', missing }
        const rows = requestedRows(
          requested,
          groups.filter((g) => g !== null),
        )
        show({ kind: 'spectra', rows }, toolCallId)
        const exactTypes = groups.flatMap((g) =>
          g?.matches.length === 1 ? [{ label: g.label, code: codeOf(g.matches[0]) }] : [],
        )
        return {
          rows: rows.map(({ right, points }) => ({
            trait: right,
            positions: points.map(({ label, low, high }) => ({ label, low, high })),
          })),
          exactTypes,
          partialTypes: groups.flatMap((g) =>
            g && g.matches.length > 1
              ? [{ label: g.label, count: g.matches.length, orders: possibleOrders(g.matches) }]
              : [],
          ),
          meaning:
            'Each pole has its own Academy rank and rank-derived percentage. Bars count listed people, not population frequencies. Only highlighted bands are possible for the input. The orders listed for each group are exhaustive. Do not infer other stacks. Never interpret percentages as measured behavior.',
        }
      },
    }),
    practice: tool({
      description:
        'Renders an interactive quiz/typing exercise card with hidden answers until the user submits. Call it only when the user asks for a quiz, test or exercise, or accepts your offer of one. Never use it to type the user or someone they know, and never after they object to quizzes or set options. Create an interactive lesson, quiz or typing exercise tailored to this request. For typing, invent one realistic fictional case with 2–3 distinct observations. Progress from noticing a pattern to testing a competing explanation. For other topics, create relevant examples and options. Prefer short answer choices under 90 characters. Keep observations, questions, explanations and the takeaway under 240 characters each. Keep options equally plausible. Avoid caricatures and absolutes. Use observable actions in clues. Test alternatives instead of revealing the answer through terminology. For advanced practice include mixed evidence, prompted versus unprompted behavior and tests that could disprove a hypothesis. Do not infer a complete type from a single anecdote.',
      inputSchema: practiceSchema,
      execute: async (input, { toolCallId }) => {
        const exercise = exerciseFrom(input)
        if (!exercise) return { error: 'Retry with unique options and an answer copied exactly from each set.' }
        show({ kind: 'practice', exercise }, toolCallId)
        return {
          ready: true,
          instruction: 'Give a one-sentence invitation to work the exercise. Do not reveal answers.',
        }
      },
    }),
  }
}
