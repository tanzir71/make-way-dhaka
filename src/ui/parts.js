// The parts every screen is built from, as plain HTML strings. Port the markup and classes, not the string building.
import { C, icon, bar, bangla } from './pixel.js'
import { GAME } from './game.js'
import { LOGO } from './logo.js'

// ---------- panels
/** Bevelled panels have a 4 px lip at the bottom, so their visible face sits 2 px high. */
export const BEVEL = ['paper', 'mustard', 'red', 'teal', 'mint']
/** Panel padding. [v, h] centres the content on the visible face: flat panels get v above and below, bevelled ones 4 px more below. A string is used as is. */
export const pd = (kind, p) =>
  Array.isArray(p) ? `${p[0]}px ${p[1]}px ${p[0] + (BEVEL.includes(kind) ? 4 : 0)}px` : p
/** A panel placed on the screen. Name every panel: the name becomes the Figma layer. */
export const put = (name, kind, pad, at, html, cls = 'row g8') =>
  `<div class="abs p-${kind} ${cls}" data-name="${name}" style="padding:${pd(kind, pad)};${at}">${html}</div>`
/** A panel inside another. */
export const panel = (kind, pad, html, cls = 'row g8', st = '') =>
  `<div class="p-${kind} ${cls}" style="position:relative;padding:${pd(kind, pad)};${st}">${html}</div>`
/** A one-line chip, 38 px high like a button. Text always sits in a flex row: bare inline text picks up stray line height. */
export const chip = (kind, html, st = '') =>
  `<div class="p-${kind} row g8" style="position:relative;height:38px;padding:${BEVEL.includes(kind) ? '0 6px 4px' : '0 6px'};${st}">${html}</div>`

// ---------- text
export const title = (t, c = '') => `<span class="t-title ${c}">${t}</span>`
export const body = (t, c = '') => `<span class="t-body ${c}">${t}</span>`
export const rule = `<div data-name="Perforation" style="height:2px;overflow:hidden"><svg width="1200" height="2" viewBox="0 0 600 1" style="display:block" shape-rendering="crispEdges"><path fill="${C.ink}" d="${Array.from({ length: 120 }, (_, i) => `M${i * 5} 0h2v1h-2z`).join('')}"/></svg></div>`
/** The site link. Goes last on every screen, so nothing covers it. */
export const mark = `<a class="mark" data-name="Watermark" href="${GAME.mark.href}" target="_blank" rel="noopener">${GAME.mark.text}</a>`
export const logo = (u = 7) =>
  `<svg data-name="Logo" aria-label="${GAME.name}" width="${LOGO.w * u}" height="${LOGO.h * u + 8}" viewBox="0 0 ${LOGO.w} ${LOGO.h + 8 / u}" style="display:block" shape-rendering="crispEdges">${[
    [1, C.ink],
    [0.75, C.red],
    [0, C.paper],
  ]
    .map(([y, c]) => `<path transform="translate(0 ${y})" d="${LOGO.d}" fill="${c}"/>`)
    .join('')}</svg>`

// ---------- controls
export const btn = (t, kind = 'mustard', ic) =>
  `<button class="btn p-${kind}" data-name="Button ${t}">${ic ? icon(ic) : ''}<span>${t}</span></button>`
const key = (k, a) => `<span class="key"><span class="cap">${k}</span><span class="t-body">${a}</span></span>`
export const keys = (l, at = 'left:50%;transform:translateX(-50%);bottom:20px') =>
  put('Keys', 'ink', [0, 4], at, l.map(([k, a]) => key(k, a)).join(''), 'row g16')

// ---------- pictures
/** A sprite at its own size, centred in a box. Never scale sprites: one sprite pixel is always 2 px. */
export const spr = (f, w, h, st = '') =>
  `<span data-name="${f}" style="display:flex;flex:none;align-items:center;justify-content:center;width:${w}px;height:${h}px;${st}"><img class="px" data-name="${f}" src="img/${f}.png"></span>`
/** A real frame from the engine behind the interface. Falls back to a flat colour until there is one. */
export const ground = (name, colour = '#6d8f88') =>
  name
    ? `<img class="bg" data-name="Engine frame" src="img/bg_${name}.jpg">`
    : `<div class="bg" data-name="Engine frame" style="background:${colour}"></div>`

// ---------- HUD: four corner pieces and one strip, nothing else
/** waits: the other calls on the board, as [triage, minutes left]. They tick down while you drive. */
/** @param {[string, number][] | null} [waits] */
export const place = (name, line, native = '', waits = null) =>
  put(
    'Place sign',
    'ink',
    native ? '6px 8px 1px' : [1, 8],
    'left:24px;top:20px',
    `<div class="row g8" style="align-items:flex-end">${native ? bangla(native, 18) : ''}<span class="t-title must" style="line-height:${native ? 20 : 24}px">${name}</span></div>${body(line, 'mut')}${waits ? `<span class="row g12" data-name="Waiting calls" style="padding:3px 0 5px">${icon('phone')}${waits.map(([t, m]) => `<span class="row g6">${tri(t, 20)}${title(m)}</span>`).join('')}</span>` : ''}`,
    'col g4',
  )
export const score = (n, x) =>
  put(
    'Score',
    'ink',
    [1, 6],
    'right:24px;top:20px',
    `<span class="t-head"><span style="opacity:.28">${'0'.repeat(Math.max(0, 6 - String(n).length))}</span>${n}</span><span class="row g4 must">${icon('zap')}${title('×' + x)}</span>`,
    'row g12',
  )
export const meters = (l, n = 10) =>
  `<div class="col" style="gap:2px" data-name="Meters">${l.map((v, i) => `<span class="row g8" style="color:${v <= 0.2 ? C.red : GAME.meters[i][1]}">${icon(GAME.meters[i][0])}${bar(v, GAME.meters[i][1], n)}</span>`).join('')}</div>`
export const stairs = (v) =>
  `<span class="row" data-name="Throttle" style="align-items:flex-end;gap:2px;height:26px">${Array.from({ length: 10 }, (_, i) => `<i style="width:6px;height:${8 + i * 2}px;background:${i < Math.round(v / 10) ? (i < 5 ? C.mint : i < 8 ? C.mustard : C.red) : 'rgba(163,189,181,.22)'}"></i>`).join('')}</span>`
export const helm = (o) =>
  put(
    'Helm',
    'ink',
    [2, 8],
    'left:24px;bottom:20px',
    `${meters(o.meters)}<div class="col g8"><span class="row g8" style="align-items:flex-end"><span class="t-head">${o.v}</span><span class="t-body mut" style="line-height:24px">${GAME.unit}</span></span>${stairs(o.v)}${body(o.note, o.low ? 'red' : 'mut')}</div>`,
    'row g20',
  )
/** 148 px square, 124 px map inside. map: an <img> or any 124 px content. */
export const mini = (map = '') =>
  put(
    'Chart window',
    'ink',
    '4px',
    'right:24px;bottom:40px;width:148px;height:148px',
    `<div style="position:relative;width:124px;height:124px;overflow:hidden;background:${C.teal}">${map}<svg class="abs" data-name="You" style="left:52px;top:50px" width="20" height="24" viewBox="0 0 10 12" shape-rendering="crispEdges"><path d="M4 0h2v2h1v2h1v2h1v2h1v3H7v-1H3v1H0V8h1V6h1V4h1V2h1z" fill="${C.ink}"/><path d="M4 2h2v2h1v2h1v2h1v1H1V8h1V6h1V4h1z" fill="${C.paper}"/></svg></div>`,
    '',
  )
export const job = (n, t, l, at = 'left:50%;top:20px;transform:translateX(-50%)') =>
  put(
    'Job strip',
    'paper',
    [0, 8],
    at,
    `<span class="t-head teal">${n}</span><span class="col">${title(t)}${body(l, 'mutp')}</span>`,
    'row g12',
  )
/** A small outlined label in the world: a stalled enemy, a close pass. Never a filled slab. */
export const tag = (html, at, name = 'Tag') => put(name, 'ink', '0 6px', at + ';height:38px', html)
export const hud = (o) =>
  place(...o.place) + score(o.score, o.x) + helm(o) + mini(o.map) + (o.keys ? keys(o.keys) : '') + mark

// ---------- cards
/** People aboard, or any set of slots. [sprite, state]: 1 filled, 0 empty. */
export const faces = (list) =>
  `<span class="row g6">${list.map(([f, on]) => `<span class="p-${on ? 'mint' : 'slot'}" style="width:52px;height:52px;padding:0;display:flex;justify-content:center;align-items:flex-end;${on ? '' : 'opacity:.5'}">${on && f ? `<img class="px" data-name="${f}" src="img/${f}.png" style="margin-bottom:-4px">` : ''}</span>`).join('')}</span>`
export const stats = (o) =>
  o.map(([v, l]) => `<span class="col g4"><span class="t-head">${v}</span>${body(l, 'mutp')}</span>`).join('')
/** Arcade number with a red and an ink edge. Once per game: the final score. */
export const bigScore = (t, w = 270) =>
  `<span style="position:relative;height:66px;width:${w}px;display:block">${[
    [8, C.ink],
    [4, C.red],
    [0, C.mustard],
  ]
    .map(([y, c]) => `<span class="abs t-hero" style="left:0;top:${y}px;color:${c}">${t}</span>`)
    .join('')}</span>`
/** Bar for paper cards: the empty blocks are dark instead of pale. */
export const barOnPaper = (v, c = C.teal, n = 10, w = 8, h = 10) =>
  bar(v, c, n, w, h).replace(/rgba\(163,189,181,.22\)/g, 'rgba(14,42,46,.14)')

// ---------- phone, 844 x 390
export const stick = `<div class="abs p-slot" data-name="Steer" style="left:24px;bottom:24px;width:112px;height:112px;opacity:.86"></div><div class="abs p-paper" data-name="Thumb" style="left:66px;bottom:62px;width:44px;height:44px"></div>`
export const pad = (ic, t, at, k = 'ink') =>
  `<div class="abs p-${k} col" data-name="Touch ${t}" style="padding:${pd(k, [2, 0])};width:72px;height:72px;align-items:center;justify-content:center;${at}">${icon(ic)}${body(t)}</div>`
export const phoneHud = (o) =>
  put(
    'Place sign',
    'ink',
    [0, 4],
    'left:16px;top:10px',
    `${o.native ? bangla(o.native, 14) : title(o.name)}${body(o.line, 'mut')}`,
    'row g12',
  ) +
  put('Score', 'ink', [0, 4], 'right:16px;top:10px', title(o.score) + title('×' + o.x, 'must'), 'row g12') +
  put(
    'Needs',
    'ink',
    [0, 4],
    'left:50%;transform:translateX(-50%);bottom:10px',
    `<span class="t-title" style="min-width:34px">${o.v}</span>${o.meters.map((v, i) => `<span class="row g4" style="color:${v <= 0.2 ? C.red : GAME.meters[i][1]}">${icon(GAME.meters[i][0])}${bar(v, GAME.meters[i][1], 4)}</span>`).join('')}`,
    'row g12',
  ) +
  mark

// ---------- this game: triage, traffic, the road ahead
/** Traffic, worst last. The same four colours on the map, in the road-ahead bar and on the ground arrows. Shape helps too: jammed blocks stand taller. */
export const LV = [C.mint, C.mustard, C.red, C.redD]
export const TRI = { red: C.red, amber: C.mustard, green: C.mint }
export const tri = (t, h = 24) =>
  `<i data-name="Triage ${t}" style="display:block;flex:none;width:10px;height:${h}px;background:${TRI[t]};box-shadow:inset 0 0 0 2px ${C.ink}"></i>`
/** The road ahead: your route from here to the door, one block for every stretch. A cap over a block means it is filling, a foot under it means it is clearing. */
export const ahead = (list, w = 8, here = 0) =>
  `<span class="row" data-name="Road ahead" style="gap:2px;height:26px;align-items:center">${list
    .map((b, i) => {
      const h = [10, 12, 16, 18][b.v],
        c = LV[b.v]
      return `<span class="col" style="position:relative;width:${w}px;height:26px;justify-content:center${i < here ? ';opacity:.3' : ''}"><i data-traffic="${b.v}" style="display:block;width:${w}px;height:${h}px;background:${c}"></i>${b.u === 'building' ? `<i style="position:absolute;left:${w / 2 - 1}px;top:0;width:2px;height:4px;background:${C.red}"></i><i style="position:absolute;left:${w / 2 - 3}px;top:2px;width:6px;height:2px;background:${C.red}"></i>` : ''}${b.u === 'clearing' ? `<i style="position:absolute;left:${w / 2 - 3}px;bottom:2px;width:6px;height:2px;background:${C.teal}"></i>` : ''}</span>`
    })
    .join('')}</span>`
export const face = (f, on = 'mint', s = 44) =>
  `<span class="p-${on}" data-name="Face ${f}" style="flex:none;width:${s}px;height:${s}px;padding:0;display:flex;justify-content:center;align-items:flex-end"><img class="px" data-name="face ${f}" src="img/face_${f}.png" style="margin-bottom:-4px"></span>`
/** How long someone can hold on. Blocks are five clock minutes each. */
export const vital = (v, min, n = 12, paper = true) =>
  `<span class="row g8" data-name="Holding on" style="color:${min < 15 ? C.red : paper ? C.teal : C.mint}">${icon('heart')}${(paper ? barOnPaper : bar)(v, min < 15 ? C.red : paper ? C.teal : C.mint, n, 8, 10)}${title(min + ' min')}</span>`
/** The strip at the top. left: minutes until the door. */
export const trip = (o) =>
  put(
    'Trip',
    'paper',
    [2, 8],
    'left:50%;top:20px;transform:translateX(-50%)',
    `<span class="row g12"><span class="col" style="align-items:center"><span class="t-head teal">${o.min}</span>${body('min', 'mutp')}</span>${o.face ? face(o.face) : ''}<span class="col">${title(o.title)}${body(o.line, 'mutp')}</span></span>${o.vital ? vital(...o.vital) : ''}${ahead(o.ahead, 10, o.here || 0)}`,
    'col g4',
  )
/** A question while you drive. Never covers the van, never stops the game. */
export const ask = (name, html, at, w = 360) =>
  put(name, 'paper', '8px 12px 14px', at + `;width:${w}px`, html, 'col g8')
export const pick2 = (on, html, pad_ = [3, 8], st = '') =>
  panel(on ? 'pick' : 'line', pad_, html, 'row g12', st)
