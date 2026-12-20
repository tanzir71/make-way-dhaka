import type { City, Spot } from '../jobs/city'
import { inside, type Chunks } from '../world/chunks'
import { DRIVE as D, ROAD } from '../tuning'
export function spawn(c: City, h: Spot) {
  const p = c.point(h.edge, h.at),
    off = ROAD[c.E[h.edge].c].halfM / 2
  return {
    x: p.x + p.dz * off,
    z: p.z - p.dx * off,
    y: 0,
    angle: Math.atan2(p.dx, p.dz),
    speed: 0,
    heading: Math.atan2(p.dx, p.dz),
    level: 0,
    edge: h.edge,
    at: h.at,
    side: -1,
    inside: off,
    up: true,
  }
}
export type Van = ReturnType<typeof spawn>
export type Bump = 'brake' | 'kerb' | 'crash' | 'scrape' | 'breaker' | 'pothole'
export const border = (v: Van) => Math.min(v.x, v.z, 6876 - v.x, 11075 - v.z)
export function drive(
  v: Van,
  w: Chunks,
  gas: number,
  steer: number,
  bump: (b: Bump) => void,
  limit = Infinity,
  turn = 1,
  top = 1,
) {
  const dt = D.stepS,
    c = w.city,
    abs = Math.abs(v.speed),
    e = c.E[v.edge],
    max = (v.inside < 0 ? D.offMps : ROAD[e.c].freeMps) * top
  const brake = gas * v.speed < 0
  if (brake && abs > 7) bump('brake')
  const target = brake ? 0 : gas * (gas < 0 ? D.reverseMps : max)
  const rate = brake ? D.brakeMps2 : !gas ? D.coastMps2 : (max * 0.9) / D.topS
  v.speed += Math.max(-rate * dt, Math.min(rate * dt, target - v.speed))
  v.speed = Math.max(-Math.min(limit, D.reverseMps), Math.min(v.speed, limit))
  v.angle -=
    ((steer * turn * dt * Math.PI) / 180) *
    Math.sign(v.speed) *
    Math.min(1, abs / 2) *
    (D.turnDegS -
      ((D.turnDegS - D.fastDegS) * Math.max(0, abs - D.fullTurnMps)) / (ROAD[1].freeMps - D.fullTurnMps))
  v.heading += (v.angle - v.heading) * dt * D.gripPerS * (brake ? 0.6 : 1)
  const dx = Math.sin(v.heading),
    dz = Math.cos(v.heading),
    m = v.speed * dt
  if (Math.abs(m) < 1e-6) return
  const clear = (x: number, z: number) => {
    if (!w.open(x, z, v.level)) return false
    if (!v.level) {
      for (const l of w.obstacles) if (inside(x, z, l)) return false
      for (const l of w.lots) if (l.solid && inside(x, z, l)) return false
    }
    return true
  }
  let x = v.x + m * dx,
    z = v.z + m * dz
  if (border(v) < D.edgeM && Math.min(x, z, 6876 - x, 11075 - z) < border(v)) {
    v.speed *= Math.min(1, Math.max(0, border(v) / D.edgeM))
    x = v.x + v.speed * dt * dx
    z = v.z + v.speed * dt * dz
  }
  if (!clear(x, z)) {
    if (clear(x, v.z)) z = v.z
    else if (clear(v.x, z)) x = v.x
    else {
      v.speed = 0
      return
    }
    v.speed *= 0.96
  }
  let n = c.nearest(x, z, v.level)
  if (!n) return
  const ramp = c.nearest(x, z, 1)
  if (!v.level && v.up && ramp && ramp.inside > D.radiusM && c.deckY(ramp.edge, ramp.s) < 0.85) {
    const p = c.point(ramp.edge, ramp.s)
    if (
      Math.abs(p.dx * dx + p.dz * dz) > 0.88 &&
      c.deckY(ramp.edge, ramp.s + Math.sign((p.dx * dx + p.dz * dz) * m) * 4) > c.deckY(ramp.edge, ramp.s)
    ) {
      v.level = 1
      n = ramp
    }
  } else if (v.level && c.deckY(n.edge, n.s) < 0.1) {
    const low = c.nearest(x, z, 0)
    if (low && low.inside > 0 && v.y > 0 && c.deckY(n.edge, n.s) <= v.y) {
      v.level = 0
      n = low
    }
  }
  if (n.inside < 0 && v.inside >= 0 && abs > D.kerbMps) bump('kerb')
  v.edge = n.edge
  v.at = n.s
  v.y = c.deckY(v.edge, v.at)
  v.side = n.side
  v.inside = n.inside
  v.x = x
  v.z = z
}
