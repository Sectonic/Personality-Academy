// The card shown when a link to this site is pasted somewhere: 1200 by 630, drawn as plain SVG and
// turned into a picture elsewhere. With a title it is a shared conversation. Without one it is the
// homepage. Everything here is a pure function of its input: no reading, no fetching, no clock.

// The mark, on its own 852 canvas: the hexagon's middle line, the split head, and the book with its
// two open triangles. These are the same shapes as public/logo.svg.
const HEXAGON = 'M413.8 31.9A25.5 25.5 0 0 1 439.2 31.9L765.8 220.4A25.5 25.5 0 0 1 778.5 242.5L778.5 619.5A25.5 25.5 0 0 1 765.8 641.6L439.2 830.1A25.5 25.5 0 0 1 413.8 830.1L87.2 641.6A25.5 25.5 0 0 1 74.5 619.5L74.5 242.5A25.5 25.5 0 0 1 87.3 220.4Z'
const HEAD = 'M346.0 274A80.5 80.5 0 1 0 507.0 274A80.5 80.5 0 1 0 346.0 274ZM459.7 227.1A57.5 57.5 0 0 0 389.6 318.1Z'
const BOOK = 'M230.0 319.5A10 10 0 0 1 245.6 311.2L420.8 431.1A10 10 0 0 0 432.2 431.1L605.8 311.3A10 10 0 0 1 621.5 319.5L621.5 555.2A10 10 0 0 1 616.4 563.9L431.4 668.2A10 10 0 0 1 421.6 668.3L235.1 564.4A10 10 0 0 1 230.0 555.6ZM437.5 456.2A1.5 1.5 0 0 1 438.1 455.0L575.1 360.4A1.5 1.5 0 0 1 577.3 362.4L440.3 604.7A1.5 1.5 0 0 1 437.5 604.0ZM596.2 377.6A1.5 1.5 0 0 1 599.0 378.3L599.0 547.2A1.5 1.5 0 0 1 598.2 548.5L458.4 627.1A1.5 1.5 0 0 1 456.3 625.0Z'

// Text in SVG is markup. Anything from a title that could be read as markup is written out by name,
// and characters that have no place in XML at all are dropped.
const escape = (text: string) =>
  text
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

// SVG does not wrap text, so a title is broken into lines here: by words, each line as long as fits,
// three lines at most, the last one ending in an ellipsis when there was more. Width is judged by
// counting characters, which is close enough for a headline in one bold face.
export function titleLines(title: string, perLine = 26, most = 3): string[] {
  const words = title.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean)
  const lines: string[] = []
  for (let word of words) {
    // A single word longer than a line is cut to fit, so it can never run off the card.
    if (word.length > perLine) word = `${word.slice(0, perLine - 1)}…`
    const last = lines[lines.length - 1]
    if (last !== undefined && `${last} ${word}`.length <= perLine) lines[lines.length - 1] = `${last} ${word}`
    else lines.push(word)
  }
  // Balance short final lines without changing the line count or splitting names into letters.
  if (lines.length <= most) {
    for (let i = lines.length - 1; i > 0; i--) {
      const left = lines[i - 1].split(' ')
      while (left.length > 1) {
        const right = left.at(-1) + ' ' + lines[i]
        if (right.length >= lines[i - 1].length) break
        left.pop()
        lines[i - 1] = left.join(' ')
        lines[i] = right
      }
    }
    return lines
  }
  const kept = lines.slice(0, most)
  const end = kept[most - 1]
  kept[most - 1] = `${end.length > perLine - 1 ? end.slice(0, perLine - 1).trimEnd() : end}…`
  return kept
}

const mark = (x: number, y: number, size: number) =>
  `<g transform="translate(${x} ${y}) scale(${size / 852})"><path d="${HEXAGON}" fill="none" stroke="#a3ceff" stroke-width="23"/><path d="${HEAD}" fill="#eef5ff" fill-rule="evenodd"/><path d="${BOOK}" fill="url(#book)" fill-rule="evenodd"/></g>`

// The horizon is the landing page's own: circles around one far centre, so only their crest shows,
// arching across the card. The same radii and colours as the hero, set a little lower so the brand
// sits in the dark sky above the crest.
const CX = 600
const CY = 1668
// A point on a circle of radius r around that centre, `degrees` clockwise from straight up.
const on = (r: number, degrees: number) => {
  const a = (degrees * Math.PI) / 180
  return `${(CX + r * Math.sin(a)).toFixed(1)} ${(CY - r * Math.cos(a)).toFixed(1)}`
}
// The short bright light that travels along the hero's outer arc, caught at one moment, right of the crest.
const glint = (r: number, from: number, to: number) => `M${on(r, from)}A${r} ${r} 0 0 1 ${on(r, to)}`

export function shareCardSvg(title?: string): string {
  const shared = !!title?.trim()
  const lines = shared ? titleLines(title!) : ['Personality Made Simple']
  // The words are set as large as their longest line allows across the card, up to 90, so a short
  // title fills the card and a long one still fits. The block is centred on the same point either way.
  const longest = Math.max(1, ...lines.map((line) => line.length))
  const size = Math.max(54, Math.min(90, Math.floor(1040 / (longest * 0.56))))
  const lead = Math.round(size * 1.1)
  // Three large lines sit a little lower, so the first clears the arc where it comes down at the sides.
  const top = (lines.length > 2 ? 392 : 372) - ((lines.length - 1) * lead) / 2
  const text = lines.map((line, i) => `<text x="600" y="${top + i * lead}" font-size="${size}" letter-spacing="${(-size * 0.035).toFixed(2)}" fill="#eef5ff">${escape(line)}</text>`).join('')
  const under = top + (lines.length - 1) * lead + 62
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Manrope" font-weight="700">
<defs>
<linearGradient id="sky" x1="0" y1="0" x2="0" y2="630" gradientUnits="userSpaceOnUse"><stop stop-color="#0a1433"/><stop offset="1" stop-color="#050a1c"/></linearGradient>
<radialGradient id="air" cx="600" cy="300" r="620" gradientTransform="translate(0 174) scale(1 0.42)" gradientUnits="userSpaceOnUse"><stop stop-color="#2b55c8" stop-opacity="0.62"/><stop offset="0.5" stop-color="#2b55c8" stop-opacity="0.24"/><stop offset="1" stop-color="#2b55c8" stop-opacity="0"/></radialGradient>
<radialGradient id="warmth" cx="760" cy="250" r="420" gradientTransform="translate(0 145) scale(1 0.42)" gradientUnits="userSpaceOnUse"><stop stop-color="#5b9bff" stop-opacity="0.36"/><stop offset="1" stop-color="#5b9bff" stop-opacity="0"/></radialGradient>
<radialGradient id="fade" cx="600" cy="110" r="760" gradientUnits="userSpaceOnUse"><stop stop-color="#fff"/><stop offset="0.55" stop-color="#fff" stop-opacity="0.78"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>
<linearGradient id="book" x1="426" y1="300" x2="426" y2="671" gradientUnits="userSpaceOnUse"><stop stop-color="#bbdfff"/><stop offset="1" stop-color="#5b9bff"/></linearGradient>
<linearGradient id="streak" x1="690" y1="0" x2="850" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#fff" stop-opacity="0"/><stop offset="0.75" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0.2"/></linearGradient>
<filter id="haze" x="-10%" y="-40%" width="120%" height="220%"><feGaussianBlur stdDeviation="16"/></filter>
<filter id="shine" x="-30%" y="-300%" width="160%" height="700%"><feGaussianBlur stdDeviation="5"/></filter>
<mask id="reach"><rect width="1200" height="630" fill="url(#fade)"/></mask>
</defs>
<rect width="1200" height="630" fill="url(#sky)"/>
<rect width="1200" height="630" fill="url(#air)"/>
<rect width="1200" height="630" fill="url(#warmth)"/>
<g mask="url(#reach)" fill="none">
<g filter="url(#haze)" stroke-width="30">
<circle cx="${CX}" cy="${CY}" r="1500" stroke="#eef5ff" stroke-opacity="0.45" stroke-width="10"/>
<circle cx="${CX}" cy="${CY}" r="1472" stroke="#a3ceff" stroke-opacity="0.6"/>
<circle cx="${CX}" cy="${CY}" r="1438" stroke="#5b9bff" stroke-opacity="0.6"/>
<circle cx="${CX}" cy="${CY}" r="1402" stroke="#2b55c8" stroke-opacity="0.7"/>
<circle cx="${CX}" cy="${CY}" r="1362" stroke="#1a3072" stroke-opacity="0.9" stroke-width="44"/>
</g>
<circle cx="${CX}" cy="${CY}" r="1502" stroke="#eef5ff" stroke-opacity="0.45" stroke-width="1.2"/>
<circle cx="${CX}" cy="${CY}" r="1456" stroke="#a3ceff" stroke-opacity="0.3"/>
<path d="${glint(1502, 3.6, 9.4)}" stroke="#a3ceff" stroke-width="7" stroke-linecap="round" filter="url(#shine)"/>
<path d="${glint(1502, 3.6, 9.4)}" stroke="url(#streak)" stroke-width="2.4" stroke-linecap="round"/>
</g>
${mark(64, 46, 56)}
<text x="134" y="84" font-size="26" letter-spacing="-0.78" fill="#eef5ff">Personality Academy</text>
<g text-anchor="middle">
${text}
<text x="600" y="${under}" font-size="26" letter-spacing="-0.3" fill="#a3ceff">${shared ? 'Shared to you' : 'Unfold the Spectrum of Personality Through a Scientific Perspective'}</text>
</g>
</svg>`
}

export const logoSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 852 852" fill="none">
  <defs>
    <linearGradient id="book" x1="426" y1="300" x2="426" y2="671" gradientUnits="userSpaceOnUse">
      <stop stop-color="#bbdfff"/>
      <stop offset="1" stop-color="#5b9bff"/>
    </linearGradient>
  </defs>
  <path d="${HEXAGON}" stroke="#a3ceff" stroke-width="23"/>
  <path d="${HEAD}" fill="#eef5ff" fill-rule="evenodd"/>
  <path d="${BOOK}" fill="url(#book)" fill-rule="evenodd"/>
</svg>
`
