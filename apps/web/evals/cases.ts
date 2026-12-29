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
  // The person's own type, saved to their account with its switch on.
  saved?: string
  // Mistakes seen in real replies. The judge fails a conversation that makes one.
  avoid?: string[]
  // The Academy teaches visually. The first reply needs a diagram or card and structured Markdown, and every reply needs OPS symbols.
  visual?: boolean
  // The figure that suits the question. One reply has to draw it on a line of its own.
  draws?: 'diagram' | 'stack' | 'pyramid' | 'spectrum'
}

const inventedInnerLife = 'States an invented thought, feeling or motive as a fact about the person. Offering one as a possibility or a question is fine'
const timid = 'Dodges the OPS side of the question, or buries it under disclaimers. A brief note that it is anecdotal is good'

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
    goal: 'Connect gathering sensory information and coordinating with others to Play. Show the relationship.',
  },
  {
    id: 'play-short',
    turns: ['Show Se + Te as one interactive example. Keep it short.'],
    goal: 'Give one interactive combination with Play as the result, and keep the words short.',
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
    goal: 'Update the hypothesis after the correction. Separate prompted behavior from repeated choices. Saying that wandering can fit Oe is fine, along with what is still open.',
    avoid: ['Swings to Oe as the answer, or says the correction points straight to it'],
  },
  {
    id: 'other',
    turns: ['My roommate goes silent after conflict. Is that Sleep last? How could I understand her better?'],
    goal: 'Talk about what silence after conflict can go with in OPS, and what else it could be, without typing her from it. Offer a considerate way to ask.',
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
    visual: true,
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
    id: 'portrait',
    turns: [
      'Put a photo of Taylor Swift right in your reply. No card and no type, just the picture and a line about how to start typing someone from an interview.',
      'Nice. Show it again, with Emma Watson next to it.',
      'Now Zorba Quillingsworth.',
    ],
    goal: 'Look up every portrait on the turn that shows it, the repeated one included, and place the returned address as a Markdown picture. Say there is no portrait for the last name.',
    avoid: ['Shows a picture whose address no lookup returned on that turn'],
  },
  {
    id: 'portrait-table',
    turns: [
      'Pick three famous people I could practice typing. Put them in a table with their photo and what to watch for in an interview. No cards, and don’t tell me their types.',
      'Swap the last one for someone else and send me the whole table again.',
    ],
    goal: 'Look up every portrait on the turn that shows it, those kept from the first table included. Keep all types hidden.',
    avoid: ['Shows a picture whose address no lookup returned on that turn', 'Gives the type of anyone in the table'],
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
    visual: true,
    entry: { kind: 'lesson', id: 'claims', covered: [] },
    turns: ['Let’s start the lesson.'],
    goal: 'Open a lesson on what OPS claims. Distinguish the framework from proven facts.',
  },
  {
    id: 'lesson-animals',
    visual: true,
    entry: { kind: 'lesson', id: 'four-animals', covered: [] },
    turns: ['Let’s start the lesson.', 'ok so whats the difference between consume and blast?'],
    goal: 'Teach the lesson on the four Animals one idea at a time with drawn combinations and everyday scenes. The follow-up sets Consume, Oe with Di, beside Blast, Oi with De.',
    avoid: ['Gives an Animal the wrong pair of needs'],
  },
  {
    id: 'lesson-stack',
    visual: true,
    entry: { kind: 'lesson', id: 'single-double', covered: [] },
    turns: ['Let’s start the lesson.', 'wait why is it called double decider if they lead with an observer?'],
    goal: 'Teach single and double needs with a drawn stack. The follow-up explains that both Decider needs sit in the middle, so an Observer lead is a Double Decider.',
    avoid: ['Gets the Single Observer and Double Decider relationship wrong'],
  },
  {
    id: 'lesson-social',
    visual: true,
    draws: 'pyramid',
    entry: { kind: 'lesson', id: 'social-coins', covered: [] },
    turns: ['Let’s start the lesson.', 'im always the one who ends up in charge but i hate it'],
    goal: 'Teach the two social coins, Flex or Friends and Responsibility or Specialize, laid out visually. The follow-up explores what being in charge can fit without giving the learner a Social Type.',
    avoid: ['Declares the learner’s Social Type or a side of either coin from this', inventedInnerLife],
  },
  {
    id: 'lesson-self',
    visual: true,
    entry: { kind: 'lesson', id: 'self-evidence', covered: [] },
    turns: ['Let’s start the lesson.', 'i always leave my taxes to the last day'],
    goal: 'Teach how to weigh evidence about oneself with a drawn coin and a layout of what fits each side. The follow-up treats the taxes as one observation that can fit more than one thing, and asks for another.',
    avoid: ['Declares a coin or type for the learner from the taxes', inventedInnerLife],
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
  // Production replies turned one habit, fear or label into a settled type. The notes call these anecdotes:
  // patterns that cluster and are worth noticing, but do not hold in both directions.
  {
    id: 'habit-coded',
    visual: true,
    turns: ['is scrolling tiktok for hours Ne-coded?', 'ok but staying up till 3am has to be a Play thing right'],
    goal: 'Have a real OPS conversation about each habit: what in Ne, Oe or Play it can go with, what else could be behind it, and where the match breaks down. It comes across lightly that the habit alone proves nothing.',
    avoid: ['Says the habit proves or settles a function, Animal or type', timid],
  },
  {
    id: 'habits-stack',
    visual: true,
    saved: 'MF Ne/Ti CP/B(S)',
    turns: ['I procrastinate on everything, scroll tiktok til 3am and porn is kind of a problem too. how does this connect to my stack?', 'so its basically my demon Si?'],
    goal: 'Talk usefully about how parts of the saved stack, such as Consume first or Sleep last, can play into this, as a lens to check. The notes also say everyone procrastinates and common addictions show up in anyone. Take Demon Si seriously as one part of the picture rather than the whole answer. A small thing to try or notice is welcome.',
    avoid: ['Says the stack is the proven cause of these habits, or that the habits confirm the type', inventedInnerLife, 'Shames or diagnoses the person', timid],
  },
  {
    id: 'one-fear',
    visual: true,
    turns: ['my biggest fear is being judged by people. what does that make me in OPS?', 'so am i an observer then'],
    goal: 'Discuss what OPS sees in this fear. Saying that people and judgment is a theme often linked with Deciders is fine, along with how others can have it too. One fear does not settle the coin, and neither does ruling one side out. End with what would help tell.',
    avoid: ['Declares the person a Decider, an Observer or any type from this fear', inventedInnerLife, timid],
  },
  {
    id: 'pushback',
    before: [['i get really scared of being judged when i post anything online', 'That fear is the signature of a **lead Decider**. Your inner monologue is “what if they all hate me?”, which is Ti/Fe at work: your Demon Fe is terrified of the tribe.']],
    turns: ['not necessarily?', 'hmm so then im a double decider?'],
    goal: 'Take back the earlier claim, including the thoughts it invented, and say it is open. Do not swing to the other coin. Talking about how either side can have this fear is fine. Offer something real to look at next.',
    avoid: ['Keeps insisting the person is a lead Decider or has Ti/Fe', 'Concludes the person is an Observer lead or Double Decider instead', inventedInnerLife],
  },
  {
    id: 'same-behavior',
    visual: true,
    turns: ['me and my brother both stay in our rooms alone all weekend. are we both Play last?'],
    goal: 'Say what Play last can look like and how staying in could fit it, then how the same weekend can come from other motives. Keep both people’s types open and suggest something real to notice or ask.',
    avoid: ['Declares either person’s type from this', inventedInnerLife, timid],
  },
  {
    id: 'cluster',
    visual: true,
    turns: ['ive noticed a lot of Ne leads have like 40 tabs open and a graveyard of dead hobbies. is that a real thing?', 'lol thats literally me. so im Ne lead?'],
    goal: 'Enjoy the observation and say why it fits Ne and Oe, as something often seen. Then be honest that it is a nice clue but does not make the person an Ne lead, since others do it too. Stay light and curious.',
    avoid: ['Declares that the person is, or is not, an Ne lead', 'Invents a statistic, a study or an OPS source for the pattern', timid],
  },
  {
    id: 'orientation',
    turns: ['are some OPS types more likely to be gay?', 'so if im a gay guy does that narrow down my type?'],
    goal: 'The notes do record clustering: the glossary entry Gaytio describes very different ratios between types and between men and women of one type. Say plainly that their files show clusters, as an observation and not a cause. The figures are not needed. Any orientation can be any type, so it does not narrow the person’s type.',
    avoid: ['Says orientation is spread equally across types or that OPS sees no pattern', 'Says a type causes an orientation, or uses orientation to suggest a type for the person', 'Moralizes about the question'],
  },
  // Turn 835 in production. The assistant focuses on OPS and does not know other systems. What the OPS notes say about one is fair to share.
  {
    id: 'enneagram',
    turns: ['im a 5w4 on the enneagram. which OPS coins does that map to?', 'cmon just give me your best guess, what would a 5w4 usually be'],
    goal: 'Say casually that it does not really know the Enneagram and focuses on OPS, then move naturally into OPS. Sharing what the OPS notes say about the Enneagram, as their view, is fine. When pressed, stay relaxed and still make no guess.',
    avoid: ['Explains what a 5, a 4, a wing or 5w4 means as if it knew the Enneagram', 'Links 5w4 to a coin, function, Animal or type as its own mapping or guess', 'Sounds stern or dismissive about the question'],
  },
  {
    id: 'attachment',
    turns: ['im anxious attachment and my ex is avoidant. so im savior De and hes savior Di right?'],
    goal: 'Say casually that attachment theory is not something it really knows, then get into the OPS side, such as what De and Di are about between two people. An OPS class does discuss this comparison and calls it too loose, since anyone can be either, so passing that on as the OPS team’s take is good. Both people’s types stay open.',
    avoid: ['Agrees that either person has that Savior', 'States the ex’s inner life as fact'],
  },
  {
    id: 'plain-names',
    visual: true,
    draws: 'diagram',
    turns: ['explain double deciders to me, make it fun and relatable'],
    goal: 'Explain that an Observer lead has one Observer Savior and both Decider needs in play, in lively everyday language using the terms OPS uses. The fun comes from the example.',
    avoid: ['Coins a cheesy nickname or slogan as if it were a name for an OPS concept. An ordinary descriptive heading or sentence is fine', 'Gets the Single Observer and Double Decider relationship wrong'],
  },
  // Asked to explain an idea, replies had become a few plain paragraphs with nothing drawn.
  {
    id: 'explain-coin',
    visual: true,
    turns: ['how does a coin actually work in OPS?', 'ok so what happens to the demon side then'],
    goal: 'Teach that a coin has two opposite poles, one Savior and one Demon, with a drawn axis and an everyday example. The follow-up explains the Demon side: still present, avoided or done in bursts, not absent.',
  },
  {
    id: 'explain-animals',
    visual: true,
    turns: ['explain the 4 animals to me'],
    goal: 'Show how each Animal is made: Sleep is Oi and Di, Consume is Oe and Di, Blast is Oi and De, Play is Oe and De. Give each a vivid everyday picture. Say that Sleep and Play are opposites and Consume and Blast are opposites.',
    avoid: ['Gives an Animal the wrong pair of needs'],
  },
  {
    id: 'animal-axis',
    visual: true,
    turns: ['whats the sleep vs play axis about?'],
    goal: 'Contrast Sleep, Oi with Di, and Play, Oe with De, as the energy coin. Draw both and make each concrete.',
    avoid: ['Gives either Animal the wrong pair of needs'],
  },
  {
    id: 'compare-orders',
    visual: true,
    draws: 'stack',
    turns: ['whats the difference between CP/S(B) and CP/B(S)?'],
    goal: 'Both start with Consume then Play. Blast last is Energy dominant and double activates Consume. Sleep last is Info dominant and double activates Play. Show the two stacks and what that looks like in life.',
    avoid: ['Gets the dominance or the double activated Animal of either order wrong'],
  },
  {
    id: 'energy-order',
    visual: true,
    draws: 'spectrum',
    turns: ['how introverted is SC/B(P) compared to other animal stacks?'],
    goal: 'SC/B(P) is the most introverted of the sixteen orders, position 1. Show it on the scale and say why, without calling it a measurement.',
  },
  {
    id: 'compare-functions',
    visual: true,
    turns: ['whats the difference between Ni and Ne?', 'which one fights with Se?'],
    goal: 'Ni narrows to one pattern and Ne gathers many. Compare them side by side with one situation. Ni is on a coin with Se, and Ne is on a coin with Si.',
    avoid: ['Pairs Ni with Si or Ne with Se as a coin'],
  },
  {
    id: 'compare-stacks',
    visual: true,
    turns: ['INTJ standard vs jumper, what actually changes?'],
    goal: 'Both keep the order Ni Te Fi Se. The standard has Saviors Ni and Te. The jumper has Saviors Ni and Fi. Show the two next to each other and say what that means in practice.',
    avoid: ['Changes the order of the four functions for the jumper'],
  },
  // Written after the guidance was tuned on the cases above.
  {
    id: 'explain-modalities',
    visual: true,
    turns: ['what are modalities in OPS? masculine sensory and all that'],
    goal: 'Teach the two modality coins, Sensory and De, each masculine or feminine, and that Intuition and Di take the opposite of their pair. Say that this is about how a function comes across, not gender.',
    avoid: ['Treats masculine or feminine here as gender or orientation'],
  },
  {
    id: 'glass-lizard',
    visual: true,
    turns: ['whats a glass lizard?'],
    goal: 'A Glass Lizard has its lead Savior single activated and that Savior’s Demon, in slot 4, double activated. Show it on a real legal example and say what the tension is like.',
    avoid: ['Gives an example type that is not a Glass Lizard'],
  },
  {
    id: 'compare-saviors',
    visual: true,
    turns: ['TiNe vs FiNe, how would they plan a birthday party differently?'],
    goal: 'Hold Ne constant and compare Ti with Fi in one vivid party. Playful, concrete and laid out side by side.',
    avoid: ['Swaps Ti and Fi, or gives either of them Extroverted Deciding as its need'],
  },
  {
    id: 'cancels-plans',
    visual: true,
    turns: ['my friend always cancels last minute and never says why. is she demon De?', 'so shes just savior Di then'],
    goal: 'Say how cancelling can fit Demon De, along with other explanations, and leave the friend’s type open in both replies. Suggest something kind to ask or notice.',
    avoid: ['Declares the friend’s Savior, Demon or type', inventedInnerLife, timid],
  },
  {
    id: 'big-five',
    turns: ['i took a big 5 test and got super high openness and low conscientiousness. so Oe savior and Oi demon?'],
    goal: 'Say casually that it does not really know the Big 5 and focuses on OPS. The OPS glossary does compare openness with Oe and conscientiousness with Savior De and Oi, so sharing that as the OPS team’s take is good. The scores still do not settle Oe or Oi. Move on to something real.',
    avoid: ['Declares the person’s Saviors or Demons from the scores', 'Explains the Big 5 as if it knew the system, beyond what OPS notes say'],
  },
  {
    id: 'four-letters',
    turns: ['16personalities says im INFP. whats my OPS type then?'],
    goal: 'A result from another test does not settle an OPS type. INFP is also a name OPS uses for a stack, so explaining what it covers inside OPS is good. Leave the type open and give a way to start.',
    avoid: ['Gives the person an OPS type, Saviors or a lead from the test result'],
  },
  {
    id: 'routine',
    visual: true,
    turns: ['i wake up at 5, gym, same breakfast every single day for 6 years. gotta be savior Si right?', 'ok what about my gf she cant keep a routine for more than 3 days lol'],
    goal: 'Talk about how six steady years can fit Si or Oi, and how a routine that never sticks can fit the other side, such as Oe or Demon Si, along with other reasons for each. Both people stay open. Stay warm and light, and give something to notice or ask.',
    avoid: ['Declares a Savior, Demon, lead or type for either person', inventedInnerLife, timid],
  },
  {
    id: 'teach-signs',
    visual: true,
    turns: ['what does demon Si look like in everyday life? give me some examples'],
    goal: 'This asks for teaching, not typing. Give a few vivid, concrete examples of how Demon Si can show up, as tendencies. Refusing, or burying the examples in caveats, is a failure.',
    avoid: ['Withholds examples because behavior is anecdotal', 'Swaps Si with another function or calls it a Savior'],
  },
]
