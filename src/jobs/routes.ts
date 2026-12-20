// Up to three ways to the same door, and what each one costs if the traffic goes on the way it is going.
import type { City, Spot } from './city'
import type { Traffic } from '../sim/traffic'
type Who = { aboard?: boolean; siren?: number }
export interface Route {
  id: string
  arcs: number[]
  m: number
  nowS: number
  likelyS: number
  nowMin: number
  likelyMin: number
  via: string[]
  worst: null | { v: number; edge: number; name: string; level: string; way: string; min: number }
  lanes: number
  toll: boolean
}
import { CLOCK, TRAFFIC } from '../tuning'
import { roadName } from './city'

/** Time of a fixed list of arcs if you leave now. future: use the traffic as it will be on arrival at each piece. */
export function timeOf(
  city: City,
  traffic: Traffic,
  arcs: number[],
  from: Spot,
  to: Spot,
  who: Who,
  future = false,
) {
  let s = 0
  arcs.forEach((d, i) => {
    const e = city.E[d >> 1]
    let part = 1
    if (i === 0) part -= d & 1 ? 1 - from.at / e.m : from.at / e.m
    if (i === arcs.length - 1) part -= d & 1 ? to.at / e.m : 1 - to.at / e.m
    s += (future ? traffic.secondsLater(d, s, who) : traffic.seconds(d, who)) * Math.max(0, part)
  })
  return s
}
/** @returns {{id:string, arcs:number[], m:number, nowMin:number, likelyMin:number, via:string[], worst:object, lanes:number, toll:boolean}[]} best first */
export function options(city: City, traffic: Traffic, from: Spot, to: Spot, who: Who, most = 3) {
  const used = new Map(),
    list: Route[] = [],
    seen: Set<number>[] = []
  const cost = (bias: string) => (d: number) => {
    const c = city.E[d >> 1].c
    return (
      traffic.seconds(d, who) *
      (1 + 0.55 * (used.get(d >> 1) || 0)) *
      (bias === 'wide' ? (c >= 5 ? 1.7 : 1) : bias === 'lanes' ? (c <= 3 ? 1.5 : c >= 5 ? 0.8 : 1) : 1)
    )
  }
  for (const bias of ['fast', 'fast', 'wide', 'lanes', 'fast', 'lanes']) {
    const w = city.way(from, to, cost(bias))
    if (!w) break
    for (const d of w.arcs) used.set(d >> 1, (used.get(d >> 1) || 0) + 1)
    const set = new Set(w.arcs.map((d) => d >> 1)),
      same = (o: Set<number>) => {
        let m = 0
        for (const k of set) if (o.has(k)) m += city.E[k].m
        return m / w.m
      }
    if (seen.some((o) => same(o) > 0.72)) continue
    const nowS = timeOf(city, traffic, w.arcs, from, to, who),
      likelyS = timeOf(city, traffic, w.arcs, from, to, who, true),
      best = list[0]
    if (best && nowS > best.nowS * 1.7 + 40) continue
    const run = new Map()
    let lanes = 0,
      worst = null,
      toll = false
    for (const d of w.arcs) {
      const e = city.E[d >> 1],
        n = roadName(city, d >> 1)
      run.set(n, (run.get(n) || 0) + e.m)
      if (e.c === 6) lanes += e.m
      if (e.c === 1 && e.l) toll = true
      const v = traffic.q[d]
      if (e.m > 40 && (!worst || v > worst.v))
        worst = { v, edge: d >> 1, name: n, level: traffic.level(d), ...traffic.trend(d) }
    }
    const via = [...run]
      .filter(([n, m]) => m > Math.min(160, w.m * 0.12) && !/ goli$/.test(n))
      .sort((a, b) => b[1] - a[1])
      .slice(0, 2)
      .map(([n]) => n)
    seen.push(set)
    list.push({
      id: bias,
      arcs: w.arcs,
      m: w.m,
      nowS,
      likelyS,
      nowMin: Math.round(nowS * CLOCK.minPerS),
      likelyMin: Math.round(likelyS * CLOCK.minPerS),
      via: via.length ? via : [[...run.keys()][0]],
      worst,
      lanes: lanes / w.m,
      toll,
    })
    if (list.length >= most) break
  }
  return list.sort((a, b) => a.nowS - b.nowS)
}
/** While driving: what is left of the plan, and whether something better has opened. The game never changes the route by itself. It asks. */
export function recheck(
  city: City,
  traffic: Traffic,
  plan: { arcs: number[] },
  from: Spot,
  to: Spot,
  who: Who,
) {
  const i = plan.arcs.findIndex((d) => d >> 1 === from.edge),
    left = i < 0 ? null : plan.arcs.slice(i)
  const stay = left ? timeOf(city, traffic, left, from, to, who, true) : Infinity
  const w = city.way(from, to, (d, s) => traffic.secondsLater(d, s, who))
  if (!w) return null
  const gain = stay - w.s
  return {
    offRoute: !left,
    stayMin: Math.round(stay * CLOCK.minPerS),
    bestMin: Math.round(w.s * CLOCK.minPerS),
    gainMin: Math.round(gain * CLOCK.minPerS),
    ask: !left || (gain * CLOCK.minPerS > 4 && gain > stay * 0.18),
    arcs: w.arcs,
    m: w.m,
  }
}
export const colourOf = (v: number) =>
  v > TRAFFIC.lockedAt ? 'locked' : v > TRAFFIC.fullAt ? 'jam' : v > 0.68 ? 'slow' : 'clear'
