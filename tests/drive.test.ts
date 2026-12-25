import test from 'node:test'
import assert from 'node:assert/strict'
import { Drive, type Controls } from '../src/drive.ts'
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
