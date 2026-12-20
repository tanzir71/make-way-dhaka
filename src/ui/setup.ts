import { SEASONS } from '../jobs/events'
import { newSeed } from '../jobs/rng'
import { body, spr, title } from './parts.js'
import { button, escape } from './pages'
import type { City } from '../jobs/city'
export function defaults() {
  return { seed: newSeed(), driver: 'rahim', season: 'winter', park: 4 }
}
export function setupPage(c: City, o: ReturnType<typeof defaults>) {
  const select = (key: string, items: string[], value: number) =>
    '<div class="row g6 wrap">' +
    items.map((s, i) => button(key + ':' + i, s, i === value ? 'pick' : 'ink')).join('') +
    '</div>'
  const i = SEASONS.indexOf(o.season)
  return (
    '<div class="setupBody col g16"><h2 class="t-big">New shift</h2>' +
    body('Keep driving until three patients need a doctor on the road.', 'mut') +
    '<div class="row g24 wrap"><div class="row g8">' +
    ['driver_m', 'driver_f']
      .map(
        (s, j) =>
          '<button data-act="driver:' +
          j +
          '" class="col g8 p-' +
          (o.driver === (j ? 'rima' : 'rahim') ? 'pick' : 'ink') +
          '">' +
          spr('person_' + s, 116, 228) +
          title(j ? 'Kameez' : 'Shirt') +
          '</button>',
      )
      .join('') +
    '</div><div class="col g12">' +
    title('Season', 'must') +
    select('season', ['Winter', 'Storms', 'Monsoon', 'Eid week'], i) +
    body(
      [
        'Morning fog and wedding gates after dark.',
        'Hot days, falling trees and afternoon storms.',
        'Flooded roads. Keep below 15 km/h in deep water.',
        'Market crowds, cattle and evening shoppers.',
      ][i],
      'mut',
    ) +
    title('Park at', 'must') +
    '<select id="park" class="t-title p-slot">' +
    c.hospitals
      .map(
        (h, k) =>
          '<option value="' + k + '" ' + (k === o.park ? 'selected' : '') + '>' + h.name + '</option>',
      )
      .join('') +
    '</select>' +
    title('Shift seed', 'must') +
    '<div class="row g8"><input class="p-slot t-title" id="seed" maxlength="36" value="' +
    escape(o.seed) +
    '">' +
    button('seed', 'Roll') +
    '</div></div></div><div class="row g12">' +
    button('begin', 'Start at 07:00', 'mustard') +
    button('title', 'Back') +
    '</div></div>'
  )
}
export { SEASONS }
