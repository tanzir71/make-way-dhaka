// Every number the rules use. Change it here, never in the logic. Balanced with a bot, never by a person playing.
// Units are in the names: M metres of game ground, S real seconds, Min minutes on the game clock, Tk taka.

/** The clock runs 12 times faster than life: 5 real minutes are one hour. So the golden hour is 5 minutes of play. */
export const CLOCK = { minPerS: 0.2, startMin: 7 * 60, dayMin: 1440 }

/** Road classes from graph.json. halfM: half the drawn width. freeMps: an ambulance on an empty road. load: share of the city's traffic it carries. */
export const ROAD: Record<
  number,
  { id: string; halfM: number; lanes: number; freeMps: number; load: number }
> = {
  1: { id: 'expressway', halfM: 11, lanes: 2, freeMps: 27, load: 0.5 },
  2: { id: 'trunk', halfM: 20, lanes: 4, freeMps: 21, load: 1.0 },
  3: { id: 'avenue', halfM: 18, lanes: 4, freeMps: 20, load: 0.97 },
  4: { id: 'road', halfM: 13, lanes: 3, freeMps: 17, load: 0.86 },
  5: { id: 'street', halfM: 9, lanes: 2, freeMps: 14, load: 0.66 },
  6: { id: 'goli', halfM: 6.5, lanes: 1, freeMps: 10, load: 0.44 },
}
/** Ground beside a road the ambulance may use: footpath, forecourt, stalls. */
export const VERGE_M: Record<number, number> = { 1: 0, 2: 8, 3: 8, 4: 7, 5: 5, 6: 3 }

export const TRAFFIC = {
  // share of the day's worst traffic at each hour, 0 to 23. Peaks 8 to 10 and 17 to 20
  day: [
    0.14, 0.1, 0.09, 0.09, 0.11, 0.17, 0.32, 0.58, 0.84, 0.92, 0.84, 0.76, 0.72, 0.75, 0.71, 0.73, 0.81, 0.91,
    0.95, 0.91, 0.8, 0.6, 0.42, 0.25,
  ],
  friday: [
    0.14, 0.1, 0.08, 0.08, 0.08, 0.1, 0.16, 0.22, 0.3, 0.38, 0.46, 0.5, 0.42, 0.34, 0.42, 0.56, 0.72, 0.84,
    0.9, 0.86, 0.74, 0.56, 0.38, 0.22,
  ],
  saturdayShare: 0.82,
  tide: [
    0, 0, 0, 0, 0, 0.2, 0.6, 1, 1, 0.8, 0.5, 0.2, 0, 0, -0.1, -0.2, -0.5, -0.8, -1, -0.9, -0.6, -0.3, 0, 0,
  ], // + into the centre, - out of it
  tideShare: 0.2,
  roadNoise: 0.22,
  cornerNoise: 0.17, // how far one named road, and one block of it, stray from the average
  risePerMin: 0.045,
  fallPerMin: 0.026, // a jam builds in about 10 clock minutes (50 s of play) and takes twice as long to clear
  eventsADay: [230, 50], // across the whole city: the first number, plus the second for each point of heat. About 2 to 4 touch any one trip
  fullAt: 0.9,
  lockedAt: 1.06,
  max: 1.25, // 0.9 is a jam. Over 1.06 nothing moves and a siren does not help
  spill: 0.84, // how much of a jam reaches the roads feeding it
}
export const SIREN = {
  emptyShare: 0.12,
  patientShare: 0.42,
  goliShare: 0.1,
  lockedShare: 0.06,
  contraflowFrom: 0.15,
}

/** Hard floors. Whatever the heat says, each call can be done if you go now. */
export const LIMITS = { slackMin: 1.35, slackMax: 2.1, boardMax: 4, minTripM: 420, maxTripMin: 75, warnS: 3 }
export const HEAT = {
  at: (n: number) => Math.min(4.2, 1 + 0.78 * Math.log(1 + n / 3.2)),
  breatherEvery: 6,
  breather: 0.55,
  maxTwists: 2,
  bigEvery: 6,
}
/** Clock minutes between calls. Falls with heat. */
export const CALLS = {
  firstMin: 0.5,
  secondMin: 3,
  gapMin: [44, 19],
  perHeat: 6.5,
  passedOnAt: 0.62,
  pairM: 1500,
}

export const VITAL = {
  stableOver: 0.6,
  criticalUnder: 0.25,
  oxygenShare: 0.55,
  oxygenMin: 18,
  graceMin: 5,
  bump: { breaker: 0.02, pothole: 0.028, kerb: 0.02, scrape: 0.03, crash: 0.1, brake: 0.008 },
}

export const NEEDS = {
  // all run 1 to 0. S is real seconds from full to empty
  fuel: { perM: 1 / 17000, idleS: 2700, low: 0.2 },
  water: { emptyS: 660, heat: 1.6, low: 0.2 },
  food: { emptyS: 1080, low: 0.2 },
  tyre: { leakS: [70, 220], low: 0.35 },
}
export const EMPTY = { pushMps: 1.6, foodSpeed: 0.8, waterTurn: 0.65, tyreSpeed: 0.62, rimMps: 3.2 }

export const START = {
  money: 800,
  marks: 3,
  oxygen: 3,
  spares: 1,
  needs: { fuel: 0.62, water: 0.8, food: 0.7, tyre: 1 },
}
export const PRICE = {
  fuelFull: 900,
  water: 20,
  tea: 15,
  meal: 90,
  coconut: 80,
  patch: 80,
  spare: 1200,
  oxygen: 150,
  fuelCan: 260,
  toll: 80,
}
export const UPGRADES = {
  radio: {
    tk: 2400,
    text: 'Police radio',
    does: 'Routes show how long they will take, not only how long they take now',
  },
  siren: { tk: 3200, text: 'Two-tone siren', does: 'Traffic opens 30% wider' },
  seat: { tk: 4200, text: 'Second seat', does: 'Two sitting patients as well as the stretcher' },
  tank: { tk: 2800, text: 'Long tank', does: 'Half as much fuel again' },
  tyres: { tk: 3000, text: 'Tubeless tyres', does: 'Leaks run at a third of the speed' },
  springs: { tk: 3600, text: 'Soft springs', does: 'Bumps hurt patients half as much' },
}

/** Vans. halfM: half its width. slip: how much more room a parting jam gives it. goli: drives into lanes. care: how much longer a patient holds on once aboard. The first one is free. */
export const VANS = {
  microbus: {
    model: 'ambulance',
    tk: 0,
    speed: 1.0,
    halfM: 1.17,
    stretchers: 1,
    seats: 1,
    bump: 1.0,
    text: 'Microbus',
  },
  small: {
    model: 'ambulance_mini',
    tk: 2900,
    speed: 0.94,
    slip: 2.4,
    halfM: 0.97,
    stretchers: 1,
    seats: 0,
    bump: 1.25,
    goli: true,
    text: 'Small van',
  }, // drives into lanes: no carry on goli calls
  icu: {
    model: 'ambulance_icu',
    tk: 14500,
    speed: 0.96,
    halfM: 1.26,
    stretchers: 1,
    seats: 2,
    bump: 0.6,
    care: 1.35,
    oxygen: Infinity,
    text: 'ICU van',
  },
}

export const SCORE = {
  person: { red: 300, amber: 180, green: 90 },
  stable: 1.25,
  critical: 0.8,
  near: [10, 40],
  smooth: 60,
  streakCap: 3,
  streakCall: 0.1,
  streakNear: 0.005,
  passedOn: 0.1,
  lost: 1,
}
export const PAY = { base: 220, perKm: 70, red: 1.5, amber: 1.2, green: 1, big: 2.2, round: 10, late: 0.5 }
export const MEMORY = { areas: 5, kinds: 2, hospitals: 2, bigAreas: 4 }
export const SAVE = { key: 'make-way-dhaka', everyS: 15, keepRuns: 50, version: 1 }

export const DRIVE = {
  stepS: 1 / 60,
  topS: 4.5,
  brakeMps2: 9,
  reverseMps: 5,
  coastMps2: 3,
  offMps: 8,
  fullTurnMps: 8,
  turnDegS: 80,
  fastDegS: 30,
  kerbMps: 6,
  radiusM: 1.15,
  edgeM: 60,
  gripPerS: 9,
}
export const VIEW = {
  fadeFromM: 40,
  fadeToM: 45,
  zoomExponent: 3,
  nearM: 44,
  farM: 76,
  leadS: 0.9,
  leanM: 14,
  streamM: 220,
  chunkM: 32,
  shadowM: 86,
}

export const MIX: Record<number, [string, number][]> = {
  2: [
    ['car_white', 4],
    ['car_silver', 4],
    ['car_black', 2],
    ['car_blue', 1],
    ['suv_white', 2],
    ['suv_red', 1],
    ['bus_red', 2],
    ['bus_blue', 2],
    ['bus_green', 2],
    ['double_decker', 1],
    ['cng', 6],
    ['motorbike', 5],
    ['truck', 0.4],
    ['leguna', 1],
  ],
  4: [
    ['car_white', 4],
    ['car_silver', 3],
    ['car_black', 2],
    ['suv_white', 1],
    ['bus_blue', 1],
    ['bus_green', 1],
    ['cng', 7],
    ['motorbike', 6],
    ['rickshaw', 5],
    ['rickshaw_blue', 4],
    ['rickshaw_gold', 3],
    ['leguna', 2],
  ],
  5: [
    ['car_white', 2],
    ['car_silver', 1],
    ['cng', 5],
    ['motorbike', 4],
    ['rickshaw', 7],
    ['rickshaw_blue', 6],
    ['rickshaw_gold', 5],
    ['load_van', 2],
  ],
  6: [
    ['cng', 2],
    ['motorbike', 3],
    ['rickshaw', 7],
    ['rickshaw_blue', 6],
    ['rickshaw_gold', 5],
    ['load_van', 2],
  ],
}
export const LONG: Record<string, number> = {
  bus_red: 10,
  bus_blue: 10,
  bus_green: 9,
  double_decker: 10.4,
  truck: 8.4,
  leguna: 5.2,
  car_white: 5,
  car_silver: 5,
  car_black: 5,
  car_blue: 5,
  suv_white: 5.2,
  suv_red: 5.2,
  cng: 3.4,
  motorbike: 2.7,
  rickshaw: 3.2,
  rickshaw_blue: 3.2,
  rickshaw_gold: 3.2,
  load_van: 3.2,
}

export const FLOW = {
  warnMarginM: 12,
  refreshM: 48,
  spawnM: 160,
  despawnM: 220,
  partM: 35,
  gapM: 3.2,
  priorityLeadM: 12,
  approachS: 0.65,
  behindM: 7,
  flankM: 4,
  releaseM: 16,
  sameLevelM: 2.5,
  crossingCos: 0.62,
  crossingMarginM: 1.6,
  hardStopS: 1.05,
  brakeMps2: 10,
  restartMps2: 5,
  queueGapM: 0.9,
  slideMps: 5.2,
  returnMps: 2.6,
  priorityFactor: 1.3,
  heavyFactor: 0.76,
  slowFactor: 0.85,
  laneMarginM: 1.45,
  sideSpacingM: 2.85,
  shoulderM: 1.45,
  splitBiasM: 0.8,
  pullAsideM: 1,
  emptyGapM: 2.95,
  maxGapM: 4.2,
  alignM: 2,
  maxYawRad: 0.21,
  followM: 11,
  congestionQ: 0.55,
  crashMps: 4,
  nearMps: 7,
  nearM: 1,
  capacity: 1100,
  refreshS: 1.25,
  walkMps: 1.4,
  graceS: 1.5,
}
export const STOP = {
  generalMin: 9,
  extraQueueMin: 5,
  pickupM: 8,
  bayM: 10,
  stopMps: 1.2,
  rangeM: 6,
  fillS: 9,
  spareS: 12,
  patchS: 6,
  mealS: 8,
  rimS: 4,
  restartS: 6,
  floodMps: 4.2,
}
