// Reproducible 60 Hz drives on twenty mapped main road segments. Steering tracks a lane. No city incidents.
import assert from 'node:assert/strict'
import { loadCity } from './load.mjs'
import { spawn, drive } from '../src/sim/van.ts'
import { Street } from '../src/sim/traffic.ts'
import { makeTraffic } from '../src/jobs/traffic.ts'
import { options } from '../src/jobs/routes.ts'
import { DRIVE, ROAD, VIEW } from '../src/tuning.ts'
const city = loadCity(),
  quiet = () => {},
  t = makeTraffic(city, { seed: 'honesty', season: 'winter' })
function travel(k, q, aboard, siren = true) {
  const e = city.E[k],
    from = { edge: k, at: 32 },
    to = { edge: k, at: Math.min(e.m - 32, 492) },
    rd = ROAD[e.c]
  const w = { city, edges: [k], lots: [], obstacles: [], open: (x, z, l) => city.open(x, z, l) > 0.6 }
  t.q.fill(q)
  t.goal.fill(q)
  const street = new Street(w, t),
    v = spawn(city, from),
    plan = options(city, t, from, to, { aboard, siren: Number(siren) })[0]
  const off = (rd.halfM / rd.lanes) * 0.5
  const p = city.point(k, 32)
  v.x = p.x + p.dz * off
  v.z = p.z - p.dx * off
  let s = 0
  for (; s < plan.nowS * 3 + 10; s += DRIVE.stepS) {
    const pt = city.point(k, Math.min(e.m, v.at + Math.max(6, v.speed * 0.8)))
    const a = Math.atan2(pt.x + pt.dz * off - v.x, pt.z - pt.dx * off - v.z) - v.angle
    const steering = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(a), Math.cos(a)) * 3))
    drive(v, w, 1, steering, quiet)
    street.step(v, siren, aboard, quiet, quiet, quiet)
    if (v.at >= to.at || v.edge !== k) break
  }
  return {
    edge: k,
    flow: q,
    siren,
    aboard,
    now: Math.round(plan.nowS),
    actual: Math.round(s),
    error: Math.round(100 * (s / plan.nowS - 1)),
    finished: v.edge === k && v.at >= to.at,
  }
}
const roads = city.E.map((e, k) => k).filter((k) => {
  const e = city.E[k]
  if (e.l || e.c < 2 || e.c > 3 || e.m < 270) return false
  const p = city.point(k, 32),
    q = city.point(k, e.m - 32)
  return Math.hypot(p.x - q.x, p.z - q.z) > 0.99 * (e.m - 64)
})
const sample = roads
  .slice(0, 20)
  .map((k, i) => travel(k, [0.2, 0.45, 0.7, 0.85, 0.95][Math.floor(i / 2) % 5], !!(i % 2)))
console.table(sample)
console.log(
  'within 15%',
  sample.filter((q) => q.finished && Math.abs(q.error) <= 15).length,
  'of',
  sample.length,
)
const silent = travel(roads[0], 1, false, false),
  empty = travel(roads[0], 1, false),
  patient = travel(roads[0], 1, true)
console.log('jam', silent, empty, patient)
assert.ok(silent.finished && empty.actual < silent.actual)
assert.equal(sample.length, 20)
assert.ok(sample.every((q) => q.finished && Math.abs(q.error) <= 15))
assert.ok(empty.finished && patient.finished && patient.actual * 2 < empty.actual)
