import type { Drive } from './drive'
export class Motor {
  ctx?: AudioContext
  volume?: GainNode
  osc: OscillatorNode[] = []
  air?: GainNode
  filter?: BiquadFilterNode
  enabled = true
  start() {
    if (!this.enabled) return
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume()
      return
    }
    const c = (this.ctx = new AudioContext()),
      v = (this.volume = c.createGain())
    v.gain.value = 0
    v.connect(c.destination)
    const f = (this.filter = c.createBiquadFilter())
    f.frequency.value = 320
    f.connect(v)
    for (const type of ['sawtooth', 'triangle', 'triangle'] as const) {
      const osc = c.createOscillator()
      osc.type = type
      osc.connect(f)
      osc.start()
      this.osc.push(osc)
    }
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate),
      a = b.getChannelData(0)
    for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1
    const noise = c.createBufferSource()
    noise.buffer = b
    noise.loop = true
    const g = (this.air = c.createGain())
    g.gain.value = 0
    noise.connect(g)
    g.connect(f)
    noise.start()
  }
  tick(s: Drive, gas: number, paused: boolean, rain = false) {
    if (!this.ctx) return
    const t = this.ctx.currentTime
    this.volume!.gain.setTargetAtTime(this.enabled && !paused ? 0.026 + 0.028 * gas : 0, t, 0.06)
    this.osc.forEach((o, i) => o.frequency.setTargetAtTime((s.rpm / 60) * [3, 1.5, 3.04][i], t, 0.035))
    this.air!.gain.setTargetAtTime(
      Math.min(2, Math.abs(s.speed) * 0.035 + s.slip * 1.2 + (rain ? 0.54 : 0)),
      t,
      0.04,
    )
    this.filter!.frequency.setTargetAtTime(
      175 + s.rpm * 0.1 + gas * 240 + s.slip * 900 + (rain ? 240 : 0),
      t,
      0.05,
    )
  }
}
