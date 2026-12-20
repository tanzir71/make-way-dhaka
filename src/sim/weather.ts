import type { Traffic, Add } from './traffic'
import type { Van } from './van'
import type { City } from '../jobs/city'
import { ROAD, STOP } from '../tuning'
import { hash } from '../world/world.js'
export function weather(season: string, t: number, jam: boolean) {
  const min = t % 1440,
    h = min / 60
  const rain =
    (season === 'monsoon' && hash(Math.floor(t / 90), 5) > 0.24) || (season === 'storms' && h > 14 && h < 19)
  const fog = season === 'winter' && h >= 5 && h < 9
  const mood =
    h < 5 || h >= 18.5
      ? 'night'
      : rain
        ? 'monsoon'
        : h < 8
          ? 'dawn'
          : h >= 16.75
            ? 'dusk'
            : season === 'winter' || (h >= 11 && h < 14 && jam)
              ? 'haze'
              : 'day'
  return { rain, fog, mood } as const
}
const props: Record<string, string[]> = {
  bus_down: ['bus_green', 'man_lungi', 'cone'],
  digging: ['road_dig', 'worker', 'cone'],
  vip: ['barrier', 'traffic_officer', 'police_bike'],
  march: ['man_shirt', 'woman_sari', 'man_old', 'worker', 'traffic_officer'],
  signal_out: ['signal_light', 'traffic_officer'],
  market: ['veg_van', 'coconut_cart', 'woman_old', 'woman_sari2'],
  school: ['girl_school', 'boy', 'woman_hijab', 'girl_child'],
  shift_out: ['worker', 'woman_sari', 'man_shirt', 'man_lungi'],
  match: ['man_shirt', 'boy', 'man_lungi', 'man_old'],
  trucks: ['truck', 'load_van', 'worker'],
  wedding: ['wedding_gate', 'woman_sari2', 'man_shirt'],
  tree: ['tree_down', 'cone'],
  cattle: ['cattle_shed', 'cow', 'man_lungi', 'cow'],
  shoppers: ['woman_hijab', 'woman_old', 'boy', 'woman_sari2', 'veg_van'],
}
export class Events {
  list: ReturnType<Traffic['active']> = []
  alert = ''
  water = false
  block = false
  minute(t: Traffic) {
    this.list = t.active()
  }
  step(c: City, v: Van, priority: boolean) {
    this.alert = ''
    this.water = false
    this.block = false
    for (const e of this.list) {
      if (!e.edges.includes(v.edge)) continue
      const m = c.E[v.edge].m,
        delta = m / 2 - v.at
      if (Math.abs(delta) > 100 && e.kind !== 'water') continue
      if (e.kind === 'water') {
        this.water = Math.abs(delta) < Math.min(36, m / 2)
        this.alert = 'Deep water · Below 15 km/h'
      } else {
        this.alert = e.text
        if (e.through) {
          this.alert += priority ? ' · Proceed slowly' : ' · Wait or turn'
          const p = c.point(v.edge, v.at)
          this.block =
            Math.abs(delta) < 11 &&
            delta * v.speed * (p.dx * Math.sin(v.angle) + p.dz * Math.cos(v.angle)) > 0 &&
            (!priority || Math.abs(v.speed) > STOP.floodMps)
        }
      }
    }
  }
  draw(c: City, v: Van, add: Add, priority: boolean) {
    for (const ev of this.list)
      for (const k of ev.edges) {
        const e = c.E[k],
          p = c.point(k, e.m / 2)
        if (Math.hypot(v.x - p.x, v.z - p.z) > 165) continue
        const a = Math.atan2(p.dx, p.dz),
          h = ROAD[e.c].halfM
        if (ev.kind === 'water') {
          for (let j = -Math.min(36, e.m / 2) + 3; j < Math.min(36, e.m / 2); j += 6) {
            const w = c.point(k, e.m / 2 + j)
            add('flood' + e.c, w.x, 0.2, w.z, Math.atan2(w.dx, w.dz))
          }
          continue
        }
        const list = props[ev.kind]
        for (let i = 0; i < list.length; i++) {
          const off = (ev.side ? 1 : -1) * (i === 0 && ev.kind === 'wedding' ? 0 : h * 0.63),
            s = i * 1.8
          add(list[i], p.x + p.dx * s - p.dz * off, 0.14, p.z + p.dz * s + p.dx * off, a)
        }
        if (ev.through && !priority)
          for (let i = -h; i < h; i += 3) add('barrier', p.x - p.dz * i, 0.12, p.z + p.dx * i, a)
      }
  }
}
