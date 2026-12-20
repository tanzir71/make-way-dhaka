import { place, score, mini, helm, keys, meters } from './parts.js'
import { panelCss } from './pixel.js'
import { roadName, type City } from '../jobs/city'
import { chart } from './map'
import type { Van } from '../sim/van'
export const $ = <T extends HTMLElement = HTMLElement>(s: string) => document.querySelector<T>(s)!
export const phone = () => matchMedia('(max-width:900px),(max-height:530px),(pointer:coarse)').matches
export const input = { held: new Set<string>(), x: 0, y: 0, go: false }
const css = document.createElement('style')
css.textContent = panelCss()
document.head.append(css)
export function bind() {
  $('#hud').innerHTML =
    '<div id="gauges"></div>' +
    mini('<canvas width="62" height="62" style="width:124px;height:124px"></canvas>') +
    '<div id="trip"></div><div id="prompt"></div><div id="warning" class="t-body p-ink"></div><div id="touch"><div id="stick" class="p-slot"><div class="p-paper" id="thumb"></div></div><div id="go" class="p-mustard t-title">Go</div></div>'
  const stick = $('#stick'),
    go = $('#go')
  function move(e: PointerEvent) {
    if (!stick.hasPointerCapture(e.pointerId)) return
    const r = stick.getBoundingClientRect(),
      x = e.clientX - r.x - r.width / 2,
      y = e.clientY - r.y - r.height / 2
    input.x = Math.min(1, Math.max(-1, x / 32))
    input.y = Math.min(1, Math.max(-1, -y / 32))
    $('#thumb').style.transform =
      'translate(' + Math.round(input.x * 32) + 'px,' + Math.round(-input.y * 32) + 'px)'
  }
  stick.onpointerdown = (e) => {
    stick.setPointerCapture(e.pointerId)
    move(e)
  }
  stick.onpointermove = move
  stick.onlostpointercapture = () => {
    input.x = input.y = 0
    $('#thumb').style.transform = ''
  }
  go.onpointerdown = (e) => {
    go.setPointerCapture(e.pointerId)
    input.go = true
  }
  go.onlostpointercapture = () => {
    input.go = false
  }
}
export function hud(
  c: City,
  v: Van,
  clock = '07:00',
  points = 0,
  streak = 1,
  needs = [1, 1, 1, 1],
  note = 'Microbus',
  extra: string[][] = [],
  route: number[] = [],
  waits: [string, number][] | null = null,
) {
  const a = c.areas[c.areaAt(v.x, v.z)],
    speed = Math.round(Math.abs(v.speed) * 3.6)
  const small = phone()
  $('#touch').hidden = !small
  $('#gauges').innerHTML =
    place(
      roadName(c, v.edge),
      (small ? (note === 'Engine off' ? 'Engine off · ' : 'Calls · ') : a.name + ' · ') + clock,
      c.bnOf(v.edge) || a.bn,
      waits,
    ) +
    score(points, streak) +
    (small
      ? '<div id="pMeters" class="p-ink abs row g12" style="bottom:10px;left:50%;transform:translateX(-50%)"><span class="t-title">' +
        speed +
        '</span>' +
        meters(needs, 4) +
        '</div>'
      : helm({ meters: needs, v: speed, note }) + keys([['WASD', 'Drive'], ['Space', 'Brake'], ...extra]))
  chart(
    $<HTMLCanvasElement>('[data-name="Chart window"] canvas'),
    c,
    v,
    9,
    v.x,
    v.z,
    undefined,
    undefined,
    route,
  )
  const arrow = document.querySelector<SVGElement>('[data-name="Chart window"] svg')!
  arrow.style.transform = 'rotate(' + (Math.PI - v.angle) + 'rad)'
}
