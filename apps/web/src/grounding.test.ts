import { expect, test } from 'bun:test'
import { addSources, groundingMetadata, type WebSource } from './server/grounding'
import { history } from './transport'

test('grounding keeps unique HTTPS sources and excludes widget HTML from model history', async () => {
  const url = 'https://example.org/page'
  const step = {
    groundingChunks: [{ web: { uri: url } }, { web: { uri: 'javascript:alert(1)' } }, { web: null }],
    searchEntryPoint: { renderedContent: '<div>private widget</div>' },
  }
  const links: WebSource[] = []
  const data = groundingMetadata.parse(step)
  expect(data).not.toHaveProperty('searchEntryPoint')
  await addSources(links, data)
  await addSources(links, data)
  expect(links).toEqual([{ url, title: 'example.org' }])
  const visual = { kind: 'webSources' as const, links, suggestions: ['private widget'] }
  const { messages } = history({
    id: 'test', title: '', pinned: false, busy: false, renamed: false,
    messages: [
      { id: 'a', seq: 1, role: 'user', text: 'search', queued: false },
      { id: 'b', seq: 2, role: 'bot', text: 'answer', visual, status: 'done' },
    ],
  })
  expect(messages[1].content).toContain('example.org')
  expect(messages[1].content).not.toContain('private widget')
})
