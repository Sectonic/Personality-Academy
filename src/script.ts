import type { AgentVisual, Profile, ParsedType } from './contracts'
import { PEOPLE, PERSON_IDS, codeOf, peopleIn } from './ops'
import type { Order, PersonId, SpectrumOrder } from './ops'

// Earlier saved replies and static examples remain readable, but only AgentVisual can be emitted by the live tools.
export type Visual = AgentVisual
  | { kind: 'profile'; person: Profile }
  | { kind: 'pair'; people: [Profile, Profile] }
  | { kind: 'diagram'; type: ParsedType }
  | { kind: 'type'; of: 'example' | PersonId }
  | { kind: 'stack'; order: Order }
  | { kind: 'compare'; a: PersonId; b: PersonId }
  | { kind: 'spectrum'; order: SpectrumOrder }
  | { kind: 'case' }
  | { kind: 'people' }

export type Reply = { text: string; visual?: Visual }

// The four ways in, shown on the landing page and on a blank chat. `label` is what the control says,
// `prompt` is the message it sends.
export const STARTERS = [
  { id: 'learn', label: 'Teach me from scratch', prompt: 'Teach me personality theory from scratch.' },
  { id: 'me', label: 'Help me find my type', prompt: 'Help me figure out my type.' },
  { id: 'people', label: 'See famous types', prompt: 'What types are famous people?' },
  { id: 'compare', label: 'Compare two people', prompt: 'Compare two people.' },
] as const
export type StarterId = (typeof STARTERS)[number]['id']

// A practice case, not a real person. Three things someone did, then the calls a typist makes from them.
export const CASE = {
  clues: [
    { prompted: false, text: 'Spends a free weekend reading everything about a camera before buying it. Tells nobody.' },
    { prompted: true, text: 'Asked why that one, walks a friend through the choice clearly, step by step.' },
    { prompted: false, text: 'At work, keeps collecting options on a project long after the team wanted a decision.' },
  ],
  steps: [
    {
      clue: 0,
      question: 'In the first clue, what is the observing side doing?',
      options: ['Gathering something new', 'Organizing what is already known'],
      answer: 'Gathering something new',
      why: 'A new subject, taken in from scratch. Nothing is being sorted or gone back over. That is Oe.',
    },
    {
      clue: 0,
      question: 'And who is it for?',
      options: ['For themselves', 'For the tribe'],
      answer: 'For themselves',
      why: 'They told nobody, so it is Di. Oe with Di is Consume.',
    },
    {
      clue: 1,
      question: 'The second clue looks like Blast: organized, and handed to someone. How much should it weigh?',
      options: ['Less. They were asked', 'More. It was so clear'],
      answer: 'Less. They were asked',
      why: 'Being asked shows what someone can do. It does not show what they do by default.',
    },
    {
      clue: 2,
      question: 'The third clue is unprompted again. Which Animal does it repeat?',
      options: ['Consume', 'Blast', 'Play', 'Sleep'],
      answer: 'Consume',
      why: 'Still gathering, still keeping the decision to themselves, and nobody asked for it.',
    },
  ],
  read: 'Consume, twice and unprompted. Blast only when asked. So Consume comes first. Next: find the energy Animal that travels with it, Sleep or Play.',
} as const

const typed = (id: PersonId) => `${PEOPLE[id].name} is typed ${codeOf(PEOPLE[id])}, Social Type #${PEOPLE[id].social}.`

// There is no backend yet. Every reply is a sample, picked by what the question mentions.
const SCRIPT: ReadonlyArray<readonly [RegExp, Reply]> = [
  [/from scratch|teach me|basics/, { text: 'Start with one type on one diagram. It has four functions, drawn larger the more you lean on them. The two bright ones are the Saviors. Each pair of neighbours makes an Animal, and the Animals come in an order, shown in the stack beside it.', visual: { kind: 'type', of: 'example' } }],
  [/savior/, { text: 'A Savior is a function you tend to rely on automatically. In this example, the two filled circles are the Saviors, Ti and Ne. Together they form Consume.', visual: { kind: 'type', of: 'example' } }],
  [/my type|type me|figure out/, { text: 'Start with what you do when nobody is asking. Think of your last free afternoon. What did you reach for first, and what did you keep putting off? While you think, this is how I will weigh what you tell me.', visual: { kind: 'case' } }],
  [/typing someone|practi[cs]e|a case|walk me through/, { text: 'Here is a short case. Three things someone did, and the calls you make from them.', visual: { kind: 'case' } }],
  [/spectrum|introvert|extrovert/, { text: 'CP/S(B) sits almost exactly in the middle of the energy spectrum, a touch to the introverted side. Step through the other orders to see where each one lands.', visual: { kind: 'spectrum', order: 'CPSB' } }],
  [/ti\/ne|type code|show me/, { text: 'Ti and Ne lead. Together they make Consume, the first Animal. Fe and Si sit across from them and come last.', visual: { kind: 'type', of: 'example' } }],
  [/animal/, { text: 'Each Animal joins one observing function to one deciding function. Sleep and Consume are done for yourself. Blast and Play are done for the tribe. Every type uses all four. The order is what differs.', visual: { kind: 'stack', order: 'CPSB' } }],
]

const FALLBACK: Reply = { text: 'There are only a few sample answers so far. Start a new chat to see the four that work best.' }

export function answer(question: string): Reply {
  const q = question.toLowerCase()
  const [a, b] = peopleIn(q)
  if (a && b) return { text: `${typed(a)} ${typed(b)} The diagrams sit side by side, so you can see which functions and Animals lead for each.`, visual: { kind: 'compare', a, b } }
  if (a) return { text: typed(a), visual: { kind: 'type', of: a } }
  if (/compare|differ/.test(q)) return answer('Kristen Stewart and Will Smith')
  if (/\bwho\b|typed|actor|celebrit|famous/.test(q)) return { text: `Four so far, each from a Personality Academy class typing: ${PERSON_IDS.map((id) => PEOPLE[id].name).join(', ')}. Open one for their full type, or ask to compare two.`, visual: { kind: 'people' } }
  return SCRIPT.find(([pattern]) => pattern.test(q))?.[1] ?? FALLBACK
}
