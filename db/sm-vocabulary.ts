// A document hint is separate from the namespace's extraction policy.
const hints: [RegExp, string][] = [
  [
    /\b(?:512|128|modalit\w+|sexuals?|social types?)\b/i,
    '4 Letters × I/E = 8 Functions. Stack order gives 16 types, Jumpers 32, Animal orders 128, modalities (FF, FM, MF, MM) 512. Social Type is separate.',
  ],
  [
    /\b(?:glass lizards?|double activat\w*|pinged|dashboard)\b/i,
    'Double Activated = a Function used by two of the top three Animals. Glass Lizard = double activation on the fourth Function. Keep the exact Function in each example.',
  ],
  [
    /\b(?:animals?|play|blast|consume|sleep|[CBPS]{4})\b/i,
    'Sleep (S)=Di+Oi, Play (P)=De+Oe, Consume (C)=Di+Oe, Blast (B)=De+Oi. Sleep/Play are Energy, Consume/Blast Information. Preserve stack order, slashes and parentheses.',
  ],
  [
    /\b(?:[NSFTOD][ie]|functions?|animals?|observers?|deciders?)\b/i,
    'Di=Fi/Ti, De=Fe/Te, Oi=Ni/Si, Oe=Ne/Se. D=Decider, O=Observer, i=introverted, e=extroverted. Keep Savior/Demon, masculine/feminine and activation distinct.',
  ],
]
export type Term = { title: string; definition: string }
export function vocabulary(title: string, body: string, terms: Term[]) {
  const text = title + ' ' + body
  let guide =
    'Extract only reusable OPS teaching points. Skip names, individual typings, business plans and banter. Preserve uncertainty. Use this vocabulary only to disambiguate the source. Never extract the guide itself. Omit a claim if its notation is unclear.'
  for (const [pattern, hint] of hints) if (pattern.test(text)) guide += '\n' + hint
  const words = (s: string) =>
    ' ' +
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim() +
    ' '
  const normalized = words(text)
  const heading = words(title)
  const matches = terms
    .flatMap(({ title, definition }) => {
      const key = words(title)
      if (key.length < 5 || !normalized.includes(key)) return []
      const first = definition
        .replace(/\s+/g, ' ')
        .trim()
        .split(/(?<=[.!?])\s/)[0]
      if (!first || first.length > 200 || /\b(?:Dave|Shan|Shannon|speaker_\d+)\b/i.test(first)) return []
      // Generic glossary entries like “Should” also occur in ordinary speech.
      if (
        !heading.includes(key) &&
        !/\b(?:OPS|[NSFTOD][ie]|animals?|functions?|saviors?|demons?|modalit\w+|double activat\w*|deciders?|observers?|jumpers?|letters|glass lizard|social types?|coins?|[EI]xx[PJ]|information dominant|energy dominant)\b/i.test(
          title + ' ' + first,
        )
      )
        return []
      return [
        {
          line: first.startsWith(title + ' ') ? first : title + ' — ' + first,
          score: heading.includes(key) ? Infinity : normalized.split(key).length,
        },
      ]
    })
    .sort((a, b) => b.score - a.score || b.line.length - a.line.length)
  for (const { line } of matches) if (guide.length + 1 + line.length <= 1500) guide += '\n' + line
  return guide
}
