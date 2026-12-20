import type { Call, Patient } from './calls'
import type { City, Spot } from './city'
import type { Van } from '../sim/van'
import type { Traffic } from '../sim/traffic'
export type Run = ReturnType<typeof newShift>
// One run: calls in, people delivered, score out, for ever. Plain data and pure changes, so it can be saved at any moment.
import {
  CALLS,
  CLOCK,
  EMPTY,
  LIMITS,
  MEMORY,
  NEEDS,
  PRICE,
  SCORE,
  START,
  UPGRADES,
  VANS,
  VITAL,
} from '../tuning'
import { doorQueue, makeCall, nextGap } from './calls'

export const newShift = ({
  seed,
  season,
  at,
  driver = 'rahim',
  van = 'microbus',
}: {
  seed: string
  season: string
  at: Spot
  driver?: string
  van?: keyof typeof VANS
}) => ({
  seed,
  season,
  driver,
  t: CLOCK.startMin,
  day: 0,
  at,
  n: 0,
  sinceBig: 0,
  nextCallAt: CLOCK.startMin + CALLS.firstMin,
  board: [] as Call[],
  taken: null as string | null,
  aboard: [] as Patient[],
  van,
  vans: ['microbus'],
  seats: VANS[van].seats,
  marks: START.marks,
  money: START.money,
  oxygen: START.oxygen,
  spares: START.spares,
  needs: { ...START.needs },
  leak: null as null | { s: number; from: number },
  upgrades: [] as string[],
  score: 0,
  streak: 1,
  bestStreak: 1,
  combo: 0,
  recent: { areas: [] as string[], kinds: [] as string[], big: [] as string[] },
  plan: null,
  trips: 0,
  escort: null as { arcs: number[]; until: number } | null,
  pose: null as Van | null,
  safePose: null as Van | null,
  stats: {
    calls: 0,
    people: 0,
    red: 0,
    stable: 0,
    passed: 0,
    lost: 0,
    km: 0,
    near: 0,
    reroutes: 0,
    wrongWay: 0,
    waited: 0,
  },
  over: null as null | { place: string },
})
const push = (l: string[], v: string, n: number) => [v, ...l.filter((x) => x !== v)].slice(0, n),
  has = (run: Run, u: string) => run.upgrades.includes(u)
const gain = (run: Run, pts: number) => {
  const g = Math.round(pts * run.streak)
  run.score += g
  return g
}
const bump = (run: Run, by: number) => {
  run.streak = Math.min(SCORE.streakCap, Math.max(1, +(run.streak + by).toFixed(3)))
  run.bestStreak = Math.max(run.bestStreak, run.streak)
}
/** A patient is in the back: traffic parts, the police wave you through, you may drive against the flow. Blood bags and people going home do not count. */
export const rightOfWay = (run: Run) => run.aboard.some((p) => p.cond !== 'well' && p.cond !== 'blood')
/** The van being driven. Change it at any hospital, with nobody aboard. */
export const vanOf = (
  run: Run,
): typeof VANS.microbus & { goli?: boolean; care?: number; slip?: number; oxygen?: number } =>
  VANS[run.van] || VANS.microbus
/** Clock minutes at the door. A small van drives right into a lane, so nobody carries a stretcher out to it. */
export const dwellOf = (run: Run, call: Call) =>
  call.kind === 'goli' && vanOf(run).goli ? Math.max(2, call.dwellMin - 2) : call.dwellMin
/** How well a jam opens for this van. Pass it to traffic.speed as siren. A narrow van needs less room. */
export const siren = (run: Run) => (has(run, 'siren') ? 1.3 : 1) * (vanOf(run).slip || 1)
/** One stretcher, and seats beside it. A sitting patient may lie on the stretcher if the seats are full; a cousin who comes along needs a seat. */
export const room = (run: Run) => {
  const lying = run.aboard.filter((p) => !p.sit).length,
    sitting = run.aboard.filter((p) => p.sit).length + run.aboard.reduce((n, p) => n + (p.kin || 0), 0),
    over = Math.max(0, sitting - run.seats)
  return { stretcher: lying + over ? 0 : 1, seats: Math.max(0, run.seats - sitting) }
}
export const canLoad = (run: Run, p: Patient) => {
  const r = room(run)
  return p.sit ? r.seats > 0 || r.stretcher > 0 : r.stretcher > 0
}
/** 1 to 0. How a waiting or riding person is doing at minute t. */
export const vitalAt = (p: Patient, t: number) => {
  const dt = Math.max(0, t - p.since)
  let drop = dt
  if (p.oxygenTo > p.since) drop -= Math.min(dt, p.oxygenTo - p.since) * (1 - VITAL.oxygenShare)
  return Math.max(0, p.vital - drop / p.hold)
}
export const minutesLeft = (p: Patient, t: number) => Math.max(0, Math.round(vitalAt(p, t) * p.hold))
const settle = (p: Patient, t: number) => {
  p.vital = vitalAt(p, t)
  p.since = t
}

export const act = {
  /** Call once a clock minute. Rings the phone, drops calls that others took. @returns {{type:string, call?:object}[]} what to show */
  tick(
    run: Run,
    city: City,
    traffic: Traffic,
    freeAt: Spot | null = null,
    generate: typeof makeCall = makeCall,
  ) {
    const out = []
    run.day = Math.floor(run.t / 1440)
    for (const c of run.board.filter((c) => run.t >= c.passesAt && run.taken !== c.id)) {
      run.board = run.board.filter((x) => x !== c)
      run.stats.passed += 1
      if (c.triage !== 'green') bump(run, -SCORE.passedOn)
      out.push({ type: 'passed', call: c })
    }
    if (run.t >= run.nextCallAt) {
      if (run.board.length < LIMITS.boardMax) {
        const c = generate(city, traffic, {
          seed: run.seed,
          n: run.n,
          t: run.t,
          from: freeAt || run.at,
          season: run.season,
          recent: run.recent,
          board: run.board,
          sinceBig: run.sinceBig,
        })
        if (c) {
          c.people = c.people.map((p, i) => ({
            ...p,
            id: c.id + ':' + i,
            vital: 1,
            since: run.t,
            oxygenTo: 0,
          }))
          run.board.push(c)
          run.recent.kinds = push(run.recent.kinds, c.kind, MEMORY.kinds)
          run.recent.areas = push(run.recent.areas, c.area, MEMORY.areas)
          run.sinceBig = c.big ? 0 : run.sinceBig + 1
          if (c.bigArea) run.recent.big = push(run.recent.big, c.bigArea, MEMORY.bigAreas)
          out.push({ type: 'ring', call: c })
        }
      }
      run.n += 1
      run.nextCallAt = run.t + (run.n === 1 ? CALLS.secondMin : nextGap(run.seed, run.n))
    }
    for (const p of run.aboard)
      if (p.hold && vitalAt(p, run.t) <= 0 && p.cond !== 'well' && p.cond !== 'blood') {
        p.graceFrom ??= run.t
        if (run.t - p.graceFrom >= VITAL.graceMin) out.push({ type: 'handover', person: p })
      }
    return out
  },
  take(run: Run, id: string) {
    run.taken = id
  },
  /** Let one go on purpose. Another ambulance gets it. Costs a little streak, never a mark. */
  passOn(run: Run, id: string) {
    const c = run.board.find((x) => x.id === id)
    run.board = run.board.filter((x) => x.id !== id)
    if (run.taken === id) run.taken = null
    run.stats.passed += 1
    if (c && c.triage !== 'green') bump(run, -SCORE.passedOn)
  },
  /** At the door, after the dwell. who: ids of the people to load; on a big call you choose. Returns those now aboard. */
  load(run: Run, callId: string, who: string[] | null = null) {
    const c = run.board.find((x) => x.id === callId)
    if (!c) return []
    const got: string[] = []
    for (const p of c.people) {
      if (who && !who.includes(p.id)) continue
      if (!canLoad(run, p)) continue
      settle(p, run.t)
      const kin = c.seatTaken && room(run).seats > (p.sit ? 1 : 0) ? 1 : 0
      run.aboard.push({
        ...p,
        hold: p.hold * (vanOf(run).care || 1),
        kin,
        call: c.id,
        to: c.to && c.people.length === 1 ? c.to : null,
        home: c.home,
        from: c.pick.area,
        pay: Math.round(c.pay / Math.min(2, c.people.length)),
        score: c.score / Math.min(2, c.people.length),
        escort: c.escort,
        loadedAt: run.t,
      })
      got.push(p.id)
    }
    c.people = c.people.filter((p) => !got.includes(p.id))
    if (!c.people.length || !c.big) run.board = run.board.filter((x) => x !== c)
    else c.passesAt = Math.round(run.t + 45)
    if (run.taken === callId) run.taken = null
    return got
  },
  oxygen(run: Run) {
    const endless = vanOf(run).oxygen === Infinity,
      p = run.aboard
        .filter((q) => q.triage === 'red')
        .sort((a, b) => vitalAt(a, run.t) - vitalAt(b, run.t))[0]
    if (!p || (!endless && run.oxygen < 1) || p.oxygenTo > run.t) return false
    if (!endless) run.oxygen -= 1
    settle(p, run.t)
    p.oxygenTo = run.t + VITAL.oxygenMin
    return true
  },
  /** kind: a key of VITAL.bump. force 0 to 1. Everyone aboard feels it. */
  jolt(run: Run, kind: keyof typeof VITAL.bump, force = 1) {
    for (const p of run.aboard) {
      settle(p, run.t)
      p.vital = Math.max(
        0,
        p.vital - VITAL.bump[kind] * force * p.rough * vanOf(run).bump * (has(run, 'springs') ? 0.5 : 1),
      )
      p.jolts = (p.jolts || 0) + 1
    }
    if (kind === 'crash') bump(run, -0.1)
  },
  /** Everyone who belongs at this door gets out. fit: 'right' or 'general'. Returns the score card for each. */
  deliver(run: Run, personId: string, fit = 'right') {
    const i = run.aboard.findIndex((p) => p.id === personId)
    if (i < 0) return null
    const p = run.aboard.splice(i, 1)[0],
      v = vitalAt(p, run.t),
      state = v > VITAL.stableOver ? 'stable' : v > VITAL.criticalUnder ? 'holding' : 'critical',
      k =
        (state === 'stable' ? SCORE.stable : state === 'critical' ? SCORE.critical : 1) *
        (fit === 'right' ? 1 : 0.75),
      smooth = !p.jolts && p.cond !== 'blood' ? SCORE.smooth : 0,
      pts = gain(run, p.score * k + smooth),
      pay = Math.round((p.pay * (fit === 'right' ? 1 : 0.75)) / 10) * 10
    run.money += pay
    bump(run, SCORE.streakCall)
    run.stats.calls += 1
    if (p.cond !== 'blood') run.stats.people += 1
    if (p.triage === 'red') run.stats.red += 1
    if (state === 'stable') run.stats.stable += 1
    if (p.escort) run.escort = null
    return {
      name: p.name,
      cond: p.cond,
      state,
      vital: v,
      fit,
      smooth: !!smooth,
      points: pts,
      pay,
      minutes: Math.round(run.t - p.loadedAt),
    }
  },
  /** Too late for the road: a doctor's car meets you and takes over. One mark gone. Nobody dies on screen. Returns true if the run goes on. */
  handover(run: Run, personId: string, place: string) {
    if (run.over) return false
    run.aboard = run.aboard.filter((p) => p.id !== personId)
    run.marks -= 1
    run.stats.lost += 1
    run.streak = 1
    if (run.marks <= 0) {
      run.over = { place }
      return false
    }
    return true
  },
  near(run: Run, closeness: number) {
    const g = gain(run, SCORE.near[0] + (SCORE.near[1] - SCORE.near[0]) * Math.min(1, Math.max(0, closeness)))
    bump(run, SCORE.streakNear)
    run.stats.near += 1
    return g
  },
  /** Needs run down. m metres driven and s seconds gone since the last call; stopped: in a jam. */
  wear(run: Run, m: number, s: number, { hot = false } = {}) {
    const N = NEEDS,
      n = run.needs
    n.fuel = Math.max(0, n.fuel - (m * N.fuel.perM + s / N.fuel.idleS) / (has(run, 'tank') ? 1.5 : 1))
    n.water = Math.max(0, n.water - (s / N.water.emptyS) * (hot ? N.water.heat : 1))
    n.food = Math.max(0, n.food - s / N.food.emptyS)
    run.stats.km += (m * 2) / 1000
    if (run.leak) {
      n.tyre = Math.max(0, n.tyre - s / run.leak.s / (has(run, 'tyres') ? 3 : 1))
    }
  },
  puncture(run: Run, hard: boolean) {
    if (!run.leak) run.leak = { s: hard ? NEEDS.tyre.leakS[0] : NEEDS.tyre.leakS[1], from: run.t }
  },
  /** How the van drives right now. speed: share of full speed. mps: a hard cap, or null. */
  handling(run: Run) {
    const n = run.needs
    let speed = vanOf(run).speed,
      mps = null
    if (n.food <= 0) speed *= EMPTY.foodSpeed
    if (n.tyre < NEEDS.tyre.low) speed *= EMPTY.tyreSpeed
    if (n.tyre <= 0) mps = EMPTY.rimMps
    if (n.fuel <= 0) mps = EMPTY.pushMps
    return { speed, mps, turn: n.water <= 0 ? EMPTY.waterTurn : 1, pull: n.tyre < NEEDS.tyre.low ? 0.18 : 0 }
  },
  buy(run: Run, what: string, share = 1) {
    const B: Record<string, [number, () => void]> = {
      fuel: [
        PRICE.fuelFull,
        () => {
          run.needs.fuel = Math.min(1, run.needs.fuel + share)
        },
      ],
      fuelCan: [
        PRICE.fuelCan,
        () => {
          run.needs.fuel = Math.min(1, run.needs.fuel + 0.2)
        },
      ],
      water: [
        PRICE.water,
        () => {
          run.needs.water = Math.min(1, run.needs.water + 0.5)
        },
      ],
      coconut: [
        PRICE.coconut,
        () => {
          run.needs.water = 1
          run.needs.food = Math.min(1, run.needs.food + 0.1)
        },
      ],
      tea: [
        PRICE.tea,
        () => {
          run.needs.water = Math.min(1, run.needs.water + 0.2)
          run.needs.food = Math.min(1, run.needs.food + 0.15)
        },
      ],
      meal: [
        PRICE.meal,
        () => {
          run.needs.food = 1
        },
      ],
      patch: [
        PRICE.patch,
        () => {
          run.leak = null
          run.needs.tyre = 1
        },
      ],
      spare: [
        PRICE.spare,
        () => {
          run.spares += 1
        },
      ],
      oxygen: [
        PRICE.oxygen,
        () => {
          run.oxygen += 1
        },
      ],
      toll: [PRICE.toll, () => {}],
    }
    const [tk, do_] = B[what] || [
        UPGRADES[what as keyof typeof UPGRADES]?.tk,
        () => {
          if (!has(run, what)) run.upgrades.push(what)
          run.seats = vanOf(run).seats + (has(run, 'seat') ? 1 : 0)
        },
      ],
      cost = Math.round((tk || 0) * (what === 'fuel' ? share : 1))
    if (!tk || run.money < cost) return false
    run.money -= cost
    do_()
    return true
  },
  /** Buy a van once, then swap freely. Only with nobody aboard. Returns true if you are now driving it. */
  drive(run: Run, id: keyof typeof VANS) {
    const v = VANS[id]
    if (!v || run.aboard.length) return false
    if (!run.vans.includes(id)) {
      if (run.money < v.tk) return false
      run.money -= v.tk
      run.vans.push(id)
    }
    run.van = id
    run.seats = v.seats + (has(run, 'seat') ? 1 : 0)
    return true
  },
  /** Never stuck: with no money the pump gives a third of a tank on credit, taken from the next fares. */
  credit(run: Run) {
    run.needs.fuel = Math.max(run.needs.fuel, 0.35)
    run.money -= 300
  },
  spare(run: Run) {
    if (run.spares < 1) return false
    run.spares -= 1
    run.leak = null
    run.needs.tyre = 1
    return true
  },
}
export { doorQueue }
/** The row kept in Past runs and drawn on the share card. */
export const summary = (run: Run, when = 0) => ({
  id: `${run.seed}:${run.stats.calls}:${run.score}`,
  seed: run.seed,
  season: run.season,
  score: run.score,
  when,
  days: run.day + 1,
  bestStreak: run.bestStreak,
  ...run.stats,
  km: Math.round(run.stats.km),
  place: run.over?.place || '',
})
