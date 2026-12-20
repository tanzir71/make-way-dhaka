// Seeded random numbers. Same seed string, same numbers, on every browser.
// Never use Math.random() for anything that a replay or a resumed run must repeat.

/** FNV-1a, 32 bit. @param {string} s */
export function hash(s: string) {
  let h = 0x811c9dc5
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return h >>> 0
}

/** sfc32 stream from a string. @param {string} key */
export function makeRng(key: string) {
  let a = hash(key),
    b = hash(key + '\u0001'),
    c = hash(key + '\u0002'),
    d = 1
  const next = () => {
    const t = (((a + b) | 0) + d) | 0
    d = (d + 1) | 0
    a = b ^ (b >>> 9)
    b = (c + (c << 3)) | 0
    c = (c << 21) | (c >>> 11)
    c = (c + t) | 0
    return (t >>> 0) / 4294967296
  }
  for (let i = 0; i < 12; i++) next()
  const rng = {
    next,
    /** float in [lo, hi) */ range: (lo: number, hi: number) => lo + (hi - lo) * next(),
    /** integer in [lo, hi] */ int: (lo: number, hi: number) => lo + Math.floor((hi - lo + 1) * next()),
    chance: (p: number) => next() < p,
    pick: <T>(arr: T[]) => arr[Math.floor(next() * arr.length)],
    /** @template T @param {T[]} arr @param {(t:T)=>number} w @returns {T|null} */
    weighted<T>(arr: T[], w: (v: T) => number) {
      const ws = arr.map((x) => Math.max(0, w(x)))
      const sum = ws.reduce((p, q) => p + q, 0)
      if (!(sum > 0)) return null
      let r = next() * sum
      for (let i = 0; i < arr.length; i++) {
        r -= ws[i]
        if (r < 0) return arr[i]
      }
      return arr[arr.length - 1]
    },
    shuffle<T>(arr: T[]) {
      const o = arr.slice()
      for (let i = o.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1))
        ;[o[i], o[j]] = [o[j], o[i]]
      }
      return o
    },
  }
  return rng
}

/** Short words from the world of the game. Change them. */
const WORDS = [
  'goli',
  'rickshaw',
  'cha',
  'jam',
  'tong',
  'mishti',
  'fuchka',
  'lichu',
  'kodom',
  'shapla',
  'boishakh',
  'gamcha',
  'doel',
  'muri',
  'paan',
  'siren',
  'kathal',
  'borsha',
]
/** A short seed a player can read out loud: "ilish-4821". Only place Math.random is allowed. */
export function newSeed(random = Math.random) {
  return (
    WORDS[Math.floor(random() * WORDS.length)] + '-' + String(Math.floor(random() * 10000)).padStart(4, '0')
  )
}
