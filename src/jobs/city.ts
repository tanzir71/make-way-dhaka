// The real road map as something you can ask questions of. Pure: plain data in, plain data out. No Three.js, no page.
// Distances are game metres. Players see real kilometres: game metres * 2 / 1000.
import { ROAD, VERGE_M } from '../tuning'

/** @param {object} graph public/world/graph.json @param {object} places places.json @param {object} rails rails.json @param {Uint8Array} ground unzipped ground.bin */

export interface Spot {
  edge: number
  at: number
}
export interface Place extends Spot {
  x: number
  z: number
  name: string
  id: string
  bn: string
  care: string[]
  general?: number
}
export interface Edge {
  a: number
  b: number
  c: number
  l: number
  m: number
  n: number
  p: number[]
}
interface Graph {
  nodes: number[][]
  edges: Edge[]
  names: string[][]
}
interface Places {
  grid: number[]
  cell: number
  areas: { name: string; bn: string; style: string; x: number; z: number }[]
  hospitals: Place[]
  pumps: Place[]
}
interface Rails {
  rail: number[][]
  metro: number[][]
  gates: (Spot & { x: number; z: number })[]
}
export type City = ReturnType<typeof makeCity>
export function makeCity(graph: Graph, places: Places, rails: Rails, ground: Uint8Array) {
  const N = graph.nodes,
    E = graph.edges,
    [gw, gh] = places.grid,
    cell = places.cell
  const at = E.map((e) => {
    const n = e.p.length / 2,
      d = new Float32Array(n)
    for (let i = 1; i < n; i++)
      d[i] = d[i - 1] + Math.hypot(e.p[2 * i] - e.p[2 * i - 2], e.p[2 * i + 1] - e.p[2 * i - 1])
    e.m = d[n - 1]
    return d
  })
  // directed arcs: 2k goes a to b, 2k+1 goes b to a
  const out = N.map((): number[] => [])
  E.forEach((e, k) => {
    out[e.a].push(2 * k)
    out[e.b].push(2 * k + 1)
  })
  const tail = (d: number) => (d & 1 ? E[d >> 1].b : E[d >> 1].a),
    head = (d: number) => (d & 1 ? E[d >> 1].a : E[d >> 1].b)
  const kindAt = (x: number, z: number) => {
    const i = Math.floor(x / cell),
      j = Math.floor(z / cell)
    return i < 0 || j < 0 || i >= gw || j >= gh ? 3 : ground[j * gw + i]
  }
  const areaAt = (x: number, z: number) => {
    const i = Math.min(gw - 1, Math.max(0, Math.floor(x / cell))),
      j = Math.min(gh - 1, Math.max(0, Math.floor(z / cell)))
    return ground[gw * gh + j * gw + i]
  }
  /** Point s metres along edge k. @returns {{x:number,z:number,dx:number,dz:number}} with the unit direction a to b */
  const point = (k: number, s: number, target = { x: 0, z: 0, dx: 0, dz: 0 }) => {
    const e = E[k],
      d = at[k]
    let i = 1
    while (i < d.length - 1 && d[i] < s) i++
    const l = d[i] - d[i - 1] || 1,
      t = Math.min(1, Math.max(0, (s - d[i - 1]) / l)),
      ax = e.p[2 * i - 2],
      az = e.p[2 * i - 1],
      bx = e.p[2 * i],
      bz = e.p[2 * i + 1]
    target.x = ax + (bx - ax) * t
    target.z = az + (bz - az) * t
    target.dx = (bx - ax) / l
    target.dz = (bz - az) / l
    return target
  }

  // ---------- spatial hash of road pieces, for "how far is the kerb" and "which road am I on"
  const H = 64,
    grid = new Map()
  const key = (i: number, j: number) => i * 4096 + j
  E.forEach((e, k) => {
    for (let i = 0; i + 3 < e.p.length; i += 2) {
      const [ax, az, bx, bz] = e.p.slice(i, i + 4),
        r = ROAD[e.c].halfM + 62
      for (let a = Math.floor((Math.min(ax, bx) - r) / H); a <= Math.floor((Math.max(ax, bx) + r) / H); a++)
        for (
          let b = Math.floor((Math.min(az, bz) - r) / H);
          b <= Math.floor((Math.max(az, bz) + r) / H);
          b++
        ) {
          const q = key(a, b)
          if (!grid.has(q)) grid.set(q, [])
          grid.get(q).push(k, i)
        }
    }
  })
  /** Nearest road on a level (0 ground, 1 flyover): { edge, s, d: metres from its centre line, inside: metres inside the kerb, side: -1 left of a to b, +1 right } */
  function nearest(x: number, z: number, level = 0) {
    const l = grid.get(key(Math.floor(x / H), Math.floor(z / H)))
    let best = null
    if (!l) return null
    for (let q = 0; q < l.length; q += 2) {
      const k = l[q],
        e = E[k],
        i = l[q + 1]
      if (level ? e.l === 0 : e.l === 1) continue
      const ax = e.p[i],
        az = e.p[i + 1],
        ux = e.p[i + 2] - ax,
        uz = e.p[i + 3] - az,
        L2 = ux * ux + uz * uz || 1,
        t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / L2)),
        d = Math.hypot(x - ax - ux * t, z - az - uz * t),
        ins = ROAD[e.c].halfM - d
      if (!best || ins > best.inside)
        best = {
          edge: k,
          s: at[k][i / 2] + Math.sqrt(L2) * t,
          d,
          inside: ins,
          side: Math.sign(ux * (z - az) - uz * (x - ax)) || 1,
        }
    }
    return best
  }
  /** Metres to the edge of ground the ambulance can stand on: road plus verge. Above 0 is open. */
  const open = (x: number, z: number, level = 0) => {
    const n = nearest(x, z, level)
    return n ? n.inside + VERGE_M[E[n.edge].c] : -40
  }

  // ---------- flyovers. Level 1 decks stand 7 m up and come down to 0 over the last 70 m at each end that meets the ground
  const meets = new Uint8Array(N.length)
  E.forEach((e) => {
    if (e.l !== 1) {
      meets[e.a] = meets[e.b] = 1
    }
  })
  const deckY = (k: number, s: number) => {
    const e = E[k]
    if (e.l !== 1) return 0
    const up = (d: number) => {
      const t = Math.min(1, Math.max(0, d / 70))
      return 7 * t * t * (3 - 2 * t)
    }
    return Math.min(meets[e.a] ? up(s) : 7, meets[e.b] ? up(e.m - s) : 7)
  }

  // ---------- shortest ways. cost(arc, secondsSoFar) returns seconds
  const heapI = new Int32Array(60000),
    heapD = new Float64Array(60000),
    dist = new Float64Array(N.length),
    prev = new Int32Array(N.length),
    done = new Uint8Array(N.length)
  /** From a point on one edge to a point on another. @returns {{arcs:number[], s:number, m:number}|null} */
  function way(from: Spot, to: Spot, cost: (arc: number, seconds: number) => number) {
    if (from.edge === to.edge) {
      const m = Math.abs(to.at - from.at),
        d = 2 * from.edge + (to.at < from.at ? 1 : 0)
      return { arcs: [d], s: (cost(d, 0) * m) / E[from.edge].m, m }
    }
    dist.fill(Infinity)
    done.fill(0)
    prev.fill(-1)
    let n = 0
    const push = (v: number, d: number) => {
      let i = n++
      while (i) {
        const p = (i - 1) >> 1
        if (heapD[p] <= d) break
        heapD[i] = heapD[p]
        heapI[i] = heapI[p]
        i = p
      }
      heapD[i] = d
      heapI[i] = v
    }
    const pop = () => {
      const v = heapI[0],
        d = heapD[--n],
        w = heapI[n]
      let i = 0
      for (;;) {
        let c = 2 * i + 1
        if (c >= n) break
        if (c + 1 < n && heapD[c + 1] < heapD[c]) c++
        if (heapD[c] >= d) break
        heapD[i] = heapD[c]
        heapI[i] = heapI[c]
        i = c
      }
      heapD[i] = d
      heapI[i] = w
      return v
    }
    const fe = E[from.edge],
      te = E[to.edge],
      start = (v: number, d: number) => {
        dist[v] = d
        prev[v] = -2
        push(v, d)
      }
    const c1 = (cost(2 * from.edge + 1, 0) * from.at) / fe.m,
      c0 = cost(2 * from.edge, 0) * (1 - from.at / fe.m)
    start(fe.a, c1)
    if (fe.b !== fe.a) start(fe.b, c0)
    let bestS = Infinity,
      last = -1
    while (n) {
      const u = pop()
      if (done[u]) continue
      done[u] = 1
      const du = dist[u]
      if (du >= bestS) break
      if (u === te.a) {
        const s = du + (cost(2 * to.edge, du) * to.at) / te.m
        if (s < bestS) {
          bestS = s
          last = 2 * to.edge
        }
      }
      if (u === te.b) {
        const s = du + cost(2 * to.edge + 1, du) * (1 - to.at / te.m)
        if (s < bestS) {
          bestS = s
          last = 2 * to.edge + 1
        }
      }
      for (const d of out[u]) {
        const v = head(d)
        if (done[v]) continue
        const s = du + cost(d, du)
        if (s < dist[v]) {
          dist[v] = s
          prev[v] = d
          push(v, s)
        }
      }
    }
    if (last < 0) return null
    const arcs = [last]
    let u = tail(last)
    while (prev[u] >= 0) {
      arcs.push(prev[u])
      u = tail(prev[u])
    }
    arcs.push(u === fe.a ? 2 * from.edge + 1 : 2 * from.edge)
    arcs.reverse()
    let m = last & 1 ? te.m - to.at : to.at
    m += u === fe.a ? from.at : fe.m - from.at
    for (let i = 1; i < arcs.length - 1; i++) m += E[arcs[i] >> 1].m
    return { arcs, s: bestS, m }
  }
  return {
    graph,
    N,
    E,
    places,
    rails,
    out,
    tail,
    head,
    at,
    point,
    deckY,
    nearest,
    open,
    way,
    kindAt,
    areaAt,
    areas: places.areas,
    hospitals: places.hospitals,
    pumps: places.pumps,
    nameOf: (k: number) => graph.names[E[k].n]?.[0] || '',
    bnOf: (k: number) => graph.names[E[k].n]?.[1] || '',
  }
}
/** Names for the player. A lane with no name is called after its neighbourhood, as people do. */
export const roadName = (city: City, k: number) =>
  city.nameOf(k) ||
  (() => {
    const p = city.point(k, city.E[k].m / 2),
      a = city.areas[city.areaAt(p.x, p.z)]
    return a.name + (city.E[k].c === 6 ? ' goli' : ' road')
  })()
export const km = (m: number) => ((m * 2) / 1000).toFixed(1)

export async function fetchCity(base = './world/') {
  const j = (f: string) => fetch(base + f).then((r) => r.json()),
    [g, p, r, b] = await Promise.all([
      j('graph.json'),
      j('places.json'),
      j('rails.json'),
      fetch(base + 'ground.bin').then((q) => q.arrayBuffer()),
    ])
  const bytes = new Uint8Array(b)
  const raw =
    bytes[0] !== 31 || bytes[1] !== 139
      ? bytes
      : new Uint8Array(
          await new Response(
            new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip')),
          ).arrayBuffer(),
        )
  return makeCity(g, p, r, raw)
}
