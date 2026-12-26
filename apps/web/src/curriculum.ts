// The OPS course outline. Lessons are generated live by the chat agent, so this
// holds what to teach and how to open, never lesson text.

export type Lesson = {
  id: string
  title: string
  /** Learn preview phrases in objective order, indexed by lesson progress. */
  preview: string[]
  objectives: string[]
  /** A concrete opening move using the agent's real tools. */
  cue: string
  /** Ebook section titles to check specifics against with searchKnowledge. */
  sources?: string[]
}
export type Chapter = { id: string; title: string; summary: string; lessons: Lesson[] }

export const chapters: Chapter[] = [
  {
    id: 'objectivity',
    title: 'Thinking Objectively',
    summary: 'What OPS claims, what has and has not been shown, and why self-image is weak evidence.',
    lessons: [
      {
        id: 'claims',
        title: 'What OPS claims',
        preview: [
          'use coins to narrow down 512 types',
          'compare two independent typings',
          'check the evidence behind OPS claims',
          'treat a type as a working guess',
        ],
        objectives: [
          'Show how coins narrow 512 possible types to one',
          'Explain why two typists work separately',
          'Separate the creators’ claims from independent evidence',
          'Test a possible type against repeated behavior',
        ],
        cue: 'Welcome the learner to the Academy. Speak directly to a beginner in short sentences. Avoid jargon, stereotypes and dramatic language like obsess or spiral. Introduce Objective Personality (OPS) as a proposed model for noticing patterns in what people repeatedly do. Distinguish its claims from independently validated findings. Explain why a coin helps: two observers can check one either/or question instead of guessing a whole type. Walk through Lead BEFORE any chart. A team misses deadlines. Does someone repeatedly check missing information (Observer) or who feels let down (Decider)? Choosing Observer as a hypothesis leaves 256 of 512 types. The chart has ten coins, nine independent because one Animal choice follows from others.',
        sources: ['Introduction'],
      },
      {
        id: 'bias',
        title: 'Why self-report fails',
        preview: [
          'spot descriptions that fit almost anyone',
          'notice when you favour traits you admire',
          'catch confirmation bias',
          'compare your habits with other people’s',
        ],
        objectives: [
          'Explain why relating to a description proves little when everyone does everything to some degree',
          'Recognise the pull to identify with the side you admire or are working on, which is often the weaker one',
          'Name confirmation bias and the flattering self-story as the main obstacles',
          'Judge a trait against how many other people behave, not against your own sense of yourself',
        ],
        cue: 'Invite one trait they are sure about, then ask what a long-time friend or colleague would say. Offer practice only if they want a case to work.',
        sources: ['Introduction', 'Saviors & Demons'],
      },
      {
        id: 'coins',
        title: 'Coins and handedness',
        preview: [
          'identify the dominant side of a coin',
          'use handedness to explain dominance',
          'infer the opposite side',
        ],
        objectives: [
          'Define a coin as two opposite sides where one is dominant, not one present and one absent',
          'Use handedness to explain why the dominant side feels invisible and the weaker side feels like an achievement',
          'Show that knowing one side of a coin fixes the other',
        ],
        cue: 'Use the handedness comparison with their own example. spectrum with axes perception and judgment for one type shows a coin as two poles.',
        sources: ['Saviors & Demons', 'The 4 Letters'],
      },
      {
        id: 'saviors',
        title: 'Saviors and Demons',
        preview: [
          'spot what you overdo as a Savior',
          'spot what you avoid as a Demon',
          'trace problems to an imbalance',
          'recognise patterns across your life',
        ],
        objectives: [
          'Describe a Savior as what a person overdoes, feels responsible for and takes for granted',
          'Describe a Demon as what a person neglects, blames, feels awkward in and daydreams about',
          'Trace a recurring life problem to both overdoing one side and neglecting the other',
          'Look for lifelong repeating patterns instead of single moments',
        ],
        cue: 'Build one everyday example together, such as someone who keeps gathering options and never narrows down. Keep it about patterns, not about judging the learner.',
        sources: ['Saviors & Demons'],
      },
    ],
  },
  {
    id: 'needs',
    title: 'Human Needs',
    summary: 'The four needs behind every type: Self, Tribe, Organize and Gather.',
    lessons: [
      {
        id: 'four-needs',
        title: 'The four needs',
        preview: [
          'name the four needs',
          'pair each need with its Functions',
          'spot needs you overuse or neglect',
        ],
        objectives: [
          'Name the four needs: identity (Di), connection (De), security (Oi) and novelty (Oe)',
          'Map each need to its pair of Functions',
          'Explain that everyone has all four and differs in which are overdone and which neglected',
        ],
        cue: 'Open with four plain questions a person might ask themselves, one per need, before introducing Di, De, Oi and Oe.',
        sources: ['The 4 Human Needs'],
      },
      {
        id: 'self-tribe',
        title: 'Self and Tribe',
        preview: [
          'compare personal and group standards',
          'see the cost of favouring either side',
          'spot Di and De in everyday choices',
        ],
        objectives: [
          'Contrast deciding by personal standards (Di) with deciding by what works for others (De)',
          'Describe what overdoing each side costs a person over time',
          'Give observable signs of each that do not rely on what the person says about themselves',
        ],
        cue: 'One scenario, two reactions: a group plan the person disagrees with. spectrum with a decider-led function pair on each side can follow.',
        sources: ['The 4 Human Needs', 'Saviors & Demons'],
      },
      {
        id: 'organize-gather',
        title: 'Organize and Gather',
        preview: [
          'tell organising from gathering',
          'spot the costs of too few or too many options',
          'recognise Oi and Oe in responses to change',
        ],
        objectives: [
          'Contrast narrowing down to the known (Oi) with seeking more that is new (Oe)',
          'Describe what overdoing each side costs a person over time',
          'Give observable signs of each in how someone handles options and change',
        ],
        cue: 'spectrum with axis gathering comparing an Oi lead such as Ni with an Oe lead such as Ne makes the pull visible.',
        sources: ['The 4 Human Needs', 'Saviors & Demons'],
      },
      {
        id: 'single-double',
        title: 'Single Observers and Single Deciders',
        preview: [
          'find the lead Observer or Decider',
          'explain why Observers switch between Deciders',
          'explain why Deciders switch between Observers',
          'make the first split when typing someone',
        ],
        objectives: [
          'Tell whether a stack leads with an Observer or a Decider',
          'Explain why an observer-led person holds one Observer need tightly and moves between both Decider needs',
          'Explain the mirror case for decider-led people',
          'Use this as the first, broadest split when reading a person',
        ],
        cue: 'analytics with dimension lead shows how recorded people split between Observer and Decider leads. Say it is a directory sample, not the population.',
        sources: ['The 4 Human Needs', 'The Function Stack'],
      },
    ],
  },
  {
    id: 'letters',
    title: 'The Letters',
    summary: 'Sensing, Intuition, Feeling and Thinking as two coins.',
    lessons: [
      {
        id: 'observe-decide',
        title: 'Observing and deciding',
        preview: [
          'sort Letters into Observers and Deciders',
          'pair S with N and F with T',
          'spot limits of the brain analogy',
        ],
        objectives: [
          'Split the four Letters into Observers that take information in (S, N) and Deciders that act on it (F, T)',
          'Explain that each pair is a coin, so S sits opposite N and F opposite T',
          'Treat the brain-region comparison as a loose simplification, not neuroscience',
        ],
        cue: 'Ask how they would choose a restaurant, then sort their answer into taking in information and deciding.',
        sources: ['The 4 Letters'],
      },
      {
        id: 'sn-coin',
        title: 'Sensing and Intuition',
        preview: [
          'recognise Sensing in concrete details',
          'recognise Intuition in patterns',
          'spot when you overrate your weaker side',
        ],
        objectives: [
          'Describe Sensing as attention to facts, the concrete and what has happened',
          'Describe Intuition as attention to patterns, concepts and what things mean',
          'Explain why most people overestimate their weaker side here',
        ],
        cue: 'Have both sides describe the same event. spectrum with axis perception for a Sensing pair and an Intuition pair can follow.',
        sources: ['The 4 Letters', 'The 8 Functions'],
      },
      {
        id: 'ft-coin',
        title: 'Feeling and Thinking',
        preview: [
          'spot decisions based on values',
          'spot decisions based on logic',
          'question stereotypes about Thinkers and Feelers',
        ],
        objectives: [
          'Describe Feeling as deciding by values, people and what matters',
          'Describe Thinking as deciding by reasons, logic and what works',
          'Reject the stereotypes: Thinkers have feelings and Feelers reason',
        ],
        cue: 'Use a decision with a real trade-off, such as giving hard feedback to a friend. analytics with dimension family (NF, NT, SF, ST) shows the directory split.',
        sources: ['The 4 Letters', 'The 8 Functions'],
      },
    ],
  },
  {
    id: 'functions',
    title: 'The Functions',
    summary: 'From four Letters to eight Functions, the stack, sixteen types and Jumpers.',
    lessons: [
      {
        id: 'charge',
        title: 'Introverted and Extroverted charge',
        preview: [
          'combine a Letter and charge into a Function',
          'recognise what introverted Functions hold onto',
          'spot how extroverted Functions adapt to others',
        ],
        objectives: [
          'Explain that a Letter plus a charge makes a Function, for example T + e = Te',
          'Describe an introverted Function as personal, private and held onto',
          'Describe an extroverted Function as shared, tested against others and adjusted over time',
        ],
        cue: 'Ask for an area where they hate being told what to do and one where they happily argue it out. Those map to the two charges.',
        sources: ['Introverted & Extroverted'],
      },
      {
        id: 'eight-functions',
        title: 'The eight Functions',
        preview: [
          'describe all eight Functions',
          'name the four Function coins',
          'find a person’s two coins',
        ],
        objectives: [
          'Give a one-line plain description of each Function: Fi, Te, Ti, Fe, Si, Ne, Ni, Se',
          'Name the Decider coins (Fi/Te, Ti/Fe) and the Observer coins (Si/Ne, Ni/Se)',
          'Explain that each person has one Decider coin and one Observer coin',
        ],
        cue: 'Teach two Functions at a time as coins, not all eight at once. Let the learner pick which coin to start with.',
        sources: ['The 8 Functions'],
      },
      {
        id: 'quadras',
        title: 'Quadras',
        preview: [
          'identify a type’s four Functions',
          'match each Quadra to its coins',
          'find types that share your Functions',
        ],
        objectives: [
          'Explain that each person has four of the eight Functions',
          'Name the four Quadras and the two coins each one holds',
          'Work out which types share all, some or none of your Functions',
        ],
        cue: 'Have them combine one Decider coin with one Observer coin and name the Quadra. showTypes with two full codes from different Quadras shows the contrast.',
        sources: ['The 4 Quadras'],
      },
      {
        id: 'stack',
        title: 'The Function stack and the 16 types',
        preview: [
          'rank Functions from strongest to weakest',
          'check coin, role and charge order',
          'build a stack from two Functions',
          'label a stack with four Myers-Briggs letters',
        ],
        objectives: [
          'Order four Functions from strongest to weakest and explain why the first is overused and the fourth is driven by fear',
          'Apply the stack rules: first and fourth share a coin, roles run O/D/D/O or D/O/O/D, charges alternate',
          'Derive all four Functions from the first two',
          'Use the four-letter Myers-Briggs name only as a label for a stack',
        ],
        cue: 'Give the first Function and let them work out the fourth, then the middle. showTypes with MF Ne/Ti CS/B(P) lets them check a full stack.',
        sources: ['The Function Stack', 'The 16 Types'],
      },
      {
        id: 'jumpers',
        title: 'Standards and Jumpers',
        preview: [
          'locate both Saviors in a stack',
          'tell Standards from Jumpers',
          'check for one Observer and one Decider',
          'count all 32 pairs',
        ],
        objectives: [
          'Explain that the two Saviors are the first Function plus either the second or the third',
          'Distinguish a Standard (first and second) from a Jumper (first and third)',
          'Check that every Savior pair has one Observer and one Decider',
          'Count the 32 Savior pairs',
        ],
        cue: 'showTypes with FM Ne/Fe PC/S(B) next to MF Ne/Ti CS/B(P): same stack, different second Savior.',
        sources: ['The Jumpers (32 Types)'],
      },
    ],
  },
  {
    id: 'animals',
    title: 'The Animals',
    summary: 'Sleep, Consume, Blast and Play, and how they order into 128 types.',
    lessons: [
      {
        id: 'four-animals',
        title: 'The four Animals',
        preview: [
          'combine two needs to form an Animal',
          'describe each Animal’s activity',
          'find the first Animal from the Saviors',
        ],
        objectives: [
          'Build each Animal from a Decider need and an Observer need: Sleep (Di+Oi), Consume (Di+Oe), Blast (De+Oi), Play (De+Oe)',
          'Describe in plain terms what each Animal does',
          'Find the first Animal from the two Savior Functions',
        ],
        cue: 'For the first objective, show ::combine[Oi,Di,Sleep] on its own line. Explain all four need pairings in plain language, then invite the learner to tap one diamond to see the Animal change.',
        sources: ['The 4 Animals'],
      },
      {
        id: 'animal-stack',
        title: 'Savior and Demon Animals',
        preview: [
          'identify Savior and Demon Animals',
          'choose the second Animal by kind',
          'spot a jump in Animal order',
          'link the last Animal to what you avoid',
        ],
        objectives: [
          'Explain that everyone has two Savior Animals and two Demon Animals',
          'Apply the rule that the second Savior Animal is the opposite kind, Information or Energy, to the first',
          'Explain how the second Animal can jump, as the second Savior Function can',
          'Describe the last Animal as the activity a person most avoids',
        ],
        cue: 'showTypes with Animal orders CPSB and CSBP: same first Animal, different second. Ask what they expect to differ day to day.',
        sources: ['Savior & Demon Animals'],
      },
      {
        id: 'types-128',
        title: 'From 32 to 128 types',
        preview: [
          'find four Animal orders per Savior pair',
          'read the parentheses in CP/S(B)',
          'explain why one label fits many types',
        ],
        objectives: [
          'Show that each of the 32 Savior pairs has four possible Animal orders',
          'Read Animal notation such as CP/S(B), including the bracketed last Animal',
          'Explain why one Myers-Briggs label covers many noticeably different people',
        ],
        cue: 'Have them list the four orders for one Savior pair before you confirm. analytics with dimension stack can show which orders are recorded most.',
        sources: ['The 128 Types', 'Savior & Demon Animals'],
      },
    ],
  },
  {
    id: 'energy',
    title: 'Energy and Information',
    summary: 'What the top three Animals say about where a person spends themselves.',
    lessons: [
      {
        id: 'info-energy',
        title: 'Information and Energy Animals',
        preview: [
          'sort Animals by Information or Energy',
          'group Animals by introversion or extroversion',
          'find one Savior Animal of each kind',
        ],
        objectives: [
          'Sort the Animals into Information (Consume, Blast) and Energy (Sleep, Play)',
          'Sort the Animals into introverted (Sleep, Consume) and extroverted (Blast, Play)',
          'Explain that everyone has one Savior Information Animal and one Savior Energy Animal',
        ],
        cue: 'Let them sort the four Animals both ways themselves, then check against a two-by-two.',
        sources: ['Information & Energy Animals'],
      },
      {
        id: 'info-dominant',
        title: 'Information or Energy dominant',
        preview: [
          'read dominance from three Animals',
          'infer dominance from the last Animal',
          'spot daily signs of each kind of dominance',
        ],
        objectives: [
          'Decide dominance from the top three Animals',
          'Use the shortcut that the last Animal is the opposite kind to the dominance',
          'Describe how an Information dominant and an Energy dominant life tend to look different',
        ],
        cue: 'Give an order such as CSBP and ask which kind is dominant. analytics with dimension lastAnimal shows the directory split.',
        sources: ['Information & Energy Dominant Types'],
      },
      {
        id: 'intro-extro',
        title: 'Introverts and Extroverts by Animals',
        preview: [
          'judge introversion from the top three Animals',
          'explain how an introvert can lead with Te',
          'compare what people struggle to do',
          'spot trouble taking action or looking inward',
        ],
        objectives: [
          'Decide introversion or extroversion from the top three Animals, not from the first Function',
          'Explain why an extroverted first Function can belong to an introverted person',
          'Define the trait by what a person struggles to do compared with others, not by what they enjoy',
          'Recognise the two recurring problems: being stuck, and not going inward',
        ],
        cue: 'spectrum with axis energy comparing orders SCBP and PBSC shows the range. Then ask where they think they fall and what evidence would change their mind.',
        sources: ['Introvert & Extrovert Dominant Types'],
      },
    ],
  },
  {
    id: 'modalities',
    title: 'Modalities',
    summary: 'Masculine and Feminine Functions and the sensory modalities they order.',
    lessons: [
      {
        id: 'masc-fem',
        title: 'Masculine and Feminine Functions',
        preview: [
          'pair Masculine and Feminine Functions',
          'spot which Functions hold firm or adapt',
          'separate Function traits from gender',
        ],
        objectives: [
          'Explain that everyone has two Masculine and two Feminine Functions, again as coins',
          'Describe a Masculine Function as fixed, forceful and holding on, and a Feminine one as movable, easygoing and letting go',
          'Separate these terms from gender, sex and orientation',
        ],
        cue: 'Ask for a topic where they dig in and one where they bend easily. Clarify early that the terms describe how a Function behaves, not the person.',
        sources: ['The 4 Sexual Versions'],
      },
      {
        id: 'mf-code',
        title: 'Reading MF, FM, FF and MM',
        preview: [
          'read the Sensory and Decider letters',
          'infer the other two Functions’ modalities',
          'count four variants per type',
        ],
        objectives: [
          'Read the first letter as the Sensory Function and the second as the extroverted Decider',
          'Derive the other two Functions from those two, whether Savior or Demon',
          'Explain why each of the 128 types has four versions',
        ],
        cue: 'showTypes with MF Ne/Ti CS/B(P) and ask which of its Functions are Masculine. spectrum with axis modality can compare MF and FM.',
        sources: ['The 4 Sexual Versions'],
      },
      {
        id: 'senses',
        title: 'The four sensory modalities',
        preview: [
          'name all four modalities',
          'work out your modality order',
          'weigh the evidence for learning styles',
        ],
        objectives: [
          'Name the four modalities: Kinesthetic, Audio, Visual and Tester',
          'Explain that their order follows which Functions are Masculine and Feminine, with the first two preferred and the last two neglected',
          'Treat the link to learning style as an OPS proposal, noting that learning-style matching has weak independent support',
        ],
        cue: 'Ask how they prefer to pick up a new skill, then connect it to the order without telling them their code. Check the exact order for a code with searchKnowledge.',
        sources: ['The 4 Modalities'],
      },
    ],
  },
  {
    id: 'social',
    title: 'Social Types',
    summary: 'The four Social Types and the coins behind them.',
    lessons: [
      {
        id: 'social-types',
        title: 'The four Social Types',
        preview: [
          'describe each Social Type’s priorities',
          'read the numbers as labels',
          'compare what success means to each type',
        ],
        objectives: [
          'Describe the four Social Types: #1 driven to the top, #2 working through teams, #3 specialising in a craft, #4 putting friends and family first',
          'Explain that the numbers are names, not a ranking of worth',
          'Explain that success and satisfaction look different for each',
        ],
        cue: 'Ask what a good working life looks like to them before naming any type. analytics with dimension social shows recorded counts, including unrecorded.',
        sources: ['The 4 Social Types'],
      },
      {
        id: 'social-coins',
        title: 'The social coins',
        preview: [
          'name both Social Type coins',
          'rank the four traits by use',
          'compare Social Type coins with modalities',
        ],
        objectives: [
          'Name the two coins: Friends and Flexing, Specialize and Responsibility',
          'Explain that everyone has all four traits in an order, with two leaned on and two neglected',
          'Relate the structure to how the Masculine and Feminine letters work',
        ],
        cue: 'Offer two short trade-offs, one per coin, and let them argue for each side before choosing.',
        sources: ['The 4 Social Types'],
      },
      {
        id: 'social-care',
        title: 'Holding Social Type loosely',
        preview: [
          'recognise gaps in Social Type research',
          'look beyond job titles and income',
          'test a Social Type guess against evidence',
        ],
        objectives: [
          'Explain that Social Type is the newest part of OPS and the least tested',
          'Separate Social Type from job title, status, income and upbringing',
          'Say what evidence would support or count against a Social Type guess',
        ],
        cue: 'Take a guess they have about themselves or a public figure and ask together what would disprove it. searchPeople filtered by social is fine if they ask for examples.',
        sources: ['The 4 Social Types'],
      },
    ],
  },
  {
    id: 'reading',
    title: 'Reading a Type',
    summary: 'Putting every part together into one code and reading it without overreaching.',
    lessons: [
      {
        id: 'code',
        title: 'Reading the code',
        preview: [
          'decode each part of a type',
          'rebuild the stack and Quadra from two Saviors',
          'spot jumps in Functions and Animals',
        ],
        objectives: [
          'Name each part of a code such as MF Ne/Ti CS/B(P): modality letters, Savior Functions, Animal order, last Animal',
          'Rebuild the whole Function stack and the Quadra from the two Saviors',
          'Tell from a code whether it is a Standard or a Jumper, in Functions and in Animals',
        ],
        cue: 'showTypes with MF Ne/Ti CS/B(P), then have the learner read it back part by part. Correct gently and only what is wrong.',
        sources: ['The 16 Types', 'Dashboard Activation'],
      },
      {
        id: 'types-512',
        title: 'How the 512 types add up',
        preview: [
          'trace the steps from 4 Letters to 512 types',
          'place Social Type outside the count',
          'recognise unverified claims about trait clusters',
        ],
        objectives: [
          'Walk the count: 4 Letters, 8 Functions, 16 stacks, 32 Savior pairs, 128 with Animals, 512 with modalities',
          'Explain that Social Type sits on top of the 512',
          'Treat reported trait clusters as the creators’ unpublished observations, not established findings',
        ],
        cue: 'Have them do each multiplication and say what was added at each step. This is theory, so answer from the model, not the directory.',
        sources: ['The 512 Types', 'The 128 Types', 'Introduction'],
      },
      {
        id: 'activation',
        title: 'Single and double activation',
        preview: [
          'count each Function’s activations',
          'find double activations from the last Animal',
          'explain why a Demon can look active',
        ],
        objectives: [
          'Count how many of the top three Animals draw on each Function',
          'Use the shortcut that the last Animal names the opposite Animal whose Functions are double activated',
          'Explain how a Demon Function can still be active and visible when the second Savior Animal draws on it',
        ],
        cue: 'Work one code step by step with the learner doing the counting, for example MF Ne/Ti CS/B(P). Then offer FM Ne/Fe PC/S(B) as an optional second.',
        sources: ['Dashboard Activation'],
      },
      {
        id: 'dashboard',
        title: 'Strengths and blind spots',
        preview: [
          'locate trouble spots in the stack and Animals',
          'compare activation within one stack',
          'turn a reading into a testable prediction',
        ],
        objectives: [
          'Identify the last Function as the least conscious trouble spot and the last Animal as the second',
          'Compare two types with the same stack and different activation',
          'Phrase a reading as a testable expectation about a person, not as fate or diagnosis',
        ],
        cue: 'showTypes with MF Ne/Ti CS/B(P) and FM Ne/Fe PC/S(B) side by side. Ask what each would find hardest before explaining.',
        sources: ['Dashboard Activation'],
      },
    ],
  },
  {
    id: 'typing-self',
    title: 'Typing Yourself',
    summary: 'Looking at your own patterns honestly, with no test required.',
    lessons: [
      {
        id: 'expectations',
        title: 'What to expect',
        preview: [
          'revise your type as you learn',
          'spot how preferences sway self-typing',
          'separate type from self-worth',
        ],
        objectives: [
          'Accept that self-typing is slow and usually goes through several wrong answers',
          'Explain why a type you dislike or doubt is not thereby wrong, and one you love is not thereby right',
          'Separate a type from identity and worth',
        ],
        cue: 'Ask what they hope knowing their type will give them. Let that hope shape the rest of the lesson.',
        sources: ['Introduction'],
      },
      {
        id: 'self-evidence',
        title: 'Evidence about yourself',
        preview: [
          'collect recurring problems and feedback',
          'give repeated actions more weight than answers',
          'check your account against outside views',
        ],
        objectives: [
          'Collect lifelong recurring problems and repeated feedback from other people as primary evidence',
          'Weigh unprompted, repeated behaviour above answers to direct questions',
          'Use outside views, such as recordings and people who know you well, to check your own account',
        ],
        cue: 'Work with their real examples, not a fictional case. Keep a short running note of observations for and against, and ask one question at a time.',
        sources: ['Saviors & Demons', 'Introvert & Extrovert Dominant Types'],
      },
      {
        id: 'self-coins',
        title: 'Working coin by coin',
        preview: [
          'start with the broad needs coins',
          'cross-check related coins',
          'test two possible types',
        ],
        objectives: [
          'Start with the broad needs coins before Letters, Animals and modalities',
          'Cross-check each coin against the others it implies',
          'Keep at least one live alternative and say what would separate the two',
        ],
        cue: 'Pick one coin they are unsure of and compare what each side predicts in a situation they have lived. showTypes can put their two candidate codes side by side.',
        sources: ['Dashboard Activation', 'The 4 Human Needs'],
      },
      {
        id: 'working-type',
        title: 'Holding a working type',
        preview: [
          'state your best guess and doubts',
          'practise the side you neglect',
          'weigh an official typing as one opinion',
        ],
        objectives: [
          'State a current best guess with its open questions',
          'Use it to notice and practise the neglected side, not to excuse the overdone one',
          'Know that no test or paid typing is required, and that an official typing is one informed opinion',
        ],
        cue: 'Help them write their working type in one line with what is settled and what is open. Do not complete missing coins for them.',
        sources: ['Saviors & Demons'],
      },
    ],
  },
  {
    id: 'typing-others',
    title: 'Typing Others',
    summary: 'Observing people fairly, testing guesses and knowing the limits.',
    lessons: [
      {
        id: 'observing',
        title: 'Observe before you label',
        preview: [
          'record actions and words before typing',
          'look for patterns across settings',
          'factor in stress, roles and audience',
        ],
        objectives: [
          'Record what a person does and says before reaching for any term',
          'Prefer repeated patterns across settings to a single anecdote',
          'Account for context, such as stress, role, culture and audience',
        ],
        cue: 'Offer practice with one short fictional case if they want one. Otherwise have them describe someone in observations only, with no type words.',
      },
      {
        id: 'method',
        title: 'A coin-by-coin method',
        preview: [
          'rate your confidence as you narrow the coins',
          'check one coin against another',
          'compare two predictions in one situation',
          'leave uncertain coins open',
        ],
        objectives: [
          'Work from the broadest coins to the finest and note confidence for each',
          'Use cross-checks, where one coin predicts what another should look like',
          'Test two competing explanations by what each predicts in the same situation',
          'Stop at a partial type when the evidence stops',
        ],
        cue: 'practice suits this well when the learner wants it: mixed evidence and a competing explanation. Wrong answers are material to discuss, not a score.',
        sources: ['Dashboard Activation'],
      },
      {
        id: 'triangulation',
        title: 'Triangulation and typing teams',
        preview: [
          'compare independent typings',
          'find coins that need more evidence',
          'combine different kinds of evidence',
        ],
        objectives: [
          'Explain why separate typists who compare afterwards beat one confident typist',
          'Treat disagreement as information about which coin needs more evidence',
          'Combine several kinds of evidence instead of leaning on one',
        ],
        cue: 'Ask how they would settle a disagreement with a friend about someone’s type. showTypes can place both guesses side by side to see which coin differs.',
        sources: ['Introduction', 'The 512 Types'],
      },
      {
        id: 'care',
        title: 'Typing with care',
        preview: [
          'ask permission before typing someone',
          'keep type out of arguments',
          'distinguish directory typings from guesses',
          'look beyond a person’s type',
        ],
        objectives: [
          'Ask before typing people in your life and keep guesses tentative',
          'Avoid using type to dismiss, excuse or win an argument',
          'Distinguish a recorded directory typing from your own guess, and both from fact',
          'Remember that a person is more than their type',
        ],
        cue: 'Discuss a real situation where typing someone could help or harm. searchPeople or showTypes with a public figure can show what a recorded typing looks like.',
      },
    ],
  },
]

const teachingAids: Record<string, string> = {
  objectivity: 'Set self-report beside outside evidence in a table. Show a coin as two poles with ::axis[Oi,Oe], an Observer lead beside a Decider lead with ::diagram[O,D] ::diagram[D,O], and use ::checklist[blank] for trying a choice.',
  needs: 'Give each need its diamond, such as :need[Oi]. Draw opposites with ::axis[Di,De]. Show who leads with what on type diagrams that hold only needs: ::diagram[Oi,De] ::diagram[Oe,Di] for double deciders and ::diagram[Di,Oe] ::diagram[De,Oi] for double observers. Set two reactions to one scene side by side in a table.',
  letters: 'Contrast ::axis[S,N] and ::axis[T,F], join letters into a family with ::combine[N,F,NF], and draw families as type diagrams that hold only letters: ::diagram[N,T] ::diagram[S,F]. Use spectrum for trait positions and analytics for the directory mix.',
  functions: 'Build a function with ::combine[N,Oi,Ni], pair it with ::axis[Ni,Se] and draw the whole stack with ::diagram[Ni,Te]. Set a Standard beside its Jumper with ::diagram[Ni,Te] ::diagram[Ni,Fi]. Use showTypes for complete types.',
  animals: 'Build an Animal with ::combine[Oi,Di,Sleep]. Draw stacks side by side with ::stack[CPSB] ::stack[CSBP], and a stack beside the diagram it comes from with ::diagram[Oi,De,BPCS] ::stack[BPCS]. Lay the four out in a table. Use searchPeople for real examples.',
  energy: 'Use ::spectrum[PBCS] for a place on the scale and ::stack[PBCS] ::stack[SCBP] to compare orders. Show what the last Animal leaves out with ::diagram[Oi,De,BPCS]. Use spectrum for a measured trait and analytics for directory frequencies.',
  modalities: 'Contrast :function[mSe] with :function[fSe], draw how a pair splits with ::axis[mSe,fNi], show modality alone on a diagram with ::diagram[mS,D] ::diagram[fS,D], and on whole types with ::diagram[MF Ti/Ne CP/S(B)] ::diagram[FM Ti/Ne CP/S(B)]. Set the four codes side by side in a table and invite a flip on ::checklist[Ni/Te].',
  social: 'Draw all four with ::pyramid[1,2,3,4], one with ::pyramid[3], or two that share a coin with ::pyramid[1,3]. Lay the two coins out two by two in a table. Use analytics to compare recorded levels and acknowledge missing data.',
  reading: 'Show the whole code with showTypes, then build it up in steps: needs ::diagram[Oi,De], functions ::diagram[Ni,Te], and the order ::diagram[Ni,Te,BPCS] ::stack[Ni,Te,BPCS]. Take the code apart in a table, one part to a row. Let them change one coin in ::checklist[FF Ni/Te BP/C(S)].',
  'typing-self': 'Draw the coin in question with ::axis[Oi,Oe], and what each side would look like as a type with ::diagram[Oi] ::diagram[Oe]. Keep a small table of evidence for and against each. For a tentative choice, seed only known coins as in ::checklist[Oi]. Ask what they observed before adding more.',
  'typing-others': 'Draw the coin in question with ::axis[Oi,Oe], and set two hypotheses side by side with ::diagram[Oi,De] ::diagram[De,Oi]. Put each observation, what it could mean and what would disprove it in a table. Use searchPeople for recorded examples and showTypes to compare complete types.',
}

export function lessonPrompt(id: string, covered: number[], opening = true): string {
  const all = chapters.flatMap((chapter, c) => chapter.lessons.map((lesson) => ({ chapter, c, lesson })))
  const at = all.findIndex((x) => x.lesson.id === id)
  if (at < 0) throw new Error('Unknown lesson: ' + id)
  const { chapter, c, lesson } = all[at]
  const done = new Set(covered)
  const open = lesson.objectives.flatMap((_, i) => (done.has(i) ? [] : [i]))
  const next = all[at + 1]?.lesson.title
  return [
    `You are teaching the lesson “${lesson.title}” from chapter ${c + 1}, “${chapter.title}”, of the Academy’s OPS course. ${chapter.summary}`,
    'Objectives, numbered from zero:',
    ...lesson.objectives.map((o, i) => `${i}. ${o}${done.has(i) ? ' (already taught)' : ''}`),
    open.length
      ? `Teach objective ${open[0]} next unless the learner leads elsewhere. Refer to already taught objectives only briefly.`
      : 'Every objective has been taught. Follow the learner: go deeper, revisit what they choose, or offer optional practice.' +
        (next ? ` When they are ready, mention that the next lesson is “${next}”.` : ' This is the last lesson of the course.'),
    ...(opening ? [
      'Suggested opening move: ' + lesson.cue,
      id === 'claims'
        ? 'Explain Observer and Decider in everyday words, with :need[O] and :need[D] beside them, and set the two reactions to the missed deadlines side by side in a table. After that walkthrough, put ::checklist[blank] alone between blank lines. Then invite them to try Observer on the first row and ask what recurring evidence would change their pick. Ask them to tell you what they picked. Never claim to see edits.'
        : 'Frame one idea with an everyday example and close with one open question.',
      'Keep the opening under 150 words around the pictures and tables. Skip the syllabus.',
    ] : ['Continue from the latest message, even if no objective has been marked yet. Skip the welcome and opening exercise.']),
    'Make this lesson incredibly visual. Put a figure or card near the top of every reply that teaches, and draw each new relationship instead of only describing it. Use several when they show different things. Lay comparisons out in tables, and put symbols in headings, list items, table cells and sentences. Say what to notice in each picture, then invite the learner to press, flip or compare something. ' + teachingAids[chapter.id],
    ...(lesson.sources
      ? ['To check a specific rule, call searchKnowledge with source ebook and a few keywords from: ' + lesson.sources.join('; ') + '. Explain in your own words.']
      : []),
    `How to teach:
- Teach one objective at a time through conversation. Build on what the learner just said and check understanding by asking them to apply the idea, not to recite it.
- Follow tangents and answer them properly. If a tangent teaches another objective, that counts. Offer the way back afterwards without insisting.
- Use real tools when they make the idea clearer: showTypes for codes, Animal orders or recorded people, spectrum for trait positions, analytics and searchPeople for the directory, searchKnowledge for exact rules. Never invent a figure or a person’s type.
- Call practice only when the learner asks for an exercise or accepts your offer. No quiz is required to continue or finish, and a wrong answer is something to explore together.
- Use concrete observations. Never invent percentages or generalize an example to everyone. On follow-ups, let a new picture carry the point and keep the words around it short.
- Be warm, lively and clear. Say “OPS proposes” for model claims and state clearly when something lacks independent evidence. Never type the learner from partial evidence. Offer coins as guesses they can test, and treat disagreement as useful.

Explain the whole target idea with an example. If it spans several turns, briefly bring the parts together once you have explained them. Never mention internal objective indices or progress tracking to the learner.`,
  ].join('\n')
}
