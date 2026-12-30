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

  // Block a readwrite transaction long enough to change URL after clicking.
  const delay = () =>
    q.evaluate(
      () =>
        new Promise((resolve, reject) => {
          const r = indexedDB.open('koji.demo.v1')
          r.onerror = () => reject(r.error)
          r.onsuccess = () => {
            const tx = r.result.transaction('data', 'readonly')
            const start = performance.now()
            function keepReading() {
              const request = tx.objectStore('data').get('main')
              request.onsuccess = () => {
                resolve(true)
                if (performance.now() - start < 900) keepReading()
              }
            }
            tx.oncomplete = () => r.result.close()
            keepReading()
          }
        }),
    )
  const state = () =>
    q.evaluate(
      () =>
        new Promise((resolve) => {
          const r = indexedDB.open('koji.demo.v1')
          r.onsuccess = () => {
            const request = r.result.transaction('data').objectStore('data').get('main')
            request.onsuccess = () => {
              resolve(request.result)
              r.result.close()
            }
          }
        }),
    )
  await p.setViewportSize({ width: 1440, height: 900 })
  await p.goto(codes[2])
  const original = (await state()).carts['03']
  const switchSeat = async () => {
    await click('switch')
    await click('go:08')
  }
  const slow = async (action) => {
    await delay()
    await click(action)
    await p.goBack()
    await p.waitForURL(codes[2])
    const s = await state()
    assert.deepEqual(s.carts['03'], original)
    assert.equal(await p.locator('dialog[open]').count(), 0)
    assert.equal(p.url(), codes[2])
    return s
  }
  await switchSeat()
  await click('dish:1')
  await p.fill('#note', 'Only 08')
  const steps = async (selector) => {
    await p.locator(selector + ' [data-act^="plus:"]').focus()
    await p.keyboard.press('Space')
    await p.keyboard.press('Space')
    await p.waitForFunction((s) => document.querySelector(s + ' b').textContent === '3', selector)
    await p.locator(selector + ' [data-act^="minus:"]').focus()
    await p.keyboard.press('Space')
    await p.keyboard.press('Space')
    await p.waitForFunction((s) => document.querySelector(s + ' b').textContent === '1', selector)
    assert(await p.isDisabled(selector + ' [data-act^="minus:"]'))
  }
  await steps('#qty')
  for (let j = 1; j < 20; j++) await p.keyboard.press('Space')
  assert.equal(await p.innerText('#qty b'), '20')
  assert(await p.isDisabled('#qty [data-act^="plus:"]'))
  for (let j = 1; j < 20; j++) await p.keyboard.press('Space')
  const s = await slow('add')
  assert.deepEqual(
    s.carts['08'].map((l) => l.note),
    ['Only 08'],
  )
  await switchSeat()
  await steps('#tray .stepper')
  await p.setViewportSize({ width: 390, height: 820 })
  await click('cart')
  await steps('dialog .stepper')
  await click('close')
  await p.setViewportSize({ width: 1440, height: 900 })
  const sent = await slow('send')
  const order = sent.orders[0]
  assert.equal(order.table, '08')
  await q.goto(base + '#kitchen')
  for (const stage of [0, 1, 2]) await act(q, 'advance:' + order.id + '-' + stage)
  await p.click('nav a[href="#orders"]')
  await p.goBack()
  await wait('#query')
  await p.evaluate(() => history.pushState(null, '', '?table=08#orders'))
  await p.evaluate(() => window.dispatchEvent(new PopStateEvent('popstate')))
  await click('pay')
  const paid = await slow('confirm')
  assert.equal(paid.orders[0].stage, 4)
  await p.goto(base + '?table=01#orders')
  for (const view of ['orders', 'kitchen', 'tables']) {
    await p.click('nav a[href="#' + view + '"]')
    await p.click('nav a[href="#menu"]')
    await p.fill('#query', 'beef')
    await p.goBack()
    await wait('nav [href="#' + view + '"][aria-current]')
  }
  for (const lang of ['0', '1', '2']) {
    await q.selectOption('#lang', lang)
    await act(q, 'state')
    const controls = q.locator('#supply button')
    for (const button of await controls.all()) {
      const name = await button.getAttribute('aria-label')
      assert(name.includes(await button.innerText()))
      assert(name.includes(await button.evaluate((b) => b.previousElementSibling.textContent)))
    }
    await act(q, 'stock:0-0')
    const sold = q.locator('[data-act="stock:0-1"]')
    assert((await sold.getAttribute('aria-label')).includes(await sold.innerText()))
    await act(q, 'stock:0-1')
    await act(q, 'close')
  }
  console.log('delayed add, order and checkout plus navigation, stepper keyboard and trilingual names')
  const retryPage = await ctx.newPage()
  await retryPage.addInitScript(() => {
    const failures = Number(sessionStorage.getItem('failures') ?? '2')
    if (failures > 0) {
      sessionStorage.setItem('failures', String(failures - 1))
      indexedDB.open = () => {
        throw Error('blocked')
      }
    }
  })
  await retryPage.goto(base)
  for (const remaining of ['1', '0']) {
    await retryPage.waitForSelector('[data-act=retry]')
    assert.equal(await retryPage.evaluate(() => sessionStorage.getItem('failures')), remaining)
    await Promise.all([retryPage.waitForEvent('load'), act(retryPage, 'retry')])
  }
  await retryPage.waitForSelector('#lang')
  console.log('manual recovery after two failed storage initializations')
  assert.equal(await retryPage.locator('.card').count(), 12)
  assert.deepEqual(errors, [])
  console.log('PASS', base)
}
test()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => browser?.close())
