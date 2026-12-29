import assert from 'node:assert/strict'
import test from 'node:test'
import { Drive } from '../src/drive.ts'
import { impactEvents, type Emit } from '../src/impacts/mix.ts'
import { ContactSounds } from '../src/impacts/contact.ts'
import { contact, type Agent } from '../src/traffic/simulation.ts'
const origin = { x: 0, z: 0, yaw: 0 }
const coast = { throttle: 0, brake: 0, steer: 0, handbrake: false }
const spec = { front: 2.2, width: 1.9, length: 4.6 }
function record() {
  const calls: Parameters<Emit>[] = []
  const events = impactEvents((...args) => calls.push(args))
  return { calls, events }
}
test('Wall contacts use normal and transverse speed, not road speed or the decaying rumble signal', () => {
  const wall = (z: number) => ({
    points: [
      [-6, z],
      [6, z],
      [6, z - 0.1],
      [-6, z - 0.1],
    ] as [number, number][],
    height: 2,
  })
  const car = new Drive(origin, [wall(-2.26)])
  car.speed = 12
  car.step(coast, 1 / 120, true)
  assert.ok(car.contacts.velocity > 11.5 && car.contacts.slide < 0.1)
  assert.ok(car.contacts.forward > 0.95 && !car.contacts.car)
  car.contacts.clear()
  assert.equal(car.contacts.velocity, 0)
  assert.ok(car.impact > 11.5)
  car.reset(origin)
  assert.equal(car.impact, 0)
  const side = new Drive(origin, [
    {
      height: 2,
      points: [
        [0.91, -20],
        [0.91, 20],
        [1, 20],
        [1, -20],
      ],
    },
  ])
  side.speed = 12
  side.lateralSpeed = 1
  side.step(coast, 1 / 120, true)
  assert.ok(side.contacts.slide > 11 && side.contacts.scrapeSide > 0.99 && side.contacts.velocity < 2)
})
test('Vehicle strikes use relative speed. Cars touching at matching speeds remain silent', () => {
  const bumper = (speed: number) => {
    const p = new Drive(origin, [])
    p.speed = 14
    const a = { ...spec, x: 0, z: -4.37, dx: 0, dz: -1, speed } as Agent
    assert.ok(contact(p, spec, a))
    return p.contacts
  }
  const { events, calls } = record()
  events(0, bumper(14), true)
  assert.equal(calls.length, 0)
  events(0.1, bumper(10), true)
  assert.deepEqual(
    calls.map((x) => x[0]),
    ['bumper', 'panel', 'dent'],
  )
  events(1, bumper(-5), true)
  assert.ok(calls.some((x) => x[0] === 'collapse'))
})
test('One set of layers per contact. A moving scrape persists and follows the camera', () => {
  const { events, calls } = record(),
    h = new ContactSounds()
  h.collect(1, 0, 1, 0, false)
  h.collect(7, 11, -1, 0, true)
  h.collect(0.6, 1, 1, 0, false)
  events(0, h, true)
  events(0.016, h, true)
  events(0.118, h, true, -1, 0)
  assert.equal(calls.filter((c) => c[0] === 'bumper').length, 1)
  assert.equal(calls.filter((c) => c[0] === 'scratch').length, 1)
  assert.ok(calls.find((c) => c[0] === 'grind')![3] > 0)
  assert.ok(calls[0][3] < 0)
  h.clear()
  h.collect(3, 0, 0, 1, false)
  events(0.42, h, true, 0, 1)
  assert.ok(calls.at(-1)![3] > 0)
  const length = calls.length
  events(1, h, false)
  h.clear()
  events(2, h, true)
  assert.equal(calls.length, length)
})
