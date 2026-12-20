import { loadCity } from './load.mjs'
import { makeTraffic } from '../src/jobs/traffic.ts'
import { makeCall, heatAt } from '../src/jobs/calls.ts'
import { SEASONS } from '../src/jobs/events.ts'
import { act, newShift } from '../src/jobs/shift.ts'
import assert from 'node:assert/strict'
const city = loadCity()
for (const season of SEASONS) {
  const seed = 'continuous-' + season
  const run = newShift({ seed, season, at: city.hospitals[4] })
  const traffic = makeTraffic(city, run)
  traffic.settle(run.t)
  // Dispatch stress run. Immediately take each call, relocate to its recommended door and advance the traffic.
  // This isolates lack of a route from losing a shift after three handovers.
  let received = 0,
    retries = 0
  for (let i = 0; received < 200 && i < 260; i++) {
    run.t = traffic.S.t
    run.nextCallAt = run.t
    traffic.setSeason(season, heatAt(run.n))
    const ring = act.tick(run, city, traffic).find((x) => x.type === 'ring')
    if (ring) {
      const call = ring.call
      const dest = call.home || city.hospitals.find((h) => h.id === call.best)
      assert.ok(city.way(run.at, call.pick, (d) => traffic.seconds(d)))
      assert.ok(city.way(call.pick, dest, (d) => traffic.seconds(d, { aboard: true })))
      run.at = dest
      run.board = []
      received++
    } else retries++
    for (let m = 0; m < 24; m++) traffic.step()
  }
  console.log(season, received, 'routable calls,', retries, 'empty draws')
  assert.equal(received, 200)
}
