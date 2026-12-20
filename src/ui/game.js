// Everything about this game that the kit needs. Change this file, not the kit part of parts.js.
import { C } from './pixel.js'
export const GAME = {
  name: 'Make Way Dhaka',
  native: 'সাইড দেন', // "side den": what every helper in Dhaka shouts to get through
  mark: { text: 'tanziro.com', href: 'https://tanziro.com' }, // on every screen, always
  credit: 'Map data © OpenStreetMap contributors',
  unit: 'km/h',
  meters: [
    ['fuel', C.mustard],
    ['water', C.sky],
    ['food', '#EA8552'],
    ['tyre', C.mint],
  ],
}
