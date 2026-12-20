import { logoSvg } from '../src/server/share-card'
import { refreshTraitCounts } from './trait-counts'
import { db } from '../src/server/db'
await Bun.write(new URL('../public/logo.svg', import.meta.url), logoSvg)
try {
  await refreshTraitCounts()
} finally {
  await db().end()
}
