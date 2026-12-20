# Make Way Dhaka

## 1 · Drive through Dhaka

Built the browser game, map loader, street worker, streamed models, six lighting palettes, driving, touch stick and keyboard, HUD and minimap. The van starts at Pangu. Pages serves docs from main at https://tanzir71.github.io/make-way-dhaka/.

Decisions and changes

- Created tanzir71/make-way-dhaka to match the tanziro.com account. About me belongs to the README and credits.
- The pinned reference drawing helpers and pixel kit remain JavaScript modules called by strict TypeScript. Full deck widths match the map. The initial deck fades as a whole when underneath. Sky stays hazy for now.
- The first pass uses automatic ramp entry, a square area around the van for ground and per-edge chunks for lots. Detail passes and performance checks are due in milestones 8 and 9.

Next up are traffic, hazards, the map and saves.
  
## 2 · Drive through traffic and race to a hospital

Added the seeded city and street traffic, roadside hazards, crossings, siren, close passes, city chart, temporary races, three-crash ending, title, pause, past shifts, autosave and file transfer. Chrome opened and drove without console errors. Race predictions and elapsed times are kept in the current save.

The first traffic pass pools vehicles by road, with simple junction exits and lane movement. It still needs the final calibration. The map uses a hospital list alongside the H markers so nearby hospitals can be selected precisely. Next comes the dispatch board and patients.
  
## 3 · Answer calls and take patients to hospital

Ported mission generation and shift rules, the dispatch worker, board with ifFirst estimates, new call prompt, pickups, delivery, oxygen, queues, payment and handovers. A patient allows contraflow and stronger siren response. Build and drive check passed.

Home, stairs and ride back are enabled. Hospital races became directions. The call clock is stepped in whole minutes. The hospital marker uses the road stop rather than the model centre. The first pass uses a slow wrong-side penalty when empty. Next are road options, alerts and trains.
  
## 4 · Choose roads and respond to traffic changes

Ported routes, time estimates and recheck, road cards, forecast, player-approved reroutes, incidents, chevrons, train crossings and a ramp toggle. Chrome opened and drove without console errors.

The chart shows the chosen or hovered route. The short-term forecast uses the city demand curve. Rail vehicles follow the tangent at the crossing. Next are needs, roadside stops and garage purchases.
  
## 5 · Manage fuel, meals, tyres and the hospital garage

Added needs, low-resource handling, repairs, meals, pumps and credit, bottle, pushing, engine switch, purchases, van switching and police radio forecasts. The build and Chrome drive check passed.

The mission code calls the driving wear function act.wear and uses act.drive for purchases. A hold starts a timed stop. Stalls and hospital canteens share a menu. Next come big calls and transfers.
  
## 6 · Choose patients at crash scenes and drive green corridors

Enabled all call kinds and twists, four scene variants, constrained passenger selection, the 45-minute transfer rule, held roads and escorts. Build and drive check passed.

The transfer logic uses the reference roughness of 2 for corridor passengers. The four scenes use nearby models and a paramedic. Extra twists are presented as dispatch notes with the supplied game effects. Next are shift setup and weather.
  
## 7 · Start a seeded shift in any season

Shift setup now accepts driver, seed, season and hospital. Added visible event scenes, weather and changing light, rain, flood stalls, night lamps and vehicle and person variants. Rebuilt and drove in Chrome.

Seasonal rainfall is seeded by time. Street event scenes use representative groups and simplified barriers. Menu and phone finishing, audio, offline, sharing and detail levels remain.
  
## 8 · Add adaptive audio, phone controls, offline play and sharing

Added audio, adaptive detail levels, safe-area layouts, controller and key settings, display options, slow clock records, PNG cards, service worker, credits and author links. Rebuilt and drove in Chrome.

Suno showed zero monthly credits and disabled creation. No purchase was made. The game instead synthesizes four original four-minute arrangements and its effects from local MIT-licensed audio source. Language selects bilingual or Bangla road signs. Full menu translation remains outside the handover as stated in open-gaps.md. The cache downloads the remaining assets in the background.

Next is milestone 9, the first full verification, with the supplied bot, browser journeys, performance and fixes.
  
## 9 · Test and balance driving, calls, offline saves and phone layouts

Built, type-checked and played the static game. The final pass adds tests, tunes steering visibility and following distances, carries traffic through junctions, limits the flyover fade to the van's vicinity, and warns about roadside hazards. It also fixes offline cache matching, small-screen controls, route resets and hospital selection. The shift summary now includes a route map.

### Results

- The full mission suite passed with 975 calls, 392 deliveries, 2,144 km and 13,411 roadside hazards checked. In 24 shifts per approach, choosing with care averaged 2,304 points against 1,805 for the nearest call. Across 400 trips, taking suggested changes averaged 272 seconds against 295 for keeping the fastest initial route.
- The seasonal stress check found 200 consecutive routable calls in each season. It advances to each recommended destination and retries empty dispatches. It tests route availability independently of driver skill and the three-mark limit.
- Ten simulation tests passed. A van with no fuel, spare or money and a flat tyre reached the Mirpur pump from a lane. A warning test covers the six road speeds. The simulation suppresses damage from late-spawned roadside hazards.
- All 20 controlled road segments ran within 15% of the prediction. They used mapped roads, steering, traffic and fixed congestion without junctions or incidents. A jam with the siren took 61 seconds empty and 24 with a patient.
- Five simulated minutes on each of ten main roads averaged 74.65% accessible ground, from 73.3% to 76.7%, sampling an isometric projection with building occlusion.
- Chrome ran a desktop shift for 62 seconds and a touch-layout shift for 61 seconds. Offline reload matched the saved position, call, board, traffic, route and score. Also checked a patient aboard through reload, pickup, hospital delivery, doctor handover, blocked storage, PNG, map credit and the corner link. Short journeys passed on Edge, Firefox and Playwright WebKit.
- Chrome on an AMD Radeon laptop sampled 60 fps for both sizes. Peaks were 76 draws and 59,608 triangles at 844 × 390 and 103 draws and 103,994 triangles at 1366 × 768. Initial page resources were about 3.6 MB before the full background cache. These are short samples at the initial hospital.

### Remaining verification

Physical Android Chrome, iPhone Safari, desktop Safari, a hardware controller and first-time human drivers have not been tested. Phone checks used touch emulation on the laptop. The sampled routes and screens cannot establish a guarantee for every junction, hazard combination or frame. Movement and world drawing still create some temporary objects. The city, event scenes, road queues and audio use the simplifications above. The original handover and design working files stay outside the published site.

All nine milestones have shipped. The next useful checks are real-device performance and watching new drivers play their first shifts.

### Published-site follow-up

Verified the Pages bundle, driving and dispatch in a fresh Chrome session. Disconnecting during worker activation exposed a short interval before the tab was controlled. Pause now shows **Ready offline** after activation and a check for the current game bundle. A landscape layout keeps all six pause actions visible. Rebuilt and replayed the phone journey, including an offline reload after the indicator appeared.

## Siren follow-up · Drivers pull over and stop

Nearby vehicles on both sides of the road now make room and brake to a stop whenever the siren is on, including on the drive to a pickup. Drivers already crossing the ambulance’s path finish crossing first. Drivers approaching from behind leave space at the rear. Vehicles wait in lane order and accelerate again after the van passes or the siren goes off. Traffic on a separate deck stays in motion. A patient aboard still gets a wider gap and an earlier response.

The first pass made some trips faster than their forecasts. The revised approach distance grows with speed, and the van slows once per simulation step while threading a crowded queue. All 20 controlled trips finished within 15% of their route estimates. On the same simulated jam, an empty ambulance took 191 seconds without the siren and 65 with it. Carrying a patient with the siren on took 28 seconds.

All 17 simulation tests passed, including seven new checks for yielding, junctions, clearance, stopping and restart. The production build and Chrome keyboard and phone-layout checks passed without console errors. Phone checks used touch emulation. The next useful play check is how the gaps feel on a real phone at busy junctions.
