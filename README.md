# Make Way Dhaka · সাইড দেন

[Play in your browser](https://tanzir71.github.io/make-way-dhaka/)

Start at Pangu Hospital and drive an ambulance through Dhaka, Bangladesh. Follow the wide roads toward the airport or turn down a goli. Road signs use English and Bangla. The game draws on 1,400 km of mapped roads across 147 neighbourhoods.

Use WASD or the arrow keys. Hold Space to brake and reverse. On a touchscreen, drag the stick and hold Go.

## About me

I’m [Tanzir Rahman](https://tanziro.com/). I build software and browser games. In Make Way Dhaka, I wanted the streets themselves to shape how you play. A narrow lane in Old Dhaka asks you to drive differently from a flyover on Airport Road.

## Development

Run `npm ci` and `npm run dev` with Node.js 22.12 or later. `npm run build` type-checks the source and writes the static site to `docs/`. GitHub Pages serves that directory from main.

## Map and credits

Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The [downloadable map database](public/world/) is available under the [Open Database Licence 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Roads are simplified for play. This game is fictional and does not provide medical or navigation advice.

[Credits and licences](handover/credits.md)

## Taking a shift

Choose a driver, season, hospital and seed. The same seed lets friends start with the same traffic and calls. Press Tab to see who is waiting and how long the other callers could wait if you go first. Pick a call, compare the roads, then follow the chevrons. Stop within 8 game metres of the helper and hold E. At the hospital, stop within 10 metres of the door.

| Action | Keys |
|---|---|
| Calls, choose, pass | Tab, 1–4, X |
| Siren, oxygen | H, O |
| Map, compare or change roads, stay | M, R, F |
| Flyover or street | U |
| Load, refuel, repair | E |
| Garage, canteen, petrol bottle, engine | G, C, B, Q |
| Pause, settings, save a PNG | Esc |

The game keeps two rotating local saves. The pause menu exports a backup, and Past shifts imports completed runs. Your shift stays in this browser. After the offline cache finishes downloading, the game can run without an internet connection.

![Make Way Dhaka street scene](public/cover.jpg)
