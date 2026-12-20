import type { City } from './city'
// Traffic that builds, spreads backwards and clears. One number per direction of every road: q, how full it is. 0 empty, 0.9 a jam, over 1.06 locked.
// Steps once a clock minute. Pure and seeded: the same seed and the same minute give the same city, and the whole state is one small array.
import { hash } from './rng'
import { CLOCK, ROAD, SIREN, TRAFFIC as T } from '../tuning'
import { dayEvents, gateDown, CITY } from './events'
const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v),
  noise = (s: string) => hash(s) / 4294967296

export function makeTraffic(
  city: City,
  { seed, season, heat = 1 }: { seed: string; season: string; heat?: number; day?: number },
) {
  const n = city.E.length * 2,
    q = new Float32Array(n),
    want = new Float32Array(n),
    goal = new Float32Array(n),
    base = new Float32Array(n),
    tide = new Float32Array(n),
    cap = new Float32Array(n).fill(1),
    gates = new Map<number, { z: number }[]>()
  const C = { x: 3330, z: 8300 } // the middle of the working day: Karwan Bazar to Motijheel
  const byStyle: Record<string, number> = {
      old: 0.06,
      planned: -0.02,
      dense: 0.03,
      office: 0.1,
      campus: 0.02,
      works: 0.02,
      low: -0.16,
    },
    named = new Map(),
    block = new Float32Array(n)
  city.E.forEach((e, k) => {
    const p = city.point(k, e.m / 2),
      a = city.areas[city.areaAt(p.x, p.z)],
      name = city.nameOf(k) || 'e' + k
    if (!named.has(name)) named.set(name, (noise(seed + name) - 0.5) * 2 * T.roadNoise)
    const l = Math.hypot(C.x - p.x, C.z - p.z) || 1,
      dot = ((C.x - p.x) * p.dx + (C.z - p.z) * p.dz) / l
    for (const s of [0, 1]) {
      base[2 * k + s] = ROAD[e.c].load * (1 + (byStyle[a.style] || 0)) + named.get(name)
      tide[2 * k + s] = (s ? -dot : dot) * T.tideShare
    }
  })
  city.rails.gates.forEach((g) => {
    if (!gates.has(g.edge)) gates.set(g.edge, [])
    gates.get(g.edge)!.push(g)
  })
  type Event = ReturnType<typeof dayEvents>[number] & { side?: number }
  const S = {
    hb: -1,
    seed,
    season,
    heat,
    t: 0,
    q,
    events: [] as Event[],
    day: -1,
    held: null as null | { edges: number[]; until: number },
    extra: [] as Event[],
    rush: new Set<number>(),
  }
  const curve = (t: number) => {
    const d = Math.floor(t / 1440),
      h = (t % 1440) / 60,
      i = Math.floor(h),
      f = h - i,
      w = (d + 3) % 7,
      l = w === 5 ? T.friday : T.day,
      v = l[i] * (1 - f) + l[(i + 1) % 24] * f
    return { v: v * (w === 6 ? T.saturdayShare : 1), tide: T.tide[i] * (1 - f) + T.tide[(i + 1) % 24] * f }
  } // day 0 is a Wednesday, so the first weekend comes on day 2
  function events(t: number) {
    const d = Math.floor(t / 1440)
    if (d !== S.day) {
      S.day = d
      S.events = [
        ...(d ? dayEvents(city, seed, d - 1, season, heat).filter((e) => e.t1 > t) : []),
        ...dayEvents(city, seed, d, season, heat),
      ]
    }
    S.extra = S.extra.filter((e) => e.t1 > t)
    return S.extra.length ? [...S.events, ...S.extra] : S.events
  }
  function target(t: number) {
    const { v, tide: td } = curve(t),
      hb = Math.floor(t / 30)
    cap.fill(1)
    if (!S.extra.length && S.rush.size) S.rush.clear()
    for (const e of events(t))
      if (e.t0 <= t && t < e.t1)
        for (const k of e.edges)
          for (const s of [0, 1]) {
            const c = e.side === undefined || e.side === s ? e.cap : Math.min(1, e.cap + 0.45)
            cap[2 * k + s] = Math.min(cap[2 * k + s], c)
          }
    for (const [k, gs] of gates) {
      const down = gs.some((g) => gateDown(g, t, seed))
      if (down) {
        cap[2 * k] = Math.min(cap[2 * k], 0.3)
        cap[2 * k + 1] = Math.min(cap[2 * k + 1], 0.3)
      }
    }
    if (hb !== S.hb) {
      S.hb = hb
      for (let d = 0; d < n; d++) {
        let h = Math.imul((d >> 1) * 374761393 + hb * 668265263 + hash0, 1274126177)
        h ^= h >>> 15
        block[d] = ((h >>> 0) / 4294967296 - 0.5) * 2 * T.cornerNoise
      }
    }
    for (let d = 0; d < n; d++) {
      const w = v * (base[d] + block[d]) * (1 + td * tide[d])
      want[d] = clamp((w + 0.08) / cap[d] - 0.08, 0.03, T.max)
    }
    if (S.held && t < S.held.until) {
      for (const k of S.held.edges)
        for (const d of [2 * k, 2 * k + 1]) {
          want[d] = 0.1
          q[d] = Math.min(q[d], 0.35)
          for (const o of city.out[city.tail(d)])
            if (!S.held.edges.includes(o >> 1)) want[o] = Math.min(T.max, want[o] + 0.16)
        }
    } else S.held = null
    return want
  }
  const hash0 = hash(seed) | 0
  function step(dt = 1) {
    S.t += dt
    target(S.t)
    for (let d = 0; d < n; d++) {
      let w = want[d]
      let full = 0
      for (const o of city.out[city.head(d)]) if (o !== (d ^ 1) && q[o] > full) full = q[o]
      if (full > T.fullAt && !(S.held && S.held.edges.includes(d >> 1)))
        w = Math.max(w, Math.min(T.max, full * T.spill))
      goal[d] = w
      const g = w - q[d],
        up = S.rush.has(d >> 1) ? 2.2 : 1
      q[d] += g > 0 ? Math.min(g, T.risePerMin * up * dt) : Math.max(g, -T.fallPerMin * dt)
    }
  }
  /** Jump to a minute, settled. Use at the start of a run. */
  function settle(t: number) {
    S.t = t
    S.hb = -1
    const w = target(t)
    for (let d = 0; d < n; d++) q[d] = w[d]
    for (let i = 0; i < 8; i++) {
      S.t -= 1
      step(1)
    }
    S.t = t
  }

  /** Something has just gone wrong. Takes an event from incident(); its times are minutes from now. Fills twice as fast as ordinary traffic. */
  const add = (e: Event) => {
    const v = { ...e, t0: S.t, t1: S.t + e.t1 - e.t0 }
    S.extra.push(v)
    for (const k of v.edges) S.rush.add(k)
    target(S.t)
    goal.set(want)
    return v
  }
  /** Police hold the junctions along these edges until a minute. The road empties; the streets that feed it fill. */
  const hold = (edges: number[], until: number) => {
    S.held = { edges: [...new Set(edges)], until }
  }

  // ---------- speed. aboard: a patient is in the back, so traffic parts and the police wave you through
  const plain = (d: number, v = q[d]) => {
    const f = ROAD[city.E[d >> 1].c].freeMps
    return Math.max(f * 0.05, f * (1 - 0.95 * Math.min(1, v) ** 2.4))
  }
  function speed(d: number, { aboard = false, siren = 1 } = {}, v = q[d]) {
    const e = city.E[d >> 1],
      f = ROAD[e.c].freeMps,
      p = plain(d, v)
    let s = !aboard ? SIREN.emptyShare : e.c >= 6 ? SIREN.goliShare : SIREN.patientShare
    if (v > T.lockedAt) s = SIREN.lockedShare
    let best = p + (f - p) * Math.min(0.8, s * siren)
    if (aboard && e.c <= 4 && e.l === 0 && v > T.fullAt && q[d ^ 1] < v - SIREN.contraflowFrom) {
      const o = plain(d ^ 1) * 0.7
      best = Math.max(best, o)
    } // against the flow, only with a patient
    return best
  }
  const doorS = (d: number, v: number) => {
    const c = city.E[d >> 1].c
    return c <= 4 ? 1.2 + 4.5 * Math.min(1, v) : 0.8 + 1.5 * Math.min(1, v)
  } // the junction at the end
  /** Seconds to drive a directed edge. */
  const seconds = (d: number, who?: { aboard?: boolean; siren?: number }) =>
    city.E[d >> 1].m / speed(d, who) + doorS(d, q[d])
  /** How full it will be when you get there: the way it is heading now, held for `min` minutes. */
  const later = (d: number, min: number) => {
    const g = goal[d] - q[d]
    return clamp(
      q[d] + (g > 0 ? Math.min(g, T.risePerMin * min) : Math.max(g, -T.fallPerMin * min)),
      0,
      T.max,
    )
  }
  const secondsLater = (d: number, after: number, who?: { aboard?: boolean; siren?: number }) => {
    const v = later(d, after * CLOCK.minPerS)
    return city.E[d >> 1].m / speed(d, who, v) + doorS(d, v)
  }
  /** 'building', 'clearing' or 'steady', and minutes until it jams or frees. This is the arrow on the map. */
  const trend = (d: number) => {
    const g = goal[d] - q[d]
    if (Math.abs(g) < 0.05) return { way: 'steady', min: 0 }
    return g > 0
      ? {
          way: 'building',
          min: q[d] >= T.fullAt || goal[d] < T.fullAt ? 0 : Math.round((T.fullAt - q[d]) / T.risePerMin),
        }
      : {
          way: 'clearing',
          min: q[d] > T.fullAt && goal[d] < T.fullAt ? Math.round((q[d] - T.fullAt) / T.fallPerMin) : 0,
        }
  }
  const level = (d: number) =>
    q[d] > T.lockedAt ? 'locked' : q[d] > T.fullAt ? 'jam' : q[d] > 0.68 ? 'slow' : 'clear'
  const active = (t = S.t) =>
    events(t)
      .filter((e) => e.t0 <= t && t < e.t1)
      .map((e) => ({ ...e, text: CITY[e.kind].text, through: !!CITY[e.kind].through }))
  return {
    S,
    q,
    goal,
    step,
    settle,
    plain,
    hold,
    add,
    speed,
    seconds,
    secondsLater,
    later,
    trend,
    level,
    active,
    curve,
    save: () => ({
      t: S.t,
      held: S.held,
      extra: S.extra,
      rush: [...S.rush],
      q: btoa(String.fromCharCode(...Uint8Array.from(q, (v) => Math.round(v * 200)))),
    }),
    load: (o: { t: number; held: typeof S.held; extra: Event[]; rush: number[]; q: string }) => {
      S.t = o.t
      S.held = o.held || null
      S.extra = o.extra || []
      S.rush = new Set(o.rush || [])
      S.day = -1
      S.hb = -1
      const s = atob(o.q)
      for (let i = 0; i < n; i++) q[i] = s.charCodeAt(i) / 200
      target(S.t)
      goal.set(want)
      return true
    },
    setSeason(s: string, h: number) {
      S.season = season = s
      S.heat = heat = h
      S.day = -1
    },
  }
}
