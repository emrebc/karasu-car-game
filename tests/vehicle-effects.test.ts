import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Drive } from '../src/drive.ts'
import { Overrun } from '../src/motor-effects.ts'
import { trafficAwareness } from '../src/traffic/awareness.ts'
import type { Agent } from '../src/traffic/simulation.ts'

function vehicle() {
  return {
    id: 1,
    model: 1,
    lane: { dx: 0, dz: -1, ring: false, length: 80 },
    turn: { lane: { dx: 1, dz: 0, ring: false } },
    dx: 0,
    dz: -1,
    distance: 60,
    speed: 9,
    x: 5,
    z: 0,
    waiting: 0,
    target: 9,
  } as Agent
}
const player = new Drive({ x: 0, z: 0, yaw: 0 }, [])
test('signals start ahead, flash throughout the turn and cancel immediately on exit', () => {
  const a = vehicle(),
    world = trafficAwareness()
  a.distance = 30
  assert.equal(world.signal(a), 0)
  a.distance = 60
  assert.equal(world.signal(a), 1)
  world.step([a], player, 0.41)
  assert.equal(world.signal(a), 0)
  a.distance = 81
  world.step([a], player, 0.4)
  assert.equal(world.signal(a), 1)
  a.distance = 0
  a.turn = vehicle().turn
  a.turn.lane.dx = -1
  assert.equal(world.signal(a), 0)
  a.distance = 70
  assert.equal(world.signal(a), -1)
})
test('horn needs a real obstruction, respects distance and cooldown', () => {
  const a = vehicle(),
    b = vehicle(),
    world = trafficAwareness()
  a.waiting = 7
  a.speed = b.speed = 0
  b.z = -6
  world.step([a], player, 0.15)
  assert.equal(world.horn.sequence, 0)
  world.step([a, b], player, 0.15)
  assert.equal(world.horn.sequence, 1)
  assert.ok(world.horn.pan > 0 && world.horn.gain > 0)
  world.step([a, b], player, 6)
  assert.equal(world.horn.sequence, 1)
  a.x = b.x = 140
  world.step([a, b], player, 21)
  assert.equal(world.horn.sequence, 1)
})
test('overrun requires load and speed, fires once per lift or shift, respects cooldown', () => {
  function event(id: string, speed: number, rpm: number, shift = false) {
    const f = new Overrun()
    for (let i = 0; i < 16; i++) f.step(i * 0.03, id, true, speed, rpm, 2, 0.9)
    const result = f.step(0.48, id, true, speed, rpm, shift ? 3 : 2, shift ? 0.9 : 0)
    for (let i = 17; i < 32; i++) f.step(i * 0.03, id, true, speed, rpm, shift ? 3 : 2, 0.9)
    assert.equal(f.step(0.96, id, true, speed, rpm, shift ? 3 : 2, 0), 0)
    return result
  }
  assert.ok(event('ferrari', 26, 6500) > 0)
  assert.ok(event('bmw', 21, 5500, true) > 0)
  assert.equal(event('ferrari', 0, 7000), 0)
  assert.equal(event('porsche', 20, 3200), 0)
  assert.equal(event('scirocco', 25, 6500), 0)
  assert.equal(event('juniper', 32, 7300), 0)
})
test('braking brings one short uneven series, retriggered only on a later downshift', () => {
  for (const hz of [30, 60, 120]) {
    const f = new Overrun(),
      events: number[] = []
    for (let i = 0; i < hz * 3; i++) {
      const t = i / hz
      if (f.step(t, 'bmw', true, 26, 5500, t >= 1.5 ? 2 : 3, t < 0.5 ? 1 : 0, t >= 0.5 ? 1 : 0))
        events.push(t)
    }
    assert.equal(events.length, 7)
    assert.ok(events[0] > 0.5 && events[3] < 1 && events[4] > 1.5 && events[6] < 2)
    for (let i = 1; i < events.length; i++) assert.ok(events[i] - events[i - 1] > 0.065)
  }
})
test('braking series ends on throttle reapplication or engine shutdown and excludes low revs, reverse and slow traffic', () => {
  for (const [speed, rpm, gear] of [
    [5, 5000, 2],
    [30, 2000, 4],
    [-17, 5500, -1],
    [24, 6000, 2],
  ]) {
    for (const cut of ['throttle', 'off']) {
      const f = new Overrun()
      let count = 0
      for (let i = 0; i < 120; i++) {
        const running = cut !== 'off' || i < 38
        const gas = i < 30 || (cut === 'throttle' && i >= 38) ? 1 : 0
        if (f.step(i / 60, 'porsche', running, speed, rpm, gear, gas, i >= 30 ? 1 : 0)) count++
      }
      assert.equal(count, speed === 24 ? 1 : 0)
    }
  }
})
