// Run with Node against an already-started production server or the built Vercel handler.
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { readFile } from 'node:fs/promises'
const origin = 'https://personality-academy.com'
const vercel = process.argv[2] === '--vercel'
const local = process.argv[2] || 'http://127.0.0.1:3287'
if (!vercel) assert(['127.0.0.1', 'localhost'].includes(new URL(local).hostname))
assert(['localhost', '127.0.0.1', '[::1]'].includes(new URL(process.env.DATABASE_URL).hostname))
let handler
if (vercel) {
  process.env.VERCEL = '1'
  process.env.PA_NETWORK_SECRET ||= randomUUID()
  handler = (await import('../.vercel/output/functions/__server.func/index.mjs')).default
}
async function request(path, init = {}) {
  const req = new Request((vercel ? origin : local) + path, { redirect: 'manual', ...init })
  req.headers.set('x-vercel-forwarded-for', '127.0.0.1')
  const response = vercel ? await handler.fetch(req, { waitUntil() {} }) : await fetch(req)
  assert.equal(response.status, init.redirect === 'manual' ? 302 : 200, path)
  return response
}
const home = await (await request('/')).text()
assert(home.includes('rel="canonical" href="' + origin + '/"'))
assert(home.includes('property="og:url" content="' + origin + '/"'))

assert((await (await request('/chat')).text()).includes('Chat | Personality Academy'))
assert((await (await request('/api/usage')).json()).mode)
const data = await (
  await request('/api/people', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', origin: vercel ? origin : local },
    body: JSON.stringify({ query: { name: 'Will Smith' }, offset: 0 }),
  })
).json()
const person = data.people.find((p) => p.name === 'Will Smith')
assert(person?.photo?.startsWith('https://'))
const redirect = await request('/api/people?featured=will-smith&size=card', { redirect: 'manual' })
assert.equal(redirect.headers.get('location'), person.cardPhoto ?? person.photo)
if (person.photo.startsWith('https://static.wixstatic.com/media/')) {
  const portrait = await fetch(person.photo)
  assert(portrait.ok && portrait.headers.get('content-type')?.startsWith('image/'))
  assert((await portrait.arrayBuffer()).byteLength > 1000)
}
const png = await request('/og/home.png')
assert.equal(png.headers.get('content-type'), 'image/png')
assert((await png.arrayBuffer()).byteLength > 1000)
async function asset(name) {
  return vercel ? readFile('.vercel/output/static/' + name, 'utf8') : (await request('/' + name)).text()
}
assert((await asset('robots.txt')).includes('Sitemap: ' + origin + '/sitemap.xml'))
assert.deepEqual((await asset('sitemap.xml')).match(/<loc>.*?<\/loc>/g), ['<loc>' + origin + '/</loc>'])
assert((await asset('logo.svg')).includes('<svg'))
console.log(
  vercel ? 'Vercel handler' : 'Node server',
  'passed homepage, canonical, og:url, chat, usage, directory, portrait, preview PNG, sitemap, robots and logo',
)
