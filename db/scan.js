// Run with aside repl --account <signed-in profile> --file db/scan.js
const p = await openTab('https://www.objectivepersonality.com/celebrity-archive')
await p.waitForTimeout(4200)
const rows = await p.evaluate(async () => {
  const cards = () => [...document.querySelectorAll('.wixui-repeater__item[role=listitem][id^="comp-lphopte2__"]')]
  const arrow = (text) => [...document.querySelectorAll('button')].find((b) => b.innerText.trim() === text)
  if (!arrow('<')?.disabled || !arrow('>')) throw Error('Expected first page')
  const seen = new Set(),
    out = []
  for (let page = 1; page <= 100; page++) {
    const entries = cards().map((card) => {
      const data = [...card.querySelectorAll('[data-image-info]')].map((el) => JSON.parse(el.dataset.imageInfo).imageData)
      return {
        id: card.id.split('__')[1],
        page,
        text: card.innerText.trim(),
        image: data[0]?.uri ?? null,
        links: [...card.querySelectorAll('a[href]')].map((el) => el.href),
      }
    })
    if (!entries.length || (!arrow('>').disabled && entries.length !== 48)) throw Error('Partial page ' + page)
    for (const row of entries) {
      if (!row.text || seen.has(row.id)) throw Error('Missing text or duplicate ID on ' + page)
      seen.add(row.id)
      out.push(row)
    }
    if (arrow('>').disabled) return out
    arrow('>').click()
    for (let i = 0; i < 100 && (!cards().length || seen.has(cards()[0].id.split('__')[1])); i++)
      await new Promise((r) => setTimeout(r, 100))
    await new Promise((r) => setTimeout(r, 550))
  }
  throw Error('Missing final page')
})
console.log(JSON.stringify(rows))
