import { expect, test } from 'bun:test'
import { renderToStaticMarkup } from 'react-dom/server'

import { youtube } from './youtube'
import { Markdown, picture, settle } from './markdown'

const html = (text: string, props: { live?: boolean; streaming?: boolean } = {}) => renderToStaticMarkup(<Markdown text={text} {...props} />)

test('a reply is read as Markdown: headings, lists, emphasis, quotes and rules', () => {
  const out = html('## The four Animals\n\nEach joins **one observer** to *one decider*.\n\n- Sleep\n- Consume\n  - nested\n\n1. First\n2. Second\n\n> A quoted line.\n\n---\n\n~~gone~~')
  expect(out).toMatch(/<h3[^>]*>The four Animals<\/h3>/)
  expect(out).toMatch(/<strong[^>]*>one observer<\/strong>/)
  expect(out).toMatch(/<em[^>]*>one decider<\/em>/)
  expect(out).toMatch(/<ul[^>]*list-disc[^>]*>\s*<li[^>]*>Sleep<\/li>/)
  expect(out.match(/<ul/g)).toHaveLength(2)
  expect(out).toMatch(/<ol[^>]*list-decimal[^>]*>\s*<li[^>]*>First<\/li>/)
  expect(out).toMatch(/<blockquote[^>]*>\s*<p>A quoted line\.<\/p>/)
  expect(out).toContain('<hr')
  expect(out).toMatch(/<del[^>]*>gone<\/del>/)
  // No asterisks, hashes or dashes are left showing.
  expect(out.replace(/<[^>]*>/g, '')).not.toMatch(/\*\*|##|^- /m)
})

test('a plain reply with no Markdown in it reads as it always did', () => {
  expect(html('A plain answer.\n\nA second paragraph.')).toMatch(/<p>A plain answer\.<\/p>\s*<p>A second paragraph\.<\/p>/)
})

test('inline LaTeX such as $\\rightarrow$ renders as math instead of raw markup', () => {
  const out = html('Saviors $\\rightarrow$ Demons, and $$E = mc^2$$ on its own line.')
  expect(out).toContain('class="katex"')
  expect(out).toContain('→')
  expect(out).not.toContain('$\\rightarrow$')
  const live = html('Saviors $\\rightarrow$ Demons.', { live: true })
  expect(live).toContain('class="katex"')
  expect(live).toContain('→')
  expect(live).not.toContain('$\\rightarrow$')
  expect(html('Keep `$\\rightarrow$` as code.')).toContain('$\\rightarrow$')
})

test('links go to web and mail addresses only, and open safely', () => {
  const out = html('[Site](https://example.test/a) and [mail](mailto:a@example.test) and [bad](javascript:alert(1)) and [data](data:text/html,x) and https://example.test/auto')
  expect(out).toContain('<a href="https://example.test/a" target="_blank" rel="noopener noreferrer"')
  expect(out).toContain('<a href="mailto:a@example.test"')
  expect(out).toContain('<a href="https://example.test/auto"')
  expect(out.match(/<a /g)).toHaveLength(3)
  expect(out).not.toMatch(/javascript:|data:text/)
  // The words of a link that was refused are still there, as plain words.
  expect(out).toContain('<span>bad</span>')
})

test('raw HTML in a reply is shown as the text it is: no tag of the model\'s becomes an element', () => {
  const out = html('<b>not html</b> <script>alert(1)</script>\n\n<img src="https://example.test/x.png" onerror="alert(1)">\n\n<iframe src="https://evil.test"></iframe>')
  expect(out).not.toMatch(/<b>|<script|<img|<iframe/)
  expect(out).toContain('&lt;b&gt;not html&lt;/b&gt;')
})

const shown = (out: string) => out.replace(/<[^>]*>/g, '')
const cells = (out: string) => [...out.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((m) => m[1])

test('<br> in a table cell is a line break, however it is written and whatever is next to it', () => {
  const row = (cell: string) => `| Type | What it means |\n| :-- | :-- |\n| ${cell} | next |`
  for (const br of ['<br>', '<br/>', '<br />', '<BR>', '<Br />']) {
    for (const live of [false, true]) {
      const out = html(row(`Double Decider (Di + De in the middle) ${br}Balanced on people`), { live })
      const [cell] = cells(out)
      expect(cell.match(/<br\/>/g)).toHaveLength(1)
      expect(shown(cell.split('<br/>')[0]).trim()).toBe('Double Decider (Di + De in the middle)')
      expect(shown(cell.split('<br/>')[1]).trim()).toBe('Balanced on people')
      expect(shown(out)).not.toMatch(/&lt;|&gt;/)

      // Between marks, bold and italic words, which are all still drawn as themselves.
      const [rich] = cells(html(row(`**Double Decider**${br}:need[Di]${br}:need[De] and :function[fSe]${br}*steady*${br}**one${br}two**`), { live }))
      const lines = rich.split('<br/>')
      expect(lines).toHaveLength(6)
      expect(lines[0]).toMatch(/<strong[^>]*>.*Double.*Decider.*<\/strong>/)
      expect(lines[1]).toContain('aria-label="introverted Decider (Di)"')
      expect(lines[2]).toContain('aria-label="extroverted Decider (De)"')
      expect(lines[2]).toContain('aria-label="feminine extroverted Sensory (Se)"')
      expect(lines[3]).toMatch(/<em[^>]*>.*steady.*<\/em>/)
      expect(rich).toMatch(/<strong[^>]*>(?:(?!<\/strong>).)*one(?:(?!<\/strong>).)*<br\/>\s*(?:(?!<\/strong>).)*two/)
      expect(shown(rich)).not.toMatch(/&lt;|&gt;/)
    }
  }
})

test('<br> is a line break in every other block, and never swallows the Markdown after it', () => {
  for (const text of ['One<br>two', '- One<br/>two', '> One<br />two', '## One<BR>two', '[One<br>two](https://example.test)']) {
    const out = html(text)
    expect(out).toMatch(/One<br\/>\s*two/)
    expect(out).not.toContain('&lt;')
  }
  // At the start of a line, where Markdown would read the rest of the paragraph as raw HTML.
  const out = html('<br>\n**Bold** words\n\n<br />\n| A |\n| - |\n| x<br>y |')
  expect(out).toMatch(/<strong[^>]*>Bold<\/strong>/)
  expect(cells(out)[0]).toMatch(/^x<br\/>\s*y$/)
  expect(out).not.toContain('&lt;')
  // A figure between breaks stands on its own line, with no empty line left after it.
  const figure = html('Before<br>::axis[Ni,Se]<br>After')
  expect(figure).not.toContain('::axis')
  expect(figure).toMatch(/<p>\s*After<\/p>/)
  // Inside code it is what was written.
  expect(html('Write `<br>` here.\n\n```html\na<br>b\n```').match(/&lt;br&gt;/g)).toHaveLength(2)
})

test('only a bare <br> is a break: any other HTML stays the text it is, in a table or out of one', () => {
  const attacks = ['<script>alert(1)</script>', '<img src=x onerror=alert(1)>', '<div>box</div>', '<br onclick="alert(1)">', '<br/onmouseover=alert(1)>', '<svg onload=alert(1)>', '<iframe src="https://evil.test"></iframe>', '<a href="javascript:alert(1)">x</a>', '<style>*{display:none}</style>', '<break>']
  for (const attack of attacks) {
    for (const text of [`| A |\n| - |\n| one<br>${attack}<br>two |`, `one<br>${attack}`, attack, `<br>\n${attack}`, `<div>\n${attack}\n</div>`]) {
      for (const live of [false, true]) {
        const out = html(text, { live })
        const tags = [...out.matchAll(/<([a-z][\w-]*)([^>]*)>/gi)]
        for (const [, tag, rest] of tags) {
          expect(['div', 'p', 'span', 'br', 'table', 'thead', 'tbody', 'tr', 'th', 'td']).toContain(tag)
          expect(rest).not.toMatch(/\son\w+=|javascript:/i)
          if (tag === 'br') expect(rest).toBe('/')
        }
        // What was written is all still there to read.
        expect(shown(out).replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"')).toContain(attack)
      }
    }
  }
})

test('a <br> still arriving never shows its first characters', () => {
  const whole = '| A |\n| - |\n| **one** <br />two'
  for (let end = whole.indexOf('<'); end <= whole.length; end++) expect(shown(html(whole.slice(0, end), { streaming: true, live: true }))).not.toMatch(/&lt;|&gt;/)
  // Once it has all arrived the text is taken as written.
  expect(shown(html('5 <'))).toBe('5 &lt;')
})

test('code keeps its spacing and scrolls inside its own box, and tables scroll inside theirs', () => {
  const out = html('Use `codeOf(type)` here.\n\n```ts\nconst a = "<b>" // a very long line\n```\n\n| Type | Count |\n| :-- | --: |\n| FF Ti/Se | 21 |')
  expect(out).toMatch(/<code[^>]*>codeOf\(type\)<\/code>/)
  expect(out).toMatch(/<pre tabindex="0" class="overflow-x-auto[^"]*whitespace-pre[^"]*"><code[^>]*>const a = &quot;&lt;b&gt;&quot; \/\/ a very long line\n<\/code><\/pre>/)
  expect(out).toMatch(/<div tabindex="0" class="overflow-x-auto[^"]*"><table/)
  expect(out).toMatch(/<th[^>]*>Type<\/th>/)
  expect(out).toMatch(/<td style="text-align:right"[^>]*>21<\/td>/)
  // The reply itself never scrolls sideways: only those two boxes can.
  expect(out).toMatch(/^<div class="grid min-w-0[^"]*\[overflow-wrap:anywhere\]/)
})

test('while a reply is arriving, an open bold mark is bold already and never shows as asterisks', () => {
  expect(settle('Lead with **Ti** and **Ne**.')).toBe('Lead with **Ti** and **Ne**.')
  expect(settle('Still arriving **Sav')).toBe('Still arriving **Sav**')
  expect(settle('About to be bold **')).toBe('About to be bold ')
  const out = html('Still arriving **Sav', { streaming: true })
  expect(out).toMatch(/<strong[^>]*>Sav<\/strong>/)
  expect(out).not.toContain('**')
  // Once it has all arrived the text is taken as written.
  expect(html('A lone ** stays')).toContain('**')
})

test('a reply arriving now fades in word by word, code excepted, and one from history is plain', () => {
  const live = html('Two **bold words** and `some code`.', { live: true })
  expect(live.match(/<span class="animate-word">/g)).toHaveLength(5)
  expect(live).toMatch(/<strong[^>]*><span class="animate-word">bold<\/span> <span class="animate-word">words<\/span><\/strong>/)
  expect(live).toMatch(/<code[^>]*>some code<\/code>/)
  expect(html('Two **bold words** and `some code`.')).not.toContain('animate-word')
})

test('a picture loads only from a plain https address, lazily and without a referrer, and its description stands in otherwise', () => {
  for (const ok of ['https://static.wixstatic.com/media/b45d0e_0a05~mv2.png', 'https://example.test/a/b.jpg?w=400', 'https://upload.wikimedia.org/x.webp']) expect(picture(ok)).toBe(true)
  for (const bad of [
    'http://example.test/a.png', // not https
    'https://user:pass@example.test/a.png', // a name and password in the address
    'https://user@example.test/a.png',
    '//example.test/a.png',
    '/people/a.webp',
    'data:image/png;base64,AAAA',
    'javascript:alert(1)',
    'ftp://example.test/a.png',
    'https://localhost/a.png',
    'https://192.168.1.10/a.png', // a number, not a name
    'https://[::1]/a.png',
    'not an address',
  ])
    expect(picture(bad)).toBe(false)

  const out = html('Here he is: ![Keanu Reeves](https://example.test/keanu.jpg)')
  const img = /<img[^>]*>/.exec(out)![0]
  for (const part of ['src="https://example.test/keanu.jpg"', 'alt="Keanu Reeves"', 'loading="lazy"', 'referrerPolicy="no-referrer"']) expect(img).toContain(part)
  // It can never be wider than the column.
  expect(img).toMatch(/max-w-full/)
  // One that is refused is never fetched: its description stands in.
  const refused = html('![Insecure](http://example.test/a.png) ![Signed in](https://me:secret@example.test/a.png)')
  expect(refused).not.toContain('<img')
  expect(refused).toContain('Insecure')
  expect(refused).toContain('Signed in')
  expect(refused).not.toContain('secret')
})

test('a YouTube address is recognised only on YouTube\'s own hosts, with an eleven-character id', () => {
  const id = 'dQw4w9WgXcQ'
  expect(youtube(`https://www.youtube.com/watch?v=${id}`)).toEqual({ id, tall: false })
  expect(youtube(`https://youtube.com/watch?v=${id}&t=30s`)).toEqual({ id, tall: false })
  expect(youtube(`https://m.youtube.com/watch?v=${id}`)).toEqual({ id, tall: false })
  expect(youtube(`https://youtu.be/${id}?si=abc`)).toEqual({ id, tall: false })
  expect(youtube(`https://www.youtube.com/embed/${id}`)).toEqual({ id, tall: false })
  expect(youtube(`https://www.youtube.com/shorts/${id}`)).toEqual({ id, tall: true })
  for (const bad of [
    `http://www.youtube.com/watch?v=${id}`, // not https
    `https://www.youtube.com.evil.test/watch?v=${id}`, // a lookalike host
    `https://evil.test/watch?v=${id}`,
    `https://notyoutube.com/watch?v=${id}`,
    `https://user@www.youtube.com/watch?v=${id}`,
    `https://www.youtube.com:8443/watch?v=${id}`,
    'https://www.youtube.com/watch?v=short',
    `https://www.youtube.com/watch?v=${id}extra`,
    `https://www.youtube.com/watch?v=${id.slice(0, 10)}"`,
    `https://www.youtube.com/playlist?list=${id}`,
    `https://www.youtube.com/embed/${id}/more`,
    `https://youtu.be/${id}/more`,
    'https://www.youtube.com/',
    'not an address',
  ])
    expect(youtube(bad)).toBeNull()
})

test('a YouTube link on a line of its own plays in place, from the no-cookie address, and never starts itself', () => {
  const id = 'dQw4w9WgXcQ'
  const bare = html(`Watch this:\n\nhttps://www.youtube.com/watch?v=${id}\n\nThen read on.`)
  const frame = /<iframe[^>]*>/.exec(bare)![0]
  expect(frame).toContain(`src="https://www.youtube-nocookie.com/embed/${id}"`)
  expect(frame).toContain('title="YouTube video"')
  expect(frame).toContain('allowFullScreen=""')
  expect(frame).toContain('loading="lazy"')
  expect(frame).toMatch(/sandbox="[^"]*allow-scripts[^"]*"/)
  expect(frame).toContain('aspect-video')
  expect(frame).not.toMatch(/autoplay/)
  expect(bare.match(/<iframe/g)).toHaveLength(1)
  // A named link alone on its line is the video too, titled with its name. A Short is upright.
  const named = html(`[Keanu interview](https://youtu.be/${id})`)
  expect(named).toContain('title="Keanu interview"')
  expect(html(`https://www.youtube.com/shorts/${id}`)).toContain('aspect-[9/16]')
  // The same holds while the reply is arriving word by word.
  expect(renderToStaticMarkup(<Markdown text={`[Keanu interview](https://youtu.be/${id})`} live />)).toContain('title="Keanu interview"')
  // An inline citation keeps its link and plays below the paragraph.
  const inline = html(`See https://www.youtube.com/watch?v=${id} for more.`)
  expect(inline).toContain('<iframe')
  expect(inline).toContain(`<a href="https://www.youtube.com/watch?v=${id}"`)
  const other = html('https://vimeo.com/12345678901\n\nhttps://www.youtube.com.evil.test/watch?v=dQw4w9WgXcQ')
  expect(other).not.toContain('<iframe')
  expect(other.match(/<a /g)).toHaveLength(2)
})
