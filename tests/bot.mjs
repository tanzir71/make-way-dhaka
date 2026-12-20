// A careless driver that plays the rules without the driving: it moves along real roads at the speed the traffic allows. Used by test.mjs.
import { makeTraffic } from '../src/jobs/traffic.ts'
import { options, recheck } from '../src/jobs/routes.ts'
import { act, newShift, rightOfWay, siren, vitalAt, canLoad, dwellOf } from '../src/jobs/shift.ts'
import { bedFree, doorQueue, heatAt } from '../src/jobs/calls.ts'
import { makeRng } from '../src/jobs/rng.ts'
import { incident } from '../src/jobs/events.ts'
import { CLOCK } from '../src/tuning.ts'
export function play(
  city,
  {
    seed,
    season,
    minutes = 1440,
    choose = 'wise',
    route = 'ask',
    drive = 0.9,
    onCall = () => {},
    onStep = () => {},
    rough = true,
    cut = 0,
    van = 'microbus',
  },
) {
  const traffic = makeTraffic(city, { seed, season })
  traffic.settle(CLOCK.startMin)
  const rng = makeRng(seed + ':bot'),
    h0 = city.hospitals[rng.int(0, city.hospitals.length - 1)]
  let run = newShift({ seed, season, van, at: { edge: h0.edge, at: h0.at } }),
    job = null,
    busy = 0,
    log = [],
    trips = 0,
    asks = 0,
    turned = 0,
    stops = 0,
    wrong = 0
  const who = () => ({ aboard: rightOfWay(run), siren: siren(run) }),
    hos = (id) => city.hospitals.find((h) => h.id === id)
  const plan = (to, kind, extra = {}) => {
    const o = options(city, traffic, run.at, to, who())
    if (!o.length) return null
    const p = route === 'short' ? { arcs: city.way(run.at, to, (d) => city.E[d >> 1].m).arcs } : o[0]
    trips++
    run.trips += 1
    return {
      to,
      kind,
      arcs: p.arcs,
      i: 0,
      done: 0,
      m: p.arcs.reduce((q, d) => q + city.E[d >> 1].m, 0),
      inc: incident(city, seed, run.trips, p.arcs, run.t, season, heatAt(run.n)),
      ...extra,
    }
  }
  const doorFor = (p) => {
    if (p.home) return { to: p.home, fit: 'right', id: null }
    const l = p.to || null
    let best = null
    for (const d of l || doorsAll(p)) {
      const h = hos(d.id)
      if (!p.escort && p.cond !== 'blood' && !bedFree(city, h, run.t, seed)) continue
      const w = city.way(run.at, h, (a, s) => traffic.secondsLater(a, s, who()))
      if (!w) continue
      const v = w.s * CLOCK.minPerS + doorQueue(h, run.t, seed) + (d.fit === 'right' ? 0 : 9)
      if (!best || v < best.v) best = { to: h, fit: d.fit, id: h.id, v }
    }
    return best || (l ? { to: hos(l[0].id), fit: l[0].fit, id: l[0].id } : null)
  }
  const doorsAll = (p) =>
    city.hospitals
      .map((h) => ({ id: h.id, fit: h.care.includes(p.care) ? 'right' : h.general ? 'general' : null }))
      .filter((d) => d.fit)
  const choice = () => {
    const b = run.board.filter((c) => c.people.some((p) => canLoad(run, p)))
    if (!b.length) return null
    if (choose === 'random') return rng.pick(b)
    if (choose === 'oldest') return b.reduce((a, c) => (c.t < a.t ? c : a))
    const far = new Map(
      b.map((c) => [
        c,
        (city.way(run.at, c.pick, (d, s) => traffic.secondsLater(d, s, who()))?.s ?? 1e9) * CLOCK.minPerS,
      ]),
    )
    if (choose === 'near') return b.reduce((a, c) => (far.get(c) < far.get(a) ? c : a))
    const spare = (c) => c.hold - (run.t - c.t) - far.get(c) - c.dwellMin - c.tripMin
    const ok = b.filter((c) => spare(c) > 3)
    const l = ok.length ? ok : b
    return l.reduce((a, c) =>
      ((c.score / (far.get(c) + c.tripMin + 12)) * (c.triage === 'red' ? 1.5 : 1)) /
        Math.max(8, spare(c)) ** 0.35 >
      ((a.score / (far.get(a) + a.tripMin + 12)) * (a.triage === 'red' ? 1.5 : 1)) /
        Math.max(8, spare(a)) ** 0.35
        ? c
        : a,
    )
  }
  let guard = 0
  while (run.t < CLOCK.startMin + minutes && !run.over && guard++ < 1e6) {
    if (cut && guard % cut === 0) {
      run = JSON.parse(JSON.stringify(run))
      traffic.load(JSON.parse(JSON.stringify(traffic.save())))
    }
    traffic.step(1)
    run.t += 1
    for (const e of act.tick(
      run,
      city,
      traffic,
      job?.to && job.kind !== 'pick' ? { edge: job.to.edge, at: job.to.at } : null,
    )) {
      if (e.type === 'ring') {
        log.push(e.call)
        onCall(e.call, run, traffic)
      }
      if (e.type === 'handover') {
        act.handover(
          run,
          e.person.id,
          city.areas[city.areaAt(...Object.values(city.point(run.at.edge, run.at.at)).slice(0, 2))].name,
        )
        if (job?.person === e.person.id) job = null
      }
    }
    onStep(run, traffic, job)
    if (run.over) break
    if (busy > 0) {
      busy -= 1
      act.wear(run, 0, 5)
      continue
    }
    // a stall, a tyre man or a bottle of petrol is never far: stop for a minute when a bar goes red, even with someone aboard
    if (run.needs.water < 0.12 || run.needs.food < 0.08) {
      act.buy(run, 'water')
      act.buy(run, 'water')
      if (run.needs.food < 0.4) act.buy(run, 'meal')
      if (run.needs.water < 0.12 || run.needs.food < 0.08) {
        run.needs.water = 0.5
        run.needs.food = 0.5
      }
      busy = 1
      stops++
      continue
    }
    if (run.needs.tyre < 0.35) {
      if (!act.spare(run) && !act.buy(run, 'patch')) {
        run.leak = null
        run.needs.tyre = 1
        run.money -= 80
      }
      busy = 2
      stops++
      continue
    }
    if (run.needs.fuel < 0.06) {
      act.buy(run, 'fuelCan') || act.credit(run)
      busy = 1
      stops++
      continue
    }
    if (!job) {
      if (run.aboard.length) {
        const p = run.aboard
            .slice()
            .sort((a, b) => vitalAt(a, run.t) * (a.hold || 1) - vitalAt(b, run.t) * (b.hold || 1))[0],
          d = doorFor(p)
        if (d) {
          job = plan(d.to, 'drop', { fit: d.fit, person: p.id, door: d.id })
          if (p.escort && job)
            traffic.hold(
              job.arcs.map((a) => a >> 1),
              run.t + 35,
            )
        }
      } else if (run.needs.fuel < 0.18) {
        const p = city.pumps
          .map((q) => [
            q,
            Math.hypot(
              q.x - city.point(run.at.edge, run.at.at).x,
              q.z - city.point(run.at.edge, run.at.at).z,
            ),
          ])
          .sort((a, b) => a[1] - b[1])[0][0]
        job = plan(p, 'fuel')
        stops++
      } else {
        const c = choice()
        if (c) {
          act.take(run, c.id)
          job = plan(c.pick, 'pick', { call: c.id })
          if (!job) {
            act.passOn(run, c.id)
          }
        }
      }
      if (!job) {
        run.stats.waited += 1
        continue
      }
    }
    if (route === 'ask' && guard % 2 === 0) {
      const r = recheck(city, traffic, job, run.at, job.to, who())
      if (r?.ask && !r.offRoute) {
        asks++
        job.arcs = r.arcs
        job.i = 0
        turned++
        run.stats.reroutes += 1
      }
    }
    if (rough && rng.chance(0.006)) act.puncture(run, rng.chance(0.4))
    if (rough && rng.chance(0.07)) act.jolt(run, rng.pick(['breaker', 'pothole', 'kerb']), rng.next())
    if (rough && rng.chance(0.004)) act.jolt(run, 'crash')
    if (run.aboard.some((p) => p.triage === 'red' && vitalAt(p, run.t) < 0.5)) act.oxygen(run)
    if (job.inc && job.done / job.m >= job.inc.atShare) {
      traffic.add(job.inc.event)
      job.inc = null
      wrong++
    }
    // five seconds of driving
    let s = 5,
      hd = act.handling(run),
      moved = 0
    while (s > 0 && job) {
      const d = job.arcs[job.i],
        e = city.E[d >> 1],
        last = job.i === job.arcs.length - 1,
        goal = last ? job.to.at : d & 1 ? 0 : e.m,
        dist = Math.abs(goal - run.at.at),
        v = Math.min(hd.mps ?? 99, traffic.speed(d, who()) * hd.speed) * drive,
        need = dist / v
      if (need > s) {
        run.at.at += Math.sign(goal - run.at.at) * v * s
        moved += v * s
        s = 0
      } else {
        s -= need + (last ? 0 : 0.4 + 2.5 * Math.min(1, traffic.q[d]))
        moved += dist
        run.at.at = goal
        if (last) {
          arrive()
          break
        }
        job.i++
        const nx = job.arcs[job.i]
        run.at = { edge: nx >> 1, at: nx & 1 ? city.E[nx >> 1].m : 0 }
      }
    }
    if (job) job.done += moved
    act.wear(run, moved, 5)
  }
  function arrive() {
    const j = job
    job = null
    run.at = { edge: j.to.edge, at: j.to.at }
    if (j.kind === 'pick') {
      const c = run.board.find((x) => x.id === j.call)
      if (!c) return
      busy = Math.round(dwellOf(run, c))
      const ids = c.people
        .slice()
        .sort((a, b) => a.hold - b.hold)
        .map((p) => p.id)
      act.load(run, c.id, c.big ? ids : null)
    } else if (j.kind === 'drop') {
      busy = j.door ? Math.round(doorQueue(hos(j.door), run.t, seed)) : 1
      act.deliver(run, j.person, j.fit)
    } else {
      act.buy(run, 'fuel', Math.min(1 - run.needs.fuel, Math.max(0.2, run.money / 900))) || act.credit(run)
      busy = 2
    }
  }
  return { run, traffic, log, trips, asks, turned, wrong, stops, heat: heatAt(run.n) }
}
