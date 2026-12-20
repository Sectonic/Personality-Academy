import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { SUGGESTION_POLICY, SUGGESTION_SANDBOX, WebSourcesCard, suggestionPage } from './sources'

const chips = '<style>.chip{color:red}</style><div class="container"><a class="chip" href="https://www.google.com/search?q=OPS">OPS</a></div>'
const card = (links: { title: string; url: string }[], suggestions: string[]) => renderToStaticMarkup(<WebSourcesCard visual={{ kind: 'webSources', links, suggestions }} />)

test('a suggestion is sealed in a page that may style itself and do nothing else', () => {
  expect(SUGGESTION_POLICY).toBe("default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'")
  const page = suggestionPage(chips)
  // The policy is in place before any of the supplied HTML, so it governs all of it.
  expect(page.indexOf('Content-Security-Policy')).toBeGreaterThan(0)
  expect(page.indexOf('Content-Security-Policy')).toBeLessThan(page.indexOf(chips))
  expect(page).toContain(`content="${SUGGESTION_POLICY}"`)
  expect(page).toContain('<base target="_blank">')
  // The HTML is carried exactly as supplied, inside the body.
  expect(page).toContain(`<body>${chips}</body>`)
  // Even HTML that tries to close the page and start again is still after the policy.
  const hostile = '</body></html><html><head><script>alert(1)</script></head>'
  expect(suggestionPage(hostile).indexOf('Content-Security-Policy')).toBeLessThan(suggestionPage(hostile).indexOf(hostile))
})

test('each suggestion gets a frame of its own that cannot run script or act as this site', () => {
  expect(SUGGESTION_SANDBOX).toBe('allow-popups allow-popups-to-escape-sandbox')
  const out = card([], [chips, chips.replace('OPS', 'Animals')])
  const frames = out.match(/<iframe[^>]*>/g)!
  expect(frames).toHaveLength(2)
  for (const frame of frames) {
    expect(frame).toContain(`sandbox="${SUGGESTION_SANDBOX}"`)
    expect(frame).not.toMatch(/allow-scripts|allow-same-origin|allow-forms|allow-top-navigation/)
    expect(frame).toContain('title="Google Search suggestions"')
    expect(frame).toContain('referrerPolicy="no-referrer"')
    expect(frame).toContain('srcDoc="')
    expect(frame).not.toMatch(/ src="/)
  }
  // The supplied HTML is only ever inside a frame's own page, escaped as an attribute. None of it is
  // part of this page: no chip, no style and no link of Google's is an element here.
  expect(out).not.toMatch(/<a class="chip"|<style|<div class="container"/)
  expect(out).toContain('&lt;a class=&quot;chip&quot;')
})

test('the pages a reply drew on are plain links that open safely, and only web addresses qualify', () => {
  const out = card(
    [
      { title: 'objectivepersonality.com', url: 'https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc' },
      { title: '', url: 'https://www.example.test/page' },
      { title: 'Bad', url: 'javascript:alert(1)' },
      { title: 'Data', url: 'data:text/html,x' },
    ],
    [],
  )
  expect(out).toContain('aria-label="Sources from the web"')
  expect(out.match(/<a /g)).toHaveLength(2)
  expect(out).toContain('<a href="https://vertexaisearch.cloud.google.com/grounding-api-redirect/abc" target="_blank" rel="noopener noreferrer"')
  expect(out).toContain('>objectivepersonality.com<')
  // A source with no title is named by its site.
  expect(out).toContain('>example.test<')
  expect(out).not.toMatch(/javascript:|data:text/)
  expect(out).toContain('opens in a new tab')
  expect(out).not.toContain('<iframe')
})

test('source links stay this site\'s own pills, lined up with Google\'s row, with no surface or frame drawn around either', () => {
  const out = card([{ title: 'objectivepersonality.com', url: 'https://example.test/a' }], [chips])
  // No grey of Google's is borrowed for anything of ours, and nothing is drawn around the group.
  expect(out).not.toMatch(/#1f1f1f|#2c2c2c|#3c4043|#ffffff26/)
  expect(/^<aside[^>]*>/.exec(out)![0]).not.toMatch(/bg-|ring|shadow|border|rounded/)
  // Our link is the blue pill, the height of one of Google's chips, and still a real link.
  const link = /<a [^>]*>/.exec(out)![0]
  for (const part of ['bg-sky/8', 'inset-ring-sky/25', 'h-8', 'text-sm/5', 'target="_blank"', 'rel="noopener noreferrer"', 'href="https://example.test/a"']) expect(link).toContain(part)
  expect(out).toContain('opens in a new tab')
  // One mark on the left, 12 in where Google's logo sits, and the first pill 42 in: 34 of padding and 8 of margin.
  expect(out.match(/<svg/g)).toHaveLength(1)
  expect(out).toMatch(/<svg[^>]*class="[^"]*left-3[^"]*size-\[18px\]/)
  expect(out).toContain('pl-[34px]')
  expect(link).toContain('mx-2')
  // The frame is exactly the height of Google's row, bare, and holds exactly what was supplied.
  const frame = /<iframe[^>]*>/.exec(out)![0]
  expect(frame).toContain('h-12')
  expect(frame).toContain('border-0')
  expect(frame).not.toMatch(/ring|shadow|rounded|bg-/)
  expect(frame).toContain(`sandbox="${SUGGESTION_SANDBOX}"`)
  expect(suggestionPage(chips)).toContain(`<body>${chips}</body>`)
  expect(out).not.toMatch(/pointer-events-none|absolute inset-0|mask-/)
  // With no suggestions the links look exactly the same.
  const alone = card([{ title: 'objectivepersonality.com', url: 'https://example.test/a' }], [])
  expect(/<a [^>]*>/.exec(alone)![0]).toBe(link)
  expect(alone).not.toContain('<iframe')
})

test('nothing to show draws nothing', () => {
  expect(card([], [])).toBe('')
  expect(card([{ title: 'Bad', url: 'ftp://example.test' }], ['  '])).toBe('')
})
