// Pixel UI kit. One UI pixel (u) = 2 CSS px. Everything snaps to it.
import { ICONS } from './icons.js'
export const U = 2
export const C = {
  ink: '#0E2A2E',
  raise: '#1B464A',
  paper: '#F1EDDD',
  shade: '#CFC7A6',
  muted: '#A3BDB5',
  mutedPaper: '#4F6966',
  teal: '#1E7A78',
  tealD: '#12504F',
  red: '#E2502F',
  redD: '#9C2F18',
  mustard: '#F0B32E',
  mustardD: '#B37A12',
  glint: '#FFDB80',
  mint: '#86C5AE',
  mintD: '#4F8F78',
  sky: '#58B0D0',
}

// ---------- stepped-corner panels
const ring = (k, W, H, hCut = 0) => {
  const b = H - k - hCut
  return `M${k + 2} ${k}H${W - k - 2}V${k + 1}H${W - k - 1}V${k + 2}H${W - k}V${b - 2}H${W - k - 1}V${b - 1}H${W - k - 2}V${b}H${k + 2}V${b - 1}H${k + 1}V${b - 2}H${k}V${k + 2}H${k + 1}V${k + 1}H${k + 2}Z`
}
const bevel = (face, dark, glint) => (W, H) => [
  [ring(0, W, H), C.ink],
  [ring(1, W, H), dark],
  [ring(1, W, H, 2), face],
  ...(glint ? [[`M3 2H${W - 3}V3H3Z`, glint]] : []),
]
export const PANELS = {
  ink: (W, H) => [
    [ring(0, W, H), C.ink],
    [ring(1, W, H), C.paper],
    [ring(2, W, H), C.ink],
  ],
  slot: (W, H) => [
    [ring(0, W, H), C.ink],
    [ring(1, W, H), C.raise],
  ],
  paper: bevel(C.paper, C.shade),
  mustard: bevel(C.mustard, C.mustardD, C.glint),
  red: bevel(C.red, C.redD, '#FF8A66'),
  teal: bevel(C.teal, C.tealD, '#3FA39D'),
  mint: bevel(C.mint, C.mintD),
  pick: (W, H) => [
    [ring(0, W, H), C.ink],
    [ring(1, W, H), C.mustard],
    [ring(3, W, H), C.ink],
    [ring(4, W, H), C.paper],
  ],
  line: (W, H) => [
    [ring(0, W, H), C.ink],
    [ring(1, W, H), C.shade],
    [ring(2, W, H), C.paper],
  ],
}
export const panelSvg = (kind, w, h) => {
  const W = Math.round(w / U),
    H = Math.round(h / U)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W * U}" height="${H * U}" viewBox="0 0 ${W} ${H}" shape-rendering="crispEdges">${PANELS[
    kind
  ](W, H)
    .map(([d, c]) => `<path d="${d}" fill="${c}"/>`)
    .join('')}</svg>`
}
/** Production path: each panel is one 9-slice border-image, so any element can grow with its text.
 *  The frame is drawn 12 px deep but only takes 8 px of layout. That keeps the full pixel frame on a smaller panel. */
export function panelCss() {
  return Object.keys(PANELS)
    .map(
      (k) =>
        `.p-${k}{border:8px solid transparent;border-image:url("data:image/svg+xml,${encodeURIComponent(panelSvg(k, 34, 34))}") 12 fill / 12px stretch;image-rendering:pixelated}`,
    )
    .join('\n')
}

// ---------- pixel lettering for scripts with no pixel font: draw a bold font small, keep only full pixels, scale up.
// Set up for Bangla. For another script, load its font in pixel.css and change the family here.
const memo = new Map()
export function bangla(text, px = 18, u = U, weight = 700) {
  const key = `${text}|${px}|${weight}`
  let r = memo.get(key)
  if (!r) {
    const c = document.createElement('canvas')
    let x = c.getContext('2d', { willReadFrequently: true })
    const font = `${weight} ${px}px "Anek Bangla"`
    x.font = font
    const W = Math.ceil(x.measureText(text).width) + 4,
      H = Math.ceil(px * 1.5)
    c.width = W
    c.height = H
    x = c.getContext('2d', { willReadFrequently: true })
    x.font = font
    x.fillText(text, 2, Math.round(px * 1.06))
    const a = x.getImageData(0, 0, W, H).data,
      on = (i, j) => a[(j * W + i) * 4 + 3] > 118
    let t = H,
      b = 0,
      l = W,
      e = 0
    for (let j = 0; j < H; j++)
      for (let i = 0; i < W; i++)
        if (on(i, j)) {
          t = Math.min(t, j)
          b = Math.max(b, j)
          l = Math.min(l, i)
          e = Math.max(e, i)
        }
    let d = ''
    for (let j = t; j <= b; j++)
      for (let i = l; i <= e;) {
        if (!on(i, j)) {
          i++
          continue
        }
        let k = i
        while (k <= e && on(k, j)) k++
        d += `M${i - l} ${j - t}h${k - i}v1h-${k - i}z`
        i = k
      }
    r = { d, w: e - l + 1, h: b - t + 1 }
    memo.set(key, r)
  }
  return `<svg class="bn" aria-label="${text}" data-name="${text}" width="${r.w * u}" height="${r.h * u}" viewBox="0 0 ${r.w} ${r.h}" fill="currentColor" shape-rendering="crispEdges"><path d="${r.d}"/></svg>`
}

export const icon = (n, s = 24, c = 'currentColor') => {
  if (!ICONS[n]) throw new Error('icon ' + n)
  return `<svg class="ic" data-name="icon ${n}" width="${s}" height="${s}" viewBox="0 0 24 24" fill="${c}" shape-rendering="crispEdges"><path fill-rule="evenodd" d="${ICONS[n]}"/></svg>`
}
/** Segmented bar: n blocks, v from 0 to 1. Last two blocks blink red when low. */
export const bar = (v, color, n = 10, w = 6, h = 10) =>
  `<span class="bar" style="gap:2px">${Array.from({ length: n }, (_, i) => `<i style="width:${w}px;height:${h}px;background:${i < Math.round(v * n) ? (v <= 0.2 ? C.red : color) : 'rgba(163,189,181,.22)'}"></i>`).join('')}</span>`
/** A route drawn as square steps on a coarse grid. pts in px. */
export function pixelLine(pts, cell, color, w, h, dash = 0) {
  const seen = new Set()
  let n = 0,
    d = '',
    cas = ''
  for (let i = 1; i < pts.length; i++) {
    const [ax, ay] = pts[i - 1].map((q) => q / cell),
      [bx, by] = pts[i].map((q) => q / cell)
    const L = Math.max(1, Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(by - ay))))
    for (let k = 0; k <= L; k++) {
      const x = Math.round(ax + ((bx - ax) * k) / L),
        y = Math.round(ay + ((by - ay) * k) / L),
        q = x + ',' + y
      if (seen.has(q)) continue
      seen.add(q)
      n++
      cas += `M${x - 0.5} ${y - 0.5}h2v2h-2z`
      if (!dash || n % (dash * 2) < dash) d += `M${x} ${y}h1v1h-1z`
    }
  }
  return `<svg class="abs" data-name="route" style="left:0;top:0" width="${w}" height="${h}" viewBox="0 0 ${w / cell} ${h / cell}" shape-rendering="crispEdges"><path d="${cas}" fill="${C.paper}"/><path d="${d}" fill="${color}"/></svg>`
}
