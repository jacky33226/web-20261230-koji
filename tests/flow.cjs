const { chromium } = require('playwright-core')
const fs = require('node:fs')
const assert = require('node:assert/strict')
const base = process.argv[2]
const errors = []
let browser
const act = (page, name) =>
  page
    .locator('[data-act="' + name + '"]:visible')
    .first()
    .click()
const check = async (page) =>
  assert(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        [...document.querySelectorAll('dialog[open]')].every((d) => d.scrollWidth <= d.clientWidth),
    ),
    page.url() + ' ' + JSON.stringify(page.viewportSize()),
  )
async function audit(p) {
  await p.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  const issues = await p.evaluate(async () =>
    (await axe.run()).violations.map((v) => [
      v.id,
      v.nodes.slice(0, 3).map((n) => [n.target, n.failureSummary]),
    ]),
  )
  if (issues.length) {
    console.log(JSON.stringify(issues))
    errors.push(...issues)
  }
}
async function test() {
  browser = await chromium.launch({ channel: 'chrome', headless: true })
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 920 } })
  ctx.setDefaultTimeout(4800)
  ctx.on('page', (p) => p.on('pageerror', (e) => errors.push(e.message)))
  ctx.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url())
  })
  const p = await ctx.newPage()
  const click = (a) => act(p, a)
  const wait = (sel) => p.locator(sel).first().waitFor()
  await p.goto(base)
  await wait('#lang')
  await audit(p)

  assert.equal(await p.locator('.card').count(), 12)
  await p.evaluate(() => Promise.all(Array.from(document.images, (im) => im.decode())))
  assert(await p.evaluate(() => Array.from(document.images).every((im) => im.naturalWidth > 0)))
  for (const width of [320, 390, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 840 })
    for (const [j, lang] of ['zh-Hant', 'en', 'ja'].entries()) {
      await p.selectOption('#lang', String(j))
      assert.equal(await p.getAttribute('html', 'lang'), lang)
      for (const v of ['tables', 'kitchen', 'orders', 'menu']) {
        await p.click('nav a[href="#' + v + '"]')
        await wait('nav a[aria-current][href="#' + v + '"]')
        await check(p)
      }
      await click('dish:0')
      await check(p)
      await p.keyboard.press('Escape')
    }
  }
  await p.reload()
  await wait('#lang')
  assert.equal(await p.getAttribute('html', 'lang'), 'ja')
  await p.selectOption('#lang', '0')
  await p.click('nav a[href="#tables"]')
  await wait('.qr')
  await p.addScriptTag({ path: require.resolve('jsqr') })
  const codes = await p.evaluate(async () =>
    Promise.all(
      [...document.querySelectorAll('.qr svg')].map(async (svg) => {
        const image = new Image()
        image.src =
          'data:image/svg+xml;charset=utf-8,' +
          encodeURIComponent(new XMLSerializer().serializeToString(svg))
        await image.decode()
        const c = document.createElement('canvas')
        c.width = c.height = 490
        const cx = c.getContext('2d')
        cx.drawImage(image, 0, 0, 490, 490)
        return jsQR(cx.getImageData(0, 0, 490, 490).data, 490, 490)?.data
      }),
    ),
  )
  assert.deepEqual(
    codes,
    Array.from({ length: 12 }, (_, i) => base + '?table=' + String(i + 1).padStart(2, '0')),
  )
  console.log('12 QR codes, 3 languages, 5 widths')
  await p.goto(codes[2])
  await wait('#lang')
  assert.match(await p.innerText('.pill'), /03/)
  await p.fill('#query', '鮭魚')
  assert.equal(await p.locator('.card').count(), 1)
  await p.fill('#query', '')
  await click('dish:0')
  await p.check('[value="large"]')
  await p.check('#egg')
  await click('plus:')
  await p.fill('#note', '不加蔥 <i>')
  await click('add')
  await wait('.item')
  assert.match(await p.innerText('.bill h3'), /847/)
  await p.reload()
  await wait('.item')
  assert.match(await p.innerText('.item'), /不加蔥 <i>/)
  await p.click('.item [data-act^="edit:"]')
  await click('minus:')
  await click('add')
  await p.waitForFunction(() => document.querySelector('.bill h3').textContent.includes('424'))
  const q = await ctx.newPage()
  await q.goto(base + '?table=01#kitchen')
  await act(q, 'state')
  await act(q, 'stock:0-0')
  await wait('#tray .bad')
  assert(await p.isDisabled('#tray [data-act="send"]'))
  await act(q, 'stock:0-1')
  await act(q, 'close')
  await click('send')
  await wait('.order')
  await click('void:1')
  await act(q, 'advance:1-0')
  await click('cancel:1')
  await wait('dialog .err:not(:empty)')
  await click('close')
  await act(q, 'advance:1-1')
  await act(q, 'advance:1-2')
  await wait('[data-act="pay"]')
  await click('pay')
  await q.goto(codes[2])
  await act(q, 'dish:2')
  await act(q, 'add')
  await act(q, 'send')
  await q.waitForSelector('[data-act="void:2"]')
  await click('confirm')
  await wait('dialog .err:not(:empty)')
  await click('close')
  await click('void:2')
  await click('cancel:2')
  await click('pay')
  await click('confirm')
  await wait('.receipt [data-act="print"]')
  assert.match(await p.innerText('.receipt'), /424/)
  await p.reload()
  await wait('.s4')
  assert.equal(await p.locator('.s4').count(), 1)
  assert.equal(await p.locator('.s5').count(), 1)
  await p.goto(base + '?table=01#orders')
  await wait('.small')
  assert.equal(await p.locator('.order').count(), 0)
  await p.goto(codes[2])
  await p.setViewportSize({ width: 320, height: 680 })
  await Promise.all(
    [p, q].map(async (page, j) => {
      await page.click('nav a[href="#menu"]')
      await act(page, 'dish:' + (j + 4))
      await act(page, 'add')
    }),
  )
  await p.waitForFunction(() => document.querySelectorAll('#tray .item').length === 2)
  await click('cart')
  await check(p)
  await click('send')
  await wait('.s0')
  assert.equal(await p.locator('article:has(.s0) .orderline').count(), 2)
  await audit(p)
  console.log(
    'edit, sold-out, stale cancel, checkout conflict, receipt, reload, isolation, concurrent tray and mobile',
  )

  assert.deepEqual(errors, [])
  console.log('PASS', base)
}
test()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => browser?.close())
