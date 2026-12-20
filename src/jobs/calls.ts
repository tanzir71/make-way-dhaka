import type { City, Edge, Place, Spot } from './city'
import type { Traffic } from '../sim/traffic'
type Context = {
  seed: string
  n: number
  t: number
  from: Spot
  season: string
  recent: { areas: string[]; kinds: string[]; big: string[] }
  board: Call[]
  sinceBig: number
}
type Builder = {
  ctx: Context
  city: City
  traffic: Traffic
  rng: ReturnType<typeof makeRng>
  loose: boolean
  heat: number
  hour: number
}
type Condition = {
  text?: string
  w: number
  age: number[]
  care: string
  triage: keyof typeof SCORE.person
  hold: number
  rough: number
  sex?: 'm' | 'f'
  sit?: boolean | number
  scene?: boolean
  style?: string[]
  hours?: number[]
  seasons?: Record<string, number>
}
export type Door = { id: string; fit: string }
export type Location = Spot & { x: number; z: number; side: number; area: string; style: string }
export interface Patient {
  call?: string
  id: string
  name: string
  age: number
  cond: string
  care: string
  sex: string
  triage: keyof typeof SCORE.person
  hold: number
  rough: number
  sit: boolean
  vital: number
  since: number
  oxygenTo: number
  kin: number
  to: Door[] | null
  home: Location | null
  escort: boolean
  pay: number
  score: number
  loadedAt: number
  graceFrom?: number
  jolts?: number
  from: string
}
export interface Call {
  id: string
  n: number
  kind: string
  t: number
  pick: Location
  people: Patient[]
  passesAt: number
  big: boolean
  area: string
  bigArea: string
  triage: string
  best: string
  dwellMin: number
  hold: number
  seatTaken: number
  to: Door[] | null
  home: Location | null
  score: number
  pay: number
  escort: boolean
  scene: string
  floor: number
  cargo: boolean
  twists: string[]
  fromHospital: string
  goMin: number
  tripMin: number
  m: number
  heat: number
}
type Draft = {
  dwell: number
  pick: Location
  people: Patient[]
  home?: Location
  to?: Door[]
  cargo?: boolean
  scene?: string
  from?: string
  floor?: number
  escort?: boolean
  area?: string
}
// Endless calls. Pure: the same seed, call number, minute and place always ring the same phone.
// Any doorway on any road in Dhaka can call. Nothing is a fixed mission.
import { makeRng } from './rng'
import { CALLS, CLOCK, HEAT, LIMITS, PAY, SCORE } from '../tuning'

/** care: which hospitals are right for it. hold: clock minutes a person lasts without help. rough: how much bumps hurt. sit: can sit up, so takes a seat instead of the stretcher. */
export const CONDITIONS: Record<string, Condition> = {
  heart: { care: 'heart', triage: 'red', hold: 72, rough: 1.0, age: [44, 78], w: 8 },
  stroke: { care: 'stroke', triage: 'red', hold: 80, rough: 1.0, age: [50, 84], w: 6 },
  asthma: { care: 'lungs', triage: 'red', hold: 66, rough: 0.6, age: [9, 70], w: 5, seasons: { winter: 2 } },
  burn: { care: 'burn', triage: 'red', hold: 78, rough: 1.1, age: [17, 60], w: 5, seasons: { winter: 1.5 } },
  fall: {
    care: 'trauma',
    triage: 'red',
    hold: 76,
    rough: 1.6,
    age: [18, 55],
    w: 5,
    sex: 'm',
    text: 'scaffold',
  },
  heat: {
    care: 'general',
    triage: 'red',
    hold: 74,
    rough: 0.5,
    age: [20, 70],
    w: 1,
    seasons: { storms: 7, eid: 3 },
    hours: [10, 18],
  },
  snake: {
    care: 'general',
    triage: 'red',
    hold: 78,
    rough: 0.6,
    age: [12, 60],
    w: 0,
    seasons: { monsoon: 4 },
    style: ['low'],
  },
  birth: { care: 'birth', triage: 'amber', hold: 100, rough: 1.5, age: [19, 38], w: 8, sex: 'f' },
  roadhit: { care: 'trauma', triage: 'amber', hold: 98, rough: 1.4, age: [10, 64], w: 6 },
  crushed: { care: 'trauma', triage: 'red', hold: 76, rough: 1.6, age: [16, 64], w: 5, scene: true },
  struck: { care: 'trauma', triage: 'amber', hold: 98, rough: 1.4, age: [16, 64], w: 5, scene: true }, // only where several are hurt
  child: { care: 'child', triage: 'amber', hold: 96, rough: 0.7, age: [1, 9], w: 6, sit: true },
  dengue: {
    care: 'fever',
    triage: 'amber',
    hold: 120,
    rough: 0.5,
    age: [6, 60],
    w: 2,
    sit: true,
    seasons: { monsoon: 11 },
  },
  cholera: {
    care: 'fever',
    triage: 'amber',
    hold: 112,
    rough: 0.5,
    age: [4, 70],
    w: 3,
    sit: true,
    seasons: { storms: 6 },
  },
  kidney: { care: 'kidney', triage: 'green', hold: 190, rough: 0.5, age: [30, 75], w: 6, sit: true },
  fracture: { care: 'trauma', triage: 'green', hold: 180, rough: 1.8, age: [8, 80], w: 5, sit: true },
  weak: { care: 'general', triage: 'green', hold: 210, rough: 0.5, age: [66, 92], w: 5, sit: true },
}
/** from: first call number it may appear at. */
export const KINDS: Record<string, { from: number; w: number; big?: boolean; build: (b: Builder) => any }> = {
  home: { w: 10, from: 0, build: home }, // a home to a hospital. The heart of the game
  stairs: { w: 4, from: 2, build: (b) => home(b, 'stairs') }, // fifth floor, no lift: the carry takes longer
  goli: { w: 4, from: 3, build: (b) => home(b, 'goli') }, // the van does not fit: park at the mouth of the lane and wait for the stretcher
  ride_back: { w: 4, from: 2, build: rideBack }, // well again, going home. Starts where you already are
  blood: { w: 3, from: 4, build: blood }, // bags, not a person: no right of way
  transfer: { w: 4, from: 3, build: transfer }, // one hospital has no bed, another has
  crash: { w: 5, from: 5, big: true, build: crash }, // several hurt, room for two. You choose
  corridor: { w: 4, from: 8, big: true, build: corridor }, // police hold the junctions on the road you pick
}
export const TWISTS: Record<
  string,
  { cost: number; only: string[]; hours?: number[]; seat?: boolean | number; dwell?: number; hold?: number }
> = {
  no_lift: { cost: 0.25, only: ['home'], dwell: 2.2 },
  power_cut: { cost: 0.25, only: ['home', 'stairs', 'goli'], hours: [18, 24], dwell: 1.2 },
  worse: { cost: 0.55, only: ['home', 'stairs', 'goli', 'transfer'], hold: 0.86 }, // sounded calmer on the phone than it is
  crowd: { cost: 0.3, only: ['home', 'goli', 'crash'], dwell: 1.6 },
  wrong_door: { cost: 0.4, only: ['home', 'stairs'], dwell: 2.6 }, // the house number is off by a lane
  relatives: { cost: 0.2, only: ['home', 'stairs', 'transfer'], seat: true }, // a cousin takes the spare seat
  queue: { cost: 0.35, only: ['home', 'stairs', 'goli', 'transfer'] }, // long line at the nearest door
  oxygen_low: { cost: 0.35, only: ['home', 'stairs', 'transfer'] },
}
export const heatAt = (n: number) => HEAT.at(n) * ((n + 1) % HEAT.breatherEvery === 0 ? HEAT.breather : 1)

/** Clock minutes in line at a hospital door. Changes every two hours. */
export function doorQueue(h: Place, t: number, seed: string) {
  const r = makeRng(`${seed}:door:${h.id}:${Math.floor(t / 120)}`),
    hour = (t % 1440) / 60,
    busy = hour > 8 && hour < 14 ? 1.5 : hour > 18 && hour < 23 ? 1.2 : 0.7
  return Math.round((h.general ? 2 : 1) + r.range(0, h.general ? 6 : 3) * busy)
}

/** Is there a bed? Decided for two hours at a time, so the player can see it on the map and plan. The only door in the city for something is never full. */
export function bedFree(city: City, h: Place, t: number, seed: string) {
  const sole = h.care.some(
    (c) => c !== 'general' && city.hospitals.filter((q) => q.care.includes(c)).length === 1,
  )
  if (sole) return true
  const b = Math.floor(t / 120),
    hour = (t % 1440) / 60
  return !makeRng(`${seed}:bed:${h.id}:${b}`).chance(
    (h.general ? 0.16 : 0.1) * (hour > 8 && hour < 22 ? 1 : 0.3),
  )
}

/** Where a hurt person can go. right: made for it. general: will take anyone, for three quarters of the credit. */
export function doorsFor(city: City, care: string) {
  const l = city.hospitals.map((h) => ({
    id: h.id,
    fit:
      h.care.includes(care) && (!h.general || care === 'general' || h.care.indexOf(care) > 0)
        ? 'right'
        : h.general
          ? 'general'
          : null,
  }))
  return l.filter((d): d is Door => !!d.fit)
}

/**
 * @param {{seed:string, n:number, t:number, from:{edge:number, at:number}, season:string, recent:{areas:string[],kinds:string[],big:string[]}, board:object[], sinceBig:number}} ctx  from: where the ambulance is, or will be when it is free
 * @returns {object|null} a call, or null if nothing fair can ring from here right now
 */
export function makeCall(city: City, traffic: Traffic, ctx: Context): Call | null {
  const heat = heatAt(ctx.n),
    hour = (ctx.t % 1440) / 60,
    bigDue = ctx.sinceBig >= HEAT.bigEvery && !ctx.board.some((c) => c.big)
  for (let t = 0; t < 36; t++) {
    const rng = makeRng(`${ctx.seed}:call:${ctx.n}:${t}`),
      loose = t > 16
    const kind = rng.weighted(Object.keys(KINDS), (k) => {
      const K = KINDS[k]
      if (ctx.n < K.from || (K.big && !bigDue)) return 0
      if (bigDue && t < 14) return K.big ? 1 : 0
      return K.w * (ctx.recent.kinds.includes(k) && k !== 'home' ? 0.25 : 1)
    })
    const b = { city, traffic, ctx, rng, loose, heat, hour },
      d = KINDS[kind!].build(b)
    if (!d) continue
    const call = finish(b, kind!, d)
    if (call) return call as Call
  }
  return null
}
// ---------------------------------------------------------------- building blocks
const hospital = (city: City, id: string) => city.hospitals.find((h) => h.id === id)!,
  AB = { aboard: true }
const eta = (b: Builder, from: Spot, to: Spot, who: { aboard?: boolean }) => {
  const w = b.city.way(from, to, (d, s) => b.traffic.secondsLater(d, s, who))
  return w ? { min: w.s * CLOCK.minPerS, m: w.m } : null
}
/** A doorway somewhere in the city, between lo and hi metres from a point as the crow flies. */
function door(
  b: Builder,
  near: Spot,
  lo: number,
  hi: number,
  test: (a: City['areas'][number], e: Edge) => boolean = () => true,
) {
  const { city, rng, ctx } = b,
    o = city.point(near.edge, near.at)
  for (let i = 0; i < 60; i++) {
    const ang = rng.range(0, 6.2832),
      r = Math.sqrt(rng.range(lo * lo, hi * hi)),
      x = o.x + Math.cos(ang) * r,
      z = o.z + Math.sin(ang) * r
    if (city.kindAt(x, z) !== 0) continue
    const n = city.nearest(x, z)
    if (!n || n.d > 60) continue
    const e = city.E[n.edge]
    if (e.c < 4 || e.l || e.m < 30) continue
    const at = Math.min(e.m - 10, Math.max(10, n.s)),
      p = city.point(n.edge, at),
      a = city.areas[city.areaAt(p.x, p.z)]
    if (!b.loose && (ctx.recent.areas.includes(a.name) || ctx.board.some((c) => c.area === a.name))) continue
    if (!test(a, e)) continue
    return {
      edge: n.edge,
      at: Math.round(at * 10) / 10,
      side: n.side,
      x: Math.round(p.x * 10) / 10,
      z: Math.round(p.z * 10) / 10,
      area: a.name,
      style: a.style,
    }
  }
  return null
}
const NAMES = {
  f: [
    'Rahima',
    'Shirin',
    'Nasreen',
    'Moushumi',
    'Salma',
    'Parul',
    'Jharna',
    'Ayesha',
    'Ruma',
    'Shefali',
    'Kohinoor',
    'Mitu',
    'Dipa',
    'Lipi',
    'Monowara',
    'Tania',
  ],
  m: [
    'Karim',
    'Jamal',
    'Habib',
    'Selim',
    'Rafiq',
    'Bimal',
    'Shafiq',
    'Anwar',
    'Nitai',
    'Masud',
    'Kamal',
    'Polash',
    'Ratan',
    'Yusuf',
    'Babul',
    'Tareq',
  ],
}
function person(
  b: Builder,
  want: (C: Condition, k: string) => boolean,
  area: string | null = null,
  scene = false,
) {
  const { rng, ctx, hour } = b,
    k = rng.weighted(Object.keys(CONDITIONS), (q) => {
      const C = CONDITIONS[q]
      if (want && !want(C, q)) return 0
      if (C.scene && !scene) return 0
      if (C.hours && (hour < C.hours[0] || hour > C.hours[1])) return 0
      if (C.style && area && !C.style.includes(area)) return 0
      return C.w * (C.seasons?.[ctx.season] ?? 1) + (C.w === 0 ? C.seasons?.[ctx.season] || 0 : 0)
    })
  if (!k) return null
  const C = CONDITIONS[k],
    sex = C.sex || (rng.chance(0.5) ? 'f' : 'm')
  return {
    cond: k,
    care: C.care,
    triage: C.triage,
    hold: C.hold,
    rough: C.rough,
    sit: !!C.sit,
    sex,
    age: rng.int(C.age[0], C.age[1]),
    name: rng.pick(NAMES[sex]),
  }
}
/** What is already ringing decides what rings next, so there is always something to weigh up. */
function mix(b: Builder) {
  const reds = b.ctx.board.filter((c) => c.triage === 'red').length,
    w =
      reds >= (b.heat > 2.2 ? 2 : 1)
        ? { red: 0, amber: 5, green: 4 }
        : b.ctx.board.length
          ? { red: 6, amber: 3, green: 2 }
          : { red: 3, amber: 5, green: 3 }
  return b.rng.weighted(['red', 'amber', 'green'], (q) => w[q as keyof typeof w])
}

function home(b: Builder, variant: 'home' | 'stairs' | 'goli' = 'home') {
  const tri = mix(b),
    p0 = person(b, (C) => C.triage === tri, null)
  if (!p0) return null
  const C = CONDITIONS[p0.cond]
  const pick = door(
    b,
    b.ctx.from,
    240,
    b.loose ? 2300 : 1450,
    (a, e) =>
      (variant === 'goli' ? e.c === 6 : variant === 'stairs' ? a.style !== 'low' : true) &&
      (!C.style || C.style.includes(a.style)),
  )
  if (!pick) return null
  return {
    pick,
    people: [p0],
    dwell: { home: 2, stairs: 4.5, goli: 4 }[variant],
    floor: variant === 'stairs' ? b.rng.int(4, 6) : variant === 'home' ? b.rng.int(0, 3) : 0,
  }
}
function rideBack(b: Builder) {
  const h = b.rng.weighted(b.city.hospitals, (q) => {
      const p = b.city.point(b.ctx.from.edge, b.ctx.from.at)
      return 1 / (200 + Math.hypot(q.x - p.x, q.z - p.z))
    }),
    to = door(b, h!, 400, 1900)
  if (!to) return null
  return {
    pick: spot(h!),
    from: h!.id,
    home: to,
    people: [
      {
        cond: 'well',
        care: null,
        triage: 'green',
        hold: 240,
        rough: 0.5,
        sit: true,
        sex: b.rng.chance(0.5) ? 'f' : 'm',
        age: b.rng.int(20, 80),
        name: b.rng.pick(NAMES.f),
      },
    ],
    dwell: 2,
  }
}
const spot = (h: Place) => ({
  edge: h.edge,
  at: h.at,
  side: 1,
  x: h.x,
  z: h.z,
  area: h.name,
  style: 'campus',
})
function blood(b: Builder) {
  const gs = b.city.hospitals.filter((h) => h.general),
    from = b.rng.pick(gs),
    to = b.rng.pick(
      b.city.hospitals.filter((h) => h !== from && Math.hypot(h.x - from.x, h.z - from.z) > 500),
    )
  return {
    pick: spot(from),
    from: from.id,
    to: [{ id: to.id, fit: 'right' }],
    people: [
      {
        cond: 'blood',
        care: null,
        triage: 'amber',
        hold: 95,
        rough: 0.3,
        sit: true,
        sex: 'm',
        age: 0,
        name: '',
      },
    ],
    dwell: 1.5,
    cargo: true,
  }
}
function transfer(b: Builder) {
  const from = b.rng.pick(b.city.hospitals.filter((h) => h.general)),
    p = person(b, (C) => ['heart', 'stroke', 'burn', 'kidney', 'lungs', 'trauma'].includes(C.care))
  if (!p) return null
  const to = doorsFor(b.city, p.care).filter(
    (d) =>
      d.fit === 'right' &&
      d.id !== from.id &&
      Math.hypot(hospital(b.city, d.id).x - from.x, hospital(b.city, d.id).z - from.z) > 300,
  )
  if (!to.length) return null
  return {
    pick: spot(from),
    from: from.id,
    to,
    people: [{ ...p, sit: false, hold: Math.round(p.hold * 1.1) }],
    dwell: 3,
  }
}
/** The big one: more people than places. Each needs a different door. */
function crash(b: Builder) {
  const scene = b.rng.weighted(['bus', 'ghat', 'fire', 'site'], (k) => (k === 'ghat' ? 2 : 3)),
    pick = door(
      b,
      b.ctx.from,
      300,
      2400,
      (a, e) =>
        !b.ctx.recent.big.includes(a.name) &&
        (scene === 'bus'
          ? e.c === 4
          : scene === 'ghat'
            ? ['old', 'low'].includes(a.style)
            : scene === 'site'
              ? ['planned', 'low', 'works', 'office'].includes(a.style)
              : true),
    )
  if (!pick) return null
  const n = b.rng.int(3, 3 + Math.min(2, Math.floor(b.heat / 1.6))),
    want = {
      bus: ['crushed', 'struck', 'fracture', 'child'],
      ghat: ['struck', 'crushed', 'fracture', 'child', 'heart'],
      fire: ['burn', 'asthma', 'child', 'fracture'],
      site: ['fall', 'struck', 'fracture'],
    }[scene!]!,
    people = []
  for (let i = 0; i < n; i++) {
    const p = person(b, (_C, q) => want.includes(q), null, true)
    if (p) people.push({ ...p, hold: Math.round(p.hold * 1.15) })
  }
  if (!people.some((p) => p.triage === 'red') || people.length < 3) return null
  return { pick, people, scene, dwell: 2 }
}
/** Police hold every junction on the road you choose, for 35 clock minutes. Choose well: the rest of the city pays for it. */
function corridor(b: Builder) {
  const gs = b.city.hospitals,
    from = b.rng.pick(gs.filter((h) => h.general)),
    to = gs.filter(
      (h) =>
        Math.hypot(h.x - from.x, h.z - from.z) > 1800 &&
        h.id !== from.id &&
        !b.ctx.recent.big.includes(h.name),
    )
  if (!to.length) return null
  const dst = b.rng.pick(to),
    p =
      person(b, (C) => dst.care.includes(C.care) && C.triage === 'red') ||
      person(b, (C) => C.triage === 'red')
  return {
    pick: spot(from),
    from: from.id,
    to: [{ id: dst.id, fit: 'right' }],
    people: [{ ...p, sit: false, rough: 2, hold: 100 }],
    dwell: 3,
    escort: true,
    area: dst.name,
  }
}

// ---------------------------------------------------------------- twists, time, pay
function finish(b: Builder, kind: string, d: Draft) {
  const { city, ctx, rng, heat, hour } = b,
    big = !!KINDS[kind].big,
    twists: string[] = []
  let room = heat - 1,
    dwell = d.dwell,
    holdX = 1,
    seat = 0
  for (let i = 0; i < HEAT.maxTwists && room > 0.2 && d.people[0].cond !== 'well'; i++) {
    const k = rng.weighted(Object.keys(TWISTS), (q) => {
      const T = TWISTS[q]
      return twists.includes(q) ||
        T.cost > room ||
        !T.only.includes(kind) ||
        (T.hours && (hour < T.hours[0] || hour > T.hours[1])) ||
        (q === 'no_lift' && !(d.floor! > 2))
        ? 0
        : 1
    })
    if (!k || rng.chance(0.4)) break
    twists.push(k)
    room -= TWISTS[k].cost
    dwell += TWISTS[k].dwell || 0
    holdX *= TWISTS[k].hold || 1
    seat += TWISTS[k].seat ? 1 : 0
  }
  // can it be done, starting now, with the traffic as it is heading
  const go = eta(b, ctx.from, d.pick, { aboard: false })
  if (!go || go.min > LIMITS.maxTripMin * 0.6) return null
  const worst = d.people.reduce((a, p) => (p.hold < a.hold ? p : a)),
    to = d.home ? null : d.to || doorsFor(city, worst.care)
  let best = null
  if (d.home) {
    const e = eta(b, d.pick, d.home, AB)
    if (e) best = { id: null, ...e, door: 1 }
  } else
    for (const q of to!) {
      const h = hospital(city, q.id)
      if (!d.cargo && !d.escort && !bedFree(city, h, ctx.t, ctx.seed)) continue
      const e = eta(b, d.pick, h, d.cargo ? {} : AB)
      if (!e) continue
      const door = doorQueue(h, ctx.t, ctx.seed),
        v = e.min + door + (q.fit === 'right' ? 0 : 9)
      if (!best || v < best.v!) best = { id: q.id, ...e, door, v }
    }
  if (!best || best.min > LIMITS.maxTripMin || best.m + go.m < LIMITS.minTripM) return null
  const needMin = go.min + dwell + best.min + best.door,
    slack = Math.max(LIMITS.slackMin, LIMITS.slackMax - 0.16 * heat),
    must = needMin * slack,
    hold = Math.round(Math.max(worst.hold * holdX, must))
  if (hold > worst.hold * (b.loose ? 2.6 : 1.7)) return null
  const people = d.people.map((p) => ({
      ...p,
      hold: Math.max(p.hold, Math.round((hold * p.hold) / worst.hold)),
    })),
    tri = people.some((p) => p.triage === 'red')
      ? 'red'
      : people.some((p) => p.triage === 'amber')
        ? 'amber'
        : 'green',
    kmReal = ((go.m * 0.4 + best.m) * 2) / 1000,
    pay =
      Math.round(
        ((PAY.base + PAY.perKm * kmReal) * PAY[tri] * (big ? PAY.big : 1) * (1 + 0.06 * heat)) / PAY.round,
      ) * PAY.round
  return {
    id: `${ctx.seed}:${ctx.n}`,
    n: ctx.n,
    kind,
    big,
    scene: d.scene || null,
    t: ctx.t,
    pick: d.pick,
    area: d.pick.area,
    people,
    triage: tri,
    to,
    home: d.home || null,
    fromHospital: d.from || null,
    best: best.id,
    cargo: !!d.cargo,
    escort: !!d.escort,
    floor: d.floor || 0,
    dwellMin: Math.round(dwell * 10) / 10,
    seatTaken: seat,
    twists,
    heat: +heat.toFixed(2),
    hold,
    needMin: Math.round(needMin),
    goMin: Math.round(go.min),
    tripMin: Math.round(best.min),
    m: Math.round(go.m + best.m),
    pay,
    score: people.slice(0, 2).reduce((s, p) => s + SCORE.person[p.triage], 0) + (big ? 200 : 0),
    passesAt: Math.round(ctx.t + hold * CALLS.passedOnAt),
    bigArea: big ? d.area || d.pick.area : null,
  }
}
/** If `first` is done first, which of the others can still be reached in time? Shown on every row of the calls board. Returns { callId: minutes to spare }; under 0 is too late. */
export function ifFirst(
  city: City,
  traffic: Traffic,
  board: Call[],
  first: string,
  from: Spot,
  t: number,
  seed: string,
) {
  const who = { aboard: true },
    min = (a: Spot, b: Spot, w: { aboard?: boolean }, after = 0) => {
      const p = city.way(a, b, (d, s) => traffic.secondsLater(d, s + after / CLOCK.minPerS, w))
      return p ? p.s * CLOCK.minPerS : 999
    },
    door = (c: Call) => c.home || city.hospitals.find((h) => h.id === c.best)!,
    queue = (c: Call) => (c.home ? 1 : doorQueue(door(c) as Place, t, seed)),
    c0 = board.find((c) => c.id === first)!,
    d0 = door(c0),
    t0 = min(from, c0.pick, {}) + c0.dwellMin,
    done = t0 + min(c0.pick, d0, who, t0) + queue(c0),
    out = { [first]: Math.round(c0.hold - (t - c0.t) - (done - queue(c0))) }
  for (const c of board)
    if (c !== c0)
      out[c.id] = Math.round(
        c.hold - (t - c.t) - done - min(d0, c.pick, {}, done) - c.dwellMin - min(c.pick, door(c), who, done),
      )
  return out
}
/** Clock minutes until the next ring. */
export function nextGap(seed: string, n: number) {
  const r = makeRng(`${seed}:gap:${n}`)
  return Math.max(CALLS.gapMin[1], CALLS.gapMin[0] - CALLS.perHeat * heatAt(n)) * r.range(0.7, 1.35)
}
