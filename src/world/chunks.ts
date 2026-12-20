import type { City } from '../jobs/city'
import { makeStreets } from './world.js'
import { VIEW } from '../tuning'
export interface Lot {
  x: number
  z: number
  ry: number
  m: string
  s?: number
  solid?: number[]
  plot?: number[]
  stop?: string
  h?: number
}
export class Chunks {
  streets: ReturnType<typeof makeStreets>
  worker = new Worker(new URL('./lots.worker.ts', import.meta.url), { type: 'module' })
  edges: number[] = []
  dirty = true
  obstacles: Lot[] = []
  lots: Lot[] = []
  pending = new Set<number>()
  constructor(public city: City) {
    this.streets = makeStreets(city)
    this.worker.onmessage = ({ data: { edge, lots } }) => {
      this.pending.delete(edge)
      if (this.edges.includes(edge)) {
        this.streets.cache.set(edge, lots)
        this.lots.push(...lots)
        this.dirty = true
      }
    }
  }
  update(x: number, z: number) {
    const dist: number[] = []
    this.city.E.forEach((e, k) => {
      let d = Infinity
      for (let i = 0; i < e.p.length - 2; i += 2) {
        const ax = e.p[i] - x,
          az = e.p[i + 1] - z,
          dx = e.p[i + 2] - x - ax,
          dz = e.p[i + 3] - z - az,
          t = Math.max(0, Math.min(1, -(ax * dx + az * dz) / (dx * dx + dz * dz || 1)))
        d = Math.min(d, (ax + dx * t) ** 2 + (az + dz * t) ** 2)
      }
      dist[k] = d
    })
    this.edges = dist
      .map((_, i) => i)
      .filter((k) => dist[k] < VIEW.streamM ** 2)
      .sort((a, b) => dist[a] - dist[b])
    const cache = this.streets.cache
    for (const k of cache.keys()) if (!this.edges.includes(k)) cache.delete(k)
    this.lots = this.edges.flatMap((k) => cache.get(k) || [])
    const edges = this.edges.filter((k) => !cache.has(k) && !this.pending.has(k))
    edges.forEach((k) => this.pending.add(k))
    if (edges.length) this.worker.postMessage({ base: new URL('./world/', document.baseURI).href, edges })
    this.dirty = true
  }
  open(x: number, z: number, level: number) {
    const s = this.streets,
      c = this.city
    if (level) return c.open(x, z, 1) > DR
    if (c.open(x, z) > DR || s.reserved(x, z, -2)) return true
    if (c.kindAt(x, z) === 2 && s.water(x, z) < 0) return true
    for (const l of this.lots) if (l.plot && inside(x, z, l, 0, l.plot)) return true
    return false
  }
}
const DR = 0.7
export function inside(x: number, z: number, l: Lot, pad = 0.9, size = l.solid) {
  if (!size || Math.abs(l.x - x) > 32 || Math.abs(l.z - z) > 32) return false
  const dx = x - l.x,
    dz = z - l.z,
    c = Math.cos(l.ry),
    s = Math.sin(l.ry)
  return Math.abs(dx * c - dz * s) < size[0] / 2 + pad && Math.abs(dx * s + dz * c) < size[1] / 2 + pad
}
