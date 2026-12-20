import { FLOW as F, ROAD, MIX, LONG, DRIVE, VERGE_M, LIMITS } from '../tuning'
import type { Chunks } from '../world/chunks'
import { hash } from '../world/world.js'
import { roadside, ROADSIDE } from '../jobs/events'
import type { makeTraffic } from '../jobs/traffic'
import type { Van, Bump } from './van'
export type Traffic = ReturnType<typeof makeTraffic>
export type Add = (
  name: string,
  x: number,
  y: number,
  z: number,
  angle?: number,
  s?: number,
  rx?: number,
) => void
type Car = {
  d: number
  lane: number
  s: number
  model: string
  length: number
  speed: number
  x: number
  z: number
  y: number
  ry: number
  offset: number
  r: number
  close: boolean
  passed: boolean
  brakeMps2: number
  yaw: number
}
type Hazard = {
  visibleS: number
  x: number
  z: number
  edge: number
  ry: number
  kind: string
  halfM: number
  s: number
  hit: boolean
}
const names: Record<string, string> = {
  breaker: 'barrier',
  pothole: 'pothole',
  manhole: 'open_manhole',
  nails: 'broken_glass',
  bus_scrum: 'bus_red',
  rickshaws: 'rickshaw',
  parked: 'car_blue',
  vendor: 'veg_van',
  sand: 'sand_pile',
  goats: 'goat',
  puddle: 'pothole',
  branches: 'tree_down',
  cow: 'cow',
}
const folk = [
  'man_lungi',
  'man_shirt',
  'man_old',
  'woman_sari',
  'woman_sari2',
  'woman_hijab',
  'girl_school',
  'worker',
  'boy',
]
export function clearance(v: Van, car: Car, half = 1.17) {
  const x = v.x - car.x,
    z = v.z - car.z,
    a = Math.sin(car.ry),
    b = Math.cos(car.ry),
    r = v.angle - car.ry,
    w = car.model === 'motorbike' ? 0.42 : car.length < 4 ? 0.76 : car.length > 7 ? 1.26 : 1
  return Math.max(
    Math.abs(x * b - z * a) - w - half - 1.15 * Math.abs(Math.sin(r)),
    Math.abs(x * a + z * b) - car.length * 0.5 - half - 1.15 * Math.abs(Math.cos(r)),
  )
}
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n))
const laneOrder = (a: Car, b: Car) => a.d - b.d || a.lane - b.lane || (a.d & 1 ? b.s - a.s : a.s - b.s)

// Distances run from the divider to the left kerb in each driver's direction.
// Pack each group from the ambulance outwards, leaving room for the next lane.
function pullAside(car: Car, roadClass: number, pathM: number, baseM: number, gapM: number) {
  const road = ROAD[roadClass],
    width = road.halfM / road.lanes
  const inside = F.laneMarginM
  const outside = road.halfM - F.laneMarginM + Math.min(VERGE_M[roadClass], F.shoulderM)
  const bias = pathM <= road.halfM / 2 ? -F.splitBiasM : F.splitBiasM
  const split = clamp(Math.round((pathM + bias) / width), 0, road.lanes)
  const target =
    car.lane < split
      ? Math.min(baseM - F.pullAsideM, pathM - gapM - (split - car.lane - 1) * F.sideSpacingM)
      : Math.max(baseM + F.pullAsideM, pathM + gapM + (car.lane - split) * F.sideSpacingM)
  return (
    clamp(
      target,
      inside + car.lane * F.sideSpacingM,
      outside - (road.lanes - car.lane - 1) * F.sideSpacingM,
    ) - baseM
  )
}
export class Street {
  cars: Car[] = []
  pool: Car[] = []
  hazards: Hazard[] = []
  people: { x: number; z: number; ry: number; name: string; walk: number; h: number; yielded: boolean }[] = []
  warning = ''
  private readonly pos = { x: 0, z: 0, dx: 0, dz: 0 }
  private readonly driver = { siren: 0, aboard: false }
  private orderedCount = 0
  private refreshX = Infinity
  private refreshZ = Infinity
  age = 0
  refresh = 0
  hour = -1
  key = -1
  constructor(
    public w: Chunks,
    public t: Traffic,
  ) {}
  clearRoads(arcs: number[]) {
    this.orderedCount = 0
    const held = new Set(arcs.map((d) => d >> 1))
    this.cars = this.cars.filter((a) => {
      if (!held.has(a.d >> 1)) return true
      this.pool.push(a)
      return false
    })
  }
  populate(v: Van) {
    const c = this.w.city,
      t = this.t,
      hour = Math.floor(t.S.t / 60),
      initial = this.key < 0
    const fresh =
      hour !== this.hour ||
      this.key !== this.w.edges[0] ||
      Math.hypot(v.x - this.refreshX, v.z - this.refreshZ) > F.refreshM
    const clearM = ROAD[1].freeMps * LIMITS.warnS + F.warnMarginM
    if (fresh) {
      this.refreshX = v.x
      this.refreshZ = v.z
      this.hour = hour
      this.key = this.w.edges[0]
      this.people.length = 0
      this.hazards = this.hazards.filter((h) => Math.hypot(h.x - v.x, h.z - v.z) < clearM)
    }
    for (const k of this.w.edges) {
      const e = c.E[k],
        rd = ROAD[e.c],
        lw = rd.halfM / rd.lanes
      if (t.S.held?.edges.includes(k)) continue
      if (fresh && !e.l) {
        for (const h of roadside(c, t.S.seed, k, hour, t.S.season, t.S.heat)) {
          const p = c.point(k, h.s),
            x = p.x - p.dz * h.across,
            z = p.z + p.dx * h.across
          if (Math.hypot(v.x - x, v.z - z) < (initial ? 14 : clearM)) continue
          this.hazards.push({ ...h, visibleS: 0, x, z, edge: k, ry: Math.atan2(p.dx, p.dz), hit: false })
        }
        for (let s = 4; s < e.m; s += 7) {
          const p = c.point(k, s),
            r = hash(k, s, 3),
            walk = s === 18 && e.c <= 5 ? F.walkMps : 0,
            off = walk ? 0 : (r < 0.5 ? -1 : 1) * (rd.halfM + 1.4)
          if (Math.abs(v.x - p.x) + Math.abs(v.z - p.z) > 240) continue
          for (let j = 0; j < (walk ? 3 : 1); j++)
            this.people.push({
              x: p.x - p.dz * off + p.dx * j,
              z: p.z + p.dx * off + p.dz * j,
              ry: Math.atan2(p.dx, p.dz),
              name: folk[Math.floor(r * 123 + j) % folk.length],
              walk,
              h: rd.halfM + 1,
              yielded: false,
            })
        }
      }
      for (let dir = 0; dir < 2; dir++)
        for (let lane = 0; lane < rd.lanes; lane++) {
          const d = k * 2 + dir,
            q = t.q[d],
            sign = dir ? -1 : 1
          let s = 4 + hash(d, lane) * 10
          while (s < e.m - 2) {
            const at = dir ? e.m - s : s,
              r = hash(d, Math.round(s), lane + 17),
              p = c.point(k, at),
              off = -sign * (lw * (lane + 0.5) + (r - 0.5) * 0.65)
            const x = p.x - p.dz * off,
              z = p.z + p.dx * off,
              dist = Math.hypot(x - v.x, z - v.z)
            const mix = MIX[e.c <= 3 ? 2 : e.c]
            let weight = 0
            for (const row of mix) weight += row[1]
            weight *= hash(d, Math.round(at), lane + 9)
            let model = mix[0][0]
            for (const row of mix)
              if ((weight -= row[1]) <= 0) {
                model = row[0]
                break
              }
            if (t.S.t % 1440 > 1260 && e.c <= 3 && r > 0.83) model = 'truck'
            const length = LONG[model]
            s += length + Math.max(F.queueGapM, (1 - q) ** 2 * 90 * (0.4 + r))
            if (
              dist > F.spawnM ||
              dist < (initial ? 14 : 90) ||
              this.cars.length >= F.capacity ||
              r > q * 1.25 + 0.05
            )
              continue
            if (
              this.cars.some(
                (a) =>
                  a.d === d &&
                  a.lane === lane &&
                  Math.abs(a.s - at) < (a.length + length) * 0.5 + F.queueGapM,
              )
            )
              continue
            const car = this.pool.pop() || ({} as Car)
            Object.assign(car, {
              d,
              lane,
              s: at,
              model,
              length,
              x,
              z,
              y: c.deckY(k, at),
              ry: Math.atan2(p.dx, p.dz) + dir * Math.PI,
              offset: 0,
              r,
              close: false,
              passed: false,
              brakeMps2: 0,
              yaw: 0,
              speed: t.plain(d),
            })
            this.cars.push(car)
          }
        }
    }
  }
  // Follow a connected road, favouring straight continuations of the same street.
  private nextArc(car: Car) {
    const c = this.w.city,
      e = c.E[car.d >> 1],
      dx = Math.sin(car.ry),
      dz = Math.cos(car.ry)
    let best = -1,
      score = -Infinity
    for (const d of c.out[c.head(car.d)]) {
      const k = d >> 1,
        n = c.E[k]
      if (k === car.d >> 1 || !this.w.edges.includes(k) || this.t.S.held?.edges.includes(k)) continue
      if (n.c === 6 && car.length > 3.5) continue
      const p = c.point(k, d & 1 ? n.m : 0, this.pos)
      const value =
        (d & 1 ? -1 : 1) * (p.dx * dx + p.dz * dz) +
        (e.n && e.n === n.n ? 0.6 : 0) -
        Math.abs(e.c - n.c) * 0.2
      if (value > score) {
        score = value
        best = d
      }
    }
    if (best < 0) return false
    const next = c.E[best >> 1],
      lane = Math.min(car.lane, ROAD[next.c].lanes - 1)
    const s = best & 1 ? next.m - 0.01 : 0.01
    for (const other of this.cars)
      if (
        other.d === best &&
        other.lane === lane &&
        Math.abs(other.s - s) < (car.length + other.length) * 0.5 + F.queueGapM
      ) {
        car.s = car.d & 1 ? 0.01 : e.m - 0.01
        car.speed = 0
        return true
      }
    car.d = best
    car.s = s
    car.lane = lane
    car.offset = 0
    car.yaw = 0
    return true
  }
  private updateLanes(v: Van) {
    let reorder = this.orderedCount !== this.cars.length
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i]
      if ((car.x - v.x) ** 2 + (car.z - v.z) ** 2 <= F.despawnM ** 2) {
        if (car.s > 0 && car.s < this.w.city.E[car.d >> 1].m) continue
        reorder = true
        if (this.nextArc(car)) continue
      }
      this.pool.push(car)
      this.cars[i] = this.cars[this.cars.length - 1]
      this.cars.pop()
      reorder = true
    }
    // Cars cannot overtake in their own lane. Only insertions and exits change the order.
    if (reorder) {
      this.cars.sort(laneOrder)
      this.orderedCount = this.cars.length
    }
  }

  step(
    v: Van,
    siren: boolean,
    aboard: boolean,
    bump: (b: Bump, tyre?: number) => void,
    near: (gap: number) => void,
    scare: () => void,
    half = 1.17,
    strength = 1,
  ) {
    const dt = DRIVE.stepS,
      c = this.w.city,
      t = this.t
    this.age += dt
    this.refresh -= dt
    if (this.refresh <= 0 && this.w.edges.length) {
      this.populate(v)
      this.refresh = F.refreshS
    }
    this.updateLanes(v)
    const a = Math.sin(v.angle),
      b = Math.cos(v.angle)
    const centre = c.point(v.edge, v.at, this.pos)
    const vanLeftM = (v.x - centre.x) * centre.dz - (v.z - centre.z) * centre.dx
    const radius = F.partM + Math.max(0, v.speed) * F.approachS + (aboard ? F.priorityLeadM : 0)
    const gapM = Math.min(F.maxGapM, (aboard ? F.gapM : F.emptyGapM) * strength)
    this.driver.aboard = aboard
    this.driver.siren = siren ? strength : 0
    let leader: Car | undefined
    let speedLimit = Infinity
    for (let i = this.cars.length - 1; i >= 0; i--) {
      const car = this.cars[i]
      const dx = car.x - v.x,
        dz = car.z - v.z,
        d2 = dx * dx + dz * dz
      const ahead = dx * a + dz * b,
        across = dx * b - dz * a
      const k = car.d >> 1,
        e = c.E[k],
        rd = ROAD[e.c],
        sign = car.d & 1 ? -1 : 1
      const q = t.q[car.d],
        laneM = rd.halfM / rd.lanes
      const baseM = laneM * (car.lane + 0.5) + (car.r - 0.5) * 0.65
      const closeLevel = Math.abs(v.y - car.y) < F.sameLevelM
      const range = radius + (car.brakeMps2 ? F.releaseM : 0)
      const plainSpeed = t.plain(car.d)
      // Start braking early enough that traffic arriving from behind stops behind the rear doors.
      // Use the lane's normal speed so a slowing car stays in the yielding zone.
      const brakingM = (Math.max(0, plainSpeed - v.speed) * F.hardStopS) / 2
      let yieldNow =
        siren && closeLevel && d2 <= range * range && ahead > -F.behindM - car.length / 2 - brakingM
      let target = 0,
        stopLineM = Infinity
      if (yieldNow) {
        const sin = Math.sin(car.ry),
          cos = Math.cos(car.ry)
        const alignment = sin * a + cos * b
        if (Math.abs(alignment) < F.crossingCos) {
          // A car already in the ambulance's path must finish crossing before it stops.
          const toPathM = -across / (sin * b - cos * a)
          const bufferM = car.length / 2 + half + F.crossingMarginM
          if (toPathM > bufferM) stopLineM = toPathM - bufferM
          else if (toPathM > -bufferM) yieldNow = false
        } else {
          const pathM = k === v.edge ? sign * vanLeftM : baseM + car.offset - across / alignment
          target = pullAside(car, e.c, pathM, baseM, gapM)
        }
      }
      // Keep a clear flank even when the driver switches off the siren mid-pass.
      const alongside =
        closeLevel && Math.abs(ahead) < car.length / 2 + F.flankM && Math.abs(across) < laneM + gapM
      if (alongside && car.offset && (!yieldNow || target * car.offset < 0)) target = car.offset
      const react = car.model.startsWith('rickshaw') ? F.slowFactor : car.length > 7 ? F.heavyFactor : 1
      const slide = (yieldNow ? F.slideMps * react * (aboard ? F.priorityFactor : 1) : F.returnMps) * dt
      const lateral = clamp(target - car.offset, -slide, slide)
      car.offset += lateral
      car.yaw =
        F.maxYawRad * clamp(lateral / slide, -1, 1) * Math.min(1, Math.abs(target - car.offset) / F.alignM)
      if (yieldNow) {
        if (!car.brakeMps2) car.brakeMps2 = Math.max(F.brakeMps2, car.speed / F.hardStopS)
        car.speed = Math.max(0, car.speed - car.brakeMps2 * dt)
        if (car.speed * dt >= stopLineM) car.speed = 0
      } else {
        car.brakeMps2 = 0
        const cruise =
          plainSpeed * (car.length > 8 && Math.sin(this.age * 0.4 + car.r * 120) > 0.93 ? 0.15 : 1)
        car.speed = Math.min(cruise, car.speed + F.restartMps2 * dt)
      }
      if (alongside && ahead < 0 && Math.abs(across) < 2) car.speed = 0
      if (leader && leader.d === car.d && leader.lane === car.lane) {
        const room = sign * (leader.s - car.s) - (leader.length + car.length) * 0.5 - F.queueGapM
        const stoppingSpeed = Math.sqrt(
          leader.speed ** 2 + 2 * F.brakeMps2 * Math.max(0, room - leader.speed * dt),
        )
        car.speed = room < 1e-6 ? 0 : Math.min(car.speed, stoppingSpeed, room / dt)
      }
      leader = car
      car.s += sign * car.speed * dt
      const p = c.point(k, car.s, this.pos),
        off = -sign * (baseM + car.offset)
      car.x = p.x - p.dz * off
      car.z = p.z + p.dx * off
      car.y = c.deckY(k, car.s)
      car.ry = Math.atan2(sign * p.dx, sign * p.dz)
      const inLane =
        ahead > 0 && ahead < (yieldNow ? radius : F.partM) && Math.abs(across) < laneM && k === v.edge
      // Pace a narrow passage through queued cars using the road card's travel speed.
      // Apply braking once per step, regardless of how many vehicles are waiting.
      if (inLane && v.speed > 0 && v.inside >= 0 && q > F.congestionQ && v.side * sign < 0 && closeLevel) {
        const distance = ahead - car.length * 0.5 - 2.6
        const yieldSpeed = yieldNow
          ? Math.max(plainSpeed, e.m / t.seconds(car.d, this.driver))
          : t.speed(car.d, this.driver)
        const limit = yieldNow
          ? yieldSpeed
          : Math.max(car.speed, Math.min(yieldSpeed, car.speed + Math.max(0, distance - 1.5) * 0.48))
        if (yieldNow || distance < F.followM) speedLimit = Math.min(speedLimit, limit)
      }
      if (d2 > 150 || !closeLevel) continue
      const gap = clearance(v, car, half)
      if (gap < 0) {
        if (!car.passed && Math.abs(v.speed) > 1 && ahead * Math.sign(v.speed) > 0) {
          bump(Math.abs(v.speed) < F.crashMps ? 'scrape' : 'crash')
          v.speed *= 0.42
          car.passed = true
        }
        if (ahead * v.speed > 0 && Math.abs(dx * b - dz * a) < 1.65)
          v.speed = Math.sign(v.speed) * Math.min(Math.abs(v.speed), Math.max(1, car.speed))
      } else if (!car.passed && v.speed > F.nearMps && car.speed > 0) {
        if (gap < F.nearM && ahead > 0) car.close = true
        if (car.close && ahead < -2) {
          near(Math.min(F.nearM, gap))
          car.passed = true
        }
      }
    }
    if (v.speed > speedLimit) v.speed = Math.max(speedLimit, v.speed - DRIVE.brakeMps2 * dt)
    this.warning = ''
    if (v.level) return
    let next = Infinity
    for (const h of this.hazards) {
      if (!h.hit) {
        const dx = h.x - v.x,
          dz = h.z - v.z,
          dist = Math.hypot(dx, dz)
        // Warn before entry into the camera frustum and never penalise a late first appearance.
        if (dist <= ROAD[1].freeMps * LIMITS.warnS + F.warnMarginM) {
          h.visibleS += dt
          const fwd = (dx * a + dz * b) * (v.speed < 0 ? -1 : 1)
          if (fwd > 0 && dist < next && (h.edge === v.edge || Math.abs(dx * b - dz * a) < h.halfM + half)) {
            next = dist
            this.warning = ROADSIDE[h.kind].text + ' · ' + Math.ceil((dist * 2) / 10) * 10 + ' m'
          }
        }
      }
      if (h.hit || Math.abs(h.x - v.x) > 22 || Math.abs(h.z - v.z) > 22) continue
      const q = ROADSIDE[h.kind],
        x = h.x - v.x,
        z = h.z - v.z
      if (
        Math.abs(x * Math.sin(h.ry) + z * Math.cos(h.ry)) < 2.1 &&
        Math.abs(x * Math.cos(h.ry) - z * Math.sin(h.ry)) < h.halfM + half
      ) {
        h.hit = true
        if (h.visibleS < LIMITS.warnS) continue
        if ((q.hurt === 'pothole' && Math.abs(v.speed) < 5) || (q.slow && Math.abs(v.speed) < q.slow))
          continue
        if (q.hurt || q.tyre) bump(q.hurt || 'scrape', q.tyre)
        if (q.hurt === 'crash' || q.hurt === 'scrape') v.speed *= 0.5
      }
    }
    for (const p of this.people) {
      const u = p.walk ? ((this.age * p.walk) % (p.h * 2)) - p.h : 0
      if (
        !p.yielded &&
        Math.abs(p.x + Math.cos(p.ry) * u - v.x) < 2.5 &&
        Math.abs(p.z - Math.sin(p.ry) * u - v.z) < 2.5
      ) {
        p.yielded = true
        if (v.speed > 3) scare()
      }
    }
  }
  draw(add: Add) {
    for (const c of this.cars) add(c.model, c.x, c.y + 0.13, c.z, c.ry + c.yaw)
    for (const h of this.hazards) {
      if (h.kind === 'breaker') {
        for (let i = -h.halfM; i < h.halfM; i += 1.5)
          add('barrier', h.x + Math.cos(h.ry) * i, 0.08, h.z - Math.sin(h.ry) * i, h.ry, 0.32)
      } else add(names[h.kind], h.x, 0.115, h.z, h.ry)
    }
    for (const p of this.people) {
      const u = p.yielded ? p.h + 2 : p.walk ? ((this.age * p.walk) % (p.h * 2)) - p.h : 0
      add(
        p.name,
        p.x + Math.cos(p.ry) * u,
        0.1 + (p.walk ? 0.06 * Math.abs(Math.sin(this.age * 6)) : 0),
        p.z - Math.sin(p.ry) * u,
        p.ry + (p.walk ? Math.PI / 2 : 0),
      )
    }
  }
}
