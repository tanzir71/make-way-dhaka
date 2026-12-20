// npm run test:missions
import { loadCity } from './load.mjs'
import { roadName } from '../src/jobs/city.ts'
import { play } from './bot.mjs'
import { CONDITIONS, KINDS, TWISTS, doorsFor, heatAt } from '../src/jobs/calls.ts'
import { dayEvents, incident, roadside, CITY, ROADSIDE, SEASONS, gateDown } from '../src/jobs/events.ts'
import { options, recheck } from '../src/jobs/routes.ts'
import { makeRng } from '../src/jobs/rng.ts'
import { makeTraffic } from '../src/jobs/traffic.ts'
import { act, newShift, rightOfWay, summary, canLoad } from '../src/jobs/shift.ts'
import { makeSaves } from '../src/jobs/save.ts'
import { LIMITS, SAVE, VERGE_M, ROAD, HEAT, VANS } from '../src/tuning.ts'
import { textOf } from '../src/ui/text.en.ts'
let bad = 0
const ok = (c, m, x) => {
    if (!c && bad++ < 20) console.log('FAIL', m, x ?? '')
  },
  city = await loadCity(process.argv[2] || 'public/world'),
  t0 = performance.now(),
  sum = (a) => a.reduce((x, y) => x + y, 0),
  pct = (a, b) => Math.round((a / b) * 100) + '%',
  count = (o, k) => (o[k] = (o[k] || 0) + 1)
const FAST = process.argv.includes('--fast')
// 1. the map: one piece, every hospital and pump on a road, every place can reach every hospital
{
  const seen = new Set([0]),
    st = [0]
  while (st.length)
    for (const d of city.out[st.pop()]) {
      const v = city.head(d)
      if (!seen.has(v)) {
        seen.add(v)
        st.push(v)
      }
    }
  ok(seen.size === city.N.length, 'one connected city', seen.size)
  for (const c of Object.values(CONDITIONS))
    ok(
      doorsFor(city, c.care).some((d) => d.fit === 'right'),
      'a right door for',
      c.care,
    )
  ok(
    city.E.every((e) => ROAD[e.c] && e.m > 0),
    'edges',
  )
}
// 2. every call, everywhere: fair when it rings, and it reads well
const kinds = {},
  conds = {},
  areas = new Set(),
  tri = {},
  twists = {},
  big = []
let calls = 0,
  board2 = 0,
  steps = 0,
  jamLate = 0
const slack = []
const onCall = (c, run) => {
  calls++
  count(kinds, c.kind)
  for (const p of c.people) count(conds, p.cond)
  areas.add(c.area)
  count(tri, c.triage)
  c.twists.forEach((t) => count(twists, t))
  if (c.big) big.push(c.bigArea)
  ok(c.hold >= c.needMin * LIMITS.slackMin - 1, 'time to do it', [c.kind, c.hold, c.needMin])
  ok(c.tripMin <= LIMITS.maxTripMin, 'trip too long', c.tripMin)
  ok(c.pay > 0 && c.score > 0, 'reward', c)
  ok(c.home || c.to.length, 'a door to go to', c.kind)
  ok(Number.isFinite(c.pick.x) && city.E[c.pick.edge], 'a real doorway')
  ok(!/\b(undefined|NaN|null)\b|\[object/.test(JSON.stringify(textOf(c, city))), 'text', textOf(c, city))
  ok(c.twists.length <= HEAT.maxTwists, 'twists')
  ok(
    !c.people.some(
      (p) =>
        CONDITIONS[p.cond]?.seasons && CONDITIONS[p.cond].w === 0 && !CONDITIONS[p.cond].seasons[run.season],
    ),
    'season',
    c.people,
  )
  slack.push(c.hold / c.needMin)
}
const onStep = (run) => {
  steps++
  if (run.board.length > 1) board2++
  ok(run.board.length <= LIMITS.boardMax, 'board size')
  ok(
    run.aboard.filter((p) => !p.sit).length <= 1 && run.aboard.length <= 1 + run.seats,
    'room aboard',
    run.aboard.map((p) => p.sit),
  )
  ok(
    !run.aboard.some((p) => p.cond === 'blood') || run.aboard.length > 1 || !rightOfWay(run),
    'blood has no right of way',
  )
}
const R = []
for (let r = 0; r < (FAST ? 4 : 16); r++) {
  const o = play(city, {
    seed: 'long-' + r,
    season: SEASONS[r % 4],
    minutes: 1440 * (r < 2 ? 12 : 4),
    onCall,
    onStep,
  })
  R.push(o)
  const s = o.run.stats
  ok(s.people + s.lost <= sum(o.log.map((c) => c.people.length)), 'nobody from nowhere')
  ok(!o.run.over || o.run.marks === 0, 'ends only at no marks')
}
ok(FAST || Object.keys(kinds).length === Object.keys(KINDS).length, 'every kind rang', kinds)
ok(
  FAST || Object.keys(conds).length >= Object.keys(CONDITIONS).length,
  'every condition',
  Object.keys(conds).length,
)
ok(areas.size > 70, 'all over the city', areas.size)
for (let i = 1; i < big.length; i++)
  if (big[i] === big[i - 1]) ok(false, 'big call in the same place twice', big[i])
// 3. choices matter. The same days, played by different habits
const habit = (o) => {
  const l = []
  for (let i = 0; i < (FAST ? 6 : 24); i++)
    l.push(play(city, { seed: 'habit-' + i, season: SEASONS[i % 4], minutes: 900, ...o }))
  return {
    score: Math.round(sum(l.map((x) => x.run.score)) / l.length),
    people: +(sum(l.map((x) => x.run.stats.people)) / l.length).toFixed(1),
    red: +(sum(l.map((x) => x.run.stats.red)) / l.length).toFixed(1),
    lost: +(sum(l.map((x) => x.run.stats.lost)) / l.length).toFixed(2),
    passed: +(sum(l.map((x) => x.run.stats.passed)) / l.length).toFixed(1),
    over: l.filter((x) => x.run.over).length + ' of ' + l.length,
  }
}
const H = {
  'weighs time, distance and need, re-routes': habit({}),
  'same, never re-routes': habit({ route: 'now' }),
  'same, always the shortest road': habit({ route: 'short' }),
  'nearest call first': habit({ choose: 'near' }),
  'first come, first served': habit({ choose: 'oldest' }),
  'any call': habit({ choose: 'random' }),
}
console.table(H)
const [a, b1, c1, , , d1] = Object.values(H)
ok(a.score > d1.score, 'choosing well beats choosing blindly')
ok(a.score > c1.score, 'reading traffic beats the shortest road')
// 3b. the same trip four ways: shortest road, fastest now, fastest by the time you get there, and changing your mind on the way
{
  const N = FAST ? 80 : 400,
    T4 = {
      'shortest road': [],
      'fastest right now': [],
      'fastest by arrival (police radio)': [],
      'fastest now, and takes better roads when asked': [],
    },
    saved = []
  let inc = 0
  for (let i = 0; i < N; i++) {
    const g = makeRng('t' + i),
      at0 = g.pick([480, 530, 660, 780, 960, 1030, 1090, 1150, 1260]),
      who = { aboard: i % 2 === 0 },
      h = city.hospitals[g.int(0, city.hospitals.length - 1)]
    let from
    for (;;) {
      const k = g.int(0, city.E.length - 1),
        p = city.point(k, 1),
        d = Math.hypot(p.x - h.x, p.z - h.z)
      if (d > 500 && d < 1800 && !city.E[k].l) {
        from = { edge: k, at: city.E[k].m / 2 }
        break
      }
    }
    const res = []
    for (let pol = 0; pol < 4; pol++) {
      const T = makeTraffic(city, { seed: 'x' + i, season: 'winter' })
      T.settle(at0)
      const o = options(city, T, from, h, who),
        M = o[0].m
      let arcs =
          pol === 0
            ? city.way(from, h, (d) => city.E[d >> 1].m).arcs
            : pol === 2
              ? o.reduce((a, b) => (b.likelyS < a.likelyS ? b : a)).arcs
              : o[0].arcs,
        X = incident(city, 'x' + i, i, o[0].arcs, at0, 'winter', 2),
        at = { ...from },
        j = 0,
        done = 0,
        s = 0,
        fin = false
      if (!pol && X) inc++
      for (let n = 1; n < 400 && !fin; n++) {
        T.step(1)
        if (X && done / M >= X.atShare) {
          T.add(X.event)
          X = null
        }
        if (pol === 3 && n % 2 === 0) {
          const r = recheck(city, T, { arcs }, at, h, who)
          if (r?.ask && !r.offRoute) {
            arcs = r.arcs
            j = 0
          }
        }
        let u = 5
        while (u > 0) {
          const d = arcs[j],
            e = city.E[d >> 1],
            last = j === arcs.length - 1,
            goal = last ? h.at : d & 1 ? 0 : e.m,
            D = Math.abs(goal - at.at),
            v = T.speed(d, who)
          if (D / v > u) {
            at.at += Math.sign(goal - at.at) * v * u
            done += v * u
            s += u
            u = 0
          } else {
            s += D / v
            u -= D / v
            done += D
            if (last) {
              fin = true
              break
            }
            const w = 0.4 + 2.5 * Math.min(1, T.q[d])
            s += w
            u -= w
            j++
            at = { edge: arcs[j] >> 1, at: arcs[j] & 1 ? city.E[arcs[j] >> 1].m : 0 }
          }
        }
      }
      res.push(s)
      Object.values(T4)[pol].push(s)
    }
    saved.push(res[1] - res[3])
  }
  const mean = (l) => Math.round(sum(l) / l.length)
  console.table(
    Object.fromEntries(
      Object.entries(T4).map(([k, l]) => [
        k,
        {
          'mean s': mean(l),
          'worst tenth s': mean(
            l
              .slice()
              .sort((x, y) => y - x)
              .slice(0, l.length / 10),
          ),
        },
      ]),
    ),
  )
  const [sh, nw, lk, as] = Object.values(T4).map(mean)
  ok(as < nw && as < sh && lk <= nw + 2, 'changing your mind pays', [sh, nw, lk, as])
  console.log(
    inc,
    'of',
    N,
    'trips had something go wrong ahead. Most saved by turning off:',
    Math.round(Math.max(...saved)),
    's; most lost:',
    Math.round(-Math.min(...saved)),
    's',
  )
}
// 3c. the three vans, driven the same way. The dear one is kinder to the patient, the small one knows the lanes. None of them breaks the game
{
  const V = {}
  for (const v of Object.keys(VANS)) V[v] = habit({ van: v })
  console.table(V)
  ok(
    Object.values(V).every((q) => q.score > 900),
    'every van can work',
    V,
  )
  const r = newShift({ seed: 'v', season: 'winter', at: { edge: 0, at: 1 } })
  ok(!act.drive(r, 'icu') && r.van === 'microbus', 'no money, no van')
  r.money = 20000
  ok(
    act.drive(r, 'icu') &&
      r.seats === 2 &&
      r.money === 5500 &&
      act.drive(r, 'microbus') &&
      act.drive(r, 'icu') &&
      r.money === 5500,
    'bought once, swapped free',
  )
  act.buy(r, 'seat')
  ok(r.seats === 3, 'second seat adds one')
  ok(act.drive(r, 'microbus') && r.seats === 2, 'and stays with you')
}
// 4. same seed, same run. Saving and loading in the middle changes nothing that matters
{
  const k = (cut) => {
    const o = play(city, { seed: 'same', season: 'monsoon', minutes: 600, cut })
    return o
  }
  const x = k(0),
    y = k(0),
    z = k(37)
  ok(
    x.log.map((c) => c.id + c.kind + c.area + c.hold).join() ===
      y.log.map((c) => c.id + c.kind + c.area + c.hold).join() && x.run.score === y.run.score,
    'same seed, same run',
  )
  ok(z.log.length > 5 && !z.run.over === !x.run.over, 'resume goes on', [x.log.length, z.log.length])
  const t = makeTraffic(city, { seed: 'same', season: 'monsoon' })
  t.settle(500)
  const s = t.save(),
    u = makeTraffic(city, { seed: 'same', season: 'monsoon' })
  u.load(JSON.parse(JSON.stringify(s)))
  let w = 0
  for (let i = 0; i < t.q.length; i++) w = Math.max(w, Math.abs(t.q[i] - u.q[i]))
  ok(w < 0.006, 'traffic comes back', w)
}
// 5. roadside hazards always leave a lane the van fits through, 2.2 m wide
{
  let n = 0
  const seen = {}
  for (let k = 0; k < city.E.length; k += 3)
    for (const season of SEASONS)
      for (const l of roadside(city, 'x', k, 9, season, 3)) {
        n++
        count(seen, l.kind)
        if (l.kind === 'breaker') continue
        const e = city.E[k],
          half = ROAD[e.c].halfM + VERGE_M[e.c],
          gap = Math.max(l.across - l.halfM + half, half - l.across - l.halfM)
        ok(gap > 4.4, 'a way past ' + l.kind, [e.c, l])
      }
  ok(Object.keys(seen).length >= Object.keys(ROADSIDE).length - 1, 'every hazard seen', Object.keys(seen))
  console.log(n, 'roadside hazards checked')
}
{
  const seen = {}
  for (let d = 0; d < 60; d++)
    for (const s of SEASONS)
      for (const e of dayEvents(city, 'ev' + d, d, s, 2)) {
        count(seen, e.kind)
        ok(e.t1 > e.t0 && e.edges.length, 'event')
      }
  ok(Object.keys(seen).length === Object.keys(CITY).length, 'every city event seen', seen)
  let down = 0
  for (let t = 600; t < 1200; t++) if (gateDown(city.rails.gates[0], t)) down++
  ok(down > 150 && down < 250, 'gates down a third of the time', down)
}
// 6. running dry is never the end
{
  const run = newShift({ seed: 'dry', season: 'winter', at: { edge: 0, at: 1 } })
  run.needs = { fuel: 0, water: 0, food: 0, tyre: 0 }
  run.money = 0
  const h = act.handling(run)
  ok(h.mps > 0 && h.speed > 0, 'still moves')
  act.credit(run)
  ok(act.handling({ ...run, needs: { ...run.needs, tyre: 1 } }).mps === null, 'credit gets you going')
}
// 7. saves: newest wins, a torn write falls back, full or blocked storage still plays
class Fake {
  constructor(max = 1e9) {
    this.m = new Map()
    this.max = max
  }
  getItem(k) {
    return this.m.get(k) ?? null
  }
  setItem(k, v) {
    let s = v.length
    for (const [q, w] of this.m) if (q !== k) s += w.length
    if (s > this.max) throw new Error('quota')
    this.m.set(k, v)
  }
  removeItem(k) {
    this.m.delete(k)
  }
}
{
  const st = new Fake(),
    s = makeSaves(st),
    run = R[0].run
  run.over = null
  run.traffic = R[0].traffic.save()
  for (let i = 1; i <= 5; i++) {
    run.score = i
    s.saveRun(run)
  }
  ok(s.loadRun().score === 5, 'newest slot')
  const bytes = [...st.m.values()].reduce((x, y) => x + y.length, 0)
  ok(bytes < 400000, 'small saves', bytes)
  console.log('two save slots', Math.round(bytes / 1024), 'KB')
  const top = [...st.m]
    .filter(([k]) => /run\.[ab]/.test(k))
    .sort((x, y) => JSON.parse(y[1]).n - JSON.parse(x[1]).n)[0][0]
  st.m.set(top, st.m.get(top).slice(0, 80))
  ok(s.loadRun().score === 4, 'torn write falls back')
  for (let i = 0; i < 70; i++) s.addRun({ id: 'r' + i, score: (i * 37) % 1000, when: i })
  ok(s.runs().length === SAVE.keepRuns, 'keeps the best')
  const s2 = makeSaves(new Fake())
  ok(
    s2.importAll(s.exportAll(), true).added === SAVE.keepRuns && s2.loadRun().score === 4,
    'export and import',
  )
  ok(!s2.importAll('junk').ok, 'bad import refused')
  const none = makeSaves({
    getItem() {
      throw 1
    },
    setItem() {
      throw 1
    },
    removeItem() {},
  })
  ok(!none.persistent && none.saveRun(run) && none.loadRun(), 'plays on without storage')
  ok(summary(run).seed === run.seed, 'summary')
}
const S = slack.sort((x, y) => x - y)
console.log(
  `${calls} calls rang, ${sum(R.map((o) => o.run.stats.people))} people delivered, ${Math.round(sum(R.map((o) => o.run.stats.km)))} km, ${steps} clock minutes`,
)
console.log(
  'more than one call waiting',
  pct(board2, steps),
  'of the time; spare time on a call, low to high',
  S[0].toFixed(2),
  S[S.length >> 1].toFixed(2),
  S.at(-1).toFixed(2),
)
console.log(
  'route asked',
  sum(R.map((o) => o.asks)),
  'times in',
  sum(R.map((o) => o.trips)),
  'trips;',
  sum(R.map((o) => o.wrong)),
  'of them had something go wrong ahead',
)
console.log(kinds)
console.log(conds)
console.log(tri, twists, areas.size, 'areas')
console.log('heat', [0, 5, 10, 30, 100].map((i) => heatAt(i).toFixed(2)).join(' '))
console.log(
  'runs ended',
  R.filter((o) => o.run.over).length,
  'of',
  R.length,
  'after calls',
  R.map((o) => o.run.stats.calls).join(' '),
)
console.log(((performance.now() - t0) / 1000).toFixed(0), 's')
console.log(bad ? bad + ' problems' : 'all good')
process.exit(bad ? 1 : 0)
