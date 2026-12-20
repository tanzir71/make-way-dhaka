import type { City, Spot } from '../jobs/city'
import type { Traffic, Add } from './traffic'
import type { Van } from './van'
import { gateDown, TRAIN } from '../jobs/events'
import { ROAD } from '../tuning'
export const level = (t: Traffic, d: number) => ['clear', 'slow', 'jam', 'locked'].indexOf(t.level(d))
export function trafficBar(t: Traffic, arcs: number[], n: number) {
  if (!arcs.length) return []
  return Array.from({ length: n }, (_, i) => {
    const d = arcs[Math.floor((i * arcs.length) / n)]
    return { v: level(t, d), u: t.trend(d).way }
  })
}
export function guides(c: City, t: Traffic, v: Van, arcs: number[], dest: Spot, add: Add) {
  let left = 160
  for (let i = 0; i < arcs.length && left > 0; i++) {
    const d = arcs[i],
      k = d >> 1,
      e = c.E[k],
      sign = d & 1 ? -1 : 1,
      from = !i && k === v.edge ? v.at : sign > 0 ? 0 : e.m,
      to = i === arcs.length - 1 ? dest.at : sign > 0 ? e.m : 0
    for (let s = Math.ceil(Math.min(from, to) / 9) * 9; s <= Math.max(from, to); s += 9) {
      const p = c.point(k, s),
        o = sign * Math.min(4, ROAD[e.c].halfM * 0.5)
      add(
        'guide' + level(t, d),
        p.x + p.dz * o,
        c.deckY(k, s) + 0.17,
        p.z - p.dx * o,
        Math.atan2(sign * p.dx, sign * p.dz),
      )
    }
    left -= Math.abs(to - from)
  }
}
export function train(c: City, v: Van, t: number, seed: string, add: Add) {
  for (const g of c.rails.gates) {
    if (Math.abs(g.x - v.x) > 130 || Math.abs(g.z - v.z) > 130) continue
    const m = gateDown(g, t, seed)
    if (!m) continue
    const p = c.point(g.edge, g.at),
      a = Math.atan2(p.dx, p.dz)
    for (const dir of [-1, 1])
      for (let o = -ROAD[c.E[g.edge].c].halfM; o < ROAD[c.E[g.edge].c].halfM; o += 3)
        add('barrier', g.x + dir * 7 * p.dx - p.dz * o, 0.15, g.z + dir * 7 * p.dz + p.dx * o, a)
    let best = Infinity,
      dx = -p.dz,
      dz = p.dx
    for (const r of c.rails.rail)
      for (let i = 2; i < r.length; i += 2) {
        const x = r[i] - r[i - 2],
          z = r[i + 1] - r[i - 1],
          l = Math.hypot(x, z) || 1,
          d = Math.abs((r[i] - g.x) * z - (r[i + 1] - g.z) * x) / l
        if (d < best && Math.hypot(r[i] - g.x, r[i + 1] - g.z) < l + 4) {
          best = d
          dx = x / l
          dz = z / l
        }
      }
    for (let j = 0; j < 18; j++) {
      const s = (TRAIN.gateMin * 0.7 - m) * TRAIN.mPerMin - j * 17
      add(j ? 'train_coach' : 'train_loco', g.x + dx * s, 0.13, g.z + dz * s, Math.atan2(dx, dz))
    }
  }
}
