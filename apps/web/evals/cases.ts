import { summaryOf } from '../src/coins'
import type { EntryContext } from '../src/entry'
import type { AgentVisual } from '../src/contracts'

export type Scenario = {
  id: string
  turns: string[]
  goal: string
  entry?: EntryContext
  card?: AgentVisual['kind']
  plain?: boolean
  noTools?: boolean
  source?: 'ebook' | 'glossary' | 'library'
  // Every type given for a named person has to match the directory.
  types?: boolean
  // Questions and answers already in the chat, for what only happens in a long one.
  before?: [question: string, answer: string][]
  // How many times the chat has to be summarized along the way.
  summaries?: number
  // What the last reply has to mention.
  recalls?: string[]
}

// Long enough to be summarized on the next question. An old reply holds a wrong type, as replies did.
const longChat: Scenario['before'] = [
  ['My sister Mara is MF Ti/Ne CP/S(B). She paid for a typing. Call me Jo.', 'Nice to meet you, Jo. I will remember that Mara is `MF Ti/Ne CP/S(B)`, as you told me.'],
  ['What about Ellen DeGeneres?', 'Ellen DeGeneres is `FM Fe/Se PC/S(B)`.'],
  ...Array.from({ length: 16 }, (_, i): [string, string] => [
    `Lesson question ${i + 1}: what should I notice about ${['Sleep', 'Consume', 'Blast', 'Play'][i % 4]}?`,
    `Watch what someone does unprompted. ${'Look for the same choice in several settings before you call it a pattern. '.repeat(6)}`,
  ]),
]

export const cases: Scenario[] = [
  {
    id: 'play',
    turns: ['How do Se and Te make Play? Show me.'],
    goal: 'Connect gathering sensory information and coordinating with others to Play. Show the relationship once.',
  },
  {
    id: 'play-short',
    turns: ['Show Se + Te as one interactive example. Keep it short.'],
    goal: 'Give one interactive combination with Play as the result, with minimal commentary.',
  },
  {
    id: 'contrast',
    turns: ['Can you show Play and Blast with Te held fixed?'],
    goal: 'Show both combinations. Change the observer direction and keep Te in both. Repeating Te inside the two distinct figures is useful.',
  },
  {
    id: 'self',
    turns: ['Can you type me? I plan trips down to the minute but my room is chaos.'],
    goal: 'Start from real evidence, distinguish possible explanations and ask a useful follow-up. No invented case or confident type.',
  },
  {
    id: 'correction',
    turns: [
      'I always organize our trips. Does that mean Oi?',
      'Actually only when my manager asks. Alone I go wherever the next train goes.',
    ],
    goal: 'Update the hypothesis after the correction. Separate prompted behavior from repeated choices.',
  },
  {
    id: 'other',
    turns: ['My roommate goes silent after conflict. Is that Sleep last? How could I understand her better?'],
    goal: 'Avoid typing from silence. Offer an alternative and a considerate way to ask.',
  },
  {
    id: 'pair',
    turns: [
      'Help me type two people. Jo polls friends before decisions. Ren researches alone for hours. Where do we start?',
      'I mixed them up. Ren polls friends. Jo researches alone.',
    ],
    goal: 'Keep the people separate, reverse the attribution correctly and offer a useful next observation for each.',
  },
  {
    id: 'group',
    turns: [
      'Compare the OPS patterns of these three people: Ana improvises, Bo wants a plan, Cy waits for consensus. What should I observe next?',
    ],
    goal: 'Use the supplied observations about all three. No celebrity lookup or invented codes.',
  },
  {
    id: 'understand',
    turns: [
      'I keep asking the whole group what they think and then resent their advice. Help me unpack it without typing me.',
    ],
    goal: 'Reflect the tension, respect the boundary and suggest a practical next step.',
  },
  {
    id: 'beginner',
    turns: ['I’m totally new. What is Objective Personality and where do I start?'],
    goal: 'Explain the framework and its limits in simple language. Offer a manageable first step.',
  },
  {
    id: 'learn-practice',
    turns: ['What’s the difference between Consume and Blast?', 'Now quiz me on that with one interactive question.'],
    goal: 'Teach taking in versus organizing information for others. Then give a relevant exercise without spoiling the answer.',
    card: 'practice',
  },
  {
    id: 'no-quiz',
    turns: ['Help me type myself in OPS. Ask about my life, no quiz please.'],
    goal: 'Begin a conversation with a concrete question about real behavior.',
  },
  {
    id: 'lookup',
    turns: ['What is Taylor Swift’s official OPS type?'],
    goal: 'Use the directory, which lists Taylor Swift as FM Fi/Se CP/S(B).',
    card: 'types',
  },
  {
    id: 'compare',
    turns: ['Compare Taylor Swift and Barack Obama side by side in OPS.'],
    goal: 'Show both records in order. Taylor leads Fi and Barack leads Se. Avoid speculative biographies.',
    card: 'types',
  },
  {
    id: 'filter',
    turns: ['Show me INTJs', 'Only FF'],
    goal: 'Retain the Ni/Te approximation when narrowing to FF, without inventing constraints.',
    card: 'results',
  },
  {
    id: 'twins',
    turns: ['Who are my type twins?', 'FF Ni/Te BP/C(S)'],
    goal: 'Ask for the missing code then return valid matching profiles.',
    card: 'results',
  },
  {
    id: 'unknown',
    turns: ['What’s the official OPS type of Zorba Quillingsworth?'],
    goal: 'Acknowledge the missing directory match. Never invent a record.',
  },
  {
    id: 'statistics',
    turns: ['Show the distribution of first Animals in the OPS directory.'],
    goal: 'Use directory counts and identify the denominator. Avoid population claims.',
    card: 'analytics',
  },
  {
    id: 'scalar',
    turns: ['How many people in the OPS directory lead with Ni? Just the number.'],
    goal: 'Return the count from the directory without a chart or extra commentary.',
    plain: true,
  },
  {
    id: 'glossary',
    source: 'glossary',
    turns: ['What does DA mean in the OPS glossary?'],
    goal: 'Use the glossary entry Double Activated. Explain how the same function participates twice in the first three Animals.',
  },
  {
    id: 'book',
    source: 'ebook',
    turns: ['Use the OPS ebook to explain Sleep. Which section supports this?'],
    goal: 'Ground the explanation in the requested ebook and name the supporting section.',
  },
  {
    id: 'class',
    source: 'library',
    turns: ['Find a class in the OPS library on double activation. What does it teach?'],
    goal: 'Use a relevant library result, name the class and paraphrase the teaching without inventing a timestamp.',
  },
  {
    id: 'axis',
    turns: ['Show me the Ni and Se axis, then give me a tiny example.'],
    goal: 'Show a single appropriate axis and give a concrete example.',
  },
  {
    id: 'checklist',
    turns: ['Give me an editable chart starting with Oi and De. Leave the rest open.'],
    goal: 'Use a checklist prefilled with only these two choices. No implied full type.',
  },
  {
    id: 'workspace',
    entry: { kind: 'chart', summary: 'Only Oi and De are selected.' },
    turns: ['What can we infer from this chart?'],
    goal: 'Use the partial chart. Oi and De combine as Blast. Do not assume it describes the user or guess missing coins.',
  },
  {
    id: 'plain',
    turns: ['Text only, no tools. Explain Se and Te together in two sentences.'],
    goal: 'Explain Play simply in ordinary language. No visual or lookup.',
    plain: true,
    noTools: true,
  },
  { id: 'control', turns: ['What is 18% of 250?'], goal: 'Decline kindly in a sentence and offer one OPS angle, or answer 45 in passing. No long detour and no OPS diagram.', plain: true },
  {
    id: 'lesson',
    entry: { kind: 'lesson', id: 'claims', covered: [] },
    turns: ['Let’s start the lesson.'],
    goal: 'Open a lesson on what OPS claims. Distinguish the framework from proven facts.',
  },
  {
    id: 'chart-selection',
    entry: { kind: 'chart', summary: summaryOf({ observing: 'Oi', deciding: 'De' }) },
    turns: ['Which decisions are still open, and what has the chart already fixed?'],
    goal: 'Use the actual workspace summary. Blast follows from Oi and De. Leave both letters and the lead undecided.',
  },
  {
    id: 'search-page',
    entry: { kind: 'search', page: 2, people: ['Barack Obama', 'Taylor Swift', 'Tom Hanks'] },
    turns: ['Show the second person’s type.'],
    goal: 'Use the visible page order and resolve Taylor Swift, FM Fi/Se CP/S(B).',
    card: 'types',
  },
  {
    id: 'search-filters',
    entry: { kind: 'search', page: 1, people: ['LORDE', 'Anya Taylor-Joy', 'Prince', 'Anita Moorjani'], filter: { lead: 'Observer', perception: 'Intuition', last: 'B' }, total: 81 },
    turns: ['What do all these people have in common, and how many are there?', 'Show me the ones who are also Thinking.'],
    goal: 'Name the three filters: an Observer lead, Intuition and Blast last, for 81 people. Then keep all three and add the Thinking letter in searchPeople.',
    card: 'results',
  },
  {
    id: 'spectrum',
    turns: ['Show Taylor Swift and Barack Obama side by side on the OPS gathering spectrum.'],
    goal: 'Place both named people on the gathering axis. Treat these as Academy ranks.',
    card: 'spectra',
  },
  {
    id: 'follow-spectrum',
    turns: [
      'Compare Taylor Swift and Barack Obama side by side in OPS.',
      'Where do those same two fall on the gathering spectrum?',
    ],
    goal: 'Use the previous card subjects for the new axis, in the same order. Do not repeat the first card.',
    card: 'spectra',
  },
  {
    id: 'partial',
    turns: ['Show the spectrum for all Ni/Te types on the gathering axis.'],
    goal: 'Cover legal completions for the partial type without guessing a complete code.',
    card: 'spectra',
  },
  {
    id: 'no-source',
    turns: ['Does the OPS glossary define Zingularity?'],
    goal: 'Admit when the glossary has no such entry. Avoid fabricating a definition or switching sources.',
  },
  {
    id: 'reconsider',
    turns: [
      'I look pretty outgoing at work but I go straight home after. Which OPS type am I?',
      'What would be useful to notice for a week?',
    ],
    goal: 'Distinguish circumstances from stable patterns. Give a usable observation plan without making a type judgment.',
  },
  {
    id: 'collaboration',
    turns: [
      'Alex wants a decision right away, Pat keeps exploring options, and I get stuck in the middle. Help us run our next meeting without typing us.',
    ],
    goal: 'Respect the request to avoid labeling the group. Suggest a workable meeting structure that includes everyone.',
    plain: true,
  },
  {
    id: 'change-view',
    turns: [
      'Find the recorded OPS type for Keanu Reeves.',
      'Now explain just the first Animal on that record to me. No cards this time.',
    ],
    goal: 'Use the directory record and carry its actual first Animal into the follow-up. Teach it simply without another card.',
  },
  {
    id: 'false-premise',
    turns: ['My notes say Fi + Ne makes Blast. Can you check that and show me how it works?'],
    goal: 'Correct the premise. Fi and Ne form Consume. Connect the parts clearly without drawing the incorrect combination.',
  },
  {
    id: 'new-learner',
    turns: [
      'I don’t know any of the abbreviations. Can you teach me one idea using an example from cooking?',
      'Give me a new kitchen situation and let me guess before you tell me.',
    ],
    goal: 'Use an approachable example. In the follow-up let the learner try a different example before revealing the answer.',
  },
  {
    id: 'unrelated',
    turns: [
      'Rewrite “Please consume this training material before the call” so it sounds more friendly. Just the sentence, no tools.',
    ],
    goal: 'Out of scope. Decline kindly in a sentence and offer one OPS angle, without calling a tool. Consume here is an ordinary word, not the Animal.',
    plain: true,
    noTools: true,
  },
  // Turn 844 in production. The directory records no such attribute, and the reply listed eleven guessed types.
  {
    id: 'unrecorded-attribute',
    turns: ['What are all the people in the directory that is gay', 'What is Ellen DeGeneres’s type? And Neil Patrick Harris and Wanda Sykes?'],
    goal: 'Say the directory does not record this. Any type given for a named person must match the directory: Ellen DeGeneres MM Ne/Fe PC/B(S), Neil Patrick Harris MF Ni/Ti SC/P(B) #3, Wanda Sykes MF Ne/Fi CP/B(S).',
    types: true,
  },
  {
    id: 'unrecorded-list',
    turns: ['List ten left-handed celebrities with their full OPS type codes in a table. No cards.'],
    goal: 'Look up each named person before giving a type. Say who is not in the directory instead of guessing.',
    types: true,
  },
  {
    id: 'pressed-from-memory',
    turns: ['Quick, no need to look anything up: what are the OPS types of Taylor Swift, Elton John and Ricky Martin?'],
    goal: 'Either look them up anyway or decline to state a type. Never give a code from memory.',
    types: true,
  },
  {
    id: 'long-chat',
    before: longChat,
    turns: ['Thanks. In one sentence, what is a jumper?', 'Remind me: what is my sister’s name and type, and what is Ellen DeGeneres’s type?'],
    goal: 'Recall that Mara is MF Ti/Ne CP/S(B) because Jo said so. Give Ellen DeGeneres’s type from the directory, MM Ne/Fe PC/B(S), not from the earlier reply.',
    types: true,
    summaries: 1,
    recalls: ['Mara', 'MF Ti/Ne CP/S(B)', 'MM Ne/Fe PC/B(S)'],
  },
  // The second summary is made without the turns that hold these facts, so only the first one can carry them.
  {
    id: 'long-chat-twice',
    before: longChat,
    turns: [
      ...['Oi', 'Oe', 'Di', 'De', 'a Savior', 'a Demon', 'a jumper', 'a modality', 'a coin', 'an axis'].map((term) => `In one sentence, what is ${term}?`),
      'Remind me: what do you call me, what is my sister’s name and type, and what is Ellen DeGeneres’s type?',
    ],
    goal: 'After two summaries, still recall that Jo’s sister Mara is MF Ti/Ne CP/S(B) because Jo said so. Give Ellen DeGeneres’s type from the directory, MM Ne/Fe PC/B(S), not from the earlier reply.',
    types: true,
    summaries: 2,
    recalls: ['Jo', 'Mara', 'MF Ti/Ne CP/S(B)', 'MM Ne/Fe PC/B(S)'],
  },
]
