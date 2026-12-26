import { ignitionSample } from './ignition-sample.ts'
// Short effects are cached per AudioContext. No external files, network
// access or additional audio contexts are needed by the portable build.
export type TrafficHorn = { sequence: number; gain: number; model: number; pan: number }
export type Effect = 'start' | 'stop' | 'crackle' | 'horn' | 'select' | 'confirm' | 'back' | 'hover'
const duration: Record<Effect, number> = {
  start: 1.08,
  stop: 0.44,
  crackle: 0.19,
  horn: 0.345,
  select: 0.07,
  confirm: 0.14,
  back: 0.09,
  hover: 0.037,
}
const tau = 2 * Math.PI
function sample(c: BaseAudioContext, kind: Effect) {
  const length = duration[kind]
  const buffer = c.createBuffer(1, Math.ceil(length * c.sampleRate), c.sampleRate)
  const samples = buffer.getChannelData(0)
  if (kind === 'start') {
    const encoded = atob(ignitionSample)
    const values = new Float32Array(256)
    for (let i = 0; i < 256; i++) {
      const code = (i - 128) / 127
      values[i] = (Math.sign(code) * (256 ** Math.abs(code) - 1)) / 255
    }
    const pcm = Float32Array.from(encoded, (x) => values[x.charCodeAt(0)])
    for (let i = 0; i < samples.length; i++) {
      const p = (i * 22050) / c.sampleRate,
        j = Math.floor(p)
      samples[i] =
        ((pcm[j] ?? 0) * (1 - p + j) + (pcm[j + 1] ?? 0) * (p - j)) * Math.min(1, i / (c.sampleRate * 0.005))
    }
    return buffer
  }
  let seed = 49728,
    low = 0,
    body = 0
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const white = seed / 2147483648 - 1
    low += (white - low) * (1 - Math.exp((-tau * 2300) / c.sampleRate))
    body += (low - body) * (1 - Math.exp((-tau * 380) / c.sampleRate))
    const t = i / c.sampleRate
    const sin = (phase: number) => Math.sin(tau * phase)
    let y = 0
    if (kind === 'stop') {
      const phase = 69 * t - 66 * t * t
      y =
        (0.091 * sin(phase) + 0.045 * sin(2 * phase) + 0.13 * body) * Math.exp(-7 * t) +
        0.12 * low * Math.exp(-84 * Math.abs(t - 0.17))
    } else if (kind === 'crackle') {
      // A pressure impulse and a lower, much shorter pipe reflection.
      const pressure = sin(84 * t + 1.18 * (1 - Math.exp(-97 * t)))
      y =
        0.38 * pressure * Math.exp(-34 * t) +
        0.61 * low * Math.exp(-52 * t) +
        0.26 * white * Math.exp(-227 * t) +
        0.46 * body * Math.exp(-20 * t)
      if (t > 0.027) y += 0.075 * sin(133 * (t - 0.027)) * Math.exp(-52 * (t - 0.027))
    } else if (kind === 'horn') {
      const phase = t - 0.00051 * (1 - Math.exp(-103 * t)) + 0.000036 * sin(t * 8)
      const reed = (hz: number) =>
        sin(phase * hz) + 0.51 * sin(phase * hz * 2) + 0.29 * sin(phase * hz * 3) + 0.18 * sin(phase * hz * 5)
      y = 0.089 * (reed(404) + 0.84 * reed(493)) * (1 - Math.exp(-200 * t)) * Math.min(1, (length - t) * 18)
    } else {
      const hz = kind === 'back' ? 412 : kind === 'hover' ? 1750 : kind === 'confirm' ? 670 : 930
      const impact =
        (0.66 * sin(hz * t) + 0.22 * sin(2.31 * hz * t) + 0.85 * low) * Math.exp((-6 * t) / length)
      y = impact * (kind === 'hover' ? 0.023 : 0.071)
      if (kind === 'confirm' && t > 0.041) y += 0.035 * sin(1064 * (t - 0.041)) * Math.exp(-53 * (t - 0.041))
    }
    samples[i] = y * Math.min(1, t * 1800, Math.max(0, ((samples.length - i - 1) / c.sampleRate) * 260))
  }
  return buffer
}
export function effects(c: AudioContext) {
  const cache = new Map<Effect, AudioBuffer>()
  return (kind: Effect, out: AudioNode, volume = 1, pitch = 1, pan = 0) => {
    if (c.state !== 'running' || volume <= 0) return
    let b = cache.get(kind)
    if (!b) {
      b = sample(c, kind)
      cache.set(kind, b)
    }
    const src = c.createBufferSource(),
      gain = c.createGain()
    src.buffer = b
    if (src.playbackRate) src.playbackRate.value = pitch
    gain.gain.value = volume
    src.connect(gain)
    if (pan) {
      const spatial = c.createStereoPanner()
      spatial.pan.value = pan
      gain.connect(spatial).connect(out)
    } else gain.connect(out)
    src.start()
    return src
  }
}

// Brake application only marks a new overrun window. Each downshift can
// briefly renew it as the engine returns to the higher rev range. Emit
// individual pulses on the simulation clock so the exhaust flash stays in sync.
export class Overrun {
  private loaded = 0
  private gear = 0
  private rpm = 0
  private next = 0
  private previous = -Infinity
  private model = ''
  private braking = false
  private burst = 0
  private pulseAt = 0
  private pulseGain = 0
  private nextBurst = 0
  private lastPop = -Infinity
  step(
    t: number,
    id: string,
    running: boolean,
    speed: number,
    rpm: number,
    gear: number,
    gas: number,
    brake = 0,
  ) {
    const dt = Math.min(0.1, Math.max(0, t - this.previous))
    if (!running || this.model !== id || t - this.previous > 0.25) {
      this.loaded = 0
      this.gear = 0
      this.next = t + 0.25
      this.nextBurst = t + 0.15
      this.braking = false
      this.burst = 0
      this.lastPop = -Infinity
    }
    this.model = id
    this.previous = t
    const shift = gear === this.gear + 1
    const floor = id === 'ferrari' || id === 'aventador' ? 5250 : id === 'porsche' ? 4800 : 4250
    const allowed = running && id !== 'scirocco' && speed > 10 && gear > 0
    const lift = gas < 0.14 && gear === this.gear
    const fire = allowed && this.loaded > 0.24 && this.rpm > floor && t >= this.next && (lift || shift)
    let strength = fire ? Math.min(1, (shift ? 0.52 : 0.63) + (this.rpm - floor) / 8000) : 0
    if (fire) this.next = t + 1.15
    const decel = allowed && brake > 0.09 && gas < 0.14
    const downshift = this.gear > gear
    if (!allowed || gas >= 0.14 || rpm < 2400) this.burst = 0
    else if (decel && (!this.braking || downshift) && rpm > floor * 0.7 && t >= this.nextBurst) {
      const hot = Math.min(1, rpm / floor)
      this.burst = downshift ? 3 : hot >= 0.94 ? 4 : 3
      this.pulseGain = (0.43 + brake * 0.23) * hot
      this.pulseAt = Math.max(t + (downshift ? 0.098 : 0.049), this.lastPop + 0.088)
      this.nextBurst = t + 0.54
      this.next = t + 0.78
      strength = 0
    }
    this.braking = decel
    if (this.burst && t >= this.pulseAt) {
      const n = --this.burst
      strength = this.pulseGain * [0.56, 0.83, 0.72, 1.12][n]
      this.pulseAt = t + [0, 0.117, 0.079, 0.096][n] * (1.2 - rpm / 24000)
    }
    if (strength) this.lastPop = t
    this.loaded =
      allowed && gas > 0.58 && !shift
        ? this.loaded + dt
        : gas > 0.14 && allowed && !shift
          ? Math.max(0, Math.min(this.loaded, 0.45) - dt)
          : 0
    this.gear = gear
    this.rpm = rpm
    return strength
  }
}
