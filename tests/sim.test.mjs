import test from 'node:test'
import assert from 'node:assert/strict'
import { makeStreets } from '../src/world/world.js'
import { loadCity } from './load.mjs'
import { spawn, drive } from '../src/sim/van.ts'
import { clearance, Street } from '../src/sim/traffic.ts'
import { act, newShift, rightOfWay } from '../src/jobs/shift.ts'
import { makeTraffic } from '../src/jobs/traffic.ts'
import { makeSaves } from '../src/jobs/save.ts'
import { LIMITS, ROAD, DRIVE } from '../src/tuning.ts'
const c = loadCity(),
  h = c.hospitals[4]
const world = { city: c, obstacles: [], lots: [], open: (x, z, l) => c.open(x, z, l) > 0.7 }
const ready = () => newShift({ seed: 'cha-2112', season: 'winter', at: h })
test('Accelerates along the left side, brakes, then reverses', () => {
  const v = spawn(c, h),
    bumps = new Set()
  for (let i = 0; i < 270; i++) drive(v, world, 1, 0, (b) => bumps.add(b))
  assert.ok(v.at > h.at)
  assert.equal(v.side, -1)
  assert.ok(Math.abs(v.speed - ROAD[c.E[h.edge].c].freeMps * 0.9) < 0.1)
  for (let i = 0; i < 300; i++) drive(v, world, -1, 0, (b) => bumps.add(b))
  assert.equal(v.speed, -DRIVE.reverseMps)
  assert.ok(bumps.has('brake'))
})
test('The verge slides the van and a solid wall blocks forward motion', () => {
  const v = spawn(c, h),
    x = v.x,
    z = v.z
  const obstacles = [
    { x: x + Math.sin(v.angle) * 6, z: z + Math.cos(v.angle) * 6, ry: v.angle, solid: [20, 2] },
  ]
  for (let i = 0; i < 300; i++) drive(v, { ...world, obstacles }, 1, 0, () => {})
  assert.ok(Math.hypot(v.x - x, v.z - z) < 6)
})
test('Contact, close pass and clear separation are distinct', () => {
  const car = { x: 0, z: 0, ry: 0, length: 5, model: 'car_white' }
  const v = { x: 0, z: 0, angle: 0 }
  assert.ok(clearance(v, car) < 0)
  v.x = 2.7
  assert.ok(clearance(v, car) > 0 && clearance(v, car) < 1)
  v.x = 4
  assert.ok(clearance(v, car) > 1)
})
test('An empty van with a flat can be pushed, reverse, get credit and repair', () => {
  const r = ready()
  r.money = 0
  r.needs.fuel = 0
  act.puncture(r, true)
  act.wear(r, 0, 230)
  assert.equal(r.needs.tyre, 0)
  assert.equal(act.handling(r).mps, 1.6)
  const v = spawn(c, h)
  for (let i = 0; i < 150; i++) drive(v, world, 1, 0, () => {}, act.handling(r).mps)
  assert.ok(v.at > h.at)
  act.credit(r)
  assert.ok(r.needs.fuel >= 1 / 3 && r.money < 0)
  assert.ok(act.spare(r))
  assert.equal(r.needs.tyre, 1)
})
test('An empty van with a flat tyre can leave a goli and reach a mapped pump on credit', () => {
  const r = ready()
  r.money = 0
  r.needs.fuel = 0
  r.needs.tyre = 0
  r.spares = 0
  const from = { edge: 1163, at: c.E[1163].m - 45 },
    pump = c.pumps.find((q) => q.edge === 1180)
  const street = makeStreets(c),
    v = spawn(c, from)
  const fuel = street.places.find((p) => p.h === pump),
    bay = c.point(pump.edge, pump.at)
  assert.equal(c.E[from.edge].c, 6)
  const path = []
  for (let s = from.at; s < c.E[from.edge].m; s += 2) path.push(c.point(from.edge, s))
  for (let s = 0; s <= pump.at; s += 2) path.push(c.point(pump.edge, s))
  let index = 0
  for (let i = 0; i < 60 * 130 && index < path.length - 1; i++) {
    const target = path[index]
    if (Math.hypot(target.x - v.x, target.z - v.z) < 4) {
      index++
      continue
    }
    const a = Math.atan2(target.x - v.x, target.z - v.z) - v.angle
    const handling = act.handling(r)
    const steer = Math.max(-1, Math.min(1, -Math.atan2(Math.sin(a), Math.cos(a)) * 2.5 - handling.pull))
    drive(v, world, 1, steer + handling.pull, () => {}, handling.mps, handling.turn, handling.speed)
  }
  assert.ok(Math.hypot(v.x - bay.x, v.z - bay.z) < fuel.off + 2)
  assert.equal(r.needs.fuel, 0)
  act.credit(r)
  assert.ok(r.needs.fuel > 0 && r.money < 0)
})
test('Blocked storage stays playable and alternating slots recover', () => {
  const s = makeSaves({
    setItem() {
      throw Error('blocked')
    },
  })
  assert.equal(s.persistent, false)
  s.saveRun(ready())
  assert.equal(s.loadRun().seed, 'cha-2112')
  const slots = new Map(),
    store = makeSaves({
      setItem: (k, v) => slots.set(k, v),
      getItem: (k) => slots.get(k),
      removeItem: (k) => slots.delete(k),
    })
  const r = ready()
  r.score = 70
  store.saveRun(r)
  r.score = 90
  store.saveRun(r)
  slots.set('make-way-dhaka.run.b', 'broken')
  assert.equal(store.loadRun().score, 70)
  assert.equal(store.importAll('broken').ok, false)
})
test('Traffic, pose and an occupied van resume together', () => {
  const r = ready(),
    t = makeTraffic(c, r)
  t.settle(r.t)
  r.t++
  act.tick(r, c, t)
  const call = r.board[0]
  act.take(r, call.id)
  act.load(r, call.id)
  r.traffic = t.save()
  r.pose = spawn(c, h)
  const s = makeSaves()
  s.saveRun(r)
  const saved = s.loadRun()
  for (const k of ['aboard', 'pose', 'traffic', 'score']) assert.deepEqual(saved[k], r[k])
})
test('Three expired patients receive doctor handovers after grace', () => {
  const r = ready(),
    t = makeTraffic(c, r)
  r.nextCallAt = Infinity
  for (let i = 0; i < 3; i++) {
    const p = { id: String(i), hold: 60, since: 0, vital: 1, cond: 'heart' }
    r.aboard.push(p)
    assert.ok(rightOfWay(r))
    assert.equal(act.tick(r, c, t).length, 0)
    r.t += 5
    const msg = act.tick(r, c, t)
    assert.equal(msg[0].type, 'handover')
    act.handover(r, p.id, 'Dhaka')
    assert.equal(r.marks, 2 - i)
    assert.equal(r.aboard.length, 0)
  }
  assert.equal(r.over.place, 'Dhaka')
})
test('The roadside warning gives three seconds at every road speed, including an early spawn', () => {
  const quiet = () => {},
    t = makeTraffic(c, ready())
  for (const road of Object.values(ROAD)) {
    const roadTest = (distance, expect) => {
      const v = { ...spawn(c, h), x: 0, z: 0, angle: 0, speed: road.freeMps, level: 0 }
      const street = new Street({ ...world, edges: [] }, t)
      street.hazards.push({
        x: 0,
        z: distance,
        kind: 'pothole',
        ry: 0,
        hit: false,
        halfM: 2,
        edge: v.edge,
        visibleS: 0,
      })
      let warned = null,
        bumped = null
      for (let i = 0; v.z < distance + 3; i++) {
        street.step(v, false, false, () => (bumped = i), quiet, quiet)
        if (street.warning && warned === null) warned = i
        v.z += v.speed * DRIVE.stepS
      }
      assert.ok(warned !== null)
      assert.equal(bumped !== null, expect)
      if (expect) assert.ok((bumped - warned) * DRIVE.stepS >= LIMITS.warnS)
    }
    roadTest(130, true)
    roadTest(9, false)
  }
})
test('The siren cuts a jam traversal by more than half in the routing model', () => {
  const t = makeTraffic(c, ready()),
    d = h.edge * 2
  t.q[d] = 1
  assert.ok(t.speed(d, { aboard: true }) > 2 * t.speed(d, { aboard: false }))
})
