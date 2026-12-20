// Saves in this browser only. Two slots written in turn, so a tab closed mid-write can never lose the run.
import { hash } from './rng'
import { SAVE } from '../tuning'
const K = {
  a: SAVE.key + '.run.a',
  b: SAVE.key + '.run.b',
  runs: SAVE.key + '.runs',
  set: SAVE.key + '.settings',
}
const TAG = SAVE.key + '1.'
const MIGRATE: Record<number, (data: any) => any> = {
  /* 1: (data) => ({ ...data, newField: default }) lifts version 1 to 2 */
}
const pack = (data: unknown, n: number) => {
  const body = JSON.stringify(data)
  return JSON.stringify({ v: SAVE.version, n, sum: hash(body), body })
}
function unpack(text: string) {
  try {
    const o = JSON.parse(text)
    if (hash(o.body) !== o.sum || o.v > SAVE.version) return null
    let d = JSON.parse(o.body)
    for (let v = o.v; v < SAVE.version; v++) d = MIGRATE[v] ? MIGRATE[v](d) : d
    return { n: o.n, data: d }
  } catch {
    return null
  }
}
const toB64 = (s: string) =>
  btoa(Array.from(new TextEncoder().encode(s), (n) => String.fromCharCode(n)).join(''))
const fromB64 = (s: string) => new TextDecoder().decode(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)))

/** @param {Storage} [storage] pass a fake in tests. If the browser refuses storage, play goes on and persistent is false: say so on the title screen. */
export function makeSaves(storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>) {
  let st: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>,
    persistent = true
  const ram = new Map()
  try {
    st = storage || globalThis.localStorage
    st.setItem(SAVE.key + '.probe', '1')
    st.removeItem(SAVE.key + '.probe')
  } catch {
    persistent = false
    st = {
      getItem: (k) => ram.get(k) ?? null,
      setItem: (k, v) => ram.set(k, v),
      removeItem: (k) => ram.delete(k),
    }
  }
  const read = (k: string) => {
    try {
      const t = st.getItem(k)
      return t ? unpack(t) : null
    } catch {
      return null
    }
  }
  const write = (k: string, d: unknown, n = 0) => {
    try {
      st.setItem(k, pack(d, n))
      return true
    } catch {
      return false
    }
  }
  const slots = () =>
    (['a', 'b'] as const)
      .flatMap((k) => {
        const v = read(K[k])
        return v ? [[k, v] as const] : []
      })
      .sort((x, y) => y[1].n - x[1].n)
  const api = {
    get persistent() {
      return persistent
    },
    /** Autosave. If storage is full, drop the oldest half of past runs and try once more. */
    saveRun(run: unknown) {
      const [top] = slots()
      const n = (top ? top[1].n : 0) + 1
      const k = top && top[0] === 'a' ? K.b : K.a
      if (write(k, run, n)) return true
      const r = api.runs()
      write(K.runs, r.slice(0, Math.ceil(r.length / 2)))
      return write(k, run, n)
    },
    /** The newest save that reads back clean, or null. */
    loadRun() {
      const [top] = slots()
      return top && !top[1].data.over ? top[1].data : null
    },
    clearRun() {
      for (const k of [K.a, K.b])
        try {
          st.removeItem(k)
        } catch {
          /* nothing to clear */
        }
    },
    runs() {
      const r = read(K.runs)
      return r && Array.isArray(r.data) ? r.data : []
    },
    /** Keeps the best runs, best first. Returns the place this one took, from 1, or 0. */
    addRun(row: Record<string, any>) {
      const l = [...api.runs().filter((x) => x.id !== row.id), row]
        .sort((x, y) => y.score - x.score || y.when - x.when)
        .slice(0, SAVE.keepRuns)
      write(K.runs, l)
      return l.findIndex((x) => x.id === row.id) + 1
    },
    settings() {
      return read(K.set)?.data || {}
    },
    saveSettings(s: unknown) {
      return write(K.set, s)
    },
    /** One string with everything, for a file or the clipboard. */
    exportAll() {
      return TAG + toB64(pack({ run: api.loadRun(), runs: api.runs(), settings: api.settings() }, 0))
    },
    /** Adds past runs, never removes any. Replaces the current run only if asked. */
    importAll(text: string, replaceRun = false) {
      const t = String(text).trim()
      if (!t.startsWith(TAG)) return { ok: false, added: 0 }
      let o
      try {
        o = unpack(fromB64(t.slice(TAG.length)))
      } catch {
        o = null
      }
      if (!o || !Array.isArray(o.data?.runs)) return { ok: false, added: 0 }
      const before = api.runs().length
      for (const r of o.data.runs || []) if (r && r.id && Number.isFinite(r.score)) api.addRun(r)
      if (replaceRun && o.data.run) api.saveRun(o.data.run)
      return { ok: true, added: api.runs().length - before, hasRun: !!o.data.run }
    },
  }
  return api
}
/** Call once. getRun returns the live run, or null when there is nothing to save. */
export function autosave(saves: ReturnType<typeof makeSaves>, getRun: () => unknown) {
  const go = () => {
    const r = getRun()
    if (r) saves.saveRun(r)
  }
  const t = setInterval(go, SAVE.everyS * 1000)
  const hid = () => {
    if (document.visibilityState === 'hidden') go()
  }
  document.addEventListener('visibilitychange', hid)
  addEventListener('pagehide', go)
  navigator.storage?.persist?.()
  return {
    now: go,
    stop() {
      clearInterval(t)
      document.removeEventListener('visibilitychange', hid)
      removeEventListener('pagehide', go)
    },
  }
}
