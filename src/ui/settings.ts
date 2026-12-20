import { box, button, credit, escape } from './pages'
import { title, body, LV } from './parts.js'
import { C } from './pixel.js'
export const optionsDefault = {
  lang: false,
  slow: false,
  shake: true,
  clear: false,
  low: matchMedia('(pointer:coarse)').matches,
  safe: false,
  reduced: matchMedia('(prefers-reduced-motion:reduce)').matches,
  music: true,
  sound: true,
  volume: 40,
  keys: {} as Record<string, string>,
}
export type Settings = typeof optionsDefault
export const keyList: Record<string, string> = {
  KeyW: 'Go',
  KeyS: 'Brake',
  KeyA: 'Left',
  KeyD: 'Right',
  KeyE: 'Use',
  KeyH: 'Siren',
  KeyQ: 'Engine',
  KeyO: 'Oxygen',
  Tab: 'Calls',
  KeyR: 'Roads',
  KeyF: 'Stay',
  KeyM: 'Map',
  KeyG: 'Garage',
  KeyC: 'Tea',
  KeyB: 'Bottle',
  KeyU: 'Ramp',
}
export function settingsPage(o: Settings, remap = '') {
  const toggle = (key: keyof Settings, text: string, states = ['Off', 'On']) =>
    button('opt:' + key, text + ' · ' + states[Number(o[key])])
  return box(
    'Settings',
    '<div class="row g6 wrap">' +
      button('done', 'Done', 'mustard') +
      button('remap', 'Controls') +
      '</div>' +
      (!remap
        ? [
            toggle('lang', 'Road names', ['English + বাংলা', 'বাংলা']),
            toggle('slow', 'New shift clock', ['Normal', 'Slow × ⅔']),
            toggle('sound', 'Sound'),
            toggle('music', 'Music'),
            '<label class="row g12 t-title">Siren<input id="volume" type="range" min="0" max="100" value="' +
              o.volume +
              '"></label>',
            toggle('shake', 'Screen shake'),
            toggle('clear', 'Clear type'),
            toggle('low', 'Graphics', ['High', 'Low']),
            toggle('safe', 'Colour-safe traffic'),
            toggle('reduced', 'Reduced motion'),
          ].join('')
        : body(remap === 'list' ? 'Pick an action to change its key.' : 'Press a key for ' + keyList[remap]) +
          '<div class="row wrap g4">' +
          Object.entries(keyList)
            .map(([key, label]) =>
              button(
                'key:' + key,
                label + ' · ' + escape((o.keys[key] || key).replace('Key', '')),
                key === remap ? 'teal' : 'ink',
              ),
            )
            .join('') +
          '</div>' +
          button('reset', 'Default keys')),
  )
}
export function styleSettings(o: Settings) {
  document.body.classList.toggle('clear', o.clear)
  document.body.classList.toggle('bnOnly', o.lang)
  document.body.classList.toggle('reduced', o.reduced)
  document.body.classList.toggle('safe', o.safe)
  LV[1] = o.safe ? C.sky : C.mustard
  LV[2] = o.safe ? C.paper : C.red
  LV[3] = o.safe ? C.muted : C.redD
}
export function creditsPage() {
  return box(
    'Make Way Dhaka',
    title('About me', 'teal') +
      body(
        'I’m Tanzir Rahman. I build software and browser games. I made this game around a question familiar to anyone crossing Dhaka. Which road will still be clear when you get there?',
      ) +
      '<a class="t-title" href="https://tanziro.com/" target="_blank" rel="noopener">tanziro.com</a>' +
      body(
        'Hospitals, roads and neighbourhoods are real. Queues, full beds, people, crashes and prices are made up. This game is no guide to where to take someone who is ill. In Bangladesh, call 999.',
      ) +
      credit.replace('mut attribution', 'teal') +
      body('Download the map database under the Open Database Licence 1.0.') +
      '<div class="row wrap g8 t-body">' +
      ['graph.json', 'places.json', 'rails.json', 'ground.bin']
        .map((f) => '<a href="./world/' + f + '" download>' + f + '</a>')
        .join('') +
      '</div>' +
      body(
        'Jersey 10 and 15 by Sarah Cadigan-Fried. Anek Bangla by Ek Type. SIL Open Font License. Pixelarticons by Gerrit Halfmann, Three.js and Meshoptimizer are MIT licensed. Models, sprites and original Web Audio score and effects made for this game.',
      ) +
      '<a class="t-title" target="_blank" rel="noopener" href="https://github.com/tanzir71/make-way-dhaka/blob/main/handover/credits.md">Source and credits</a>' +
      button('title', 'Back', 'mustard'),
  )
}
