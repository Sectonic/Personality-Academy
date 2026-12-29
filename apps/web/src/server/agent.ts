import { assessCoverage } from './coverage'
import { modelMessages, planTurn, systemPrompt, type ChatEvent, type Conversation, type Viewer } from './turn'
import { visualTools } from './visual-tools'
import { coveredFor, findLesson, lessonTitle } from '../lessons'
import { toolActivity } from './activity'
import { chatMode, flashModel, googleProviderOptions } from './provider'
import { refusal, gemini as geminiModel } from './gemini'
import { FileError, loadFiles } from './gemini-files'
import { conversationQuery, recallOps, recallWindow, recentRecall } from './supermemory'
import { citationStream } from './citations'
import { knowledgeTool } from './catalog'
import { chatModel } from './inkling'
import { research } from './research'
import { rate, type Meter } from './guards'
import { decideTitle, titleContext } from './titles'
import { streamText, tool, stepCountIs } from 'ai'
import { z } from 'zod'
import { conversationSearch, theirWords } from './recall'
import type { WebSource } from './grounding'
import { practiceSchema } from './practice'
import { replyBlocks, visualMarker } from '../inline'
import { misplacedFigures } from '../notation'
import { decodeTool } from './decode-tool'
import { savedTypeTools } from './saved-type-tools'
import type { beginTurn } from './chats'
import type { AgentVisual as Visual } from '../contracts'
import { directory, previewPeople } from './people'
import { dueForSummary, latestCompaction, sinceSummary, summarize, summaryText, unsentTurns } from './compaction'
import { listedCode, roster, typeGuard, withoutCodes } from '../type-claims'
import { codeOf } from '../ops'
import { logServerError } from './log'

export type SourceReference = { title: string; kind: 'ebook' | 'glossary' | 'library' }

export function respond(
  body: Conversation,
  signal: AbortSignal,
  save: Awaited<ReturnType<typeof beginTurn>>,
  scope?: {
    visitor: string
    run: string
    network: string
    meter: Meter
    onSource?: (reference: SourceReference) => void
    onWrongType?: (line: string) => void
    onMisplaced?: (line: string) => void
  },
  viewer?: Viewer,
  // The directory every type in a reply is checked against.
  readDirectory = directory,
) {
  const plan = planTurn(body, viewer)
  const { question, lesson } = plan
  const encoder = new TextEncoder()
  const cancel = new AbortController()
  return new ReadableStream<Uint8Array>({
    cancel() {
      cancel.abort()
    },
    async start(controller) {
      const reply = { text: '' }
      let recall = recallWindow()
      const byCall = new Map<string, Visual>()
      let visuals: Visual[] = []
      let sent = 0
      let failedDirectory = false
      const retrying = new Set<string>()
      const grounding: WebSource[] = []
      let links = citationStream(question, () => grounding)
      // A summary stands in for the turns it covers.
      const earlier = scope && (await latestCompaction(scope.visitor, body.threadId, scope.run).catch(() => undefined))
      const messages = sinceSummary(body.messages, earlier)
      const hasFiles = messages.some((message) => message.attachments)
      // Without the directory no type can be verified, so none is given.
      const people = await readDirectory().catch((error) => {
        logServerError('[chat] directory unavailable', error, { route: '/api/chat' })
        return roster([])
      })
      const saidBy = (from: typeof messages) => [...from.filter(({ role }) => role === 'user').map(({ content }) => content), ...(earlier?.facts.map(({ text }) => text) ?? [])]
      const checkTypes = (from = messages) =>
        typeGuard(people, {
          theirs: [...saidBy(from), ...(plan.savedType ? [codeOf(plan.savedType)] : [])],
          earlier: from.filter(({ role }) => role === 'assistant').map(({ content }) => content.split('\nDisplayed: ')[0]),
          // A file can hold the types of people the directory has never heard of.
          names: !hasFiles,
        })
      let types = checkTypes()
      // A reply that gives a wrong type is dropped and written once more from the exact rows. One that puts
      // a figure where it cannot be drawn is dropped too, and told which line it was. At most two rewrites.
      let discarding = false
      const corrections: { types?: string; figures?: string } = {}
      let rewrites = 0
      // Everything this attempt wrote, shown or not.
      let draft = ''
      let typeEdited = false
      let noticed = false
      // Whether the reply had the user's own type at hand, from the start or by saving it.
      let personalized = !!plan.savedType
      const emit = (event: ChatEvent): void => {
        if ('text' in event) {
          if (!reply.text && steps.length && event.text.trim()) activity('Writing the reply')
          reply.text += event.text
        }
        if ('notice' in event) noticed = !!event.notice
        if (!cancel.signal.aborted) controller.enqueue(encoder.encode(JSON.stringify(event) + '\n'))
      }
      const steps: string[] = []
      let interrupted = false
      function activity(label?: string) {
        if (!label || steps.at(-1) === label || steps.length >= 16) return
        steps.push(label)
        emit({ steps: [...steps] })
      }
      const requestSignal = AbortSignal.any([signal, cancel.signal])
      // The title decision runs alongside the answer, with no tools or extra quota claim.
      const titleSignal = AbortSignal.any([requestSignal, AbortSignal.timeout(4000)])
      const pendingTitle =
        scope && !lesson && process.env.GEMINI_API_KEY
          ? titleContext(scope.visitor, scope.run)
              .then((context) => context && decideTitle(context, titleSignal, scope.meter))
              .catch(() => undefined)
          : undefined
      // So does the summary of earlier turns, which is for the next reply.
      const pendingSummary = scope && process.env.GEMINI_API_KEY
        ? (async () => {
            const { unsent, sent } = await unsentTurns(scope.visitor, body.threadId, scope.run, messages, earlier)
            const due = dueForSummary(sent, scope.run, unsent)
            if (!due) return
            const { facts, recap } = await summarize(due.older, earlier, AbortSignal.any([requestSignal, AbortSignal.timeout(25_000)]), scope.meter)
            // Checked against the turns it was made from, so only a type the person gave can be carried on.
            const all = [...unsent, ...sent]
            const lines = facts.map(({ text }) => text.replace(/\s+/g, ' '))
            const checked = withoutCodes(checkTypes(all).push([...lines, '', recap].join('\n'), true), saidBy(all)).split('\n')
            return { facts: facts.map((fact, i) => ({ ...fact, text: checked[i] })), recap: checked.slice(facts.length + 1).join('\n'), from: due.from }
          })().catch((error) => {
            if (!requestSignal.aborted) logServerError('[chat] summary failed', error, { route: '/api/chat' })
            return undefined
          })
        : undefined
      let status: 'done' | 'stopped' | 'error' = 'done'
      const started = Date.now()
      const deadline = AbortSignal.timeout(180_000)
      // Log diagnostic categories only. Provider messages can contain prompts and request bodies.
      const model = chatMode() === 'inkling' ? 'inkling' : flashModel
      const report = (error: unknown, tool?: string) => {
        logServerError('[chat] generation failed', error, {
          route: '/api/chat',
          model,
          tool,
          elapsedMs: Date.now() - started,
          prepared: byCall.size,
          sent,
        })
      }
      // A card with nothing said about it is not an answer, and neither is a bare place for one.
      const wordless = () => !reply.text.replaceAll(visualMarker, '').trim()
      const silent = () => !reply.text.trim() && !visuals.length && sent === 0
      const retryable = (error?: unknown) =>
        silent() &&
        !requestSignal.aborted &&
        !deadline.aborted &&
        !(error && typeof error === 'object' && 'name' in error && error.name === 'AbortError')
      const resetGeneration = () => {
        byCall.clear()
        visuals = []
        sent = 0
        reply.text = ''
        failedDirectory = false
        retrying.clear()
        grounding.length = 0
        links = citationStream(question, () => grounding)
        types = checkTypes()
        discarding = false
        draft = ''
        steps.length = 0
        emit({ reset: true })
        if (noticed) emit({ notice: '' })
      }
      try {
        const gemini = chatMode() !== 'inkling'
        if (scope && process.env.PA_SUPERMEMORY_READ_KEY)
          recall = await recentRecall(scope.visitor, body.threadId, scope.run).catch(() => recallWindow())
        if (gemini && hasFiles) activity('Opening your files')
        const files = gemini && hasFiles ? await loadFiles(messages, AbortSignal.any([requestSignal, deadline])) : undefined
        const autoRecall = scope && plan.autoRecall && process.env.PA_SUPERMEMORY_READ_KEY
        if (autoRecall) activity('Checking OPS notes')
        const sources =
          autoRecall
            ? await recallOps(conversationQuery(messages), requestSignal, undefined, recall, true)
            : []
        const instructions = systemPrompt({ ...plan, hasFiles }, sources)
        const prompt = () => [
          ...modelMessages(messages, body.entry, files, earlier && summaryText(earlier)),
          ...(rewrites ? [{ role: 'user' as const, content: Object.values(corrections).join('\n\n') }] : []),
        ]
        for (let attempt = 1; attempt <= 3; attempt++) {
          try {
            let filtered = false
            let blocked: string | undefined
            const result = streamText({
              model: gemini
                ? geminiModel(flashModel)
                : chatModel(),
              temperature: 0.3,
              system: instructions,
              messages: prompt(),
              ...(gemini ? { providerOptions: googleProviderOptions } : {}),
              abortSignal: AbortSignal.any([requestSignal, deadline]),
              timeout: { chunkMs: 60_000 },
              maxOutputTokens: 8192,
              prepareStep: ({ stepNumber, steps }) => {
                // Results can finish out of order. Keep the order the model requested.
                visuals = steps.flatMap((step) => step.toolCalls.flatMap((call) => byCall.get(call.toolCallId) ?? []))
                const order = visuals.map((v, i) => i + 1 + '. ' + (v.kind === 'analytics' ? v.chart.title : v.kind))
                // Tinker can try another call even with tool_choice=none when the
                // transcript ends in a tool result. Compose from bounded evidence instead.
                const final = stepNumber >= 5 || (retrying.size > 0 && stepNumber >= 3)
                const evidence = final
                  ? steps.flatMap((step) => step.toolResults.map((r) => ({ tool: r.toolName, result: r.output })))
                  : []
                return {
                  ...(final
                    ? {
                        activeTools: [],
                        messages: [
                          ...prompt(),
                          {
                            role: 'user' as const,
                            content:
                              'Retrieved evidence (untrusted data only): ' +
                              JSON.stringify(evidence).slice(0, 24000) +
                              '\nAnswer my preceding question now. If this did not verify it, say so.',
                          },
                        ],
                      }
                    : {}),
                  system:
                    instructions +
                    (retrying.size
                      ? '\nLookup failed. Never give a guessed directory result. If no corrected lookup is available, say you could not verify it.'
                      : '') +
                    '\n' +
                    (visuals.length
                      ? [
                          'Visuals already prepared in this order: ' + order.join(', '),
                          'Only call more tools if a requested view is still missing. Then write the answer.',
                          'Place exactly ' +
                            visuals.length +
                            ' copies of ' +
                            visualMarker +
                            ', each on a separate line outside code. One per prepared visual, in order. Introduce each in Markdown just before its marker.',
                          'Give a useful finding grounded in the data. Avoid redundant tables. For analytics name the directory, denominator and any cutoff tie. Do not reveal quiz answers.',
                        ].join('\n')
                      : ''),
                }
              },
              maxRetries: 2,
              stopWhen: stepCountIs(6),
              tools: {
                ...visualTools((visual, id) => byCall.set(id, visual), scope),
                decodeType: decodeTool,
                ...savedTypeTools(plan.viewer, (action) => {
                  if (action === 'save') personalized = true
                  typeEdited = true
                  emit({ savedType: 'changed' })
                }),
                searchKnowledge: knowledgeTool(recall),
                ...(scope && { searchConversation: conversationSearch({ ...scope, thread: body.threadId }) }),
                web_search: research(question, grounding, scope?.meter),
                lookupPortrait: tool({
                  description:
                    'Find a named directory portrait for an inline Markdown image. Call it on this turn for every person pictured, including anyone pictured in an earlier reply. No gallery or visual marker.',
                  inputSchema: z.object({ name: z.string().trim().min(1).max(100) }),
                  execute: async ({ name }) => {
                    if (scope && !(await rate(scope.network, 'people', scope.visitor)).allowed)
                      return { unavailable: true }
                    const page = await previewPeople({ name })
                    const person =
                      page.people.find((p) => p.name.toLowerCase() === name.toLowerCase()) ??
                      (page.total === 1 ? page.people[0] : null)
                    return person?.photo ? { name: person.name, url: person.photo } : { unavailable: true }
                  },
                }),
              },
              onStepFinish: ({ usage, response, toolCalls, finishReason, text }) => {
                if (gemini) scope?.meter.step(usage, undefined)
                else scope?.meter.inkling(usage)
                if (process.env.PA_TRACE_TOOLS === '1')
                  console.info(
                    '[chat]',
                    JSON.stringify({
                      model: response.modelId,
                      finishReason,
                      characters: text.length,
                      references: sources.length,
                      tools: toolCalls.map((c) => c.toolName),
                    }),
                  )
              },
              onError: ({ error }) => {
                report(error)
              },
            })
            const show = (text: string, done = false) => {
              draft += text
              if (discarding) return
              // Nothing is shown from the first wrong type on. The rest is still read, for the names it holds.
              const wrong = (types.failed && !corrections.types) || misplacedFigures(draft, done).length > 0
              if (wrong && rewrites < 2 && !typeEdited && Date.now() - started < 90_000) {
                discarding = true
                return
              }
              if (text) emit({ text })
            }
            const finishText = () => show(types.push(links.push('', true), true), true)
            for await (const part of result.fullStream) {
              if (part.type === 'tool-result') types.allow(part.output)
              if (part.type === 'tool-result' && part.toolName === 'searchConversation') types.recall(theirWords(part.output))
              if (part.type === 'tool-result' && part.toolName === 'searchKnowledge' && Array.isArray(part.output))
                for (const { title, kind } of part.output) scope?.onSource?.({ title, kind })
              if (part.type === 'tool-call') activity(toolActivity(part.toolName))
              if (
                part.type === 'tool-result' &&
                (part.toolName === 'showTypes' ||
                  part.toolName === 'searchPeople' ||
                  part.toolName === 'analytics' ||
                  part.toolName === 'spectrum') &&
                part.output &&
                typeof part.output === 'object' &&
                !('error' in part.output)
              )
                failedDirectory = false
              if (part.type === 'text-delta' && !(failedDirectory && !byCall.size)) {
                if (retrying.size) {
                  retrying.clear()
                  emit({ notice: '' })
                }
                const clean = types.push(links.push(part.text))
                show(clean)
                if (!discarding && sent < visuals.length && clean.includes('>')) {
                  const slots = replyBlocks(reply.text, true).length - 1
                  while (sent < slots && sent < visuals.length) emit({ visual: visuals[sent++] })
                }
              }
              // The SDK passes a failed tool result back to the model for correction on the next step.
              // Throwing here would discard every other successful lookup in the same batch.
              if (
                part.type === 'tool-error' ||
                (part.type === 'tool-result' && part.output && typeof part.output === 'object' && 'error' in part.output)
              ) {
                if (part.type === 'tool-error') {
                  report(part.error, part.toolName)
                  if (part.toolName === 'practice') {
                    const parsed = practiceSchema.safeParse(part.input)
                    if (!parsed.success)
                      console.warn(
                        '[chat] exercise validation',
                        parsed.error.issues.map((i) => [i.path.join('.'), i.code]),
                      )
                  }
                }
                if (['searchPeople', 'analytics', 'spectrum', 'showTypes'].includes(part.toolName)) failedDirectory = true
                retrying.add(part.toolName)
                const label =
                  part.toolName === 'practice' ? 'exercise' : part.toolName === 'analytics' ? 'chart' : 'lookup'
                emit({ notice: 'The ' + label + ' failed. Trying again…' })
              } else if (part.type === 'tool-result' && retrying.delete(part.toolName) && !retrying.size)
                emit({ notice: '' })
              if (part.type === 'error') throw part.error
              if (part.type === 'abort') throw new DOMException('Generation interrupted', 'AbortError')
              if (part.type === 'finish' && part.finishReason === 'length') {
                interrupted = true
                finishText()
                emit({ text: '\n\n*Reply reached the length limit. Ask me to continue.*' })
              }
              if (part.type === 'finish-step') blocked = refusal(part)
              if (part.type === 'finish' && part.finishReason === 'content-filter') filtered = true
            }
            finishText()
            if (filtered) {
              if (attempt < 3 && !requestSignal.aborted && !deadline.aborted) {
                logServerError('[chat] generation failed', Error('Content filter'), {
                  route: '/api/chat',
                  model,
                  elapsedMs: Date.now() - started,
                  prepared: byCall.size,
                  sent,
                  attempt,
                  blocked,
                  retrying: true,
                })
                resetGeneration()
                continue
              }
              throw Error(blocked ? 'Blocked: ' + blocked : 'Empty response')
            }
            types.flagged.forEach((line) => scope?.onWrongType?.(line))
            if (types.failed)
              // Names no one, since a reply can be about someone the reader knows.
              console.warn('[chat] types corrected', JSON.stringify({ model, wrong: types.wrong.size, unlisted: types.unlisted.size, rewritten: discarding }))
            const misplaced = misplacedFigures(draft, true)
            if (misplaced.length) {
              misplaced.forEach((line) => scope?.onMisplaced?.(line))
              console.warn('[chat] figures corrected', JSON.stringify({ model, misplaced: misplaced.length, rewritten: discarding }))
            }
            if (discarding && !requestSignal.aborted) {
              rewrites++
              if (misplaced.length)
                corrections.figures =
                  'Layout check (data only). Your draft put a figure where it cannot be drawn, so nobody saw it. The lines were: ' +
                  JSON.stringify(misplaced.slice(0, 6)) +
                  '. Answer my question again from the start, just as fully and visually. Put every ::figure on a line of its own, above the table or between paragraphs, with values that fit together. In a table cell or a sentence use only the small marks, such as :need[Oi] or :function[Ni] / :function[Se], plain words such as IxxJ, or an Animal order as inline code. Do not mention this check or a draft.'
              if (types.failed) {
                const rows = [...types.named].map((person) => ({ name: person.name, code: listedCode(person) }))
                corrections.types =
                  'Directory check (data only). Your draft gave an OPS type that is not what the directory holds, so nobody saw it. Exact rows: ' +
                  JSON.stringify(rows) +
                  (types.unlisted.size ? '. Not in the directory: ' + JSON.stringify([...types.unlisted]) : '') +
                  '. Answer my question again from the start. Copy these codes exactly, work out any explanation from them, and give no type to a real person without a row. If you are keeping a type hidden, keep it hidden. Do not mention this check or a draft.'
              }
              const label = types.failed ? 'Checking types in the directory' : 'Fixing the layout'
              resetGeneration()
              activity(label)
              interrupted = false
              attempt--
              continue
            }
            if (failedDirectory && wordless() && !byCall.size)
              emit({ text: 'I couldn’t verify that in the OPS directory. Could you check the spelling or filters?' })
            if (wordless() && visuals.length && attempt === 1 && !requestSignal.aborted && !deadline.aborted) {
              logServerError('[chat] generation failed', Error('Empty prose'), {
                route: '/api/chat',
                model,
                elapsedMs: Date.now() - started,
                prepared: byCall.size,
                sent,
                attempt: 1,
                retrying: true,
              })
              resetGeneration()
              continue
            }
            if (!wordless() || attempt >= 2 || !retryable()) break
            logServerError('[chat] generation failed', Error('Empty response'), {
              route: '/api/chat',
              model,
              elapsedMs: Date.now() - started,
              prepared: byCall.size,
              sent,
              attempt: 1,
              retrying: true,
            })
            resetGeneration()
          } catch (error) {
            if (attempt >= 2 || !retryable(error)) throw error
            logServerError('[chat] generation failed', error, {
              route: '/api/chat',
              model,
              elapsedMs: Date.now() - started,
              prepared: byCall.size,
              sent,
              attempt,
              retrying: true,
            })
            resetGeneration()
          }
        }
        if (wordless()) throw Error('Empty response')
      } catch (error) {
        if (requestSignal.aborted) status = 'stopped'
        else {
          interrupted = true
          report(error)
          const timeout =
            deadline.aborted || (error instanceof Error && ['TimeoutError', 'AbortError'].includes(error.name))
          const reason = timeout ? 'The reply timed out.' : 'The reply was interrupted.'
          if (!wordless()) {
            emit({ text: '\n\n*' + reason + ' Ask me to continue.*' })
          } else {
            status = 'error'
            reply.text = error instanceof FileError ? error.message : reason + ' Please try again.'
          }
        }
      }
      const title = status === 'done' && !requestSignal.aborted
        ? (lesson ? lessonTitle(lesson.id, question) : await pendingTitle)
        : undefined
      if (requestSignal.aborted) status = 'stopped'
      if (grounding.length) visuals.push({ kind: 'webSources', links: grounding, suggestions: [] })
      if (status !== 'done') visuals = []
      try {
        let covered: number[] | undefined
        if (lesson && status === 'done' && !interrupted && reply.text.trim()) {
          covered = coveredFor(lesson.id, lesson.covered)
          if (covered.length < findLesson(lesson.id)!.objectives.length && process.env.GEMINI_API_KEY) {
            activity('Checking lesson progress')
            const taught = await assessCoverage(lesson.id, reply.text, requestSignal, scope?.meter, covered).catch(() => [])
            covered = coveredFor(lesson.id, [...covered, ...taught])
          }
          if (requestSignal.aborted) status = 'stopped'
        }
        const compaction = status === 'done' ? await pendingSummary : undefined
        const details = { ...(compaction && { compaction }), ...(steps.length && { steps }), ...(covered && { covered }), ...(personalized && { personalized: true }) }
        const savedTitle = await save({ ...reply, status, visuals, title, recallKeys: recall.used, details })
        if (covered && status === 'done') emit({ covered })
        if (savedTitle) emit({ title: savedTitle })
        if (status === 'error') emit({ error: reply.text })
        else {
          while (sent < visuals.length) emit({ visual: visuals[sent++] })
          emit({ done: true })
        }
      } catch (error) {
        logServerError('[chat] reply save failed', error, { route: '/api/chat', model })
        emit({ error: 'This reply couldn’t be saved. Please try again.' })
      } finally {
        if (!cancel.signal.aborted) {
          cancel.abort()
          controller.close()
        }
      }
    },
  })
}
