// Original score and effects for Make Way Dhaka. MIT licence in handover/credits.md.
import { makeRng } from '../jobs/rng'
const scores = [
  [0, 2, 4, 7, 9, 12, 14, 16],
  [0, 3, 5, 7, 10, 12, 15, 17],
  [0, 1, 3, 5, 7, 8, 10, 12],
  [-5, 0, 2, 3, 7, 10, 12, 14],
]
export class Sound {
  context?: AudioContext
  master?: GainNode
  bands: GainNode[] = []
  rain?: GainNode
  beat = 0
  next = 0
  alert = 0
  street = 0
  enabled = true
  music = true
  volume = 0.4
  wake() {
    if (!window.AudioContext) return
    if (!this.context) {
      const c = (this.context = new AudioContext())
      const m = (this.master = c.createGain())
      m.connect(c.destination)
      m.gain.value = 0
      this.bands = scores.map(() => {
        const g = c.createGain()
        g.gain.value = 0
        g.connect(m)
        return g
      })
      const r = (this.rain = c.createGain()),
        source = c.createBufferSource(),
        len = c.sampleRate * 4,
        noise = c.createBuffer(1, len, c.sampleRate),
        d = noise.getChannelData(0),
        rng = makeRng('rain')
      let last = 0
      for (let i = 0; i < len; i++) d[i] = last = last * 0.73 + rng.range(-0.24, 0.24)
      source.buffer = noise
      source.loop = true
      r.gain.value = 0
      r.connect(m)
      source.connect(r)
      source.start()
    }
    if (this.context.state === 'suspended') void this.context.resume()
  }
  note(
    hz: number,
    duration: number,
    level: number,
    when: number,
    type: OscillatorType = 'sine',
    out = this.master,
  ) {
    const c = this.context
    if (!c || !out) return
    const o = c.createOscillator(),
      g = c.createGain()
    o.type = type
    o.frequency.value = hz
    g.gain.setValueAtTime(0, when)
    g.gain.linearRampToValueAtTime(level, when + 0.015)
    g.gain.exponentialRampToValueAtTime(0.00001, when + duration)
    o.connect(g)
    g.connect(out)
    o.start(when)
    o.stop(when + duration)
  }
  ring() {
    const now = this.context?.currentTime || 0
    for (const i of [0, 0.16, 0.32, 0.8, 0.96, 1.12]) {
      this.note(880, 0.18, 0.13, now + i)
      this.note(1174, 0.21, 0.08, now + i)
    }
  }
  quiet() {
    const c = this.context
    if (c) this.master?.gain.setTargetAtTime(0, c.currentTime, 0.05)
  }
  update(song: number, siren: boolean, raining: boolean, gate: boolean, jammed: boolean) {
    const c = this.context
    if (!c) return
    const now = c.currentTime
    this.master!.gain.setTargetAtTime(this.enabled ? 0.46 : 0, now, 0.07)
    this.rain!.gain.setTargetAtTime(raining ? 0.19 : 0, now, 0.6)
    this.bands.forEach((g, i) => g.gain.setTargetAtTime(this.music && i === song ? 1 : 0, now, 1.4))
    if (siren && now >= this.alert) {
      this.alert = now + 0.48
      this.note(Math.floor(now * 2) % 2 ? 660 : 494, 0.53, 0.36 * this.volume, now, 'triangle')
    }
    if (this.street < now) {
      if (gate) {
        for (const f of [196, 247, 294]) this.note(f, 1.9, 0.12, now, 'triangle')
      } else if (jammed) {
        for (const f of [320, 390]) this.note(f, 0.42, 0.07, now, 'sawtooth')
      } else {
        this.note(1318, 0.48, 0.07, now)
        this.note(2090, 0.5, 0.03, now + 0.13)
      }
      this.street = now + (gate ? 5 : jammed ? 3 : 17)
    }
    // Four synchronized parts, 96 bars at 96 BPM. A phrase returns after four minutes.
    if (this.next < now) this.next = now + 0.01
    while (this.next < now + 0.36) {
      const k = this.beat++ % 1536,
        bar = Math.floor(k / 16),
        step = k % 16,
        phrase = Math.floor(bar / 8)
      for (let i = 0; i < 4; i++) {
        const band = this.bands[i],
          scale = scores[i],
          root = [0, -5, -3, -7, 0, -3, -5, -7][(bar + Math.floor(phrase / 3)) % 8],
          base = 146.83 * 2 ** (root / 12)
        if (step === 0 || step === 10) this.note(base * 0.5, 1.4, 0.11, this.next, 'triangle', band)
        if (step === 0 || step === 8) {
          this.note(base, 0.92, 0.048, this.next, 'sine', band)
          this.note(base * 1.5, 1.1, 0.045, this.next, 'sine', band)
        }
        if ((step + i) % [3, 2, 2, 4][i] === 0) {
          const n = (Math.floor(step / 2) + (bar % 4) + phrase * 3 + (step > 8 ? 3 : 0)) % scale.length
          this.note(
            base * 2 ** (scale[n] / 12) * (i === 3 ? 1 : 2),
            i === 3 ? 1.25 : 0.56,
            0.067,
            this.next,
            'triangle',
            band,
          )
        }
        if (i !== 3 && (step % 8 === 0 || (step === 6 && i === 2)))
          this.note(72, 0.23, 0.16, this.next, 'sine', band)
      }
      this.next += 60 / 96 / 4
    }
  }
}
