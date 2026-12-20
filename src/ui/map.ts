import type { City } from '../jobs/city'
import type { Van } from '../sim/van'
import { C } from './pixel.js'
export function chart(
  canvas: HTMLCanvasElement,
  c: City,
  v: Van,
  scale = 9,
  x = v.x,
  z = v.z,
  edges?: number[],
  color?: (k: number) => string,
  route: number[] = [],
) {
  const g = canvas.getContext('2d')!,
    { width: w, height: h } = canvas
  const X = (a: number) => Math.round((a - x) / scale + w / 2),
    Z = (a: number) => Math.round((a - z) / scale + h / 2)
  g.fillStyle = C.ink
  g.fillRect(0, 0, w, h)
  for (let i = 0; i < w; i++)
    for (let j = 0; j < h; j++) {
      const k = c.kindAt(x + (i - w / 2) * scale, z + (j - h / 2) * scale)
      if (k === 1 || k === 2) {
        g.fillStyle = k === 1 ? C.teal : C.raise
        g.fillRect(i, j, 1, 1)
      }
    }
  function line(k: number, col: string, width: number) {
    const p = c.E[k].p
    g.strokeStyle = col
    g.lineWidth = width
    g.beginPath()
    for (let j = 0; j < p.length; j += 2) g.lineTo(X(p[j]), Z(p[j + 1]))
    g.stroke()
  }
  for (const k of edges || c.E.keys()) {
    const e = c.E[k]
    if (e.c === 6 && scale > 5) continue
    if (Math.abs(e.p[0] - x) > (w * scale) / 2 + e.m || Math.abs(e.p[1] - z) > (h * scale) / 2 + e.m) continue
    line(k, color?.(k) || (e.l ? C.shade : e.c < 4 ? C.muted : C.raise), e.c < 4 ? 2 : 1)
  }
  for (const d of route) line(d >> 1, C.mustard, 3)
  g.fillStyle = C.sky
  for (const p of c.pumps) g.fillRect(X(p.x) - 1, Z(p.z) - 1, 2, 2)
  g.font = '12px "Jersey 10"'
  g.textAlign = 'center'
  for (const p of c.hospitals) {
    const a = X(p.x),
      b = Z(p.z)
    g.fillStyle = C.paper
    g.fillRect(a - 4, b - 4, 8, 8)
    g.fillStyle = C.ink
    g.fillText('H', a, b + 3)
  }
}
