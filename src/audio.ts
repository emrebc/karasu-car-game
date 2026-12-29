import { collisionMixer, impactBus } from './impacts/mix.ts'
import { effects, Overrun, type Effect, type TrafficHorn } from './motor-effects.ts'
import type { Drive } from './drive'

// Sound design parameters, not recorded engine measurements. Each character
// represents a combustion event in two crank revolutions. Two exhaust paths
// reach the listener at slightly different levels and with different delays.
const engines = {
  mercedes: { pulses: 'LRRLRLLR', bank: 0.52, edge: 0.68, inlet: 0.58, body: 129, boost: 0.42 },
  bmw: { pulses: 'ABABAB', bank: 0.21, edge: 1, inlet: 0.78, body: 186, boost: 0.68 },
  scirocco: { pulses: 'AAAA', bank: 0, edge: 0.82, inlet: 0.61, body: 154, boost: 0.58 },
  ferrari: { pulses: 'LRLRLRLRLRLR', bank: 0.18, edge: 1.28, inlet: 1.12, body: 288, boost: 0 },
  aventador: { pulses: 'LRLRLRLRLRLR', bank: 0.39, edge: 1.1, inlet: 0.97, body: 224, boost: 0 },
  porsche: { pulses: 'LRLRLR', bank: 0.43, edge: 0.94, inlet: 1, body: 171, boost: 0 },
}
type Voice = (typeof engines)[keyof typeof engines]
const saturate = (x: number) => Math.max(0, Math.min(1, x))

// Fourier coefficients for one 720° period. Local manifold pressure pulses
// have a fast attack and a softer release. The browser band-limits the
// waveform at high rpm. Intake and exhaust stay locked to the same crank.
function pulseTrain(c: BaseAudioContext, v: Voice, intake: boolean) {
  const n = v.pulses.length
  const a = new Float32Array(12 * n + 1),
    b = new Float32Array(a.length)
  for (let k = 1; k < a.length; k++) {
    const order = k / n
    const width = (order * (intake ? 0.48 : 0.94)) / v.edge
    const level = 1 / (1 + width ** 1.78)
    for (let i = 0; i < n; i++) {
      const bank = +(v.pulses[i] !== v.pulses[0])
      const weight = 1 - 0.079 * Math.cos(2.39 * i) - bank * v.bank * (intake ? 0.56 : 1)
      const phase =
        order * Math.PI * 2 * (i + bank * (intake ? 0.041 : 0.17) * v.bank + 0.014 * Math.sin(i * 3.91)) +
        Math.atan(width)
      a[k] += level * weight * Math.cos(phase)
      b[k] += level * weight * Math.sin(phase)
    }
    // Reciprocating mass and exhaust collector resonance.
    if (k === 2) b[k] += n * (intake ? 0.043 : 0.103)
    if (k === 4) b[k] += n * (intake ? 0.052 : 0.068)
    if (k === 1) b[k] += n * 0.026
  }
  return c.createPeriodicWave(a, b)
}

// Render the contact and its softer rebound once. The release has a
// lower case resonance and a shorter spring transient than the pull-in.
function relaySample(c: BaseAudioContext, closed: boolean) {
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * 0.055), c.sampleRate)
  const data = buffer.getChannelData(0)
  const pitch = closed ? 1 : 0.79
  const rebound = closed ? 0.0047 : 0.0065
  let seed = closed ? 573 : 827
  function strike(t: number) {
    if (t <= 0) return 0
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    const noise = seed / 2147483648 - 1
    const phase = 2 * Math.PI * t
    const attack = 1 - Math.exp(-t * 13500)
    const contact = (noise * 0.55 + 0.45 * Math.sin(phase * 3590 * pitch)) * Math.exp(-t * 1320)
    const spring = 0.65 * Math.sin(phase * 1565 * pitch) * Math.exp(-t * (closed ? 344 : 420))
    const caseTone = 0.5 * Math.sin(phase * 547 * pitch) * Math.exp(-t * 165)
    return attack * (contact + spring + caseTone)
  }
  for (let i = 0; i < data.length; i++) {
    const t = i / c.sampleRate
    data[i] =
      (closed ? 0.126 : 0.105) * (strike(t) + 0.29 * strike(t - rebound)) * saturate((0.055 - t) * 400)
  }
  return buffer
}

function engineGraph(c: AudioContext) {
  const engage = relaySample(c, true)
  const release = relaySample(c, false)
  const master = c.createGain()
  const volume = c.createGain()
  volume.gain.value = 0
  const hp = c.createBiquadFilter()
  hp.type = 'highpass'
  hp.frequency.value = 30
  hp.Q.value = -3
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -14
  limiter.ratio.value = 5
  limiter.knee.value = 9
  limiter.attack.value = 0.004
  limiter.release.value = 0.17
  const cabin = c.createBiquadFilter()
  cabin.type = 'lowpass'
  cabin.Q.value = -3
  cabin.frequency.value = 17000
  master.connect(cabin).connect(volume).connect(hp).connect(limiter).connect(c.destination)
  const bodywork = impactBus(c, volume)
  const crashes = collisionMixer(c, bodywork.input)
  const play = effects(c)
  const traction = c.createOscillator()
  const inverter = c.createGain()
  inverter.gain.value = 0
  traction.connect(inverter).connect(master)
  traction.start()
  const engine = c.createGain()
  engine.gain.value = 0
  engine.connect(master)
  const outlet = c.createBiquadFilter()
  outlet.type = 'lowpass'
  outlet.Q.value = -3
  outlet.frequency.value = 14500
  outlet.connect(engine)
  const noise = c.createBufferSource()
  const buffer = c.createBuffer(1, Math.ceil(c.sampleRate * 3.7), c.sampleRate)
  const data = buffer.getChannelData(0)
  let seed = 38971
  for (let i = 0; i < data.length; i++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0
    data[i] = seed / 2147483648 - 1
  }
  noise.buffer = buffer
  noise.loop = true
  noise.start()
  function branch(source: AudioNode, type: BiquadFilterType, q: number, out: AudioNode = master) {
    const filter = c.createBiquadFilter()
    filter.type = type
    filter.Q.value = q
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(filter).connect(gain).connect(out)
    return (hz: number, amount: number, t: number, tau = 0.063) => {
      filter.frequency.setTargetAtTime(hz, t, tau)
      gain.gain.setTargetAtTime(amount, t, tau)
    }
  }

  const exhaust = c.createOscillator(),
    intake = c.createOscillator()
  for (const osc of [exhaust, intake]) {
    osc.frequency.value = 850 / 120
    osc.start()
  }
  // Short, low-level reflections off either side of the car. Direct
  // combustion remains centred, with no feedback or tail on menu pause.
  const motor = c.createGain()
  motor.connect(outlet)
  for (const side of [-1, 1]) {
    const delay = c.createDelay(0.04)
    delay.delayTime.value = side < 0 ? 0.0091 : 0.0156
    const gain = c.createGain()
    gain.gain.value = 0.13
    const pan = c.createStereoPanner()
    pan.pan.value = side * 0.82
    motor.connect(delay).connect(gain).connect(pan).connect(outlet)
  }
  const tailpipe = branch(exhaust, 'lowpass', -2, motor)
  const collector = branch(exhaust, 'bandpass', 1.4, motor)
  const intakeRoar = branch(intake, 'bandpass', 1.15, engine)
  // Combustion turbulence is gated by the cylinder waveform. Very slow
  // pressure variation breaks the perfectly steady pitch at idle.
  const turbulent = c.createGain()
  turbulent.gain.value = 0.64
  noise.connect(turbulent)
  exhaust.connect(turbulent.gain)
  const variation = c.createGain()
  variation.connect(exhaust.detune)
  variation.connect(intake.detune)
  const idle = branch(noise, 'lowpass', -3, variation)
  const grit = branch(turbulent, 'bandpass', 0.83, motor)
  const turbo = branch(noise, 'bandpass', 3.6, engine)
  const shift = branch(turbulent, 'bandpass', 1.45, motor)
  const air = branch(noise, 'lowpass', -5)
  const tread = branch(noise, 'bandpass', 0.7)
  const spray = branch(noise, 'bandpass', 0.59)
  const tyre = branch(noise, 'bandpass', 6.8)
  const loose = branch(noise, 'bandpass', 1.3)
  const waves = new Map<Voice, [PeriodicWave, PeriodicWave]>()
  let current: Voice | undefined,
    previousGear = 0,
    lastShift = -Infinity,
    down = false,
    previousGas = 0,
    lift = -Infinity
  let ignition = -Infinity,
    starter: AudioBufferSourceNode | undefined,
    pitch = 1
  return function mix(
    s: Drive,
    gas: number,
    playing: boolean,
    rain: boolean,
    id: string,
    onRoad: boolean,
    relay: boolean | undefined,
    running: boolean,
    startEngine: boolean,
    interior: boolean,
    rear: number,
    pop: number,
    horn?: TrafficHorn,
    orbit = 0,
  ) {
    const t = c.currentTime
    crashes(s.contacts, playing && c.state === 'running', rear, orbit)
    bodywork.camera(interior, t)
    volume.gain.setTargetAtTime(playing ? 0.555 : 0, t, playing ? 0.056 : 0.023)
    if (!playing) {
      previousGear = 0
      previousGas = 0
      return
    }
    const behind = saturate((rear + 1) * 0.5)
    cabin.frequency.setTargetAtTime(interior ? 1330 : 17000, t, 0.065)
    outlet.frequency.setTargetAtTime(1900 + behind * 11800, t, 0.07)
    const electric = id === 'juniper'
    if ((!running || electric) && starter) {
      starter.stop?.()
      starter = undefined
    }
    if (startEngine && !electric) {
      starter?.stop?.()
      pitch =
        id === 'mercedes'
          ? 1.02
          : id === 'ferrari'
            ? 1.12
            : id === 'porsche'
              ? 1.06
              : id === 'aventador'
                ? 1.09
                : id === 'scirocco'
                  ? 1.025
                  : 1
      const voice = id === 'mercedes' ? 'v8' : id === 'aventador' || id === 'ferrari' ? 'exotic' : 'sport'
      starter = play('start', master, interior ? 0.54 : 0.74, pitch, 0, voice)
      ignition = t
      previousGear = previousGas = 0
      lift = lastShift = -Infinity
    }
    const ageStart = (t - ignition) * pitch
    engine.gain.setTargetAtTime(
      running && !electric ? saturate((ageStart - 0.29) / 0.47) * (interior ? 0.61 : 1) : 0,
      t,
      0.042,
    )
    if (pop) {
      const pitch = id === 'mercedes' ? 0.82 : id === 'aventador' ? 1.16 : 1
      play('crackle', motor, pop * 1.26, pitch * (1.11 - pop * 0.16 + 0.055 * Math.sin(t * 77)))
    }
    if (horn)
      play('horn', master, horn.gain * (interior ? 0.52 : 1), [1.01, 0.9, 0.96, 1.08][horn.model], horn.pan)
    if (relay !== undefined && c.state === 'running') {
      const click = c.createBufferSource()
      click.buffer = relay ? engage : release
      click.connect(master)
      click.start(t)
    }
    const speed = Math.abs(s.speed),
      vel = saturate(speed / 66),
      rpm = saturate(s.rpm / 7600)
    const pedal = s.gear < 0 ? saturate(-s.longitudinalG * 2.2 + speed * 0.054) : saturate(gas)
    const rolling = saturate(speed / 8)
    const slide = saturate(s.slip) * rolling
    air(380 + vel * 610, vel ** 1.68 * 0.34, t, 0.13)
    tread(175 + vel * 470, rolling * (0.041 + 0.116 * vel) * (onRoad ? 1 : 0.7), t, 0.098)
    spray(1740 + vel * 810, rain ? 0.026 + 0.082 * vel : 0, t, 0.17)
    tyre(613 + vel * 366 + slide * 134, (rain ? 0.72 : 1) * slide ** 1.15 * (onRoad ? 0.48 : 0.09), t, 0.04)
    loose(128 + speed * 2.9, onRoad ? 0 : rolling * (0.24 + slide * 0.24), t)
    // The inverter is silent at rest. Road, weather, horn and relays remain shared.
    inverter.gain.setTargetAtTime(
      electric && running ? saturate(speed / 3) * (0.012 + pedal * 0.033) : 0,
      t,
      0.045,
    )
    if (electric) {
      traction.frequency.setTargetAtTime(91 + speed * 16.4, t, 0.028)
      return
    }
    const v = engines[id as keyof typeof engines] ?? engines.mercedes
    if (current !== v) {
      let pair = waves.get(v)
      if (!pair) {
        pair = [pulseTrain(c, v, false), pulseTrain(c, v, true)]
        waves.set(v, pair)
      }
      exhaust.setPeriodicWave(pair[0])
      intake.setPeriodicWave(pair[1])

      current = v
      previousGear = 0
      lift = lastShift = -Infinity
    }
    const level = v.pulses.length === 4 ? 0.69 : v.pulses.length === 12 ? 1.06 : 0.9
    motor.gain.setTargetAtTime(level * (0.45 + 0.55 * behind), t, 0.07)
    if (previousGear > 0 && s.gear > 0 && s.gear !== previousGear) {
      lastShift = t
      down = s.gear < previousGear
    }
    previousGear = s.gear
    if (previousGas > 0.4 && pedal < 0.18 && rpm > 0.36) lift = t
    previousGas = pedal
    const age = t - lastShift
    const cut = down ? 0 : saturate((0.147 - age) / 0.068)
    const blip = down ? Math.exp(-age / 0.094) : 0
    const coast = (1 - pedal) * rpm
    const flare =
      ageStart > 0.325
        ? (v.pulses.length === 12 ? 1110 : 790) * Math.exp(-Math.max(0, ageStart - 0.64) * 3.6)
        : 0
    const load = saturate(
      pedal * (0.8 + 0.2 * saturate(s.longitudinalG * 2.5)) * (1 - cut) + 0.68 * blip + flare * 0.00074,
    )
    const crank = (Math.max(s.rpm, 850 + flare) + blip * 320) / 120
    for (const oscillator of [exhaust, intake]) oscillator.frequency.setTargetAtTime(crank, t, 0.021)
    idle(11, 225 + 560 * (1 - rpm) ** 4, t)
    tailpipe(
      (330 + rpm * 970 + 340 * load) * v.edge,
      0.075 + 0.031 * rpm + 0.093 * load - 0.023 * cut,
      t,
      0.04,
    )
    collector(v.body * (0.92 + 0.28 * rpm), 0.04 + 0.056 * load + 0.026 * coast, t)
    intakeRoar((425 + rpm * 1150) * v.edge, (0.011 + 0.081 * load + 0.019 * rpm) * v.inlet, t, 0.047)
    grit(380 + rpm * 1540, 0.038 + 0.194 * load + 0.054 * coast, t)
    turbo(1220 + rpm * 2090, v.boost * (load * 0.079 + 0.15 * Math.exp(-(t - lift) / 0.16)), t, 0.115)
    shift(
      172 + rpm * 116,
      (down ? 0.26 : 0.48) * Math.exp(-age / 0.068) + 0.25 * Math.exp(-(t - lift) / 0.12),
      t,
      0.016,
    )
  }
}

export class Motor {
  ctx?: AudioContext
  enabled = true
  private mix?: ReturnType<typeof engineGraph>
  private lamp = false
  private previousLamp = false
  private running = false
  private consumed = 0
  private fire = new Overrun()
  private flash = 0
  private lastFlash = 0
  private ui?: ReturnType<typeof effects>
  get pop() {
    return this.flash
  }
  constructor() {
    if (typeof document === 'undefined') return
    let last = -Infinity
    const feedback = (e: Event) => {
      const b = (e.target as Element)?.closest?.('dialog button:not(:disabled)')
      if (!b || !this.enabled) return
      const hover = e.type === 'pointerover'
      if (
        hover &&
        ((e as PointerEvent).pointerType !== 'mouse' ||
          !this.ctx ||
          performance.now() - last < 86 ||
          b.contains((e as PointerEvent).relatedTarget as Node | null))
      )
        return
      if (!hover) this.start()
      if (!this.ctx || !this.ui) return
      const kind: Effect = hover
        ? 'hover'
        : b.matches('.back,#mapClose,#cancelTravel,#closeKeys,#expandMap')
          ? 'back'
          : b.matches('.go,#confirmTravel')
            ? 'confirm'
            : 'select'
      this.ui(kind, this.ctx.destination)
      last = performance.now()
    }
    document.addEventListener('click', feedback)
    document.addEventListener('pointerover', feedback)
  }
  resetEngine() {
    this.running = false
    this.flash = 0
    this.fire = new Overrun()
  }
  indicator(lit: boolean) {
    this.lamp = lit
  }
  start() {
    if (!this.enabled) return
    if (!this.ctx) {
      // Request media playback routing on mobile Safari when supported.
      const session = (navigator as Navigator & { audioSession?: { type: string } }).audioSession
      try {
        if (session) session.type = 'playback'
      } catch {
        // The embedding browser may restrict audio session changes.
      }
      this.ctx = new AudioContext()
      this.mix = engineGraph(this.ctx)
      this.ui = effects(this.ctx)
    }
    // Safari can also report an interrupted context after switching apps.
    if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') {
      void this.ctx.resume().catch(() => {
        // Retry on the next user gesture.
      })
    }
  }
  tick(
    s: Drive,
    gas: number,
    paused: boolean,
    rain = false,
    id = 'mercedes',
    onRoad = true,
    running = false,
    interior = false,
    horn?: TrafficHorn,
    rear = 1,
    brake = 0,
    orbit = 0,
  ) {
    // Consume the visual edge even when silent so resuming cannot replay it.
    const edge = this.previousLamp === this.lamp ? undefined : this.lamp
    this.previousLamp = this.lamp
    const startEngine = !paused && running && !this.running
    if (!paused) this.running = running
    const fresh = horn && horn.sequence !== this.consumed ? horn : undefined
    if (horn) this.consumed = horn.sequence
    const t = performance.now() * 0.001
    const event = this.fire.step(t, id, !paused && running, s.speed, s.rpm, s.gear, gas, brake)
    this.flash = running && !paused ? Math.max(event, this.flash * Math.exp(-(t - this.lastFlash) * 32)) : 0
    this.lastFlash = t
    this.mix?.(
      s,
      gas,
      this.enabled && !paused,
      rain,
      id,
      onRoad,
      edge,
      running,
      startEngine,
      interior,
      rear,
      event,
      fresh,
      orbit,
    )
    s.contacts?.clear()
  }
}
