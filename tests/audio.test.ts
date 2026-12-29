import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Drive } from '../src/drive.ts'
import { Motor } from '../src/audio.ts'
import { Signals } from '../src/signals.ts'

// Record one-shot buffers scheduled by the live mixer without requiring
// an audio device or a browser in the Node test suite.
function fixture(rate = 48000) {
  const clicks: Float32Array[] = []
  const param = { value: 0, setTargetAtTime() {} }
  const node = () => ({
    gain: param,
    frequency: param,
    detune: param,
    pan: param,
    delayTime: param,
    Q: param,
    threshold: param,
    ratio: param,
    knee: param,
    attack: param,
    release: param,
    connect() {
      return this
    },
    setPeriodicWave() {},
    start() {},
  })
  class Context {
    state = 'running'
    currentTime = 0
    sampleRate = rate
    createGain = node
    createBiquadFilter = node
    createDynamicsCompressor = node
    createOscillator = node
    createDelay = node
    createStereoPanner = node
    createPeriodicWave = node
    createBuffer(_: number, length: number) {
      const samples = new Float32Array(length)
      return { getChannelData: () => samples }
    }
    createBufferSource() {
      return {
        ...node(),
        loop: false,
        playbackRate: { value: 1 },
        stop() {},
        buffer: undefined as AudioBuffer | undefined,
        start() {
          if (!this.loop) clicks.push(this.buffer!.getChannelData(0))
        },
      }
    }
  }
  const motor = new Motor()
  const original = Object.getOwnPropertyDescriptor(globalThis, 'AudioContext')
  try {
    Object.defineProperty(globalThis, 'AudioContext', { configurable: true, value: Context })
    motor.start()
  } finally {
    if (original) Object.defineProperty(globalThis, 'AudioContext', original)
    else Reflect.deleteProperty(globalThis, 'AudioContext')
  }
  const drive = { speed: 0, slip: 0, rpm: 800, gear: 1, longitudinalG: 0 } as Parameters<Motor['tick']>[0]
  function frame(lit: boolean, paused = false) {
    motor.indicator(lit)
    motor.tick(drive, 0, paused)
  }
  return { motor, clicks, frame, drive }
}

test('Each indicator or hazard edge drives one short contact sound', () => {
  for (const mode of ['left', 'right', 'hazard'] as const) {
    const { clicks, frame } = fixture()
    const signals = new Signals()
    frame(false)
    signals.toggle(mode, 0)
    for (let i = 0; i < 90; i++) {
      signals.step(1 / 60, 0, 0)
      frame(signals.leftLamp || signals.rightLamp)
    }
    assert.equal(clicks.length, 4)
    assert.equal(clicks[0], clicks[2])
    assert.equal(clicks[1], clicks[3])
    assert.notDeepEqual(clicks[0], clicks[1])
    for (const sound of clicks) {
      assert.ok(sound.length < 48000 * 0.07)
      const peak = Math.max(...sound.map(Math.abs))
      assert.ok(peak > 0.06 && peak < 0.25)
      assert.equal(sound[0], 0)
      assert.ok(Math.abs(sound.at(-1)!) < 0.0001)
    }
  }
})

test('Muted, paused and suspended edges cannot replay on resume', () => {
  const { motor, frame, clicks } = fixture(44100)
  motor.enabled = false
  frame(true)
  motor.enabled = true
  frame(true)
  frame(false, true)
  frame(false)
  Object.assign(motor.ctx!, { state: 'suspended' })
  frame(true)
  Object.assign(motor.ctx!, { state: 'running' })
  frame(true)
  assert.equal(clicks.length, 0)
  frame(false)
  assert.equal(clicks.length, 1)
})
test('starter plays once per ignition, has a finite tail and preserves timing across sample rates', () => {
  for (const rate of [44100, 48000]) {
    const { motor, clicks, drive } = fixture(rate)
    for (const running of [false, true, true, true, false, false, true])
      motor.tick(drive, 0, false, false, 'bmw', true, running)
    assert.equal(clicks.length, 2)
    assert.equal(clicks[0], clicks[1])
    const pcm = clicks[0]
    assert.ok(Math.abs(pcm.length / rate - 1.08) < 0.001)
    assert.ok(pcm.every((v) => Number.isFinite(v) && Math.abs(v) <= 1))
    assert.ok(pcm.some((v) => Math.abs(v) > 0.4))
    assert.ok(Math.abs(pcm.at(-1)!) < 0.001)
  }
})

test('Changing car selects a distinct ignition recording and reuses it on return', () => {
  const { motor, clicks, drive } = fixture(48000)
  for (const id of ['bmw', 'mercedes', 'aventador', 'bmw']) {
    motor.tick(drive, 0, false, false, id, true, false)
    motor.tick(drive, 0, false, false, id, true, true)
  }
  const starts = clicks.filter((pcm) => pcm.length > 48000)
  assert.equal(starts.length, 4)
  assert.equal(new Set(starts).size, 3)
  assert.equal(starts[0], starts[3])
  for (const pcm of starts) {
    assert.ok(pcm.some((v) => Math.abs(v) > 0.4))
    assert.ok(Math.abs(pcm.at(-1)!) < 0.001)
  }
})

test('touch retries suspended and interrupted audio without overriding mute', () => {
  const { motor } = fixture()
  let attempts = 0
  const context = motor.ctx!
  Object.assign(context, {
    state: 'suspended',
    async resume() {
      attempts++
    },
  })
  motor.start()
  assert.equal(attempts, 1)
  Object.assign(context, { state: 'interrupted' })
  motor.enabled = false
  motor.start()
  assert.equal(attempts, 1)
  motor.enabled = true
  motor.start()
  assert.equal(attempts, 2)
  assert.equal(motor.ctx, context)
  Object.assign(context, { state: 'running' })
  motor.start()
  assert.equal(attempts, 2)
})

test('Juniper skips ignition audio and the next combustion car starts normally', () => {
  const { motor, drive, clicks } = fixture()
  motor.tick(drive, 1, false, false, 'juniper', true, true)
  assert.equal(clicks.length, 0)
  motor.resetEngine()
  motor.tick(drive, 1, false, false, 'bmw', true, true)
  assert.equal(clicks.length, 1)
})

test('Live engine bus consumes real impacts once and does not replay muted or paused contacts', () => {
  const { motor, clicks } = fixture()
  const pose = { x: 0, z: 0, yaw: 0 }
  const car = new Drive(pose, [{
    height: 3,
    points: [[-5, -2.23], [5, -2.23], [5, -3], [-5, -3]],
  }])
  function hit() {
    car.reset(pose)
    car.speed = 15
    car.step({ throttle: 0, brake: 0, handbrake: false, steer: 0 }, 1 / 120, true)
    assert.ok(car.contacts.velocity > 14)
  }
  hit()
  motor.enabled = false
  motor.tick(car, 0, false)
  motor.enabled = true
  motor.tick(car, 0, false)
  assert.equal(clicks.length, 0)
  hit()
  motor.tick(car, 0, true)
  motor.tick(car, 0, false)
  assert.equal(clicks.length, 0)
  hit()
  motor.tick(car, 0, false)
  assert.equal(car.contacts.velocity, 0)
  assert.equal(clicks.length, 6)
  for (let i = 0; i < 12; i++) motor.tick(car, 0, false)
  assert.equal(clicks.length, 6)
})
