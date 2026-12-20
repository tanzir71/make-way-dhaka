import test from 'node:test'
import assert from 'node:assert/strict'
import { Street, clearance } from '../src/sim/traffic.ts'
import { ROAD, DRIVE, FLOW } from '../src/tuning.ts'

// Three straight roads, with one crossing at grade and one deck above them.
function scene({ road = 3, speed = 12, flow = 0.5, path = ROAD[road].halfM / 2 } = {}) {
  const edges = [0, 1, 2].map((k) => ({ c: road, m: 400, l: k === 2 ? 1 : 0 }))
  const city = {
    E: edges,
    point(k, s, out = {}) {
      out.x = k === 1 ? s - 200 : 0
      out.z = k === 1 ? 120 : s
      out.dx = k === 1 ? 1 : 0
      out.dz = k === 1 ? 0 : 1
      return out
    },
    deckY: (k) => (k === 2 ? 7 : 0),
  }
  const t = { plain: () => speed, q: Array(6).fill(flow), seconds: () => 400 / speed, speed: () => speed }
  const street = new Street({ city, edges: [] }, t)
  const v = { edge: 0, at: 100, x: path, z: 100, y: 0, speed: 0, angle: 0, side: -1, inside: 1, level: 0 }
  const hits = []
  const tick = (seconds, siren = true, aboard = false) => {
    for (let n = 0; n < Math.round(seconds / DRIVE.stepS); n++) {
      street.step(
        v,
        siren,
        aboard,
        (b) => hits.push(b),
        () => {},
        () => {},
      )
    }
  }
  const add = (s, lane = 0, d = 0, model = 'car_white') => {
    const k = d >> 1,
      dir = d & 1 ? -1 : 1
    const p = city.point(k, s),
      offset = ((dir * ROAD[road].halfM) / ROAD[road].lanes) * (lane + 0.5)
    const car = {
      d,
      lane,
      s,
      model,
      length: model === 'bus_blue' ? 10 : 5,
      speed,
      x: p.x + p.dz * offset,
      y: city.deckY(k),
      z: p.z - p.dx * offset,
      ry: Math.atan2(dir * p.dx, dir * p.dz),
      offset: 0,
      r: 0.5,
      brakeMps2: 0,
      yaw: 0,
      close: false,
      passed: false,
    }
    street.cars.push(car)
    return car
  }
  return { v, street, add, tick, hits }
}

test('A siren on the way to a pickup opens the lane and holds both directions stopped', () => {
  const { v, add, tick } = scene()
  const left = add(119, 1),
    right = add(119, 2),
    oncoming = add(125, 0, 1),
    far = add(180),
    above = add(119, 0, 4)
  tick(0.2)
  assert.ok(left.speed > 0 && left.speed < 12)
  assert.ok(left.x < 6.75 && right.x > 11.25)
  tick(1.2)
  const stopped = [left, right, oncoming].map((car) => car.s)
  tick(1.5)
  assert.deepEqual(
    [left, right, oncoming].map((car) => car.s),
    stopped,
  )
  for (const car of [left, right, oncoming]) assert.equal(car.speed, 0)
  assert.equal(far.speed, 12)
  assert.equal(above.speed, 12)
  assert.equal(above.offset, 0)
  assert.ok(right.x - left.x >= 2 * FLOW.emptyGapM - 0.001)
  v.z = v.at = 150
  tick(0.4)
  assert.ok(left.speed > 0 && left.speed < 12)
  assert.ok(oncoming.speed > 0)
})

test('A fast bus approaching from behind keeps the rear doors clear', () => {
  const { v, add, tick } = scene({ speed: 20 })
  const bus = add(70, 2, 0, 'bus_blue')
  tick(2)
  assert.equal(bus.speed, 0)
  assert.ok(bus.z + bus.length / 2 <= v.z - FLOW.behindM + 0.1)
  const at = bus.s
  tick(1)
  assert.equal(bus.s, at)
})
test('Traffic resumes on siren off without merging into a van alongside', () => {
  const { v, add, tick } = scene({ path: 2.25 })
  const car = add(115)
  tick(1.5)
  v.at = v.z = car.s
  assert.ok(clearance(v, car) > 0)
  tick(0.6, false)
  assert.ok(clearance(v, car) > 0)
  assert.ok(car.speed > 0)
  tick(3, false)
  assert.equal(car.offset, 0)
  assert.equal(car.speed, 12)
})

test('Patients get an earlier response, and a packed queue leaves room in the ambulance lane', () => {
  const { add, tick } = scene({ speed: 1, flow: 1.1, path: 2.25 })
  const lead = add(141)
  tick(0.4)
  assert.equal(lead.speed, 1)
  tick(0.5, true, true)
  assert.equal(lead.speed, 0)
  const bus = add(118, 0, 0, 'bus_blue')
  tick(1, true, true)
  assert.equal(bus.speed, 0)
  assert.ok(bus.offset >= FLOW.gapM - 0.001)
})

test('Side traffic stops outside the path and a car in the junction clears it', () => {
  const { add, tick, v } = scene()
  const crossing = add(200 + v.x, 0, 2)
  const approaching = add(200 + v.x - 22, 1, 2)
  tick(1.8)
  assert.ok(crossing.x > v.x + 5)
  assert.equal(crossing.speed, 0)
  assert.ok(approaching.x < v.x - 5)
  assert.equal(approaching.speed, 0)
})

test('A stopped car cannot be driven through by a later arrival in its lane', () => {
  const { add, tick } = scene({ speed: 15 })
  const lead = add(130, 0, 1)
  lead.speed = 0
  tick(1.5)
  const next = add(154, 0, 1)
  tick(4)
  assert.ok(Math.abs(next.s - lead.s - (5 + FLOW.queueGapM)) < 0.001)
  assert.equal(next.speed, 0)
  tick(1, false)
  assert.ok(lead.speed > 0 && next.speed > 0)
})

test('Stopped traffic leaves a passable route down each lane at every road width', () => {
  for (const road of Object.keys(ROAD)) {
    const rd = ROAD[road],
      width = rd.halfM / rd.lanes
    for (let lane = 0; lane < rd.lanes; lane++) {
      const { v, add, tick, hits } = scene({ road, path: width * (lane + 0.5), speed: 5, flow: 0.8 })
      const cars = Array.from({ length: rd.lanes }, (_, j) => add(120, j))
      tick(1.6)
      for (const car of cars) assert.equal(car.speed, 0)
      for (let j = 1; j < cars.length; j++) assert.ok(cars[j].x - cars[j - 1].x >= FLOW.sideSpacingM - 0.001)
      for (let z = 100; z < 135; z += 0.2) {
        v.z = v.at = z
        v.speed = 12
        tick(DRIVE.stepS)
        for (const car of cars) assert.ok(clearance(v, car) > 0, 'road ' + road + ' lane ' + lane)
      }
      assert.deepEqual(hits, [])
    }
  }
})
