// Simulate five minutes of camera positions on each main road. Stratified 16×16 samples every five seconds.
import { loadCity } from './load.mjs'
import { makeStreets } from '../src/world/world.js'
import { ROAD, VIEW } from '../src/tuning.ts'
const c = loadCity(),
  s = makeStreets(c),
  names = new Map()
for (const [k, e] of c.E.entries())
  if (e.c <= 3 && !e.l && c.nameOf(k)) {
    const r = names.get(e.n) || { length: 0, edges: [] }
    r.edges.push(k)
    r.length += e.m
    names.set(e.n, r)
  }
const rows = []
for (const road of [...names.values()].sort((a, b) => b.length - a.length).slice(0, 10)) {
  const rects = new Map()
  let hit = 0,
    total = 0
  for (let seconds = 0; seconds < 300; seconds += 5) {
    let at = (seconds * 14) % road.length,
      k = road.edges[0]
    for (const edge of road.edges) {
      k = edge
      if (at < c.E[k].m) break
      at -= c.E[k].m
    }
    const p = c.point(k, Math.min(c.E[k].m, at + 14 * VIEW.leadS)),
      view = VIEW.nearM + (VIEW.farM - VIEW.nearM) * (14 / 27) ** VIEW.zoomExponent
    const blocks = []
    for (const [edge, e] of c.E.entries()) {
      const path = e.p
      if (Math.abs(p.x - path[0]) > e.m + 135 || Math.abs(p.z - path[1]) > e.m + 135) continue
      let close = false
      for (let i = 0; i + 3 < path.length; i += 2)
        if (
          Math.min(path[i], path[i + 2]) < p.x + 130 &&
          Math.max(path[i], path[i + 2]) > p.x - 130 &&
          Math.min(path[i + 1], path[i + 3]) < p.z + 130 &&
          Math.max(path[i + 1], path[i + 3]) > p.z - 130
        ) {
          close = true
          break
        }
      if (close)
        for (const lot of s.lots(edge))
          if (lot.solid && Math.abs(lot.x - p.x) < 115 && Math.abs(lot.z - p.z) < 115) blocks.push(lot)
    }
    for (const lot of s.places)
      if (lot.m === 'hospital_block' && Math.hypot(lot.x - p.x, lot.z - p.z) < 160)
        blocks.push({ ...lot, solid: [24, 10], h: 20 })
    for (let i = 0; i < 16; i++)
      for (let j = 0; j < 16; j++) {
        const side = (((i + 0.5) / 16 - 0.5) * view * 16) / 9 / Math.SQRT2,
          depth = ((j + 0.5) / 16 - 0.5) * view * Math.sqrt(1.5)
        const lean = ROAD[c.E[k].c].halfM * 0.2,
          x = p.x + side + depth + lean * p.dz,
          z = p.z - side + depth - lean * p.dx
        total++
        const n = c.nearest(x, z)
        if (!n || (c.open(x, z) < 0 && s.water(x, z) > 0)) continue
        if (c.open(x, z) < 0 && c.kindAt(x, z) !== 2 && !s.reserved(x, z, -2)) {
          if (n.inside < -25) continue
          if (!rects.has(n.edge))
            rects.set(
              n.edge,
              s.lots(n.edge).filter((l) => l.plot),
            )
          if (
            !rects.get(n.edge).some((l) => {
              const a = Math.cos(l.ry),
                b = Math.sin(l.ry),
                u = x - l.x,
                v = z - l.z
              return Math.abs(u * a - v * b) < l.plot[0] / 2 && Math.abs(u * b + v * a) < l.plot[1] / 2
            })
          )
            continue
        }
        let hidden = false
        for (const lot of blocks) {
          const dx = x - lot.x,
            dz = z - lot.z
          if (dx > 12 || dz > 12 || dx < -lot.h - 12 || dz < -lot.h - 12) continue
          const a = Math.cos(lot.ry),
            b = Math.sin(lot.ry)
          for (let h = 1; h < lot.h; h += 2)
            if (
              Math.abs((dx + h) * a - (dz + h) * b) < lot.solid[0] / 2 &&
              Math.abs((dx + h) * b + (dz + h) * a) < lot.solid[1] / 2
            ) {
              hidden = true
              break
            }
          if (hidden) break
        }
        if (!hidden) hit++
      }
  }
  rows.push([c.nameOf(road.edges[0]), +((100 * hit) / total).toFixed(1)])
  console.log(...rows.at(-1))
  s.cache.clear()
}
if (rows.length !== 10 || rows.some(([, percent]) => percent < 70))
  throw new Error('Expected ten roads with at least 70% open ground')
console.log(
  'Mean open ground',
  rows.reduce((s, r) => s + r[1], 0) / rows.length,
  '%. Isometric projection with building occlusion.',
)
