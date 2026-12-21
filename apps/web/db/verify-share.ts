import './require-local'
// Run against a local server and its database. Only touches a disposable visitor.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { beginTurn, editThread } from '../src/server/chats'
import { db } from '../src/server/db'

const base = 'http://127.0.0.1:' + (process.argv[2] ?? '3271')
const visitor = randomUUID()
const threadId = randomUUID()
const title = 'Play & Blast <questions>'
const share = (action: string, owner = visitor) => fetch(base + '/api/share', {
  method: 'POST', headers: { cookie: 'pa_visitor=' + owner, 'content-type': 'application/json' },
  body: JSON.stringify({ threadId, action }),
})
const get = async (path: string, expected = 200) => {
  const response = await fetch(base + path)
  assert.equal(response.status, expected, path)
  if (path.startsWith('/share/') || path.startsWith('/app') || path.startsWith('/og/')) {
    assert.match(response.headers.get('x-robots-tag') ?? '', /noindex/)
    if (path !== '/og/home.png') assert.match(response.headers.get('cache-control') ?? '', /no-store/)
  }
  return response
}
try {
  await (await beginTurn(visitor, threadId, 'Compare them'))({ title, text: 'Snapshot answer', visuals: [{kind: 'type', of: 'will-smith'}], status: 'done' })
  assert.equal((await share('create', randomUUID())).status, 404)
  const { links: [link] } = await (await share('create')).json()
  const reopened = await (await share('create')).json()
  assert.deepEqual(reopened.links.map((item: { id: string }) => item.id), [link.id])
  const path = '/share/' + link.id
  const image = '/og/' + link.id + '.png'
  await (await beginTurn(visitor, threadId, 'Private follow-up'))({ text: 'Private reply', status: 'done' })
  const html = await (await get(path)).text()
  const origin = 'https://personality.academy'
  assert.ok(html.includes('property="og:image" content="' + origin + image + '"'))
  assert.ok(html.includes('name="twitter:image" content="' + origin + image + '"'))
  assert.ok(html.includes('property="og:url" content="' + origin + path + '"'))
  for (const hidden of [threadId, visitor, 'Private follow-up', 'Private reply']) assert.ok(!html.includes(hidden))
  for (const shown of ['Snapshot answer', 'Will Smith', 'og:title', 'Play &amp; Blast', image, 'noindex']) assert.ok(html.includes(shown), shown)
  for (const url of [image, '/og/home.png']) {
    const png = Buffer.from(await (await get(url)).arrayBuffer())
    assert.equal(png.readUInt32BE(16), 1200)
    assert.equal(png.readUInt32BE(20), 630)
  }
  for (const url of ['/app', '/app/' + threadId]) {
    const page = await (await get(url)).text()
    assert.ok(!page.includes('Private reply') && page.includes('noindex'))
  }
  const home = await (await get('/')).text()
  assert.ok(home.includes('application/ld+json') && home.includes('og/home.png') && !home.includes('noindex'))
  const sitemap = await (await get('/sitemap.xml')).text()
  assert.deepEqual(sitemap.match(/<loc>.*?<\/loc>/g), ['<loc>https://personality.academy/</loc>'])
  const updated = await (await share('create')).json()
  assert.equal(updated.links.length, 2)
  assert.notEqual(updated.links[0].id, link.id)
  assert.ok(!(await (await get(path)).text()).includes('Private reply'))
  assert.ok((await (await get('/share/' + updated.links[0].id)).text()).includes('Private reply'))
  assert.equal((await share('revoke', randomUUID())).status, 404)
  await get(path)
  assert.equal((await share('revoke')).status, 200)
  await get(path, 404)
  await get(image, 404)
  console.log('Verified anonymous sharing, metadata, access controls, images and revocation')
} finally {
  await editThread(visitor, { action: 'remove', id: threadId })
  await db().end()
}
