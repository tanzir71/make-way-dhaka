// Fills the real road map with a city, the same one for everybody. Nothing here is stored: every house, stall and tree comes from a hash of the road it stands on.
// Pure: no Three.js. Port it as it is. `lots(k)` can be asked for one road at a time, in any order, so chunks never disagree.
import { ROAD, VERGE_M } from '../tuning'
export const hash = (x, z, s = 0) => {
  let h = (x * 374761393 + z * 668265263 + s * 2147483647) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}
export const noise = (x, z) => {
  const i = Math.floor(x),
    j = Math.floor(z),
    f = x - i,
    g = z - j,
    a = f * f * (3 - 2 * f),
    b = g * g * (3 - 2 * g)
  return (
    (hash(i, j) * (1 - a) + hash(i + 1, j) * a) * (1 - b) +
    (hash(i, j + 1) * (1 - a) + hash(i + 1, j + 1) * a) * b
  )
}
export const step = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** [width along the road, depth, height, weight by style]. Names match public/models/manifest.json. */
const B = {
  flat_2: [8, 7.5, 9, { old: 3, dense: 3, low: 3, campus: 1 }],
  flat_3: [9, 8, 12, { old: 3, dense: 4, low: 2, planned: 1 }],
  flat_4: [9, 8.5, 15, { dense: 5, old: 2, planned: 2, low: 1 }],
  flat_5: [9.5, 8, 18, { dense: 5, planned: 2, office: 1 }],
  flat_6: [10, 9, 21, { dense: 4, planned: 4, office: 2 }],
  flat_6b: [9, 9, 21, { planned: 6, dense: 2 }],
  flat_8: [11, 10, 27, { planned: 3, office: 3, dense: 1 }],
  flat_9: [12, 10, 30, { office: 3, planned: 2 }],
  old_house: [8.4, 7, 8.6, { old: 7, campus: 2 }],
  office_tower: [14.6, 12.6, 40, { office: 5, works: 0.3 }],
  shop_row: [12.5, 6, 3.5, { old: 2, dense: 2, low: 3, works: 2, office: 0.5, planned: 0.3 }],
  tin_home: [6.6, 5.2, 3.4, { low: 9, works: 2, dense: 0.6, old: 0.5 }],
  building_site: [9.8, 9, 14.6, { dense: 0.5, planned: 0.6, low: 0.4, office: 0.4 }],
  mosque: [10.4, 8.4, 13, { old: 0.35, dense: 0.3, low: 0.3, planned: 0.2 }],
}
const LOW = ['shop_row', 'tin_home', 'wall', 'bush']
export function makeStreets(city) {
  const { E } = city
  /** Metres of open ground: road, verge, park, and the empty plots and forecourts between buildings. Above 0 the ambulance can be there. */
  const open = (x, z) => {
    const o = city.open(x, z)
    if (o > 0) return o
    if (city.kindAt(x, z) === 2) return 3
    if (reserved(x, z, -2)) return 1
    const n = city.nearest(x, z)
    if (!n) return o
    for (const l of lots(n.edge))
      if (l.plot) {
        const c = Math.cos(l.ry),
          s = Math.sin(l.ry),
          dx = x - l.x,
          dz = z - l.z,
          u = Math.abs(dx * c - dz * s),
          v = Math.abs(dx * s + dz * c)
        if (u < l.plot[0] / 2 && v < l.plot[1] / 2) return Math.min(l.plot[0] / 2 - u, l.plot[1] / 2 - v)
      }
    return o
  }
  /** The camera looks toward -x, -z from 35 degrees up, so a thing h metres tall hides 1.41 h of ground behind it. How tall may something be here? */
  const headroom = (x, z) => {
    for (let d = 1.5; d < 60; d += 1.5) if (city.open(x - d * 0.7071, z - d * 0.7071) > 1.2) return d / 1.414
    return 60
  }
  const styleAt = (x, z) => city.areas[city.areaAt(x, z)].style
  const face = (dx, dz) => Math.atan2(dx, dz) // model front (+Z) toward a direction
  const toCam = (ry) => {
    while (ry > Math.PI / 4) ry -= Math.PI / 2
    while (ry <= -Math.PI / 4) ry += Math.PI / 2
    return ry
  } // flats have their good sides on +Z and +X
  /** Hospitals and pumps stand where they really are, on the side of the road away from the camera when there is a choice. Houses keep out of their way. */
  const beside = (edge, at, deep) => {
    const p = city.point(edge, at),
      e = E[edge],
      off = ROAD[e.c].halfM + VERGE_M[e.c],
      far = -p.dz + p.dx < 0 ? 1 : -1,
      nx = -p.dz * far,
      nz = p.dx * far
    return {
      x: p.x + nx * (off + deep),
      z: p.z + nz * (off + deep),
      nx,
      nz,
      ry: Math.atan2(-nx, -nz),
      gx: p.x + nx * (off + 1),
      gz: p.z + nz * (off + 1),
      off,
      dx: p.dx,
      dz: p.dz,
    }
  }
  const places = [
    ...city.hospitals.map((h) => ({ m: 'hospital_block', h, ...beside(h.edge, h.at, 24), r: 23 })),
    ...city.pumps.map((h) => ({ m: 'fuel_pump', h, ...beside(h.edge, h.at, 5.5), r: 11 })),
  ]
  const reserved = (x, z, pad = 0) =>
    places.some(
      (q) => Math.abs(q.x - x) < 40 && Math.abs(q.z - z) < 40 && Math.hypot(q.x - x, q.z - z) < q.r + pad,
    )
  const cache = new Map() // keep the roads near the player, drop the rest
  /** Everything that stands beside road k: [{ m: model, x, z, ry, s, solid }] */
  function lots(k) {
    if (cache.has(k)) return cache.get(k)
    const e = E[k],
      out = []
    cache.set(k, out)
    if (e.l) return out
    const half = ROAD[e.c].halfM,
      verge = VERGE_M[e.c],
      mine = (x, z) => {
        const n = city.nearest(x, z)
        return n && n.edge === k
      }
    for (const side of [-1, 1]) {
      // ---- buildings, up to four rows deep
      for (let row = 0, off = half + verge + 0.6, was = ''; row < 4; row++) {
        let s = 3 + 5 * hash(k, side, row),
          deep = 0
        while (s < e.m - 3) {
          // open ground first: car parks, playing fields, forecourts. Mostly on the camera's side, where nothing tall may stand anyway
          if (!row) {
            const p0 = city.point(k, s),
              st = styleAt(p0.x - p0.dz * side * (off + 5), p0.z + p0.dx * side * (off + 5)),
              low = headroom(p0.x - p0.dz * side * (off + 4), p0.z + p0.dx * side * (off + 4)) < 7,
              want = (low ? 0.74 : 0.26) * (st === 'old' ? 0.7 : 1) * (e.c === 6 ? 0.6 : 1)
            if (hash(k, Math.round(s), side + 300) < want) {
              const w = Math.min(e.m - s - 2, 11 + 13 * hash(k, Math.round(s), side + 301)),
                d = (e.c <= 4 ? 15 : 10) * (low ? 1 : 0.75)
              if (w > 8) {
                const c = city.point(k, s + w / 2),
                  cx = c.x - c.dz * side * (off - 0.9 + d / 2),
                  cz = c.z + c.dx * side * (off - 0.9 + d / 2)
                let ok = city.kindAt(cx, cz) === 0
                for (const [a, b] of [
                  [0, 0],
                  [1, 1],
                  [1, -1],
                  [-1, 1],
                  [-1, -1],
                  [0, 1],
                ]) {
                  const X = cx + (c.dx * a * w) / 2 - (c.dz * b * side * d) / 2,
                    Z = cz + (c.dz * a * w) / 2 + (c.dx * b * side * d) / 2
                  if (!mine(X, Z) || water(X, Z) > -2 || reserved(X, Z) || (b > 0 && city.open(X, Z) > -0.1))
                    ok = false
                }
                if (ok) {
                  const ry = face(c.dz * side, -c.dx * side)
                  out.push({
                    m: 'plot',
                    plot: [w, d],
                    x: cx,
                    z: cz,
                    ry,
                    use: hash(k, Math.round(s), side + 302),
                  })
                  deep = Math.max(deep, d - 1)
                  s += w + 0.8
                  continue
                }
              }
            }
          }
          const r = hash(k * 7 + Math.round(s), side + 2, row + 5),
            p = city.point(k, s),
            nx = -p.dz * side,
            nz = p.dx * side,
            style = styleAt(p.x + nx * (off + 5), p.z + nz * (off + 5)),
            room = headroom(p.x + nx * (off + 4), p.z + nz * (off + 4))
          let pick = null,
            sum = 0
          const list = Object.entries(B).filter(
            ([n, b]) =>
              b[2] <= room * (row ? 1.0 : 1.12) &&
              (b[3][style] || 0) > 0 &&
              !(row && n === 'shop_row') &&
              !(e.c === 6 && b[0] > 11) &&
              !(n === was && b[3].low !== 9 && !n.startsWith('flat')),
          )
          for (const [, b] of list) sum += b[3][style]
          let q = r * sum
          for (const it of list) {
            q -= it[1][3][style]
            if (q <= 0) {
              pick = it
              break
            }
          }
          const empty =
            hash(k, Math.round(s), side + 40 + row) <
            ({ low: 0.34, campus: 0.6, planned: 0.2, works: 0.35 }[style] ?? 0.12)
          if (!pick || empty) {
            if (!row && room < 3.6 && !empty && hash(k, Math.round(s), 77) < 0.5)
              out.push({
                m: 'bush',
                x: p.x + nx * (off + 0.6),
                z: p.z + nz * (off + 0.6),
                ry: r * 6,
                s: 0.8 + r * 0.5,
              })
            if (empty && room > 5 && row < 2 && !reserved(p.x + nx * (off + 4), p.z + nz * (off + 4), 3))
              out.push({
                m: r < 0.55 ? 'street_tree' : 'mango_tree',
                x: p.x + nx * (off + 4),
                z: p.z + nz * (off + 4),
                ry: r * 6,
                s: 0.9 + r * 0.4,
                h: 5,
              })
            s += 9
            continue
          }
          const [n, [w, d]] = pick,
            c = city.point(k, s + w / 2),
            cx = c.x - c.dz * side * (off + d / 2),
            cz = c.z + c.dx * side * (off + d / 2)
          let ok = city.kindAt(cx, cz) === 0 && s + w < e.m + 2
          for (const [a, b] of [
            [0, 0],
            [1, 1],
            [1, -1],
            [-1, 1],
            [-1, -1],
            [0, 1],
            [0, -1],
          ]) {
            if (!ok) break
            const X = cx + (c.dx * a * w) / 2 - (c.dz * b * d) / 2,
              Z = cz + (c.dz * a * w) / 2 + (c.dx * b * d) / 2
            if (city.open(X, Z) > -0.2 || !mine(X, Z) || reserved(X, Z)) ok = false
          }
          if (ok) {
            const road = face(c.dz * side, -c.dx * side),
              low = LOW.includes(n) || n === 'old_house' || n === 'mosque'
            out.push({ m: n, x: cx, z: cz, ry: low ? road : toCam(road), s: 1, solid: [w, d], h: B[n][2] })
            deep = Math.max(deep, d)
            was = n
            s += w + 0.5 + 1.6 * r
          } else s += 4
        }
        off += (deep || 9) + 1.2
      }
      // ---- the verge: poles, lamps, trees, stalls, people. Trees and poles only where they hide nothing
      const at = (s, d, m, extra = {}) => {
        const p = city.point(k, s),
          x = p.x - p.dz * side * d,
          z = p.z + p.dx * side * d
        if (city.open(x, z) < 0.2 || city.nearest(x, z).inside > -0.3 || reserved(x, z, -6)) return null
        const it = { m, x, z, ry: face(p.dz * side, -p.dx * side), s: 1, ...extra }
        out.push(it)
        return it
      }
      const far = side * (city.point(k, e.m / 2).dz * -1 + city.point(k, e.m / 2).dx) < 0 // the side away from the camera
      for (let s = 12; s < e.m - 10; s += 1) {
        const r = hash(k, Math.round(s), side + 90),
          style = styleAt(city.point(k, s).x, city.point(k, s).z)
        if (s % 34 < 1 && e.c <= 5)
          at(s, half + 1.2, far || e.c > 3 ? 'power_pole' : 'lamp_post', {
            ry: Math.atan2(city.point(k, s).dx, city.point(k, s).dz),
            h: 8,
          })
        if (s % 13 < 1 && far && r < (style === 'planned' || style === 'campus' ? 0.7 : 0.3) && e.c < 6)
          at(
            s,
            half + verge - 2,
            r < 0.12 ? 'krishnachura' : r < 0.2 && style === 'planned' ? 'debdaru' : 'street_tree',
            { s: 0.85 + r * 0.4, ry: r * 9, h: 5 },
          )
        if (s % 23 < 1 && r < 0.55 && e.c >= 3) {
          const stall =
            r < 0.2
              ? 'tea_stall'
              : r < 0.27 && e.c <= 4
                ? 'tyre_shop'
                : r < 0.36
                  ? 'coconut_cart'
                  : r < 0.46
                    ? 'veg_van'
                    : 'rubbish'
          at(
            s,
            half + Math.min(verge - 0.4, stall === 'tyre_shop' || stall === 'tea_stall' ? 3.4 : 2),
            stall,
            {
              stop:
                stall === 'tea_stall'
                  ? 'tea'
                  : stall === 'tyre_shop'
                    ? 'patch'
                    : stall === 'coconut_cart'
                      ? 'coconut'
                      : undefined,
            },
          )
        }
      }
    }
    for (const l of out.filter((q) => q.plot)) {
      const [w, d] = l.plot,
        c = Math.cos(l.ry),
        sn = Math.sin(l.ry),
        put = (m, u, v, ry = 0, ex = {}) =>
          out.push({ m, x: l.x + u * c + v * sn, z: l.z - u * sn + v * c, ry: l.ry + ry, s: 1, ...ex }),
        h = headroom(l.x, l.z),
        r = (i) => hash(k, Math.round(l.x + l.z), i)
      if (l.use < 0.34)
        for (let i = 0; i * 3.1 < w - 4; i++) {
          if (r(i) < 0.62)
            put(
              ['car_white', 'car_silver', 'suv_white', 'car_black', 'cng', 'car_blue'][
                Math.floor(r(i + 20) * 6)
              ],
              -w / 2 + 2 + i * 3.1,
              -d / 2 + 3,
              r(i + 40) < 0.5 ? 0 : Math.PI,
            )
        }
      else if (l.use < 0.55) {
        put('sand_pile', -w / 2 + 3, -d / 2 + 3, r(1) * 6)
        put('barrier', w / 2 - 2, -d / 2 + 2, 0)
        if (r(2) < 0.5) put('load_van', w / 2 - 4, 0, r(3) * 6)
      } else if (l.use < 0.72) {
        put('tea_stall', -w / 2 + 3, -d / 2 + 2.2, 0, { stop: 'tea' })
        for (let i = 0; i < 4; i++)
          put(
            ['rickshaw', 'rickshaw_blue', 'rickshaw_gold'][i % 3],
            0 + i * 1.7,
            -d / 2 + 2.4,
            Math.PI * (r(5) < 0.5 ? 0 : 1),
          )
      } else if (l.use < 0.86) {
        put('goat', -2, -d / 2 + 4, r(6) * 6)
        put('goat', 0, -d / 2 + 3, r(7) * 6)
        put('rubbish', w / 2 - 2, -d / 2 + 2)
      }
      if (h > 5) {
        put(r(8) < 0.3 ? 'krishnachura' : 'street_tree', w / 2 - 1.6, -d / 2 + 1.4, r(9) * 6, { h: 5 })
      } else put('bush', w / 2 - 1, -d / 2 + 1, 0)
    }
    return out
  }
  /** Water, from the 8 m ground map, smoothed: above 0 is water, in metres. */
  const water = (x, z) => {
    const c = 8,
      i = x / c - 0.5,
      j = z / c - 0.5,
      a = Math.floor(i),
      b = Math.floor(j),
      f = i - a,
      g = j - b,
      w = (u, v) => (city.kindAt((u + 0.5) * c, (v + 0.5) * c) === 1 ? 1 : 0)
    return (
      ((w(a, b) * (1 - f) + w(a + 1, b) * f) * (1 - g) +
        (w(a, b + 1) * (1 - f) + w(a + 1, b + 1) * f) * g -
        0.5) *
        14 +
      (noise(x * 0.2, z * 0.2) - 0.5) * 1.4
    )
  }
  return { cache, city, open, headroom, styleAt, lots, water, face, places, reserved }
}
