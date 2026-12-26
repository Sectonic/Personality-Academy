// Draws src/silk.svg, the ribbon behind the pages that are not a chat. Run `bun scripts/silk.ts` after a change.
// One sheet made of fine threads. Each is almost see-through, so light gathers only where the sheet folds and
// the threads lie over one another. That is why every thread has to be a path of its own.
import { writeFileSync } from 'node:fs'

const WIDTH = 1400
const TOP = -140 // Room for the crest. In the app the panel's top edge cuts it off; on the landing page it shows whole.
const FOOT = 460
const THREADS = 110
const SPANS = 10

// The height of thread u (0 to 1 across the sheet) at t (0 to 1 along it).
const thread = (u: number, t: number) => {
  const turn = t * Math.PI * 2
  return 175 + 150 * Math.sin(turn * 0.75 + 0.4 + u * 1.5) * (0.35 + 0.65 * u)
    + 70 * Math.sin(turn * 1.35 + 2.2 - u * 2.6) - 60 * t + u * 40
}

const n = (value: number) => String(+value.toFixed(1))
const step = 1 / SPANS
const paths = Array.from({ length: THREADS }, (_, i) => {
  const at = (t: number) => thread(i / (THREADS - 1), t)
  // A third of a span along the tangent. Evenly spaced, so each point's other handle is the mirror of this one.
  const lean = (t: number) => ((at(t + 1e-4) - at(t - 1e-4)) / 2e-4) * (step / 3)
  const x = (t: number) => n(t * WIDTH)
  let d = `M0 ${n(at(0))}C${x(step / 3)} ${n(at(0) + lean(0))} `
  for (let s = 1; s <= SPANS; s++) {
    const t = s * step
    d += `${s > 1 ? 'S' : ''}${x(t - step / 3)} ${n(at(t) - lean(t))} ${x(t)} ${n(at(t))}`
  }
  return `<path d="${d}"/>`
})

const stops = (list: [offset: number, colour: string, opacity: number][]) =>
  list.map(([offset, colour, opacity]) => `<stop offset="${offset}" stop-color="${colour}" stop-opacity="${opacity}"/>`).join('')
const box = `y="${TOP}" width="${WIDTH}" height="${FOOT - TOP}"`

writeFileSync(new URL('../src/silk.svg', import.meta.url), `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 ${TOP} ${WIDTH} ${FOOT - TOP}" preserveAspectRatio="none"><defs>`
  // Brighter to the sides than in the middle, where the headings are.
  + `<linearGradient id="t" gradientUnits="userSpaceOnUse" x2="${WIDTH}">${stops([[0, '#5b9bff', 0.2], [0.2, '#5b9bff', 0.28], [0.5, '#a3ceff', 0.13], [0.85, '#a3ceff', 0.27], [1, '#a3ceff', 0.12]])}</linearGradient>`
  // Fades from the top of the page down.
  + `<linearGradient id="f" gradientUnits="userSpaceOnUse" x2="0" y2="${FOOT}">${stops([[0.1, '#fff', 1], [0.45, '#fff', 0.7], [1, '#fff', 0]])}</linearGradient>`
  // And clears round the heading and the big field.
  + `<radialGradient id="c" gradientTransform="translate(700 310) scale(520 200)" gradientUnits="userSpaceOnUse" r="1">${stops([[0.35, '#000', 0.9], [1, '#000', 0]])}</radialGradient>`
  + `<mask id="m" maskUnits="userSpaceOnUse" x="0" ${box}><rect ${box} fill="url(#f)"/><rect ${box} fill="url(#c)"/></mask></defs>`
  + `<g fill="none" mask="url(#m)" stroke="url(#t)" stroke-width=".8">${paths.join('')}</g></svg>\n`)
