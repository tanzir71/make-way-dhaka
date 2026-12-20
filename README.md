# Make Way Dhaka · সাইড দেন

[Play Make Way Dhaka in your browser](https://tanzir71.github.io/make-way-dhaka/)

Drive an ambulance through Dhaka, Bangladesh. Answer calls, compare routes through changing traffic and take patients to hospital. The city has 1,400 km of mapped roads across 147 neighbourhoods, from narrow lanes in Old Dhaka to the flyovers on Airport Road.

The game runs on a laptop or phone with WebGL 2. To play without a connection, open Pause and wait for **Ready offline** on your first visit.

![An ambulance on a divided road in Dhaka, with a bus, cars and roadside shops](public/cover.jpg)

## Your first shift

1. Choose a driver, season and hospital. To start with the same traffic and calls as a friend, use the same season, starting hospital and seed.
2. Drive with WASD or the arrow keys. Hold Space to brake and reverse. On a phone, turn it sideways, steer with the left stick and hold Go.
3. When the phone rings, press Tab or tap the road sign. Select a caller to see how much time the others would have left. Pick a road and follow its chevrons.
4. Stop beside the helper and hold E or the Load button. Compare hospital travel times and queues, then drive to the door. A doctor takes over if you run out of time. Three handovers end the shift.

Press **H** or tap **Siren** to make nearby drivers pull over and stop. Give them a moment to clear a gap. Traffic starts moving again after you pass or switch the siren off. With a patient aboard, drivers react earlier and leave more space.

| Action | Keyboard |
|---|---|
| Calls, choose, pass | Tab, 1–4, X |
| Siren, oxygen | H, O |
| Map, compare or change roads, stay | M, R, F |
| Flyover or street | U |
| Load, refuel, repair | E |
| Garage, canteen, petrol bottle, engine | G, C, B, Q |
| Pause, settings, save a PNG | Esc |

The game rotates between two local saves. Resume continues your current shift in this browser. Export saves a file. Import in Past shifts merges completed runs and leaves your current shift untouched.

## About me

I’m [Tanzir Rahman](https://tanziro.com/). I build software and browser games. I made Make Way Dhaka around a question that comes up on almost every trip across the city. Will the road that looks fastest now still be clear when I get there?

## Development

Run `npm ci` and `npm run dev` with Node.js 22.12 or later. The game uses Vite, strict TypeScript, Three.js and a 60 Hz driving simulation. The city and dispatch workers use local data. `npm run build` type-checks the source and writes the static game to `docs/`. GitHub Pages serves that directory from `main`.

### Checks

| Command | Coverage |
|---|---|
| `npm test` | Driving, siren response, queues, hazards, needs, handovers and saves |
| `npm run test:missions` | Dispatch, city, routes and bot strategies. Append `-- --fast` for a shorter run |
| `npm run test:seasons` | 200 routable dispatches per season |
| `npm run test:roads` | 20 controlled trips, three jam runs and ten road visibility samples |
| `npm run test:journey` | Play, reload offline, resume and share on desktop and phone layouts |
| `npm run test:stages` | Pickup, occupied save, hospital delivery, final handover and blocked storage |
| `npm run test:frames` | Initial page resources, frame rate, draw calls and triangles |

The browser checks use the production build and an installed copy of Chrome. Run `npm run build` first. Each check opens a temporary local preview. [Milestone notes and measurement limits](handover/STATUS.md) describe the results.

## Map and credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [downloadable map database](public/world/) is available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Roads are simplified for play. The queues, bed availability, events and fares are fictional. This game provides no medical or navigation advice.

[Credits and licences](handover/credits.md)
