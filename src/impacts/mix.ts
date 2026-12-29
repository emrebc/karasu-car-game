import type { ContactSounds } from './contact.ts'
import { bank, sampleRate } from './bank.ts'

type Clip = keyof typeof bank
const clamp = (x: number) => Math.min(1, Math.max(0, x))
export type Emit = (clip: Clip, gain: number, pitch: number, pan: number, delay: number) => void

// Clock is shared with Web Audio. A fast glancing pass may only scratch,
// and two cars travelling together can touch without a full-speed crash.
export function impactEvents(emit: Emit) {
  let last = -Infinity,
    peak = 0,
    rub = -Infinity,
    variant = 0
  return (time: number, hit: ContactSounds | undefined, enabled: boolean, cos = 1, sin = 0) => {
    if (!enabled) {
      last = rub = -Infinity
      peak = 0
      return
    }
    if (!hit) return
    const speed = hit.velocity
    const pan = 0.76 * (cos * hit.side + sin * hit.forward)
    const elapsed = time - last
    if (speed > 0.45 && (elapsed > 0.162 || (elapsed > 0.038 && speed > peak * 1.8))) {
      last = time
      peak = speed
      const turn = variant++ % 5
      const pitch = [0.98, 1.052, 0.945, 1.017, 0.92][turn]
      const energy = clamp((speed - 0.45) / 13)
      const force = Math.sqrt(energy)
      // Low-frequency chassis impulse, then deforming sheet metal. Two
      // vehicles' independent body panels respond at slightly different times.
      emit('bumper', 0.1 + force * 0.56, pitch * (1.12 - 0.16 * force), pan, 0)
      if (speed > 1.1) emit('panel', 0.11 + 0.44 * force, pitch * (hit.car ? 1.06 : 1.14), pan, 0.003)
      if (speed > 2.1)
        emit(
          hit.car ? 'dent' : 'flex',
          0.13 + 0.63 * clamp((speed - 2.1) / 6),
          pitch * (hit.car ? 1.04 : 0.95),
          pan,
          0.007,
        )
      if (speed > 5.4)
        emit('fold', 0.12 + 0.53 * clamp((speed - 5.4) / 8), pitch * (hit.car ? 1 : 0.93), pan, 0.046)
      if (speed > 8.5)
        emit('collapse', 0.07 + 0.43 * clamp((speed - 8.5) / 10), pitch * 0.96, pan * 0.75, 0.009)
      if (speed > 6.8) emit('loose', force * 0.26, 1.05 / pitch, pan * 0.59, 0.21 + energy * 0.13)
    }
    if (hit.slide > 1.12 && time - rub > 0.095) {
      const grit = clamp((hit.slide - 1.12) / 13)
      const onset = time - rub > 0.28
      const side = 0.76 * (cos * hit.scrapeSide + sin * hit.scrapeForward)
      const pitch = (0.66 + 0.46 * grit) * (1 + 0.085 * Math.sin(71 * time))
      emit(onset ? 'scratch' : 'grind', (0.075 + 0.26 * Math.sqrt(grit)) * (onset ? 1 : 0.68), pitch, side, 0)
      rub = time
    }
  }
}

// Bodywork transmits a sharper attack into the cabin than exterior engine
// noise. Keep a separate response, while sharing the game's mute and limiter.
export function impactBus(context: BaseAudioContext, out: AudioNode) {
  const input = context.createBiquadFilter()
  input.type = 'lowpass'
  input.Q.value = -3
  input.frequency.value = 15000
  input.connect(out)
  return {
    input,
    camera(inside: boolean, time: number) {
      input.frequency.setTargetAtTime(inside ? 4800 : 15000, time, 0.065)
    },
  }
}

export function collisionMixer(context: BaseAudioContext, out: AudioNode) {
  const cache = new Map<Clip, AudioBuffer>()
  const live = new Set<AudioBufferSourceNode>()
  function pcm(key: Clip) {
    let buffer = cache.get(key)
    if (buffer) return buffer
    const raw = atob(bank[key])
    buffer = context.createBuffer(1, raw.length / 2, sampleRate)
    const values = buffer.getChannelData(0)
    let peak = 0.001
    for (let i = 0; i < values.length; i++) {
      const value = ((raw.charCodeAt(i * 2) | (raw.charCodeAt(i * 2 + 1) << 8)) << 16) >> 16
      values[i] = value
      peak = Math.max(peak, Math.abs(value))
    }
    for (let i = 0; i < values.length; i++) values[i] /= peak
    cache.set(key, buffer)
    return buffer
  }
  // Decode on the first user gesture, outside vehicle physics.
  for (const key of Object.keys(bank) as Clip[]) pcm(key)
  let now = 0
  const update = impactEvents((key, gain, pitch, pan, delay) => {
    if (live.size >= 22) return
    const src = context.createBufferSource(),
      level = context.createGain()
    src.buffer = pcm(key)
    src.playbackRate.value = pitch
    level.gain.value = gain
    const p = context.createStereoPanner()
    p.pan.value = Math.max(-1, Math.min(1, pan))
    src.connect(level).connect(p).connect(out)
    src.onended = () => {
      live.delete(src)
      src.disconnect()
      level.disconnect()
      p.disconnect()
    }
    live.add(src)
    src.start(now + delay)
  })
  return (hit: ContactSounds | undefined, enabled: boolean, cos = 1, sin = 0, time = context.currentTime) => {
    now = time
    if (!enabled && live.size) {
      for (const src of live) src.stop()
      live.clear()
    }
    update(time, hit, enabled, cos, sin)
  }
}
