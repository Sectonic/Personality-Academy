import { db } from '../src/server/db'

const sql = db()
try {
  const schema = await Bun.file(new URL('./schema.sql', import.meta.url)).text()
  await sql.begin(async (tx) => {
    await tx.unsafe(schema)
  })
} finally {
  await sql.end()
}
