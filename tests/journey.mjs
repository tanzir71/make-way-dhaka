import { chromium, firefox, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
mkdirSync('.work', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port: 0 } })
const origin = server.resolvedUrls.local[0]
const device = process.argv[2] || 'desktop',
  phone = device.includes('phone'),
  quick = process.argv.includes('--quick')
const engine = device.includes('firefox') ? firefox : device.includes('webkit') ? webkit : chromium
const opts =
  engine === chromium
    ? { channel: device.includes('edge') ? 'msedge' : 'chrome', args: ['--enable-unsafe-swiftshader'] }
    : {}
const browser = await engine.launch(opts)
const errors = []
try {
  const context = await browser.newContext({
    viewport: phone ? { width: 844, height: 390 } : { width: 1440, height: 810 },
    hasTouch: phone,
  })
  const page = await context.newPage()
  page.setDefaultTimeout(45000)
  page.on('pageerror', (err) => {
    console.log(String(err))
    errors.push(String(err))
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.log(m.text())
    }
  })
  const act = (k) =>
    page
      .locator('[data-act="' + k + '"]')
      .first()
      .click()
  const shot = async (name) => {
    await page.screenshot({ path: '.work/' + device + '-' + name + '.png' })
    assert.ok(
      await page.locator('.mark').evaluate((el) => {
        const r = el.getBoundingClientRect()
        return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.closest('.mark') === el
      }),
    )
  }
  await page.goto(origin)
  await page.waitForSelector('.choices')
  await shot('title')
  await act('map')
  await act('race:0')
  await shot('map')
  await act('back')
  await act('new')
  await shot('setup')
  await page.fill('#seed', 'shapla-1822')
  await act('begin')
  const start = Date.now()
  await page.waitForTimeout(1600)
  if (phone) {
    const r = await page.locator('#go').boundingBox()
    await page.mouse.move(r.x + 20, r.y + 20)
    await page.mouse.down()
  } else await page.keyboard.down('ArrowUp')
  await page.waitForTimeout(2000)
  await shot('drive')
  if (phone) await page.mouse.up()
  else await page.keyboard.up('ArrowUp')
  if (phone) await page.locator('[data-act="siren"]').tap()
  else await page.keyboard.press('h')
  await page.waitForFunction(
    () => document.querySelector('[data-name="Waiting calls"] [data-name^="Triage"]'),
    null,
    { timeout: 35000 },
  )
  if (phone) await page.locator('[data-name="Place sign"]').tap()
  else await page.keyboard.press('Tab')
  await page.waitForSelector('.callback')
  await shot('board')
  await act('take')
  await page.waitForSelector('.roads')
  await shot('roads')
  await act('route:0')
  await page.waitForTimeout(1200)
  await shot('trip')
  if (!quick) {
    await page.keyboard.down('ArrowUp')
    await page.waitForTimeout(3000)
    await page.keyboard.down('ArrowRight')
    await page.waitForTimeout(900)
    await page.keyboard.up('ArrowRight')
    await page.keyboard.up('ArrowUp')
    await page.waitForTimeout(Math.max(0, 60000 - (Date.now() - start)))
  }
  if (phone) await page.locator('[data-act="pause"]').tap()
  else await page.keyboard.press('Escape')
  await page.waitForSelector('.pause')
  await shot('pause')
  const stored = () =>
    page.evaluate(() =>
      JSON.parse(
        ['a', 'b']
          .map((k) => JSON.parse(localStorage.getItem('make-way-dhaka.run.' + k)))
          .filter(Boolean)
          .sort((a, b) => b.n - a.n)[0].body,
      ),
    )
  const before = await stored()
  console.log(device, 'before reload', before.t, before.pose.x, before.pose.z, before.taken, before.score)
  assert.ok(before.taken)
  if ((!quick || process.argv.includes('--offline')) && engine === chromium) {
    await page.getByText('Ready offline', { exact: true }).waitFor()
    assert.ok(await page.evaluate(() => navigator.serviceWorker.controller?.state === 'activated'))
    await context.setOffline(true)
  }
  await page.reload()
  await act('resume')
  await page.waitForSelector('[data-name="Trip"]')
  const after = await stored()
  for (const key of ['pose', 'taken', 'board', 'score', 'arcs']) assert.deepEqual(after[key], before[key])
  assert.equal(after.traffic.q, before.traffic.q)
  await page.keyboard.press('Escape')
  await page.waitForSelector('.pause')
  const download = page.waitForEvent('download')
  await act('share')
  await (await download).saveAs('.work/' + device + '-share.png')
  await act('settings')
  await shot('settings')
  await act('done')
  await act('title')
  await act('credits')
  await shot('credits')
  assert.deepEqual(errors, [])
  console.log('PASS', device, Math.round((Date.now() - start) / 1000), 's')
} finally {
  await browser.close()
  await server.close()
}
