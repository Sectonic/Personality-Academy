import { expect, test } from 'bun:test'
import { allTypes } from './codec'
import { codeOf } from './ops'
import { axes, requestedRows, traitRow } from './traits'
import { resolveSubject, restoreSpectrum, spectrumGroup } from './server/spectra'
import { exerciseFrom, practiceSchema, wantsPractice } from './server/practice'
import { history } from './transport'

test('every full type has one exact position on each Academy trait axis', () => {
  const groups = [...allTypes().values()].map((t) => ({ label: codeOf(t), matches: [t] }))
  for (const axis of axes) {
    const { points } = traitRow(axis, groups)
    expect(points.length).toBe(512)
    expect(points.every((p) => p.low === p.high && p.low >= 0 && p.high <= 100)).toBe(true)
    expect(Math.min(...points.map((p) => p.low))).toBe(0)
    expect(Math.max(...points.map((p) => p.high))).toBe(100)
  }
})

test('a partial subject spans all legal completions, including PBCS above BPCS', async () => {
  const groups = await Promise.all(['PB/C(S)', 'BPCS', 'Ni/Te', 'Play', 'MF Ti/Ne CP/S(B) #3', 'FF'].map(spectrumGroup))
  expect(groups.map((g) => g?.matches.length)).toEqual([32, 32, 16, 128, 1, 128])
  const row = traitRow(
    'energy',
    groups.filter((g) => g !== null),
  )
  expect(row.points[0].low).toBeGreaterThan(row.points[1].high)
  expect(row.points[0].low).toBeLessThan(row.points[0].high)
  expect(row.points[4].low).toBe(row.points[4].high)
  expect(await spectrumGroup('Ni/Si')).toBeNull()
  expect(await resolveSubject('CP/B(S)')).toEqual({ kind: 'animals', order: 'CPBS' })
  expect((await resolveSubject('MF Ti/Ne CP/S(B) #3'))?.kind).toBe('type')
  const thread = history({
    id: crypto.randomUUID(),
    title: 'test',
    busy: false,
    pinned: false,
    messages: [
      { id: '1', seq: 1, role: 'user', text: 'Rank these', queued: false },
      { id: '2', seq: 2, role: 'bot', text: 'Here', status: 'done', visual: { kind: 'spectra', rows: [row] } },
      { id: '3', seq: 3, role: 'user', text: 'Same groups on Gathering', queued: false },
    ],
  })
  expect(thread.messages[1].content).toContain('PB/C(S)')
})

test('direct practice requests open a lesson, while typing yourself stays conversational', () => {
  for (const request of [
    'teach me to type someone',
    'Show me how to type a friend',
    'quiz me on Animals',
    'Walk me through typing someone.',
  ])
    expect(wantsPractice(request)).toBe(true)
  for (const request of [
    'Help me figure out my type',
    'what is a type?',
    'No quiz please',
    'Do not quiz me',
    'Show me type MF Ti/Ne CP/S(B)',
    'Show me type diagrams',
  ])
    expect(wantsPractice(request)).toBe(false)
  const step = { observation: 'A', prompted: false, question: 'Which?', options: ['X', 'Y'], answer: 'X', why: 'Because' }
  const read = 'Insufficient evidence'
  expect(exerciseFrom({ steps: [step, { ...step, observation: 'B' }], read })?.steps.map((s) => s.clue)).toEqual([0, 1])
  const exercise = exerciseFrom({ steps: [step, step], read })!
  expect(exercise.steps[0].options.indexOf('X')).not.toBe(exercise.steps[1].options.indexOf('X'))
  expect(exerciseFrom({ steps: [{ ...step, answer: 'Z' }], read })).toBeNull()
  expect(exerciseFrom({ steps: [{ ...step, options: ['X', 'X'] }], read })).toBeNull()
})

test('a longer second-step option keeps its complete answer and does not reject the quiz', () => {
  const option = 'She looks for examples on her own before explaining them to the group, even when no one asks her to prepare.'
  const step = { observation: 'An interview', question: 'Which clue?', options: ['First', 'Second'], answer: 'First', why: 'Repeated evidence' }
  const input = (answer: string) => ({ steps: [step, { ...step, options: [answer, 'Other'], answer }], read: 'Compare both answers.' })
  expect(option.length).toBeGreaterThan(90)
  const quiz = exerciseFrom(practiceSchema.parse(input(option)))
  expect(quiz?.steps[1].answer).toBe(option)
  expect(quiz?.steps[1].options).toContain(option)
  expect(practiceSchema.safeParse(input('a'.repeat(240))).success).toBe(true)
  expect(practiceSchema.safeParse(input('a'.repeat(241))).success).toBe(false)
})

test('a single type tool handles one or many subjects, without assuming a pair', async () => {
  const { visualTools } = await import('./server/visual-tools')
  const shown: import('./contracts').AgentVisual[] = []
  const tools = visualTools((visual) => shown.push(visual))
  expect(Object.keys(tools).sort()).toEqual(['analytics', 'practice', 'searchPeople', 'showTypes', 'spectrum'])
  const options = { toolCallId: 'test', messages: [], context: {} }
  await tools.showTypes.execute!({ subjects: ['CPBS'] }, options)
  await tools.showTypes.execute!({ subjects: ['CPBS', 'MF Ti/Ne CP/S(B) #3', 'SCBP', 'BPCS', 'PBCS', 'SBPC'] }, options)
  expect(shown.map((v) => v.kind === 'types' && v.subjects.map((s) => s.kind))).toEqual([
    ['animals'],
    ['animals', 'type', 'animals', 'animals', 'animals', 'animals'],
  ])
  await tools.showTypes.execute!({ subjects: ['CPBS', 'CP/B(S)'] }, options)
  expect(shown).toHaveLength(2)
})

test('spectra can show overlaps and preserve subject order across traits', async () => {
  const { visualTools } = await import('./server/visual-tools')
  const shown: import('./contracts').AgentVisual[] = []
  const tools = visualTools((visual) => shown.push(visual))
  await tools.spectrum.execute!(
    { axes: ['gathering', 'energy', 'gathering'], subjects: ['Ni/Te', 'PBCS', 'Play', 'MF Ti/Ne CP/S(B)'] },
    { toolCallId: 'spectra', messages: [], context: {} },
  )
  const first = shown[0]
  if (first.kind !== 'spectra') throw Error('Expected a spectrum')
  expect(first.rows.map((r) => r.right)).toEqual(['Gather', 'Extroversion'])
  for (const row of first.rows) {
    expect(row.points.map((p) => p.label)).toEqual(['Ni/Te', 'PB/C(S)', 'Play first', 'MF Ti/Ne CP/S(B)'])
    expect(row.points[1].low).toBeGreaterThanOrEqual(row.points[2].low)
    expect(row.points[1].high).toBeLessThanOrEqual(row.points[2].high)
  }
})

test('a conceptual check needs no behavior label, and its choices survive a round trip', async () => {
  const { visualTools } = await import('./server/visual-tools')
  const shown: import('./contracts').AgentVisual[] = []
  const tools = visualTools((visual) => shown.push(visual))
  await tools.practice.execute!(
    {
      steps: [
        {
          observation: 'The two functions are Oi and De.',
          question: 'Which Animal joins them?',
          options: ['Consume', 'Blast', 'Sleep', 'Play'],
          answer: 'Blast',
          why: 'Blast organizes information for others.',
        },
      ],
      read: 'The observer and decider together identify the Animal.',
    },
    { toolCallId: 'question', messages: [], context: {} },
  )
  const saved = JSON.parse(JSON.stringify(shown[0]))
  expect(saved.kind).toBe('practice')
  expect(saved.exercise.clues[0].prompted).toBeUndefined()
  expect(saved.exercise.steps[0].options).toContain(saved.exercise.steps[0].answer)
})

test('PA-old ranks, endpoints and gaps in incomplete Animal orders', async () => {
  const inputs = ['FF Ni/Te BP/C(S)', 'Ni/Te', 'Ni/Te BP', 'MF CP']
  const groups = (await Promise.all(inputs.map(spectrumGroup))).filter((g) => g !== null)
  expect(groups.map((g) => g.matches.length)).toEqual([1, 16, 8, 16])
  const { points } = traitRow('energy', groups)
  expect(points[0].rightPole).toEqual({ best: 61, worst: 61, total: 512, low: 88.1, high: 88.1, bins: [14] })
  expect(points[0].leftPole?.best).toBe(452)
  expect(points[1].rightPole?.bins).toEqual([3, 8, 10, 14])
  expect(points[2].rightPole?.bins).toEqual([10, 14])
  expect(await spectrumGroup('Ni/Te CS')).toBeNull()
})

test('all ten histograms use the same directory and every exact rank lands in one visible bin', async () => {
  const { traitCounts, traitHeights } = await import('./trait-heights')
  const groups = [...allTypes().values()].map((t) => ({ label: codeOf(t), matches: [t] }))
  const totals = new Set<number>()
  const peak = Math.max(...Object.values(traitCounts).flat())
  for (const axis of axes) {
    const row = traitRow(axis, groups)
    for (const name of [row.left, row.right]) {
      expect(traitCounts[name]).toHaveLength(16)
      expect(traitHeights[name]).toEqual(traitCounts[name].map((n) => n / peak))
      totals.add(traitCounts[name].reduce((a, b) => a + b, 0))
    }
    for (const key of ['leftPole', 'rightPole'] as const) {
      const poles = row.points.map((p) => p[key]!)
      expect(poles.every((p) => p.bins.length === 1 && p.bins[0] >= 0 && p.bins[0] < 16)).toBe(true)
      expect(poles.find((p) => p.best === 1)?.bins).toEqual([15])
      expect(poles.find((p) => p.worst === p.total)?.bins).toEqual([0])
    }
  }
  expect(totals.size).toBe(1)
})

test('historic chats recover the original ranks and separated bands without a new search', () => {
  const row = restoreSpectrum({ left: 'Introversion', right: 'Extroversion', points: [
    { label: 'Archived person', low: 88.3, high: 88.3 },
    { label: 'NiTe', low: 19.4, high: 93 },
    { label: 'Play first', low: 40, high: 100 },
  ] })
  expect(row.points[0].rightPole?.best).toBe(61)
  expect(row.points[1].rightPole?.bins).toEqual([3, 8, 10, 14])
  expect(row.points[2].rightPole?.bins).toHaveLength(4)
  expect(restoreSpectrum(row)).toBe(row)
})

test('explicit trait requests open on the requested side and share the opposite pole', async () => {
  const group = await spectrumGroup('FF Ni/Te BP/C(S)')
  if (!group) throw Error('Missing type')
  const rows = requestedRows(['introversion', 'energy', 'feeling', 'organize', 'sensory', 'feminine'], [group])
  expect(rows.map((r) => r.right)).toEqual(['Introversion', 'Feeling', 'Organize', 'Sensory', 'Feminine'])
  expect(rows[0].points[0].rightPole?.best).toBe(452)
  expect(rows[0].points[0].leftPole?.best).toBe(61)
})

test('analytics accepts directory filters and rejects invented counts and unsupported queries', async () => {
  const { analyticsInput } = await import('./server/analytics')
  expect(analyticsInput.safeParse({ dimension: 'stack', top: 3, cohorts: [{ family: 'NF' }] }).success).toBe(true)
  for (const input of [{ counts: [42] }, { top: 13 }, { dimension: 'fake' }, { cohorts: [{ name: 'X' }] }]) {
    expect(analyticsInput.safeParse({ dimension: 'family', ...input }).success).toBe(false)
  }
})

test('visual context goes with the next question without becoming example assistant prose', async () => {
  const { modelMessages } = await import('./server/turn')
  const messages = modelMessages([
    { role: 'assistant', content: 'The top three stacks.\nDisplayed: ["CP/B(S)"]' },
    { role: 'user', content: 'Who has the first?' },
  ])
  expect(messages[0].content).toBe('The top three stacks.')
  expect(messages[1].content).toContain('CP/B(S)')
  expect(messages[1].content).toEndWith('Who has the first?')
})

test('the agent sees the legal Animal orders for an incomplete spectrum subject', async () => {
  const { visualTools } = await import('./server/visual-tools')
  const tool = visualTools(() => {}).spectrum
  const result = await tool.execute!({ axes: ['gathering'], subjects: ['Ni/Te'] },
    { toolCallId: 'partial', messages: [], context: {} })
  expect(result).toMatchObject({ partialTypes: [{ label: 'Ni/Te', count: 16,
    orders: ['BP/C(S)', 'BP/S(C)', 'BS/C(P)', 'BS/P(C)'] }] })
})
