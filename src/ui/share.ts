import type { Session } from '../jobs/session'
import type { City } from '../jobs/city'
import type { Van } from '../sim/van'
import { chart } from './map'
import { C } from './pixel.js'
export function routeMap(c: City, v: Van, r: { path: number[][] }) {
  const pts = r.path?.length ? r.path : [[v.x, v.z]]
  const x = pts.map((p) => p[0]),
    z = pts.map((p) => p[1])
  const scale = Math.max(4, (Math.max(...x) - Math.min(...x)) / 180, (Math.max(...z) - Math.min(...z)) / 214)
  const cx = (Math.min(...x) + Math.max(...x)) / 2,
    cz = (Math.min(...z) + Math.max(...z)) / 2
  const map = document.createElement('canvas')
  map.width = 214
  map.height = 242
  chart(map, c, v, scale, cx, cz)
  const p = map.getContext('2d')!
  p.strokeStyle = C.mustard
  p.lineWidth = 3
  p.beginPath()
  for (const [x, z] of pts) p.lineTo((x - cx) / scale + 107, (z - cz) / scale + 121)
  p.stroke()
  p.fillStyle = C.paper
  p.fillRect((v.x - cx) / scale + 104, (v.z - cz) / scale + 118, 6, 6)
  return map
}
export async function share(c: City, v: Van, r: Session) {
  await document.fonts.ready
  const image = document.createElement('canvas')
  image.width = 960
  image.height = 540
  const g = image.getContext('2d')!
  g.fillStyle = C.ink
  g.fillRect(0, 0, 960, 540)
  const map = routeMap(c, v, r)
  g.imageSmoothingEnabled = false
  g.drawImage(map, 510, 12, 428, 484)
  const line = (s: string, x: number, y: number, sz = 37.333, col = C.paper) => {
    g.fillStyle = col
    g.font = sz + 'px "Jersey 10"'
    g.fillText(s, x, y, 450)
  }
  line('Make Way Dhaka', 36, 78, 56)
  line(String(r.score) + ' points', 36, 168, 74.667, C.mustard)
  line(r.stats.people + ' people helped', 36, 240)
  line(Math.round(r.stats.km) + ' km · Day ' + (r.day + 1), 36, 292)
  line(r.season + (r.slow ? ' · Slow clock' : ''), 36, 356)
  line(r.seed, 36, 420, 37.333, C.mint)
  line('© OpenStreetMap', 518, 489, 18.667)
  line('tanziro.com', 846, 524, 18.667)
  const a = document.createElement('a')
  a.download = 'make-way-dhaka.png'
  a.href = image.toDataURL()
  a.click()
}
