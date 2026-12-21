import './require-local'
import { respond } from '../src/server/agent'
import { type Conversation } from '../src/server/turn'
import { strict as assert } from 'node:assert'
import { localPassages } from '../src/server/catalog'
import { db } from '../src/server/db'
import { search } from '../src/server/people'

try {
  const terms = await localPassages('DA', 'glossary')
  assert.equal(terms[0].title, 'Double Activated')
  assert.equal((await localPassages('flimbulation', 'glossary')).length, 0)
  for (const source of ['ebook', 'library'] as const) {
    const [hit] = await localPassages('double activated', source)
    assert.equal(hit.kind, source)
    assert(hit.excerpt.length > 0)
    if (source === 'ebook') assert.equal(hit.startLine, 1)
  }
  const twins = await search({ mod: 'FF', first: 'Ni', second: 'Te', animals: 'BPCS' })
  assert(twins.total > 4 && twins.people.every((p) => p.code === 'FF Ni/Te BP/C(S)'))
  const chat: Conversation = { threadId: crypto.randomUUID(), messages: [] }
  for (const content of ['who are my type twins', 'ff ni/te bp/c(s)']) {
    chat.messages.push({ role: 'user', content })
    const reply = respond(chat, new AbortController().signal, async (response) => {
      chat.messages.push({ role: 'assistant', content: response.text })
    })
    const events = await new Response(reply).text()
    assert(!events.includes('"error":'))
  }
  assert.equal(chat.messages[1].content, 'What’s your OPS type code?')
  assert(chat.messages[3].content.includes('**' + twins.total + ' matching profiles**'))
  assert(!/social|128/i.test(chat.messages[3].content))
  const page = await search({ coins: ['Oe', 'T'], mod: 'MF', animals: 'P' })
  assert(
    page.total > 0 &&
      page.people.every((p) => p.type?.saviors.includes('Te') && p.type.order[0] === 'P' && p.type.mod === 'MF'),
  )
  for (const lead of ['Observer', 'Decider'] as const) {
    const results = await search({ coins: [lead] })
    assert(
      results.total > 0 &&
        results.people.every((p) => p.type && 'NS'.includes(p.type.saviors[0][0]) === (lead === 'Observer')),
    )
  }
  console.log(
    'Verified glossary, missing term, book and transcript searches, passage reads and directory coin filters.',
  )
} finally {
  await db().end()
}
