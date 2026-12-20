import { Resvg, initWasm } from '@resvg/resvg-wasm'
import wasm from '@resvg/resvg-wasm/index_bg.wasm?url&inline'
import font from '@expo-google-fonts/manrope/700Bold/Manrope_700Bold.ttf?url&inline'
import { shareCardSvg } from './share-card'

// Vite reloads this module while the external renderer stays initialized.
const runtime = globalThis as typeof globalThis & { paRenderer?: Promise<void> }
let home: Uint8Array<ArrayBuffer> | undefined

export async function render(title?: string) {
  if (!title && home) return home
  await (runtime.paRenderer ??= initWasm(Buffer.from(wasm.split(',')[1], 'base64')))
  const card = new Resvg(shareCardSvg(title), {
    font: {
      fontBuffers: [Buffer.from(font.split(',')[1], 'base64')],
      defaultFontFamily: 'Manrope',
    },
  })
  try {
    const image = card.render()
    try {
      const bytes = new Uint8Array(image.asPng())
      if (!title) home = bytes
      return bytes
    } finally { image.free() }
  } finally { card.free() }
}
