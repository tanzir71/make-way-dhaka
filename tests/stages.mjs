import { chromium } from 'playwright'
import { preview } from 'vite'
import { makeSaves } from '../src/jobs/save.ts'
import { makeTraffic } from '../src/jobs/traffic.ts'
import { act, newShift } from '../src/jobs/shift.ts'
import { loadCity } from './load.mjs'
import { spawn } from '../src/sim/van.ts'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
mkdirSync('.work', { recursive: true })
const city = loadCity(),
  s = await preview({ preview: { host: '127.0.0.1', port: 0 } }),
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] })
const origin = s.resolvedUrls.local[0]
const errors = []
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  await page.goto(origin)
  await page.waitForSelector('.choices')
  const actOn = (k) =>
    page
      .locator('[data-act="' + k + '"]')
      .first()
      .click()
  const slots = new Map(),
    saves = makeSaves({
      getItem: (k) => slots.get(k),
      setItem: (k, v) => slots.set(k, v),
      removeItem: (k) => slots.delete(k),
    })
  const r = {
    ...newShift({ seed: 'shapla-1822', season: 'winter', at: city.hospitals[4] }),
    logs: [],
    path: [],
    arcs: [],
    siren: false,
  }
  const t = makeTraffic(city, r)
  t.settle(420)
  t.step()
  r.t++
  act.tick(r, city, t)
  const call = r.board[0],
    dest = city.hospitals.find((h) => h.id === call.best)
  act.take(r, call.id)
  async function resumeAt(loc) {
    const p = city.point(loc.edge, loc.at)
    r.at = loc
    r.dest = loc
    r.pose = { ...spawn(city, loc), x: p.x, z: p.z, speed: 0 }
    r.traffic = t.save()
    r.arcs = [loc.edge * 2]
    r.sent = r.t
    r.expected = 1
    saves.saveRun(r)
    await page.goto(origin)
    await page.waitForSelector('.choices')
    await page.evaluate(
      (entries) => {
        localStorage.clear()
        for (const [k, v] of entries) localStorage.setItem(k, v)
      },
      [...slots],
    )
    await page.reload()
    await actOn('resume')
  }
  await resumeAt({ ...call.pick, name: call.area })
  await page.keyboard.down('e')
  await page
    .getByText(/Loading ·/)
    .first()
    .waitFor()
  await page.keyboard.up('e')
  await page.waitForSelector('.doors', { timeout: 45000 })
  await page.screenshot({ path: '.work/hospital.png' })
  console.log('loaded and reached hospital selection')
  await actOn('door:' + city.hospitals.indexOf(dest))
  await actOn('route:0')
  await page.waitForSelector('[data-name="Holding on"]')
  await page.screenshot({ path: '.work/aboard.png' })
  await page.keyboard.press('Escape')
  await page.reload()
  await actOn('resume')
  await page.waitForSelector('[data-name="Holding on"]')
  await page.keyboard.press('Escape')
  const aboard = await page.evaluate(
    () =>
      JSON.parse(
        ['a', 'b']
          .map((k) => JSON.parse(localStorage.getItem('make-way-dhaka.run.' + k)))
          .filter(Boolean)
          .sort((a, b) => b.n - a.n)[0].body,
      ).aboard,
  )
  assert.equal(aboard[0].id, call.people[0].id)
  console.log('occupied van resumed with the same patient')
  act.load(r, call.id)
  r.nextCallAt = 9999
  await resumeAt(dest)
  await page.waitForSelector('.receipt')
  console.log('hospital', await page.locator('#sheet').innerText())
  await page.keyboard.press('Escape')
  r.aboard[0].hold = 1
  r.aboard[0].since = 0
  r.aboard[0].graceFrom = 1
  r.marks = 1
  await page.goto(origin)
  await page.waitForSelector('.choices')
  r.pose.x += 42
  r.dest = dest
  r.t = t.S.t + 0.99
  saves.saveRun(r)
  await page.evaluate(
    (entries) => {
      for (const [k, v] of entries) localStorage.setItem(k, v)
    },
    [...slots],
  )
  await page.reload()
  await actOn('resume')
  await page.waitForSelector('.doctor')
  await actOn('continue')
  await page.waitForSelector('.over')
  await page.screenshot({ path: '.work/shiftEnd.png' })
  console.log('doctor and shift over')
  const noStorage = await browser.newPage()
  await noStorage.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new Error('blocked')
      },
    })
  })
  await noStorage.goto(origin)
  await noStorage.getByText(/cannot be saved/).waitFor()
  await noStorage.locator('[data-act="new"]').click()
  await noStorage.locator('[data-act="begin"]').click()
  await noStorage.waitForSelector('[data-name="Helm"]')
  assert.deepEqual(errors, [])
  console.log('PASS stages and blocked storage')
} finally {
  await browser.close()
  await s.close()
}
