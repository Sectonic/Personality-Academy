import { parseType } from '../codec'
import type { AgentVisual, ParsedType, Search } from '../contracts'
import { codeOf, type Fn } from '../ops'
import { filters } from './people'

const pairs: Record<string, [Fn, Fn]> = {
  INTJ: ['Ni', 'Te'],
  INFJ: ['Ni', 'Fe'],
  ISTJ: ['Si', 'Te'],
  ISFJ: ['Si', 'Fe'],
  INTP: ['Ti', 'Ne'],
  ISTP: ['Ti', 'Se'],
  INFP: ['Fi', 'Ne'],
  ISFP: ['Fi', 'Se'],
  ENTJ: ['Te', 'Ni'],
  ESTJ: ['Te', 'Si'],
  ENFJ: ['Fe', 'Ni'],
  ESFJ: ['Fe', 'Si'],
  ENTP: ['Ne', 'Ti'],
  ENFP: ['Ne', 'Fi'],
  ESTP: ['Se', 'Ti'],
  ESFP: ['Se', 'Fi'],
}

export function asksForTwins(text: string) {
  return /\b(?:my type twins?|(?:share|shares|have|has|with|match|matches) my (?:exact )?type|(?:same type|typed the same) as me)\b/i.test(
    text,
  )
}

// Resolve an explicit self-identification from the user's own words. Examples
// the assistant discussed or other people's profiles aren't typing evidence.
export function typeSearch(messages: { role: string; content: string }[], saved?: ParsedType): Search | undefined {
  const text = messages.at(-1)?.content ?? ''
  if (
    /\b(?:ignore|excluding|without|any modality|regardless|all modalities|except|instead|versus|compare|different)\b/i.test(
      text,
    )
  )
    return
  const twins = asksForTwins(text)
  const lookup =
    /\b(?:who|people|profiles|matches|celebrities|type twins?|anyone|search|find)\b/i.test(text) ||
    (/\blist\b/i.test(text) && /\b(?:people|profiles|celebrities|directory|matches)\b/i.test(text))
  // A code on its own answers the previous directory request. Use the user's
  // intent, never the assistant's explanation of what constitutes a match.
  const previousUser = messages
    .slice(0, -1)
    .reverse()
    .find((m) => m.role === 'user')
  const suppliedCode = text.trim().replace(/^[`*]+|[`*.!?]+$/g, '')
  if (!twins && !lookup && !(previousUser && asksForTwins(previousUser.content) && parseType(suppliedCode))) return
  let codes = parseType(suppliedCode) ? [suppliedCode] : codeSubjects(text)
  if (!codes && twins) {
    for (const msg of messages.slice().reverse()) {
      if (msg.role !== 'user') continue
      const claim = msg.content.match(
        /\b(?:my (?:ops )?type (?:is|was)|i(?: am|['’]m)(?: an?)?|i(?: was|['’]m) typed as)\s*[:=]?\s*[`*]*([MF]{2}[ -]+[NSTF][ei].*)/i,
      )
      if (claim) {
        codes = codeSubjects(claim[1])
        break
      }
    }
  }
  // A type claimed in the conversation is newer than the saved one.
  if (codes ? codes.length !== 1 : !twins) return
  const type = codes ? parseType(codes[0]) : saved
  if (!type) return
  const mod = text.match(/\b(MM|MF|FM|FF)\b/i)?.[1].toUpperCase() as Search['mod']
  const social = Number(text.match(/(?:#|social(?: type)?\s*)\s*([1-4])\b/i)?.[1]) || type.social
  return {
    mod: mod ?? type.mod,
    first: type.saviors[0],
    second: type.saviors[1],
    animals: type.order,
    ...(social && { social }),
  }
}

// Exact shorthand and incremental refinements are often over-specified by the model.
export function explicitFilters(text: string, previous?: string): Search | undefined {
  const modality = text.match(
    /^(?:(?:show(?: me)?|find|list|browse|search for)\s+)(?:all )?(?:people (?:with|of) )?(?:modality )?(FF|FM|MF|MM)(?: (?:people|profiles|types|modality))?[.!?]*$/i,
  )
  if (modality) return { mod: modality[1].toUpperCase() as Search['mod'] }
  const program = text.match(
    /^(?:(?:show(?: me)?|find|list|browse|search for)\s+)?(?:all )?([IE][NS][FT][JP])s?[.!?]*$/i,
  )
  if (program) {
    const [first, second] = pairs[program[1].toUpperCase()]
    return { first, second }
  }
  text = text.replace(
    /^(?:no[, ]+)?(?:i (?:was searching|meant|asked)(?: specifically)?(?: for)?|specifically)\s+(?=(?:ff|fm|mf|mm)\b)/i,
    'only ',
  )
  if (!previous || !/^(?:only|just|filter|same|now only)\b/i.test(text)) return
  const data = previous.split('\nDisplayed: ')[1]
  if (!data) return
  try {
    const value = JSON.parse(data)
    const parsed = filters.safeParse((Array.isArray(value) ? value.at(-1) : value)?.query)
    if (!parsed.success) return
    const target = { ...parsed.data }
    const rest = text
      .replace(/\b(MF|FF|FM|MM)\b/gi, (mod) => {
        target.mod = mod.toUpperCase() as Search['mod']
        return ''
      })
      .replace(/\b(play|sleep|consume|blast)[ -](first|last)\b/gi, (_, name, pos) => {
        target[pos.toLowerCase() === 'last' ? 'lastAnimal' : 'animals'] = name[0].toUpperCase()
        return ''
      })
      .replace(/\b(only|just|now|filter|same|the|ones|with|and|those|for|people)\b|[ .,!?:]/gi, '')
    if (!rest && JSON.stringify(target) !== JSON.stringify(parsed.data)) return target
  } catch {
    /* Unavailable or truncated visual history. */
  }
}

// Simple display requests need only a short lead-in. Derive it from the displayed
// records, so the prose cannot contradict the actual cards.
export function caption(v: AgentVisual, question: string) {
  if (v.kind === 'results') {
    const { query: q, total } = v.page
    if (q.mod && q.first && q.second && q.animals?.length === 4) {
      const code =
        q.mod +
        ' ' +
        q.first +
        '/' +
        q.second +
        ' ' +
        q.animals.slice(0, 2) +
        '/' +
        q.animals[2] +
        '(' +
        q.animals[3] +
        ')' +
        (q.social ? ' #' + q.social : '')
      return 'I found **' + total + ' matching profiles** for `' + code + '` in the OPS directory.'
    }
    const program = question.match(/\b([IE][NS][FT][JP])s?\b/i)
    const lead =
      program && q.first && q.second
        ? 'Using `' +
          q.first +
          '/' +
          q.second +
          '` as the OPS approximation for ' +
          program[1].toUpperCase() +
          ', I found '
        : 'I found '
    return lead + '**' + total + ' matching profiles** in the OPS directory.'
  }
  if (v.kind === 'types') {
    const all = v.subjects.flatMap((s) =>
      s.kind === 'animals'
        ? []
        : [{ name: s.kind === 'person' ? s.person.name : '', type: s.kind === 'person' ? s.person.type : s.type }],
    )
    if (!all.length || all.length !== v.subjects.length || all.some((x) => !x.type)) return
    if (all.length === 1) {
      const { name, type } = all[0]
      return (
        (name ? 'The OPS directory lists **' + name + '** as ' : 'Here’s the diagram for ') +
        '`' +
        codeOf(type!) +
        (type!.social ? ' #' + type!.social : '') +
        '`.'
      )
    }
    const leads = all.map((x) => x.type!.saviors[0])
    const labels = all.map(
      (x, i) =>
        (x.name || '`' + codeOf(x.type!) + '`') +
        ' leads with **' +
        leads[i] +
        '** and pairs it with **' +
        x.type!.saviors[1] +
        '**.',
    )
    const shared = all[0].type!.saviors.filter((f) => all.every((x) => x.type!.saviors.includes(f)))
    return (
      (shared.length
        ? 'They share ' + shared.join(' and ') + ' as ' + (shared.length === 1 ? 'a Savior' : 'Saviors') + '. '
        : '') + labels.join(' ')
    )
  }
  if (v.kind === 'spectra')
    return (
      v.rows
        .map(
          (r) =>
            '**' +
            r.right +
            '** — ' +
            r.points.map((p) => p.label + ' ' + (p.low === p.high ? p.high : p.low + '–' + p.high) + '%').join(', '),
        )
        .join('  \n') + '\n\nThese are ranks among OPS types, not measured behavior.'
    )
}

export function codeSubjects(text: string) {
  const matches = text.match(/\b[MF]{2}[ -]+[NSTF][ei]\/?[NSTF][ei][ -]+[PCBS]{2}\/?[PCBS]\(?[PCBS]\)?(?:\s*#[1-4])?/gi)
  return matches && matches.length <= 6 ? matches : undefined
}
