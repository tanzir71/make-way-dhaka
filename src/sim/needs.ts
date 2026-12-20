import type { Chunks } from '../world/chunks'
import { act, type Run } from '../jobs/shift'
import type { Van } from './van'
import { STOP, PRICE, VANS, UPGRADES } from '../tuning'
import { box, button } from '../ui/pages'
import { body, title, panel, spr } from '../ui/parts.js'
type Working = Run & { work: { kind: string; left: number } | null }
export function stopAt(w: Chunks, v: Van) {
  if (v.level) return ''
  for (const place of w.streets.places) {
    const p = w.city.point(place.h.edge, place.h.at)
    if (
      Math.hypot(v.x - p.x, v.z - p.z) < place.off + 2 ||
      Math.hypot(v.x - place.gx, v.z - place.gz) < STOP.rangeM * 2
    )
      return place.m === 'hospital_block' ? 'hospital' : 'pump'
  }
  for (const l of w.lots) if (l.stop && Math.hypot(l.x - v.x, l.z - v.z) < STOP.rangeM) return l.stop
  return ''
}
export function work(r: Working, dt: number) {
  if (!r.work) return ''
  const task = r.work
  task.left -= dt
  if (task.left > 0) return ''
  r.work = null
  if (task.kind === 'spare') return act.spare(r) ? 'Spare fitted' : 'No spare'
  if (task.kind === 'fuel') {
    if (r.money < PRICE.fuelFull / 3 && r.needs.fuel < 0.35) {
      act.credit(r)
      return 'Pump credit · Tk 300'
    }
    const share = Math.min(1 - r.needs.fuel, Math.max(0, r.money) / PRICE.fuelFull)
    return share > 0 && act.buy(r, 'fuel', share) ? 'Fuel added' : 'Not enough taka'
  }
  return act.buy(r, task.kind) ? (task.kind === 'meal' ? 'Rice and egg' : 'Tyre patched') : 'Not enough taka'
}
export function serviceCard(w: Chunks, v: Van, r: Working) {
  if (r.work)
    return panel(
      'ink',
      [4, 6],
      title(
        (
          { fuel: 'Filling', meal: 'Rice and egg', patch: 'Patching', spare: 'Fitting spare' } as Record<
            string,
            string
          >
        )[r.work.kind] +
          ' · ' +
          Math.ceil(r.work.left) +
          ' s',
      ),
    )
  const stop = stopAt(w, v),
    parked = Math.abs(v.speed) < STOP.stopMps
  const buttons: string[] = []
  if (parked) {
    if (stop === 'pump' && r.needs.fuel < 0.999) buttons.push(button('hold', 'E · Fill up', 'mustard'))
    if (stop === 'patch' && r.leak) buttons.push(button('hold', 'E · Patch Tk 80', 'mustard'))
    if (stop === 'hospital' && !r.aboard.length) buttons.push(button('garage', 'G · Garage'))
    if (['hospital', 'tea', 'coconut'].includes(stop))
      buttons.push(button('stall', stop === 'hospital' ? 'C · Canteen' : 'C · Tea'))
    if (!buttons.length && r.leak && r.spares) buttons.push(button('hold', 'E · Fit spare', 'mustard'))
  }
  if (!r.needs.fuel && !buttons.length)
    return panel(
      'red',
      [2, 6],
      title('We’ll push. You steer.') +
        button('bottle', 'B · Tk 260') +
        (!r.aboard.length && !r.taken ? button('pump', 'Pump') : ''),
    )
  if (!buttons.length && r.leak)
    return panel('red', [2, 6], title(r.spares ? 'Tyre leak · Stop to change' : 'Find a tyre shop'))
  return buttons.join('')
}
export function garageCard(r: Run) {
  let html = title('Tk ' + r.money, 'teal') + '<span id="shopNote" class="t-body red"></span>'
  for (const [key, v] of Object.entries(VANS))
    html +=
      '<div class="row g12">' +
      spr('c_' + v.model, 104, 54) +
      button(
        'van:' + key,
        v.text + ' · ' + (key === r.van ? 'Driving' : r.vans.includes(key) ? 'Swap' : 'Tk ' + v.tk),
        key === r.van ? 'mint' : 'ink',
      ) +
      '</div>'
  for (const [k, u] of Object.entries(UPGRADES))
    html +=
      '<div class="col g4">' +
      (r.upgrades.includes(k)
        ? title(u.text + ' · Fitted', 'teal')
        : button('buy:' + k, u.text + ' · Tk ' + u.tk)) +
      body(u.does, 'mutp') +
      '</div>'
  return box(
    'Garage',
    button('back', 'Drive', 'mustard') +
      html +
      button('buy:spare', 'Spare tyre · Tk ' + PRICE.spare) +
      button('buy:oxygen', 'Oxygen · Tk ' + PRICE.oxygen) +
      button('back', 'Back'),
  )
}
export function stallCard(r: Run) {
  return box(
    'Tea and food',
    title('Tk ' + r.money, 'teal') +
      '<span id="shopNote" class="t-body red"></span>' +
      (['water', 'tea', 'coconut', 'meal'] as const)
        .map((k, i) =>
          button(
            'buy:' + k,
            ['Water', 'Tea', 'Green coconut', 'Rice and egg · 8 s'][i] + ' · Tk ' + PRICE[k],
          ),
        )
        .join('') +
      button('back', 'Drive', 'mustard'),
  )
}
