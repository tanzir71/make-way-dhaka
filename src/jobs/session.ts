import { newShift, type Run, type act } from './shift'
import type { Spot } from './city'
import type { Traffic } from '../sim/traffic'
import type { recheck } from './routes'
import type { incident } from './events'

export type Destination = Spot & { name: string; id?: string }
export type Session = Run & {
  slow: boolean
  park: number
  siren: boolean
  engineOff: boolean
  traffic?: ReturnType<Traffic['save']>
  path: [number, number][]
  logs: { now: number; actual: number }[]
  arcs: number[]
  dest: Destination | null
  suggestion: ReturnType<typeof recheck>
  offerAfter: number
  offerEnd: number
  incident: ReturnType<typeof incident>
  lastEvent?: ReturnType<Traffic['add']>
  planM: number
  progressM: number
  eta: number
  expected: number
  sent: number
  receipt: ReturnType<typeof act.deliver>
  doctor: string | null
  queueEnd: number
  fullDoor: string | null
  chosen: string[] | null
  twists: string[]
  loading: { left: number } | null
  work: { kind: string; left: number } | null
  drowned: number
  rim: number
}
export function newSession(opts: Parameters<typeof newShift>[0], slow: boolean, park: number): Session {
  return {
    ...newShift(opts),
    slow,
    park,
    siren: false,
    engineOff: false,
    path: [],
    logs: [],
    arcs: [],
    dest: null,
    suggestion: null,
    offerAfter: 0,
    offerEnd: 0,
    incident: null,
    planM: 0,
    progressM: 0,
    eta: 0,
    expected: 0,
    sent: 0,
    receipt: null,
    doctor: null,
    queueEnd: 0,
    fullDoor: null,
    chosen: null,
    twists: [],
    loading: null,
    work: null,
    drowned: 0,
    rim: 0,
  }
}
