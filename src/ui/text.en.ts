import type { Call, Patient } from '../jobs/calls'
import type { City } from '../jobs/city'
// Every line the player reads about a call. Short. No diagnosis beyond what a worried caller would say.
import { km, roadName } from '../jobs/city'
const he = (p: Patient) => (p.sex === 'f' ? 'She' : 'He'),
  his = (p: Patient) => (p.sex === 'f' ? 'her' : 'his')
/** title: four words at most. line: what the caller says. */
export const CONDITION_TEXT: Record<string, { title: string; line: (p: Patient) => string[] }> = {
  heart: {
    title: 'Chest pain',
    line: (p: Patient) => [
      `Sweating, holding ${his(p)} chest`,
      `Says it is like a stone on ${his(p)} chest`,
      `Pain running down ${his(p)} left arm`,
    ],
  },
  stroke: {
    title: 'Stroke',
    line: (p: Patient) => [
      'One side of the face has dropped',
      `${he(p)} cannot lift one arm`,
      'Words came out wrong, then none',
    ],
  },
  asthma: {
    title: 'Cannot breathe',
    line: () => [
      'The inhaler is empty',
      'Lips turning blue, sitting bolt upright',
      'Breathing fast since the dust started',
    ],
  },
  burn: {
    title: 'Kitchen burn',
    line: () => ['Gas stove flared up', 'Hot oil, both hands', 'Scarf caught at the stove'],
  },
  fall: {
    title: 'Fall from scaffold',
    line: () => ['Third floor, landed on sand', 'Fell with the bamboo', 'Awake, cannot feel the legs'],
  },
  heat: {
    title: 'Heat stroke',
    line: () => [
      'Dropped in the sun, stopped sweating',
      'Rickshaw puller, down at the corner',
      'Confused, skin burning',
    ],
  },
  snake: {
    title: 'Snake bite',
    line: () => ['Stepped on it in the flood water', 'Two marks on the ankle', 'It was in the wood pile'],
  },
  birth: {
    title: 'Baby coming',
    line: () => ['Waters broke an hour ago', 'Pains five minutes apart', 'First baby, two weeks early'],
  },
  roadhit: {
    title: 'Hit by a motorbike',
    line: () => [
      'Bleeding stopped, leg looks wrong',
      'Crossing the road, never saw it',
      'Awake and shouting',
    ],
  },
  crushed: {
    title: 'Trapped, now free',
    line: () => ['Legs were pinned', 'Pulled out by the crowd', 'Awake, very pale'],
  },
  struck: {
    title: 'Knocked down',
    line: () => ['Hit by something falling', 'Back hurts, can talk', 'Thrown against a seat'],
  },
  child: {
    title: 'Sick child',
    line: () => [
      'Fever and a fit, now sleepy',
      'Will not drink since morning',
      'Swallowed something, coughing',
    ],
  },
  dengue: {
    title: 'Dengue',
    line: () => [
      'Platelets falling, gums bleeding',
      'Fourth day, fever gone, very weak',
      'Clinic says go now',
    ],
  },
  cholera: {
    title: 'Cannot keep water',
    line: () => ['Since last night, eyes sunk in', 'Too weak to stand', 'Three in the house have it'],
  },
  kidney: {
    title: 'Dialysis',
    line: () => [
      'Booked bed, do not miss it',
      'Missed Tuesday, feet swollen',
      'Twice a week, knows every driver',
    ],
  },
  fracture: {
    title: 'Broken wrist',
    line: () => ['Slipped on the stairs', 'Cricket on the roof', 'Fell off a bus step'],
  },
  weak: {
    title: 'Old and weak',
    line: () => [
      'Has not eaten for two days',
      'Dizzy every time, wants a check',
      'Lives alone, neighbour called',
    ],
  },
  well: {
    title: 'Going home',
    line: () => ['Well again, with a bag of oranges', 'Discharged, no one came', 'Walking slowly, smiling'],
  },
  blood: {
    title: 'Blood bags',
    line: () => [
      'Four bags, theatre is waiting',
      'Keep them cool and keep moving',
      'Rare group, only bag in the city',
    ],
  },
}
export const KIND_TEXT: Record<string, (c: Call) => string> = {
  home: (c: Call) => (c.floor > 1 ? `Floor ${c.floor}` : 'Ground floor'),
  stairs: (c: Call) => `Floor ${c.floor}, no lift`,
  goli: () => 'Van will not fit, stretcher walks out',
  ride_back: () => 'Take home',
  blood: () => 'No right of way: bags are not a patient',
  transfer: () => 'No bed left here',
  crash: () => 'Room for two. Choose who',
  corridor: () => 'Police hold the road you pick',
}
export const SCENE_TEXT: Record<string, string> = {
  bus: 'Bus crash',
  ghat: 'Crush at the ghat',
  fire: 'Fire in a tower',
  site: 'Building site collapse',
}
export const TWIST_TEXT: Record<string, string> = {
  no_lift: 'lift is dead',
  power_cut: 'no power, dark stairs',
  worse: 'worse than they said',
  crowd: 'crowd at the door',
  wrong_door: 'address is a lane out',
  relatives: 'a cousin is coming too',
  queue: 'long line at the door',
  oxygen_low: 'needs oxygen soon',
}
const pick = (l: string[], c: Call) => l[c.n % l.length]
export function textOf(c: Call, city: City) {
  const p = c.people[0],
    T = CONDITION_TEXT[p.cond],
    title = c.big ? (c.escort ? 'ICU transfer' : SCENE_TEXT[c.scene]) : T.title,
    road = roadName(city, c.pick.edge),
    from = c.fromHospital ? city.hospitals.find((h) => h.id === c.fromHospital)!.name : c.area
  return {
    title,
    who: c.cargo ? 'Cold box' : c.scene ? `${c.people.length} hurt` : `${p.name}, ${p.age}`,
    line: c.scene
      ? c.people.map((q) => CONDITION_TEXT[q.cond].title.toLowerCase()).join(', ')
      : pick(T.line(p), c),
    where: from === road || /goli$/.test(road) ? road : `${road}, ${from}`.replace(/^, /, ''),
    note: KIND_TEXT[c.kind](c),
    twists: c.twists.map((t) => TWIST_TEXT[t]),
    km: km(c.m),
    pay: 'Tk ' + c.pay.toLocaleString('en-US'),
  }
}
export const STATE_TEXT = { stable: 'Stable', holding: 'Holding on', critical: 'Just in time' }
