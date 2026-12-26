import test from 'node:test'
import assert from 'node:assert/strict'
import { AutoStart, Drive, type Controls } from '../src/drive.ts'
const spawn = { x: 0, z: 0, yaw: 0 }
const gas = { throttle: 1, steer: 0, brake: 0, handbrake: false }
const brake = { ...gas, throttle: 0, brake: 1 }
const run = (d: Drive, input: Partial<Controls>, seconds: number, road = true) => {
  for (let i = 0; i < 120 * seconds; i++) d.step({ ...gas, ...input }, 1 / 120, road)
}
test('acceleration, corner direction, gear shifts and surface grip', () => {
  const a = new Drive(spawn, []),
    b = new Drive(spawn, [])
  run(a, gas, 5)
  run(b, gas, 5, false)
  assert.ok(a.speed > b.speed && a.speed > 24 && a.speed < 37 && a.gear >= 2)
  assert.ok(a.z < -60 && a.x === 0)
  run(a, { steer: 1 }, 1)
  assert.ok(a.yaw < 0 && a.x > 1)
})
test('braking has a delay before reverse, steering in reverse, reset', () => {
  const d = new Drive(spawn, [])
  run(d, brake, 0.15)
  assert.equal(d.speed, 0)
  run(d, { ...brake, steer: 1 }, 2)
  assert.ok(d.gear < 0 && d.speed < 0 && d.z > 1 && d.yaw > 0)
  run(d, gas, 2)
  assert.ok(d.speed > 0)
  d.reset(spawn)
  assert.deepEqual(d, new Drive(spawn, []))
})
test('building stops full-throttle head-on impact at 120 Hz', () => {
  const d = new Drive(spawn, [
    {
      points: [
        [-5, -110],
        [5, -110],
        [5, -100],
        [-5, -100],
      ],
      height: 7,
    },
  ])
  run(d, gas, 10)
  assert.ok(d.z <= -97 && d.z > -98 && Math.abs(d.speed) < 1)
})
test('handbrake induces rear axle slip and brings car to rest', () => {
  const d = new Drive(spawn, [])
  run(d, gas, 3)
  run(d, { steer: 1, handbrake: true }, 0.65)
  assert.ok(d.slip > 0.4)
  run(d, { handbrake: true, throttle: 0 }, 10)
  assert.ok(Math.abs(d.speed) < 0.01 && Math.abs(d.lateralSpeed) < 0.01)
})
test('steering at standstill cannot rotate or move the vehicle', () => {
  const d = new Drive(spawn, [])
  run(d, { steer: 1, throttle: 0 }, 4)
  assert.deepEqual([d.x, d.z, d.yaw], [0, 0, 0])
})
test('drifting cannot add momentum while the handbrake is applied', () => {
  const d = new Drive(spawn, [])
  d.speed = 40
  for (let i = 0; i < 120; i++) {
    d.step({ ...gas, steer: 1, handbrake: true }, 1 / 120, true)
    assert.ok(Math.hypot(d.speed, d.lateralSpeed) <= 40)
  }
})

test('W205 front and rear overhangs stop against walls in both gears', () => {
  for (const reverse of [true, false]) {
    const z = reverse ? 12 : -12
    const d = new Drive(spawn, [
      {
        height: 4,
        points: [
          [-8, z],
          [8, z],
          [8, 2 * z],
          [-8, 2 * z],
        ],
      },
    ])
    run(d, reverse ? brake : gas, 7)
    const gap = Math.abs(z - d.z)
    assert.ok(Math.abs(gap - (reverse ? 2.476 : 2.21)) < 0.025)
  }
})

test('changing the model changes steering radius and bumper reach', () => {
  const a = new Drive(spawn, []),
    b = new Drive(spawn, [])
  b.setDimensions({ front: 2.241, length: 4.542, width: 1.852, wheelbase: 2.45 })
  for (const d of [a, b]) run(d, { ...gas, steer: 0.5 }, 0.66)
  assert.ok(Math.abs(b.yaw) > Math.abs(a.yaw))
  const car = new Drive(spawn, [
    {
      height: 2,
      points: [
        [-6, -12],
        [6, -12],
        [6, -14],
        [-6, -14],
      ],
    },
  ])
  car.setDimensions({ front: 2.475, length: 4.78, width: 2.03, wheelbase: 2.7 })
  run(car, gas, 7)
  assert.ok(Math.abs(car.z + 12 - 2.475) < 0.025)
})

test('an upshift eases the body pitch without losing forward momentum', () => {
  const car = new Drive(spawn, [])
  let prev = 0,
    largest = 0
  for (let i = 0; i < 365; i++) {
    car.step(gas, 1 / 120, true)
    largest = Math.max(largest, Math.abs(car.longitudinalG - prev))
    prev = car.longitudinalG
  }
  assert.ok(car.gear > 1 && car.speed > 16)
  assert.ok(largest < 0.045)
})

test('a held handbrake permits sustained turns without spinning through reverse', () => {
  for (const speed of [20, 36])
    for (const steer of [-1, 1]) {
      const d = new Drive(spawn, [])
      d.speed = speed
      run(d, { steer, handbrake: true }, 0.65)
      assert.ok(d.slip > 0.45)
      const start = d.yaw
      run(d, { steer, handbrake: true }, 0.65)
      assert.ok((start - d.yaw) * steer > 0.25)
      assert.ok(d.speed > 5 && d.turnRate * steer > 0.2)
      assert.ok(Math.abs(d.yaw) < Math.PI / 2)
      d.reset(spawn)
      assert.deepEqual(d, new Drive(spawn, []))
    }
})
test('steering through a handbrake release maintains yaw until grip returns', () => {
  for (const speed of [20, 36])
    for (const steer of [-1, 1]) {
      const d = new Drive(spawn, [])
      d.speed = speed
      run(d, { steer, handbrake: true }, 0.4)
      const start = d.yaw
      for (let i = 0; i < 160; i++) {
        d.step({ ...gas, steer }, 1 / 120, true)
        assert.ok(d.turnRate * steer > 0.1)
      }
      assert.ok((start - d.yaw) * steer > 0.42)
      run(d, { steer: 0 }, 2.5)
      assert.ok(Math.abs(d.lateralSpeed) < 0.1 && Math.abs(d.turnRate) < 0.02)
    }
})
test('countersteering can reverse rotation during an active slide', () => {
  for (const road of [false, true]) {
    const d = new Drive(spawn, [])
    d.speed = 26
    run(d, { steer: 1, handbrake: true }, 0.78, road)
    assert.ok(d.slip > 0.45 && d.turnRate > 0)
    run(d, { steer: -1, handbrake: true }, 0.55, road)
    assert.ok(d.turnRate < -0.05 && d.speed > 4)
  }
})

test('short handbrake pulls turn the path as well as the car, on or off throttle', () => {
  for (const speed of [7, 14, 20, 36, 45])
    for (const throttle of [0, 0.5, 1])
      for (const steer of [-1, 1]) {
        const d = new Drive(spawn, [])
        d.speed = speed
        const input = { steer, throttle, handbrake: true }
        run(d, input, 0.4)
        assert.ok(-d.yaw * steer > 0.36, 'steering responds during a short pull')
        run(d, input, 0.25)
        assert.ok(-d.yaw * steer > 0.72 && -d.yaw * steer < 1.23, 'strong controlled yaw by 650 ms')
        assert.ok(d.x * steer > 1.26, 'the trajectory also bends into the corner')
        assert.ok(Math.hypot(d.speed, d.lateralSpeed) < speed)
      }
})

test('the handbrake holds a parked car and stops a straight run without automatic yaw', () => {
  for (const steer of [-1, 0, 1]) {
    const d = new Drive(spawn, [])
    run(d, { handbrake: true, steer }, 1.5)
    assert.deepEqual([d.x, d.z, d.yaw], [0, 0, 0])
  }
  const d = new Drive(spawn, [])
  d.speed = 16
  run(d, { handbrake: true, steer: 0 }, 5)
  assert.deepEqual([d.x, d.yaw, d.speed], [0, 0, 0])
})

test('opposite lock arrests a handbrake slide within 0.18 seconds', () => {
  for (const speed of [15, 20, 29])
    for (const steer of [-1, 1]) {
      const d = new Drive(spawn, [])
      d.speed = speed
      run(d, { handbrake: true, steer }, 70 / 120)
      assert.ok(d.turnRate * steer > 1.3)
      run(d, { handbrake: true, steer: -steer }, 21 / 120)
      assert.ok(d.turnRate * steer < -0.25)
      assert.ok(Math.hypot(d.speed, d.lateralSpeed) < speed)
    }
})

test('First pedal cranks once, then drives only with a held pedal in either direction', () => {
  const starter = new AutoStart()
  const d = new Drive(spawn, [])
  const idle = { ...gas, throttle: 0 }
  for (const pedal of [gas, brake]) {
    d.reset(spawn)
    starter.reset()
    const step = (input: Controls) => starter.step(d, input, 1 / 120, true)
    step({ ...idle, steer: 1 })
    assert.equal(d.rpm, 0)
    step(pedal)
    assert.ok(starter.active && !starter.running)
    for (let i = 0; i < 70; i++) step(pedal)
    assert.equal(d.speed, 0)
    assert.equal(d.throttle, 0)
    for (let i = 0; i < 60; i++) step(idle)
    assert.ok(starter.running)
    assert.equal(d.speed, 0)
    assert.equal(d.rpm, 850)
    for (let i = 0; i < 50; i++) step(pedal)
    assert.ok(pedal === gas ? d.speed > 0 : d.speed < 0)
  }
})

test('Juniper starts immediately, stays in direct drive, coasts and reverses', () => {
  const ev = new Drive(spawn, [])
  const start = new AutoStart()
  const shape = { front: 2.364, length: 4.794, width: 1.946, wheelbase: 2.9048 }
  ev.setDimensions({ ...shape, electric: true })
  ev.reset(spawn)
  assert.equal(ev.rpm, 0)
  start.step(ev, gas, 1 / 120, true)
  assert.equal(start.running, true)
  run(ev, gas, 6)
  assert.equal(ev.gear, 1)
  assert.ok(ev.speed > 28 && ev.rpm > 6000)
  const speed = ev.speed
  run(ev, { throttle: 0 }, 1)
  assert.ok(speed - ev.speed > 2)
  run(ev, brake, 5)
  assert.ok(ev.speed < 0 && ev.gear === -1)
  ev.setDimensions(shape)
  ev.reset(spawn)
  assert.equal(ev.electric, false)
  assert.equal(ev.rpm, 850)
})
