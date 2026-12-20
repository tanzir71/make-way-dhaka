import type { City } from './city'
// What goes wrong in the city, for ever. Two layers, both from the seed, so nothing needs storing:
//  dayEvents: the things that bend the traffic for the whole city. One list a day.
//  roadside:  the small things on one stretch of road that you steer round. One list an hour.
import { makeRng, hash } from './rng'
import { TRAFFIC } from '../tuning'

export const SEASONS = ['winter', 'storms', 'monsoon', 'eid']
/** cap: share of the road left. hours: when it may start. style: kinds of neighbourhood. c: road classes. len: how many pieces of road it covers.
 *  through: an ambulance with a patient aboard is let past. */
export const CITY: Record<
  string,
  {
    w: number
    cap: number
    min: number[]
    hours: number[]
    c: number[]
    len: number
    text: string
    style?: string[]
    seasons?: string[]
    deep?: boolean
    through?: boolean
  }
> = {
  bus_down: { w: 8, cap: 0.42, min: [30, 70], hours: [7, 22], c: [2, 3, 4], len: 1, text: 'Bus broken down' },
  digging: {
    w: 5,
    cap: 0.5,
    min: [420, 900],
    hours: [6, 10],
    c: [3, 4, 5],
    len: 2,
    text: 'Road dug up for pipes',
  },
  vip: {
    w: 3,
    cap: 0.04,
    min: [25, 45],
    hours: [9, 20],
    c: [2, 3],
    len: 5,
    text: 'Road held for a VIP',
    through: true,
  },
  march: {
    w: 3,
    cap: 0.1,
    min: [40, 90],
    hours: [10, 18],
    c: [3, 4],
    style: ['office', 'campus', 'old'],
    len: 3,
    text: 'March on the road',
    through: true,
  },
  signal_out: {
    w: 4,
    cap: 0.55,
    min: [40, 120],
    hours: [8, 23],
    c: [2, 3, 4],
    len: 2,
    text: 'Power cut, signals dark',
  },
  market: {
    w: 5,
    cap: 0.48,
    min: [120, 260],
    hours: [6, 19],
    c: [4, 5, 6],
    style: ['old', 'dense', 'office', 'low'],
    len: 2,
    text: 'Market on the road',
  },
  school: {
    w: 5,
    cap: 0.52,
    min: [35, 50],
    hours: [7, 8],
    c: [4, 5],
    style: ['planned', 'dense', 'campus'],
    len: 2,
    text: 'School gate rush',
  },
  shift_out: {
    w: 4,
    cap: 0.5,
    min: [35, 60],
    hours: [17, 19],
    c: [4, 5],
    style: ['works', 'low', 'dense'],
    len: 2,
    text: 'Factory shift walking home',
  },
  match: { w: 2, cap: 0.45, min: [60, 90], hours: [15, 21], c: [3, 4], len: 3, text: 'Match crowd' },
  trucks: {
    w: 4,
    cap: 0.55,
    min: [180, 420],
    hours: [21, 23],
    c: [2, 3],
    style: ['office', 'works', 'old'],
    len: 2,
    text: 'Trucks unloading',
  },
  wedding: {
    w: 4,
    cap: 0.3,
    min: [120, 240],
    hours: [17, 20],
    c: [5, 6],
    len: 1,
    seasons: ['winter'],
    text: 'Wedding gate across the lane',
  },
  water: {
    w: 12,
    cap: 0.28,
    min: [90, 260],
    hours: [6, 21],
    c: [3, 4, 5, 6],
    len: 4,
    seasons: ['monsoon'],
    text: 'Knee-deep water',
    deep: true,
  },
  tree: {
    w: 6,
    cap: 0.25,
    min: [60, 160],
    hours: [14, 21],
    c: [3, 4, 5],
    len: 1,
    seasons: ['storms'],
    text: 'Tree down',
  },
  cattle: {
    w: 9,
    cap: 0.32,
    min: [300, 700],
    hours: [6, 16],
    c: [3, 4, 5],
    style: ['low', 'works', 'dense'],
    len: 3,
    seasons: ['eid'],
    text: 'Cattle market',
  },
  shoppers: {
    w: 7,
    cap: 0.42,
    min: [150, 320],
    hours: [15, 20],
    c: [3, 4],
    len: 3,
    seasons: ['eid'],
    text: 'Eid shoppers',
  },
}
/** Events of one day, sorted by start. Times are clock minutes since the run began its first midnight. */
export function dayEvents(city: City, seed: string, day: number, season: string, heat = 1) {
  const rng = makeRng(`${seed}:day:${day}`),
    n = Math.round(TRAFFIC.eventsADay[0] + TRAFFIC.eventsADay[1] * heat),
    list = [],
    ids = Object.keys(CITY)
  for (let i = 0, t = 0; i < n && t < n * 40; t++) {
    const id = rng.weighted(ids, (k) => {
        const q = CITY[k]
        return q.seasons && !q.seasons.includes(season) ? 0 : q.w * (q.seasons ? 1.4 : 1)
      })!,
      q = CITY[id]
    const start = rng.int(0, city.E.length - 1),
      e = city.E[start]
    if (e.l || !q.c.includes(e.c) || e.m < 60 || (e.c > 4 && rng.chance(0.6))) continue
    const p = city.point(start, e.m / 2),
      a = city.areas[city.areaAt(p.x, p.z)]
    if (q.style && !q.style.includes(a.style)) continue
    const edges = [start]
    let node = rng.chance(0.5) ? e.a : e.b // run on along the same road
    while (edges.length < q.len) {
      const nx = city.out[node]
        .map((d) => d >> 1)
        .filter((k) => !edges.includes(k) && !city.E[k].l)
        .sort(
          (x, y) =>
            Number(city.E[y].n === e.n) - Number(city.E[x].n === e.n) ||
            Math.abs(city.E[x].c - e.c) - Math.abs(city.E[y].c - e.c),
        )[0]
      if (nx === undefined) break
      edges.push(nx)
      node = city.E[nx].a === node ? city.E[nx].b : city.E[nx].a
    }
    const at = day * 1440 + rng.range(q.hours[0] * 60, q.hours[1] * 60 + 59)
    list.push({
      id: `${day}:${i}`,
      kind: id,
      t0: Math.round(at),
      t1: Math.round(at + rng.range(q.min[0], q.min[1])),
      edges,
      cap: q.cap,
      area: a.name,
      x: Math.round(p.x),
      z: Math.round(p.z),
    })
    i++
  }
  return list.sort((x, y) => x.t0 - y.t0)
}

/** The thing that makes you think again. Most trips get one: something goes wrong further along the road you chose, while there is still a turning before it.
 *  arcs: the plan. trip: how many plans this run has made. @returns {{atShare:number, event:object}|null} start it when that share of the plan is behind you */
export function incident(
  city: City,
  seed: string,
  trip: number,
  arcs: number[],
  t: number,
  season: string,
  heat = 1,
) {
  const rng = makeRng(`${seed}:trip:${trip}`),
    M = arcs.reduce((s, d) => s + city.E[d >> 1].m, 0)
  if (M < 420 || !rng.chance(Math.min(0.8, 0.45 + 0.08 * heat))) return null
  const atShare = rng.range(0.06, 0.3),
    hour = (t % 1440) / 60
  let at = 0
  const ahead: number[] = []
  for (const d of arcs) {
    const e = city.E[d >> 1],
      mid = (at + e.m / 2) / M
    if (mid > atShare + 0.18 && mid < 0.9 && !e.l && e.m > 40) ahead.push(d >> 1)
    at += e.m
  }
  if (!ahead.length) return null
  const k = rng.weighted(
      ahead,
      (q) => (({ 2: 5, 3: 5, 4: 4, 5: 2, 6: 1 }) as Record<number, number>)[city.E[q].c] || 0,
    )!,
    e = city.E[k],
    id = rng.weighted(Object.keys(CITY), (q) => {
      const C = CITY[q]
      return !C.c.includes(e.c) ||
        C.min[0] > 170 ||
        (C.seasons && !C.seasons.includes(season)) ||
        hour < C.hours[0] - 0.5 ||
        hour > C.hours[1] + 1
        ? 0
        : C.w * (C.seasons ? 1.5 : 1)
    })
  if (!id) return null
  const p = city.point(k, e.m / 2)
  return {
    atShare,
    event: {
      id: 'trip:' + trip,
      kind: id,
      t0: 0,
      t1: rng.int(50, 120),
      edges: [k],
      side: arcs.find((d) => d >> 1 === k)! & 1,
      cap: Math.min(0.42, Math.max(0.3, CITY[id].cap)),
      area: city.areas[city.areaAt(p.x, p.z)].name,
      x: Math.round(p.x),
      z: Math.round(p.z),
      fast: true,
    },
  }
}

// ---------- trains. One every 15 minutes each way; a gate is down for 5 clock minutes (25 s of play) as each passes.
export const TRAIN = { everyMin: 15, gateMin: 5, mPerMin: 210, from: 5 * 60, to: 24 * 60 }
/** Minutes until this gate opens, or 0 if it is up. */
export function gateDown(gate: { z: number }, t: number, seed = '') {
  const h = ((t % 1440) + 1440) % 1440
  if (h < TRAIN.from) return 0
  const shift = (hash(seed + 'train') % 1500) / 100,
    u = (((t - gate.z / TRAIN.mPerMin - shift) % TRAIN.everyMin) + TRAIN.everyMin) % TRAIN.everyMin
  return u < TRAIN.gateMin ? TRAIN.gateMin - u : 0
}
/** Minutes until it next comes down, 0 if it is down now. */
export function gateNext(gate: { z: number }, t: number, seed = '') {
  if (gateDown(gate, t, seed)) return 0
  const shift = (hash(seed + 'train') % 1500) / 100,
    u = (((t - gate.z / TRAIN.mPerMin - shift) % TRAIN.everyMin) + TRAIN.everyMin) % TRAIN.everyMin
  return TRAIN.everyMin - u
}

// ---------- what you steer round. halfM: half its width across the road. hurt: which bump a patient feels. seenM: how far off it shows
export const ROADSIDE: Record<
  string,
  {
    w: number
    c: number[]
    halfM: number
    text: string
    hurt?: import('../sim/van').Bump
    tyre?: number
    slow?: number
    hours?: number[]
    seasons?: string[]
  }
> = {
  breaker: { w: 5, c: [4, 5, 6], halfM: 99, hurt: 'breaker', slow: 4, text: 'Speed breaker' }, // right across: slow down for it
  pothole: { w: 9, c: [3, 4, 5, 6], halfM: 1.4, hurt: 'pothole', tyre: 0.1, text: 'Pothole' },
  manhole: { w: 3, c: [3, 4, 5], halfM: 0.9, hurt: 'pothole', tyre: 0.35, text: 'Open manhole' },
  nails: { w: 2, c: [2, 3, 4, 5], halfM: 2.2, tyre: 0.85, text: 'Broken glass' },
  bus_scrum: {
    w: 7,
    c: [2, 3, 4],
    halfM: 5,
    hurt: 'crash',
    hours: [7, 22],
    text: 'Buses fighting for passengers',
  },
  rickshaws: { w: 8, c: [4, 5, 6], halfM: 3.5, hurt: 'scrape', hours: [6, 23], text: 'Rickshaw knot' },
  parked: { w: 6, c: [4, 5, 6], halfM: 1.6, hurt: 'scrape', text: 'Parked car' },
  vendor: { w: 6, c: [4, 5, 6], halfM: 1.6, hurt: 'scrape', hours: [7, 22], text: 'Vegetable cart' },
  sand: { w: 4, c: [4, 5, 6], halfM: 2.4, hurt: 'kerb', text: 'Pile of building sand' },
  goats: { w: 2, c: [5, 6], halfM: 2, text: 'Goats' },
  puddle: {
    w: 9,
    c: [3, 4, 5, 6],
    halfM: 4,
    hurt: 'pothole',
    seasons: ['monsoon'],
    text: 'Water hiding the road',
  },
  branches: { w: 4, c: [3, 4, 5], halfM: 3, hurt: 'kerb', seasons: ['storms'], text: 'Branches' },
  cow: { w: 5, c: [3, 4, 5, 6], halfM: 1.6, hurt: 'crash', seasons: ['eid'], text: 'Cow off its rope' },
}
/** Small hazards on one edge for one hour. Always leaves a clear lane: `across` is metres from the centre line, never both sides at the same spot. */
export function roadside(
  city: City,
  seed: string,
  edge: number,
  hourBlock: number,
  season: string,
  heat = 1,
) {
  const e = city.E[edge]
  if (e.l) return []
  const rng = makeRng(`${seed}:road:${edge}:${hourBlock}`),
    half = ({ 2: 18, 3: 16, 4: 11.5, 5: 7.5, 6: 5.2 } as Record<number, number>)[e.c],
    hour = ((hourBlock % 24) + 24) % 24,
    out: { kind: string; s: number; across: number; halfM: number }[] = []
  let s = 18 + rng.range(0, 40),
    side = rng.chance(0.5) ? 1 : -1
  const gap = ({ 2: 95, 3: 85, 4: 70, 5: 58, 6: 52 } as Record<number, number>)[e.c] / (0.75 + 0.14 * heat)
  while (s < e.m - 18) {
    const id = rng.weighted(Object.keys(ROADSIDE), (k) => {
      const q = ROADSIDE[k]
      return !q.c.includes(e.c) ||
        (q.seasons && !q.seasons.includes(season)) ||
        (q.hours && (hour < q.hours[0] || hour > q.hours[1])) ||
        (k === 'nails' && out.some((o) => o.kind === 'nails'))
        ? 0
        : q.w
    })
    if (id) {
      const q = ROADSIDE[id],
        w = Math.min(q.halfM, half * 0.55),
        a = q.halfM > 50 ? 0 : side * rng.range(Math.min(half * 0.35, half - w), half - w)
      out.push({
        kind: id,
        s: Math.round(s * 10) / 10,
        across: Math.round(a * 10) / 10,
        halfM: q.halfM > 50 ? half : w,
      })
      side = rng.chance(0.7) ? -side : side
    }
    s += gap * rng.range(0.7, 1.6)
  }
  return out
}
