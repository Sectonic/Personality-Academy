import { initWasm, Resvg } from '@resvg/resvg-wasm'
import { logoSvg } from '../src/server/share-card'
import { refreshTraitCounts } from './trait-counts'
import { db } from '../src/server/db'
await Bun.write(new URL('../public/logo.svg', import.meta.url), logoSvg)
// Mail clients that block SVG can display the same mark at double resolution.
await initWasm(await Bun.file(new URL(import.meta.resolve('@resvg/resvg-wasm/index_bg.wasm'))).arrayBuffer())
const mark = new Resvg(logoSvg, { fitTo: { mode: 'width', value: 120 } })
const png = mark.render()
try {
  await Bun.write(new URL('../public/logo.png', import.meta.url), png.asPng())
} finally {
  png.free()
  mark.free()
}
try {
  await refreshTraitCounts()
} finally {
  await db().end()
}
