// Ground, buildings and roads around the van, using the shared look development materials.
import * as THREE from 'three'

import { GROUND, MOOD, U, C, propMat, flatMat, grade, waterMaterial, glowMat, RAIN } from './look.js'
import { hash, noise, step, makeStreets } from '../world/world.js'
import { ROAD, VERGE_M, VIEW } from '../tuning'
/** flat coloured pieces gathered into one mesh. Every road, stripe and kerb goes through here. */
class Flat {
  constructor() {
    this.p = []
    this.c = []
  }
  quad(a, b, c, d, y, col) {
    const k = C(col),
      Y = Array.isArray(y) ? y : [y, y, y, y]
    for (const i of [0, 2, 1, 0, 3, 2]) {
      const v = [a, b, c, d][i]
      this.p.push(v[0], Y[i], v[1])
      this.c.push(k.r, k.g, k.b)
    }
  }
  disc(x, z, r, y, col, n = 18) {
    const k = C(col)
    for (let i = 0; i < n; i++) {
      const t = (i / n) * 6.2832,
        u = ((i + 1) / n) * 6.2832
      this.p.push(
        x,
        y,
        z,
        x + r * Math.cos(u),
        y,
        z + r * Math.sin(u),
        x + r * Math.cos(t),
        y,
        z + r * Math.sin(t),
      )
      for (let j = 0; j < 3; j++) this.c.push(k.r, k.g, k.b)
    }
  }
  mesh(mat = flatMat) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = true
    return m
  }
}

export function terrain(city, streets, aim, R, M) {
  const scene = new THREE.Group(),
    view = R / 2,
    S = { metro: true },
    E = city.E,
    near = (x, z, r = R) => Math.abs(x - aim.x) < r && Math.abs(z - aim.z) < r
  const edges = E.map((e, k) => k).filter((k) => {
    const p = E[k].p
    for (let i = 0; i + 3 < p.length; i += 2) {
      const ax = p[i],
        az = p[i + 1],
        bx = p[i + 2],
        bz = p[i + 3]
      if (
        Math.max(ax, bx) > aim.x - R &&
        Math.min(ax, bx) < aim.x + R &&
        Math.max(az, bz) > aim.z - R &&
        Math.min(az, bz) < aim.z + R
      )
        return true
    }
    return false
  })
  const inst = {},
    add = (m, x, y, z, ry = 0, s = 1, rx = 0) => (inst[m] ||= []).push([x, y, z, ry, s, rx])
  // ---------- ground: 4 m facets, colour by kind and neighbourhood, dropping under water
  {
    const n = Math.ceil((R * 2) / 4),
      g = new THREE.PlaneGeometry(n * 4, n * 4, n, n)
        .rotateX(-Math.PI / 2)
        .translate(Math.round(aim.x / 4) * 4, 0, Math.round(aim.z / 4) * 4),
      p = g.attributes.position,
      col = new Float32Array(p.count * 3),
      c = new THREE.Color(),
      bank = C('#b9ae92'),
      mud = C('#8f8468')
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        z = p.getZ(i),
        w = streets.water(x, z),
        o = city.open(x, z),
        k = city.kindAt(x, z)
      const y = o > -3 ? 0 : w > -3 ? -1.9 * step(-3, 3, w) : 0
      p.setY(i, y)
      c.copy(
        C(
          k === 2 || k === 5
            ? GROUND.park
            : k === 6
              ? GROUND.field
              : k === 3
                ? GROUND.closed
                : GROUND[streets.styleAt(x, z)],
        ),
      )
      c.lerp(mud, step(-2, 2, w))
        .lerp(bank, step(-5, -2, w) * (1 - step(-1, 1, w)) * 0.6)
        .multiplyScalar(0.95 + 0.09 * hash(Math.round(x), Math.round(z), 3))
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    g.computeVertexNormals()
    const m = new THREE.Mesh(
      g,
      grade(new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true })),
    )
    m.receiveShadow = true
    scene.add(m)
  }
  const sdfTex = (f) => {
    const n = 72,
      d = new Float32Array(n * n),
      s0 = R * 2
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        d[r * n + c] = f(aim.x - R + (c / (n - 1)) * s0, aim.z - R + (r / (n - 1)) * s0)
    const x = new THREE.DataTexture(d, n, n, THREE.RedFormat, THREE.FloatType)
    x.minFilter = x.magFilter = THREE.LinearFilter
    x.needsUpdate = true
    return x
  }
  const pond = (f, y, colour, cut = -9, alpha = 1) => {
    const k = C(colour),
      td = new THREE.DataTexture(
        new Float32Array(16).map((_, i) => [k.r, k.g, k.b, 1][i % 4]),
        2,
        2,
        THREE.RGBAFormat,
        THREE.FloatType,
      )
    td.needsUpdate = true
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(R * 2, R * 2, 32, 32).rotateX(-Math.PI / 2),
      waterMaterial({
        sdf: sdfTex(f),
        tint: td,
        origin: new THREE.Vector2(aim.x - R, aim.z - R),
        size: R * 2,
        amp: 0.04,
        sun: new THREE.Vector3(...M.dir).normalize(),
        sunC: C(M.sun).multiplyScalar(M.sunI / 2.7),
        hemi: C(M.sky).multiplyScalar(M.hemiI / 1.75),
      }),
    )
    m.position.set(aim.x, y, aim.z)
    m.material.uniforms.uCut.value = cut
    m.material.uniforms.uAlpha.value = alpha
    scene.add(m)
  }
  if (
    [0, 1, 2, 3, 4, 5, 6, 7, 8].some(
      (i) => streets.water(aim.x + ((i % 3) - 1) * view, aim.z + (Math.floor(i / 3) - 1) * view) > 0,
    )
  )
    pond((x, z) => Math.min(streets.water(x, z), -city.open(x, z) * 1), -0.55, '#6d8f88')

  // ---------- roads, widest last so avenues lie over lanes
  const pave = new Flat(),
    tar = new Flat(),
    paint = new Flat(),
    deck = new Flat()
  const bridges = []
  const strip = (F, k, half, y, col, from = 0, to = E[k].m, lift = null) => {
    const e = E[k],
      d = city.at[k],
      cuts = [from, to]
    for (const v of d) if (v > from && v < to) cuts.push(v)
    if (lift) for (let v = from; v < to; v += 5) cuts.push(v)
    cuts.sort((a, b) => a - b)
    let pr = null
    const nrm = (s) => {
      const a = city.point(k, Math.max(0, s - 1.2)),
        b = city.point(k, Math.min(e.m, s + 1.2)),
        x = a.dx + b.dx,
        z = a.dz + b.dz,
        l = Math.hypot(x, z) || 1
      return [-z / l, x / l]
    }
    for (const s of cuts) {
      const p = city.point(k, s),
        [nx, nz] = nrm(s),
        Y = y + (lift ? lift(s) : 0),
        cur = { l: [p.x - nx * half, p.z - nz * half], r: [p.x + nx * half, p.z + nz * half], Y }
      if (pr) F.quad(pr.l, pr.r, cur.r, cur.l, [pr.Y, pr.Y, Y, Y], col(s))
      pr = cur
    }
  }
  const order = edges.slice().sort((a, b) => E[b].c - E[a].c),
    grey = (c) => (c === 6 ? '#a09b8e' : c === 5 ? '#878984' : '#7b7f7e')
  for (const k of order) {
    const e = E[k],
      h = ROAD[e.c].halfM
    if (e.l === 1) {
      bridges.push(k)
      continue
    }
    const v = h + VERGE_M[e.c]
    strip(pave, k, v, 0.03 + (6 - e.c) * 0.002, (s) => (Math.floor(s / 4) % 2 ? '#b4ae9e' : '#b9b3a4'))
    strip(tar, k, h, 0.07 + (6 - e.c) * 0.004, (s) =>
      hash(k, Math.floor(s / 9)) < 0.12 ? C(grey(e.c)).multiplyScalar(0.965) : grey(e.c),
    )
  }
  const nodes = new Set(edges.flatMap((k) => (E[k].l === 1 ? [] : [E[k].a, E[k].b])))
  for (const n of nodes) {
    const [x, z] = city.N[n]
    let c = 6,
      v = 0
    for (const d of city.out[n]) {
      const e = E[d >> 1]
      if (e.l === 1) continue
      c = Math.min(c, e.c)
      v++
    }
    const big = city.out[n]
      .map((d) => E[d >> 1])
      .filter((e) => e.l !== 1)
      .map((e) => ROAD[e.c].halfM)
      .sort((a, b) => b - a)
    if (!big.length) continue
    pave.disc(x, z, big[0] + VERGE_M[c], 0.029, '#b7b1a1')
    tar.disc(x, z, big[0], 0.07 + (6 - c) * 0.004, grey(c))
  }
  // ---------- kerbs, lane lines, crossings, dividers
  const clearOf = (k, s) => {
    const p = city.point(k, s)
    const n = [E[k].a, E[k].b]
    for (let i = 0; i < 2; i++) {
      const d = i ? E[k].m - s : s
      let w = 0
      for (const a of city.out[n[i]])
        if (a >> 1 !== k && E[a >> 1].l !== 1) w = Math.max(w, ROAD[E[a >> 1].c].halfM)
      if (city.out[n[i]].length > 2 && d < w + 7) return d - w
    }
    return 99
  }
  const kerb = []
  for (const k of edges) {
    const e = E[k],
      h = ROAD[e.c].halfM
    if (e.l) continue
    for (const side of [-1, 1])
      for (let s = 1; s < e.m; s += 2) {
        const p = city.point(k, s),
          x = p.x - p.dz * side * (h + 0.2),
          z = p.z + p.dx * side * (h + 0.2)
        if (!near(x, z) || city.open(x, z) > VERGE_M[e.c] + 0.6) continue
        const nn = city.nearest(x, z)
        if (nn.inside > -0.05) continue
        if (e.c < 6) kerb.push([x, 0.12, z, Math.atan2(p.dx, p.dz), Math.floor(s / 2) % 2])
      }
    if (e.c <= 4) {
      const lanes = ROAD[e.c].lanes,
        lw = h / lanes
      for (let s = 4; s < e.m - 4; s += 7)
        if (clearOf(k, s) > 9)
          for (let i = 1; i < lanes; i++)
            for (const side of [-1, 1]) {
              const a = city.point(k, s),
                b = city.point(k, Math.min(e.m, s + 2.6)),
                o = side * i * lw,
                w = 0.11
              if (near(a.x, a.z))
                paint.quad(
                  [a.x - a.dz * (o - w), a.z + a.dx * (o - w)],
                  [a.x - a.dz * (o + w), a.z + a.dx * (o + w)],
                  [b.x - b.dz * (o + w), b.z + b.dx * (o + w)],
                  [b.x - b.dz * (o - w), b.z + b.dx * (o - w)],
                  0.105,
                  '#d8d6ca',
                )
            }
      for (const end of [0, 1]) {
        if (city.out[end ? e.b : e.a].length < 3) continue
        let w = 0
        for (const a of city.out[end ? e.b : e.a]) if (a >> 1 !== k) w = Math.max(w, ROAD[E[a >> 1].c].halfM)
        const s0 = w + 3.4
        if (e.m < s0 * 2 + 12) continue
        for (let o = -h + 1.1; o < h - 0.6; o += 1.5) {
          const a = city.point(k, end ? e.m - s0 : s0),
            b = city.point(k, end ? e.m - s0 - 3 : s0 + 3)
          if (!near(a.x, a.z)) break
          paint.quad(
            [a.x - a.dz * (o - 0.36), a.z + a.dx * (o - 0.36)],
            [a.x - a.dz * (o + 0.36), a.z + a.dx * (o + 0.36)],
            [b.x - b.dz * (o + 0.36), b.z + b.dx * (o + 0.36)],
            [b.x - b.dz * (o - 0.36), b.z + b.dx * (o - 0.36)],
            0.104,
            '#cfcdc2',
          )
        }
      }
    }
    if (e.c <= 4 && !S.noDivider)
      for (let s = 3; s < e.m - 3; s += 6) {
        const p = city.point(k, s)
        if (clearOf(k, s - 3) > 10 && clearOf(k, s + 3) > 10 && near(p.x, p.z))
          add(
            e.c <= 2 || (e.c === 3 && hash(k, 5) < 0.5) ? 'divider_green' : 'divider',
            p.x,
            0.05,
            p.z,
            Math.atan2(p.dx, p.dz),
          )
      }
  }
  if (kerb.length) {
    const g = new THREE.BoxGeometry(0.34, 0.24, 2)
    const n = g.attributes.position.count
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3))
    const im = new THREE.InstancedMesh(g, propMat, kerb.length),
      o = new THREE.Object3D(),
      a = C('#d9d5c6'),
      b = C('#4a5052'),
      y = C('#cda53f')
    kerb.forEach(([x, Y, z, ry, i], j) => {
      o.position.set(x, Y, z)
      o.rotation.y = ry
      o.updateMatrix()
      im.setMatrixAt(j, o.matrix)
      im.setColorAt(j, i ? a : b)
    })
    im.receiveShadow = true
    im.frustumCulled = false
    scene.add(im)
  }
  // ---------- flyovers
  for (const k of bridges) {
    const e = E[k],
      h = ROAD[e.c].halfM * 1,
      lift = (s) => city.deckY(k, s)
    strip(deck, k, h, 0.06, () => '#868b8b', 0, e.m, lift)
    for (const side of [-1, 1])
      for (let s = 0; s < e.m - 0.1; s += 4) {
        const a = city.point(k, s),
          b = city.point(k, Math.min(e.m, s + 4)),
          ya = lift(s),
          yb = lift(Math.min(e.m, s + 4)),
          A = [a.x - a.dz * side * h, a.z + a.dx * side * h],
          B = [b.x - b.dz * side * h, b.z + b.dx * side * h]
        deck.p.push()
        const k1 = C(Math.floor(s / 4) % 2 ? '#c9c7bb' : '#bdbbb0')
        for (const [lo, hi] of [[-1.5, 1.0]]) {
          const v = [
            [A, ya + lo],
            [B, yb + lo],
            [B, yb + hi],
            [A, ya + hi],
          ]
          for (const i of side > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]) {
            deck.p.push(v[i][0][0], Math.max(0, v[i][1]), v[i][0][1])
            deck.c.push(k1.r, k1.g, k1.b)
          }
        }
      }
    for (let s = 12; s < e.m; s += 24) {
      const p = city.point(k, s)
      if (lift(s) > 6.6 && near(p.x, p.z) && (city.nearest(p.x, p.z)?.d ?? 99) < 99)
        add('flyover_pier', p.x, 0, p.z, Math.atan2(p.dx, p.dz))
    }
  }
  scene.add(pave.mesh(), tar.mesh(), paint.mesh())
  if (deck.p.length) {
    const m = deck.mesh(grade(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })))
    const mat = m.material
    mat.transparent = true
    mat.forceSinglePass = true
    const applyGrade = mat.onBeforeCompile
    mat.onBeforeCompile = (shader) => {
      applyGrade(shader)
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `#include <opaque_fragment>
 gl_FragColor.a=mix(opacity,1.0,smoothstep(${VIEW.fadeFromM.toFixed(1)},${VIEW.fadeToM.toFixed(1)},distance(vW.xz,uFocus.xz)));`,
      )
    }
    m.name = 'deck'
    scene.add(m)
  }
  // ---------- rail and metro
  const along = (L, gap, f) => {
    let left = gap / 2
    for (let i = 0; i + 3 < L.length; i += 2) {
      const [ax, az, bx, bz] = L.slice(i, i + 4),
        l = Math.hypot(bx - ax, bz - az),
        ry = Math.atan2(bx - ax, bz - az)
      while (left < l) {
        const u = left / l,
          x = ax + (bx - ax) * u,
          z = az + (bz - az) * u
        if (near(x, z)) f(x, z, ry)
        left += gap
      }
      left -= l
    }
  }
  for (const L of city.rails.rail) along(L, 8, (x, z, ry) => add('rail_track', x, 0.02, z, ry))
  if (!S.noMetro)
    for (const L of city.rails.metro) {
      along(L, 24, (x, z, ry) => add('metro_pier', x, 0, z, ry))
      if (S.metro) along(L, 24, (x, z, ry) => add('metro_span', x, 0, z, ry))
      along(L, 360, (x, z, ry) => add('metro_car', x, 10, z, ry))
    }
  for (const g of city.rails.gates)
    if (near(g.x, g.z)) {
      const e = E[g.edge],
        p = city.point(g.edge, g.at),
        h = ROAD[e.c].halfM
      for (const s of [-1, 1])
        add(
          'rail_gate',
          p.x + p.dx * s * 7 - p.dz * s * -(h + 0.8) * 1,
          0,
          p.z + p.dz * s * 7 + p.dx * s * -(h + 0.8),
          Math.atan2(p.dx * s, p.dz * s) + Math.PI,
          1,
        )
    }
  // ---------- the city
  const solid = [],
    plots = new Flat()
  for (const k of edges)
    for (const l of streets.cache.get(k) || [])
      if (l.plot && near(l.x, l.z) && !(S.clear && S.clear(l, city))) {
        if (l.plot) {
          const [w, d] = l.plot,
            c = Math.cos(l.ry),
            n = Math.sin(l.ry),
            P4 = [
              [-1, -1],
              [1, -1],
              [1, 1],
              [-1, 1],
            ].map(([a, b]) => [
              l.x + ((a * w) / 2) * c + ((b * d) / 2) * n,
              l.z - ((a * w) / 2) * n + ((b * d) / 2) * c,
            ])
          plots.quad(
            ...P4,
            0.034,
            l.use < 0.34 ? '#a5a297' : l.use < 0.55 ? '#c2b393' : l.use < 0.72 ? '#b3a78f' : '#a3a881',
          )
          continue
        }
        add(l.m, l.x, l.m === 'bush' ? 0 : 0.02, l.z, l.ry, l.s)
        if (l.solid) solid.push(l)
      }
  for (let x = Math.ceil((aim.x - R) / 9) * 9; x < aim.x + R; x += 9)
    for (let z = Math.ceil((aim.z - R) / 9) * 9; z < aim.z + R; z += 9) {
      const k = city.kindAt(x, z),
        r = hash(x, z, 7)
      if (
        (k === 2 || k === 5 || k === 3) &&
        r < (k === 2 ? 0.42 : 0.2) &&
        city.open(x, z) < -3 &&
        streets.water(x, z) < -4 &&
        streets.headroom(x, z) > 5.5 &&
        !streets.reserved(x, z, 3)
      )
        add(
          r < 0.08 ? 'rain_tree_big' : r < 0.14 ? 'krishnachura' : r < 0.2 ? 'coconut_palm' : 'mango_tree',
          x + r * 5,
          0,
          z - r * 4,
          r * 20,
          0.9 + r,
        )
    }
  for (const p of streets.places)
    if (near(p.x, p.z, R * 1.5)) {
      add(p.m, p.x, 0.02, p.z, p.ry)
      if (p.m === 'hospital_block') {
        add('hospital_gate', p.gx, 0.02, p.gz, p.ry)
        solid.push({ x: p.x, z: p.z, ry: p.ry, solid: [24, 10], h: 20 })
        plots.quad(
          ...[
            [-14, -23],
            [14, -23],
            [14, 8],
            [-14, 8],
          ].map(([u, v]) => [p.x + p.dx * u + p.nx * v, p.z + p.dz * u + p.nz * v]),
          0.04,
          '#c3c1b6',
        )
      }
    }

  if (plots.p.length) scene.add(plots.mesh())

  return { scene, edges, inst, solid }
}
