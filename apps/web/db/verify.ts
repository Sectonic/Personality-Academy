import './require-local'
import { recentRecall } from '../src/server/supermemory'
import { titleContext, acceptedTitle } from '../src/server/titles'
import { manageShares, snapshot } from '../src/server/sharing'
import { recall, recallInput } from '../src/server/recall'
import { unsentTurns } from '../src/server/compaction'
import { history as pageHistory } from '../src/transport'
import { editSavedType, readSavedType, savedTypeEdit, typeForChat } from '../src/server/saved-type'
import { fullCode } from '../src/ops'
// Integration checks on the configured database. Only a random test visitor is changed.
import { strict as assert } from 'node:assert'
import { randomUUID } from 'node:crypto'
import { directoryTraitCounts } from './trait-counts'
import { traitCounts } from '../src/trait-heights'
import type { AgentVisual } from '../src/contracts'
import { visualTools } from '../src/server/visual-tools'
import { analyze, directoryOverview } from '../src/server/analytics'
import { db } from '../src/server/db'
import { beginTurn, chats, editThread, readRun, turns } from '../src/server/chats'
import { limit } from '../src/limits'
import { fileUrl } from '../src/attachments'
import { approveUpload, ownsFiles, sharesFile } from '../src/server/files'
import { networkPool, takeUpload, usage } from '../src/server/quota'
import { settle } from '../src/server/guards'
import { axes, traitRow } from '../src/traits'
import { resolveSubject, spectrumGroup } from '../src/server/spectra'
import { usesSocial } from '../src/people-filter'
import { previewPeople, search } from '../src/server/people'

const id = randomUUID()
const network = randomUUID()
const secondId = randomUUID()
const freshId = randomUUID()
const sql = db()
try {
  const now = new Date('2026-12-19T23:59:59.000Z')
  const claims = await Promise.all(Array.from({ length: limit + 15 }, () => usage(id, network, true, now)))
  assert.equal(claims.filter((c) => c.allowed).length, limit)
  assert.equal((await usage(id, network, false, now)).usage.used, limit)
  const others = await Promise.all(Array.from({ length: limit * 2 }, (_, i) => usage(i % 2 ? secondId : freshId, network, true, now)))
  assert.equal(others.filter((result) => result.allowed).length, networkPool(network, limit).max - limit)
  const newCookie = await usage(randomUUID(), network, true, now)
  assert.equal(newCookie.allowed, false)
  assert.equal(newCookie.usage.networkBlocked, true)
  assert.equal(newCookie.usage.used, 0)
  assert.equal((await usage(id, network, true, new Date(+now + 1000))).usage.used, 1)
  const inProgress = randomUUID(), run = randomUUID()
  const complete = await beginTurn(id, inProgress, 'A long request', run)
  assert.equal((await readRun(id, run))?.message.status, 'thinking')
  assert.equal(await readRun(secondId, run), null)
  await editThread(secondId, { action: 'stop', id: inProgress, run })
  assert.equal((await readRun(id, run))?.message.status, 'thinking')
  await editThread(id, { action: 'stop', id: inProgress, run })
  await complete({ text: 'Stale result', status: 'done' })
  assert.equal((await readRun(id, run))?.message.status, 'stopped')
  assert.equal((await readRun(id, run))?.message.text, '')
  await editThread(id, { action: 'remove', id: inProgress })
  // A summary is made from saved turns, so none is lost when the page no longer has it.
  const longChat = randomUUID(), runs = Array.from({ length: 30 }, () => randomUUID())
  await sql.begin(async (tx) => {
    await tx`insert into chat_thread (visitor,id,title) values (${id},${longChat},'Long')`
    // The first turn is from before runs were kept, and the fourth was stopped.
    // Their ids run from -1015 to -986, which sort differently as text, and no real turn has one below zero.
    for (const [i, each] of runs.entries())
      await tx`insert into chat_turn (id,visitor,thread,question,answer,run_id,status) overriding system value
        values (${i - 1015},${id},${longChat},${'Q' + i},${'A' + i},${i ? each : null},${i === 3 ? 'stopped' : 'done'})`
  })
  const loaded = pageHistory({ id: longChat, title: '', pinned: false, busy: false, ...(await turns(id, longChat)) }).messages
  const asking = [...loaded, { role: 'user' as const, content: 'Now' }]
  const asked = (messages: typeof loaded) => messages.filter((message) => message.role === 'user').map((message) => message.content)
  const reopened = await unsentTurns(id, longChat, randomUUID(), asking)
  assert.deepEqual(asked(reopened.unsent), ['Q0', 'Q1', 'Q2', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9'])
  assert.deepEqual(asked(reopened.sent), [...Array.from({ length: 20 }, (_, i) => 'Q' + (i + 10)), 'Now'])
  assert.equal((await unsentTurns(secondId, longChat, randomUUID(), asking)).unsent.length, 0)
  // After a summary that ends at the eighth turn, only the two between it and the page are missing.
  assert.deepEqual(asked((await unsentTurns(id, longChat, randomUUID(), asking, { facts: [], recap: 'Earlier', from: runs[8] })).unsent), ['Q8', 'Q9'])
  assert.equal((await unsentTurns(id, longChat, randomUUID(), asking, { facts: [], recap: 'Earlier', from: runs[12] })).unsent.length, 0)
  await editThread(id, { action: 'remove', id: longChat })
  // A turn knows when it was asked, what it cost, and where its files are. Never the files.
  const spendRun = randomUUID(), withFiles = randomUUID()
  assert.ok((await usage(id, network, true, new Date(+now + 2000), spendRun)).allowed)
  const { path } = approveUpload(id, { name: 'notes.md', mediaType: 'text/markdown', size: 12 })
  const file = { name: 'notes.md', mediaType: 'text/markdown' as const, size: 12, path }
  const finishFiles = await beginTurn(id, withFiles, 'Read this', spendRun, undefined, [{ ...file, preview: 'blob:only-this-page' }])
  await finishFiles({ text: 'Done', status: 'done', details: { steps: ['Writing the reply'] } })
  await settle(spendRun, 4321)
  const [joined] = await sql`select s.micro_usd::int as cost, m.created_at > now() - interval '1 minute' as fresh, m.details from chat_turn m
    join ai_spend s on s.run=m.run_id where m.visitor=${id}`
  assert.deepEqual(joined, { cost: 4321, fresh: true, details: { attachments: [file], steps: ['Writing the reply'] } })
  const [question, reply] = (await turns(id, withFiles)).messages
  assert.deepEqual(question.role === 'user' && question.attachments, [file])
  assert.ok(!('attachments' in reply))
  // A file belongs to whoever uploaded it, and to whoever holds the chat after it moves to an account.
  const stray = approveUpload(id, { name: 'a.txt', mediaType: 'text/plain', size: 1 }).path
  assert.ok(await ownsFiles(id, [path, stray]))
  assert.ok(!(await ownsFiles(secondId, [path])))
  const heir = randomUUID()
  await (await beginTurn(heir, withFiles, 'Moved here', undefined, undefined, [file]))({ text: 'Done', status: 'done' })
  assert.ok(await ownsFiles(heir, [path, path]))
  assert.ok(!(await ownsFiles(heir, [path, stray])))
  // A shared copy opens the files in it, through its own link only.
  const copy = await manageShares(heir, { threadId: withFiles, action: 'create' })
  assert.ok(copy.files)
  assert.equal((await manageShares(heir, { threadId: withFiles, action: 'create' })).links.length, 1)
  const copyLink = copy.links[0].id
  assert.ok(await sharesFile(copyLink, path))
  assert.ok(!(await sharesFile(copyLink, stray)) && !(await sharesFile(randomUUID(), path)))
  const [sharedQuestion] = (await snapshot(copyLink))!.messages
  assert.deepEqual(sharedQuestion.role === 'user' && sharedQuestion.attachments, [{ ...file, preview: fileUrl(path, copyLink) }])
  await editThread(heir, { action: 'remove', id: withFiles })
  assert.ok(!(await sharesFile(copyLink, path)) && !(await ownsFiles(heir, [path])))
  // One address can fill about a gigabyte a day.
  const uploader = 'verify-' + randomUUID()
  for (let i = 0; i < 40; i++) assert.ok(await takeUpload(uploader, 25_000_000, now))
  assert.ok(!(await takeUpload(uploader, 1, now)))
  assert.ok(await takeUpload(uploader, 1, new Date(+now + 86_400_000)))
  await sql`delete from network_usage where fingerprint=${'upload:' + uploader}`
  // One run is one charge. Sending it again takes nothing.
  await assert.rejects(usage(id, network, true, new Date(+now + 3000), spendRun))
  await sql`delete from ai_spend where run=${spendRun}`
  await editThread(id, { action: 'remove', id: withFiles })
  const thread = randomUUID()
  const finish = await beginTurn(id, thread, 'Teach me')
  assert.equal((await turns(id, thread)).messages[1].role, 'bot')
  await editThread(id, { action: 'rename', id: thread, title: 'My lesson' })
  await editThread(id, { action: 'pin', id: thread, pinned: true })
  const markdown = '**Try this**\n\n<!--visual-->\n\n- Check the evidence.'
  await finish({ text: markdown, title: 'Auto title', visual: { kind: 'case' }, status: 'done' })
  const next = await beginTurn(id, thread, 'Follow-up')
  const combined = 'First\n<!--visual-->\nThen\n<!--visual-->\nEnd'
  const visuals = [{ kind: 'case' as const }, { kind: 'people' as const }]
  await next({ text: combined, visuals, status: 'done' })
  await beginTurn(id, randomUUID(), 'Another thread')
  const saved = await chats(id, undefined, thread)
  assert.equal(saved.threads.length, 2)
  assert.equal(saved.threads[0].title, 'My lesson')
  assert.equal(saved.threads[0].pinned, true)
  assert.equal(saved.selected!.messages.length, 4)
  const multi = saved.selected!.messages[3]
  assert.ok(multi.role === 'bot')
  assert.deepEqual(multi.visuals, visuals)
  assert.equal(multi.text, combined)
  assert.deepEqual(saved.selected!.messages[1], { ...saved.selected!.messages[1], visual: { kind: 'case' }, text: markdown, status: 'done' })
  assert.deepEqual((await chats(secondId)).threads, [])
  await editThread(secondId, { action: 'remove', id: thread })
  assert.equal((await chats(id)).threads.length, 2)
  await editThread(id, { action: 'remove', id: thread })
  assert.equal((await chats(id)).threads.length, 1)
  const long = randomUUID()
  for (let n = 1; n <= 47; n++) {
    const finish = await beginTurn(id, long, 'Q' + n)
    await finish({ text: 'A' + n, status: 'done', recallKeys: ['note-' + n] })
  }
  for (let n = 0; n < 53; n++) await beginTurn(id, randomUUID(), 'Recent ' + n)
  const recent = await chats(id)
  assert.equal(recent.threads.length, 25)
  assert.ok(recent.next && recent.threads.every((t) => !('messages' in t)))
  assert.equal(recent.threads[0].title, 'Recent 52')
  const restored = await chats(id, undefined, long)
  assert.ok(restored.threads.some((t) => t.id === long))
  assert.equal(restored.selected?.messages.length, 40)
  assert.equal(restored.selected?.messages.at(-1)?.text, 'A47')
  const earlier = await turns(id, long, restored.selected!.before)
  const earliest = await turns(id, long, earlier.before)
  assert.equal(earliest.before, undefined)
  assert.deepEqual([...earliest.messages, ...earlier.messages, ...restored.selected!.messages].map((m) => m.text),
    Array.from({ length: 47 }, (_, i) => ['Q' + (i+1), 'A' + (i+1)]).flat())
  assert.equal((await turns(secondId, long)).messages.length, 0)
  assert.equal((await chats(secondId, undefined, long)).selected, undefined)
  const secondPage = await chats(id, recent.next)
  const lastPage = await chats(id, secondPage.next)
  assert.equal(lastPage.next, undefined)
  assert.equal(new Set([...recent.threads, ...secondPage.threads, ...lastPage.threads].map((t) => t.id)).size, 55)
  await beginTurn(id, long, 'Back to the top')
  assert.equal((await chats(id)).threads[0].id, long)
  const scope = { visitor: id, thread: long, run: randomUUID() }
  const finishRecall = await beginTurn(id, long, 'Current only', scope.run)
  await beginTurn(id, long, 'Later only')
  const history = await recentRecall(id, long, scope.run)
  assert.equal(history.accept('note-41', 'recent'), false)
  assert.equal(history.accept('note-40', 'expired'), true)
  assert.equal((await recentRecall(secondId, long, scope.run)).accept('note-47', 'other visitor'), true)
  assert.equal((await recentRecall(id, thread, scope.run)).accept('note-47', 'other thread'), true)
  const firstPage = await recall(scope, { query: 'q1', order: 'oldest', role: 'user' })
  assert.equal(firstPage.matches.length, 5)
  assert.equal(firstPage.nextOffset, 5)
  assert.equal(firstPage.matches[0].excerpt, 'Q1')
  assert.equal((await recall(scope, { order: 'oldest', offset: 5 })).matches[0].excerpt, 'A3')
  assert.deepEqual((await recall(scope, { query: 'A47', role: 'assistant' })).matches, [{ role: 'assistant', excerpt: 'A47' }])
  for (const query of ['Current only', 'Later only', '%']) assert.deepEqual((await recall(scope, { query })).matches, [])
  assert.deepEqual((await recall(scope, { role: 'assistant', query: 'Q3' })).matches, [])
  assert.deepEqual((await recall({ ...scope, visitor: secondId }, {})).matches, [])
  assert.deepEqual((await recall({ ...scope, thread }, {})).matches, [])
  assert.equal(recallInput.safeParse({ thread: long }).success, false)
  await finishRecall({ text: 'Done', status: 'done' })
  const [counts] =
    await sql`select count(*)::int as n,count(distinct archive_id)::int as ids, count(image)::int as photos from person where listed`
  assert.equal(counts.n, counts.ids)
  assert.equal(counts.photos, counts.n)
  assert.ok(counts.n >= 1268)
  assert.deepEqual(await directoryTraitCounts(), traitCounts, 'Refresh directory histograms with bun db/trait-counts.ts')
  for (const bins of Object.values(traitCounts)) assert.equal(bins.reduce((a, b) => a + b, 0), counts.n)
  async function chart(input: Parameters<typeof analyze>[0]) {
    const result = await analyze(input)
    if ('error' in result) throw Error(result.error)
    return result
  }
  const nf = (await previewPeople({ family: 'NF' })).total
  const sf = (await previewPeople({ family: 'SF' })).total
  const consume = (await previewPeople({ animals: 'C' })).total
  const overlap = (await previewPeople({ family: 'NF', animals: 'C' })).total
  const families = await chart({ dimension: 'family', categories: ['NF', 'SF'] })
  assert.equal(families.series[0].total, counts.n)
  assert.deepEqual(families.series[0].counts, [nf, sf])
  const leads = await chart({ dimension: 'firstAnimal', cohorts: [{ family: 'NF' }, { family: 'SF' }] })
  assert.deepEqual(leads.series.map((s) => s.total), [nf, sf])
  assert.equal(leads.series[0].counts[leads.labels.indexOf('Consume')], overlap)
  const union = await chart({ dimension: 'match', anyOf: [{ family: 'NF' }, { animals: 'C' }] })
  assert.deepEqual(union.series[0].counts, [nf + consume - overlap, counts.n - nf - consume + overlap])
  const overview = await directoryOverview()
  assert.deepEqual(overview.map(c => c.graph), ['donut', 'columns', 'bars'])
  for (const c of overview) {
    assert.equal(c.series[0].total, families.series[0].total)
    if (c.dimension !== 'type') assert.equal(c.series[0].counts.reduce((a, b) => a + b), c.series[0].total)
  }
  const topFive = await chart({ dimension: 'type', top: 5 })
  assert.deepEqual(overview[2].labels.slice(0, 5), topFive.labels)
  assert.ok(overview[2].series[0].counts.slice(5).every(n => n === topFive.series[0].counts[4]))
  const stacks = await chart({ dimension: 'stack', top: 3 })
  assert.equal(stacks.labels.length, 3)
  for (const [i, label] of stacks.labels.entries()) {
    const { total } = await previewPeople({ animals: label.replace(/[^CPBS]/g, '') })
    assert.equal(stacks.series[0].counts[i], total)
    if (i) assert.ok(stacks.series[0].counts[i - 1] >= total)
  }
  const shown: string[] = []
  const lookup = visualTools((visual) => shown.push(visual.kind)).analytics.execute!
  const options = { toolCallId: 'verify', messages: [], context: {} }
  // Type twins match on the 512 code. A Social Type filter is only ever asked for, and always on show.
  const twins = { match: [{ anyOf: ['FF Fe/Se PC/B(S)'] }] }
  const levelled = (level: number) => ({ match: [...twins.match, { anyOf: ['Social Type ' + level] }] })
  const onShow = (visual: AgentVisual) => visual.kind === 'results' && usesSocial(visual.page.query.match ?? [])
  const matches: AgentVisual[] = []
  const people = visualTools((visual) => matches.push(visual)).searchPeople.execute!
  const all = await people(twins, options)
  assert.ok('total' in all && all.total === 4)
  assert.ok(matches[0].kind === 'results' && matches[0].page.people.length === 4 && !onShow(matches[0]))
  const narrowed = await people(levelled(4), options)
  assert.ok('total' in narrowed && narrowed.total < 4 && narrowed.totalWithoutSocialFilter === 4)
  for (const level of [1, 2, 3, 4]) await people(levelled(level), options)
  assert.ok(matches.slice(1).every(onShow))
  const before = matches.length
  await people({ ...twins, display: false }, options)
  assert.equal(matches.length, before)
  const queryTypes = { dimension: 'type', bottom: 8, includeZero: true } as const
  const plain = await lookup({ ...queryTypes, display: false }, options)
  assert.deepEqual(shown, [])
  assert.ok('series' in plain)
  const plotted = await lookup(queryTypes, options)
  assert.deepEqual(shown, ['analytics'])
  assert.ok('series' in plotted)
  assert.deepEqual(plain.series, plotted.series)
  const rare = await chart({ dimension: 'type', bottom: 8 })
  const frequencies = await sql<{ code: string; n: number }[]>`
    select t.code, count(p.id)::int as n from ops_type t
    left join person p on p.type_code = t.code and p.listed
    group by t.code order by n`
  const represented = frequencies.filter((row) => row.n > 0)
  assert.deepEqual(rare.series[0].counts, represented.slice(0, 8).map((row) => row.n))
  const ties = represented.filter((row) => row.n === represented[7].n)
  if (represented[8].n === represented[7].n) assert.equal(rare.cutoffTie?.categories, ties.length)
  const missing = await chart({ dimension: 'type', bottom: 3, includeZero: true })
  assert.deepEqual(missing.series[0].counts, frequencies.slice(0, 3).map((row) => row.n))
  const filtered = await chart({ dimension: 'type', bottom: 5, cohorts: [{ first: 'Ni' }], includeZero: true })
  assert.ok(filtered.labels.every((label) => label.includes('Ni/')))
  const least = await chart({ dimension: 'stack', bottom: 3 })
  const distribution = await chart({ dimension: 'stack', top: 12 })
  const mid = await chart({ dimension: 'stack', top: 4, offset: 5 })
  assert.deepEqual(mid.labels, distribution.labels.slice(5, 9))
  assert.equal(mid.offset, 5)
  assert.deepEqual(mid.ranks, distribution.ranks?.slice(5, 9))
  const overviewCounts = overview[2].series[0].counts
  assert.deepEqual(overview[2].ranks, overviewCounts.map(n => overviewCounts.indexOf(n) + 1))
  assert.equal(mid.series[0].total, distribution.series[0].total)
  const low = await chart({ dimension: 'stack', bottom: 2, offset: 1 })
  assert.deepEqual(low.labels, least.labels.slice(1))
  assert.ok('error' in await analyze({ dimension: 'stack', offset: 100, top: 1 }))
  assert.ok('error' in await analyze({ dimension: 'family', categories: ['NF'], offset: 1 }))
  assert.equal((await chart({ dimension: 'family' })).graph, 'donut')
  assert.equal((await chart({ dimension: 'firstAnimal' })).graph, 'columns')
  assert.equal((await chart({ dimension: 'family', graph: 'bars' })).graph, 'bars')
  assert.ok(least.series[0].counts[2] <= distribution.series[0].counts[0])
  assert.deepEqual(least.series[0].counts, [...least.series[0].counts].sort((a, b) => a - b))
  assert.ok('error' in await analyze({ dimension: 'stack', top: 3, bottom: 3 }))
  const social = await chart({ dimension: 'social' })
  assert.equal(social.series[0].counts.reduce((a,b) => a+b, 0), counts.n)
  assert.ok('error' in await analyze({ dimension: 'family', cohorts: [{ first: 'Ni', second: 'Si' }] }))
  assert.ok('error' in await analyze({ dimension: 'family', categories: ['NF', 'Fake'] }))
  const query = { first: 'Ni', second: 'Te' } as const
  const ids = new Set<number>()
  const preview = await previewPeople(query)
  assert.equal(preview.people.length, 4)
  assert.equal(preview.next, 4)
  let page = await search(query)
  assert.equal(page.total, preview.total)
  assert.deepEqual(page.people.slice(0, 4), preview.people)
  assert.equal(page.next, 12)
  const second = await search(query, 12)
  while (true) {
    assert.equal(page.people.length, Math.min(12, page.total - ids.size))
    for (const person of page.people) {
      assert.deepEqual(person.type?.saviors, ['Ni', 'Te'])
      assert.ok(person.photo?.startsWith('https://static.wixstatic.com/media/'))
      assert.ok(!ids.has(person.id))
      ids.add(person.id)
    }
    if (page.next === null) break
    assert.equal(page.next, ids.size)
    page = await search(query, page.next)
  }
  assert.equal(ids.size, page.total)
  assert.ok(ids.size > 12)
  assert.deepEqual((await search(query, 12)).people, second.people)
  assert.deepEqual((await search(query, 0)).people.slice(0, 4), preview.people)
  assert.equal((await search({ name: 'wiLL smiTH' })).people[0].type?.order, 'PBCS')
  const will = await resolveSubject('Will Smith')
  assert.ok(will?.kind === 'person' && will.person.type)
  assert.equal(await resolveSubject('Smith'), null)
  const named = await spectrumGroup(will.person.name)
  const code = await spectrumGroup(will.person.code)
  assert.ok(named && code)
  for (const axis of axes) {
    const row = traitRow(axis, [named, code])
    assert.equal(row.points[0].low, row.points[0].high)
    assert.equal(row.points[0].low, row.points[1].low)
  }
  const lessonThread = randomUUID()
  const origin = { kind: 'lesson' as const, id: 'claims', covered: [0] }
  const lessonRun = randomUUID()
  const finishLesson = await beginTurn(id, lessonThread, 'Start lesson', lessonRun, origin)
  const details = { steps: ['Checking OPS notes', 'Writing the reply'], covered: [0, 1] }
  await finishLesson({ text: 'Lesson reply', status: 'done', details })
  assert.deepEqual((await readRun(id, lessonRun))?.message.steps, details.steps)
  const historyWithLesson = await chats(id)
  assert.equal(historyWithLesson.threads.find(t => t.lessonId === 'claims')?.id, lessonThread)
  assert.equal(historyWithLesson.threads.filter(t => !t.lessonId && !t.pinned).length, 25)
  const lessonPage = await turns(id, lessonThread)
  assert.deepEqual(lessonPage.entry, { ...origin, covered: [0, 1] })
  assert.deepEqual(historyWithLesson.threads.find(t => t.id === lessonThread)?.entry, lessonPage.entry)
  const answer = lessonPage.messages.at(-1)
  assert.ok(answer?.role === 'bot')
  assert.deepEqual(answer.covered, details.covered)
  const link = (await manageShares(id, { threadId: lessonThread, action: 'create' })).links[0]
  const sharedLesson = await snapshot(link.id)
  assert.deepEqual(sharedLesson?.entry, { place: 'Lesson' })
  assert.ok(!JSON.stringify(sharedLesson?.messages).includes('covered'))
  await editThread(id, { action: 'remove', id: lessonThread })
  const titleThread = randomUUID()
  const firstRun = randomUUID()
  const entry = { kind: 'chart' as const, summary: 'MF Ti/Ne CP/S(B)' }
  const firstSave = await beginTurn(id, titleThread, 'Teach me Play', firstRun, entry)
  assert.deepEqual((await chats(id, undefined, titleThread)).selected?.entry, entry)
  assert.equal((await turns(secondId, titleThread)).entry, undefined)
  const opening = await titleContext(id, firstRun)
  assert.ok(opening)
  assert.equal(opening.opening, 'Teach me Play')
  assert.equal(await titleContext(secondId, firstRun), undefined)
  assert.equal(await firstSave({ text: 'Play', title: 'Learning Play', status: 'done' }), 'Learning Play')
  const followRun = randomUUID()
  const followSave = await beginTurn(id, titleThread, 'Show the Social Types', followRun)
  assert.deepEqual((await turns(id, titleThread)).entry, entry)
  const follow = await titleContext(id, followRun)
  assert.ok(follow)
  assert.equal(follow.title, 'Learning Play')
  assert.equal(acceptedTitle(follow, 'Social Types'), 'Social Types')
  const pivot = randomUUID()
  const pivotSave = await beginTurn(id, titleThread, 'Compare Social Types 1 and 2', pivot)
  assert.equal(await followSave({ text: 'Four', title: 'Stale title', status: 'done' }), undefined)
  const context = await titleContext(id, pivot)
  assert.ok(context)
  assert.equal(context.recent.length, 3)
  assert.equal(acceptedTitle(context, context.title), undefined)
  assert.equal(acceptedTitle(context, 'Social Types'), 'Social Types')
  await editThread(id, {action:'rename', id:titleThread, title:'My own title'})
  assert.equal(await titleContext(id, pivot), undefined)
  assert.equal(await pivotSave({ text:'Answer', title:'Social Types', status:'done' }), undefined)
  const [custom] = await sql`select title from chat_thread where visitor=${id} and id=${titleThread}`
  assert.equal(custom.title, 'My own title')
  const searchThread = randomUUID()
  const searched = { kind: 'search' as const, page: 1, people: ['Prince'], total: 81, filter: { lead: 'Observer', last: 'B' as const } }
  await (await beginTurn(id, searchThread, 'What do these share?', randomUUID(), searched))({ text: 'Blast last', status: 'done' })
  await (await beginTurn(id, searchThread, 'And who else?', randomUUID()))({ text: 'More', status: 'done' })
  assert.deepEqual((await turns(id, searchThread)).entry, searched)
  // A shared copy names the place and none of the filters, even one stored when copies held more.
  const [sharedSearch] = (await manageShares(id, { threadId: searchThread, action: 'create' })).links
  assert.deepEqual((await snapshot(sharedSearch.id))?.entry, { place: 'Type Search' })
  await sql`update chat_share set entry_context=${sql.json({ place: 'Type Search', detail: '“pri”, Blast last' })} where id=${sharedSearch.id}`
  assert.deepEqual((await snapshot(sharedSearch.id))?.entry, { place: 'Type Search' })
  const threadId = randomUUID()
  const publish = { threadId, action: 'create' } as const
  for (let i = 0; i < 28; i++)
    await (await beginTurn(id, threadId, 'Question ' + i))({ text: 'Answer ' + i, status: 'done' })
  const finishDraft = await beginTurn(id, threadId, 'Private draft', randomUUID())
  assert.equal((await manageShares(id, publish)).status, 409)
  await finishDraft({ text: 'Partial', status: 'stopped' })
  const copies = await Promise.all([manageShares(id, publish), manageShares(id, publish)])
  const token = copies[0].links[0].id
  assert.equal(copies[1].links[0].id, token)
  for (const action of ['list','create','revoke'] as const)
    assert.equal((await manageShares(secondId, { threadId, action })).status, 404)
  assert.equal(await snapshot(threadId), null)
  await editThread(id, { action:'rename', id:threadId, title:'New title' })
  await (await beginTurn(id, threadId, 'Later'))({ text: 'Later', status: 'done' })
  const frozen = await snapshot(token)
  assert.equal(frozen?.messages.length, 56)
  assert.equal(frozen?.title, 'Question 0')
  assert.equal(frozen?.messages.at(-1)?.text, 'Answer 27')
  const newer = await manageShares(id, publish)
  assert.equal(newer.links.length, 2)
  assert.equal((await snapshot(newer.links[0].id))?.messages.length, 58)
  await manageShares(id, { threadId, action: 'revoke' })
  assert.equal(await snapshot(token), null)
  assert.equal(await snapshot(newer.links[0].id), null)
  const last = (await manageShares(id, publish)).links[0].id
  await editThread(id, { action:'remove', id:threadId })
  assert.equal(await snapshot(last), null)
  const setType = async (change: unknown, owner = id) => (await editSavedType(owner, savedTypeEdit.parse(change))).saved
  const newChat = async (owner = id) => {
    const thread = randomUUID()
    await (await beginTurn(owner, thread, 'Hello'))({ text: 'Hi.', status: 'done' })
    return thread
  }
  assert.deepEqual(await readSavedType(id), { saved: null, kept: null })
  assert.equal(await setType({ action: 'use', use: true }), null)
  const savedType = await setType({ action: 'save', code: 'mf ti/ne cp/s(b) #3' })
  assert.ok(savedType?.use)
  assert.equal(fullCode(savedType.type), 'MF Ti/Ne CP/S(B) #3')
  const email = 'someone@example.test'
  const chatting = await newChat()
  assert.deepEqual(await typeForChat({ id, email }, chatting), { status: 'on', type: savedType.type })
  // Another account cannot reach this chat or its type.
  assert.deepEqual(await typeForChat({ id: secondId, email }, chatting), { status: 'unsaved' })
  assert.deepEqual(await readSavedType(secondId, chatting), { saved: null, kept: null })
  assert.notEqual((await typeForChat({ id }, chatting))?.status, 'on')
  await setType({ action: 'use', use: false })
  // Off, the server says that and nothing about which type it is.
  assert.deepEqual(await typeForChat({ id, email }, chatting), { status: 'off' })
  // Correcting the type leaves the switch where it was.
  assert.deepEqual(await setType({ action: 'save', code: 'FF Ti/Se CS/P(B)' }), { type: { mod: 'FF', saviors: ['Ti', 'Se'], order: 'CSPB', social: null }, use: false })
  assert.equal(await setType({ action: 'clear' }), null)
  assert.equal((await setType({ action: 'save', code: 'FF Ti/Se CS/P(B)' }))?.use, true)
  await setType({ action: 'clear' })
  // A chat keeps the first saved type it meets. Changing or removing that starts with the next chat.
  const inChat = (thread: string, change: unknown) => editSavedType(id, savedTypeEdit.parse(change), thread)
  const told = async (thread: string) => {
    const known = await typeForChat({ id, email }, thread)
    return [known?.status, known?.status === 'on' ? fullCode(known.type) : null, known && 'since' in known ? known.since : undefined]
  }
  const original = 'MF Ti/Ne CP/S(B) #3', corrected = 'FF Ti/Se CS/P(B)'
  const chat = await newChat()
  assert.deepEqual(await told(chat), ['unsaved', null, undefined])
  const added = await inChat(chat, { action: 'save', code: original })
  assert.deepEqual([added.saved?.use, added.kept?.use, fullCode(added.kept!.type)], [true, true, original])
  assert.deepEqual(await told(chat), ['on', original, undefined])
  const changed = await inChat(chat, { action: 'save', code: corrected })
  assert.deepEqual([fullCode(changed.saved!.type), fullCode(changed.kept!.type)], [corrected, original])
  assert.deepEqual(await told(chat), ['on', original, 'changed'])
  const nextChat = await newChat()
  assert.deepEqual(await told(nextChat), ['on', corrected, undefined])
  const removed = await inChat(chat, { action: 'clear' })
  assert.deepEqual([removed.saved, fullCode(removed.kept!.type), removed.kept!.use], [null, original, true])
  assert.deepEqual(await told(chat), ['on', original, 'removed'])
  assert.deepEqual(await told(nextChat), ['on', corrected, 'removed'])
  assert.deepEqual(await told(await newChat()), ['unsaved', null, undefined])
  // Nothing on the account holds the switch now. It still works in the chats that keep a type, and
  // saving again from one of them does not turn it back on.
  await inChat(chat, { action: 'use', use: false })
  assert.deepEqual([await told(chat), await told(nextChat)], [['off', null, 'removed'], ['off', null, 'removed']])
  assert.equal((await inChat(chat, { action: 'save', code: corrected })).saved?.use, false)
  assert.deepEqual(await told(chat), ['off', null, 'changed'])
  // A change made in Settings, away from any chat, leaves started chats alone too.
  await setType({ action: 'use', use: true })
  await setType({ action: 'clear' })
  assert.deepEqual(await told(chat), ['on', original, 'removed'])
  // A share says that its replies used the saved type, and carries nothing else about it.
  const personalThread = randomUUID()
  const publishPersonal = { threadId: personalThread, action: 'create' } as const
  await (await beginTurn(id, personalThread, 'What is Play?'))({ text: 'Oe and De.', status: 'done' })
  assert.equal((await manageShares(id, publishPersonal)).personalized, false)
  await (await beginTurn(id, personalThread, 'And for me?'))({ text: 'Your third Animal.', status: 'done', details: { personalized: true } })
  const personal = await manageShares(id, publishPersonal)
  assert.equal(personal.personalized, true)
  assert.ok(!/personalized|FF Ti/.test(JSON.stringify(await snapshot(personal.links[0].id))))
  await editThread(id, { action: 'remove', id: personalThread })
  console.log(
    'Verified isolated chat history, 50 individual and 125 shared claims, UTC reset,',
    counts.n,
    'profiles and',
    ids.size,
    'unique Ni/Te matches',
  )
} finally {
  await sql`delete from chat_thread where visitor=${id}`
  await sql`delete from user_type where visitor=${id}`
  await sql`delete from daily_usage where visitor in (${id},${secondId},${freshId})`
  await sql`delete from network_usage where fingerprint=${network}`
  await sql.end()
}
