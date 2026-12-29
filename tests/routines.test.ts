import test from 'node:test'
import assert from 'node:assert/strict'
import { outing, localHour, schedule, dayOff } from '../life/routines.ts'
import { clearance, protect, type Vehicle } from '../life/right-of-way.ts'
import { type WalkPoint } from '../life/routes/index.ts'

const dt = 1 / 120,
  stride = () => 1.36
const route: WalkPoint[] = [
  [-15, 0],
  [0, 0],
  [15, 2],
]
const away: Vehicle = { dx: 1, dz: 0, x: 200, z: 200, speed: 0, length: 4.8, width: 1.85 }
const gap = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z)
test('Family members wait together and stay on their assigned side through both turns', () => {
  for (const side of [undefined, [0, 1.15] as WalkPoint]) {
    const g = outing('family', 14, route, stride, 0.115, side)
    const [adult, child] = g.people
    assert.equal(child.child, true)
    let talk = false,
      left = false,
      right = false
    for (let j = 0; j < 120 * 72; j++) {
      g.tick(dt, false, away, [away], 9)
      const dist = gap(adult, child)
      assert.ok(dist > 0.91 && dist < 1.52, String(dist))
      assert.ok(child.speed < 1.711)
      talk ||= adult.action === 'talk' && child.speed < 0.05
      left ||= adult.speed > 0.6 && Math.sin(adult.yaw) < -0.8
      right ||= adult.speed > 0.6 && Math.sin(adult.yaw) > 0.8
    }
    assert.ok(talk && left && right)
  }
})
test('Both dogs pause to sniff while their walker waits, resume without being pulled off the path', () => {
  const breeds = new Set<number>()
  for (let seed = 1; seed <= 6; seed++) {
    const g = outing('pet', seed, route, stride),
      owner = g.people[0],
      pet = owner.pet!
    let pause = false,
      resume = false
    breeds.add(pet.breed)
    for (let j = 0; j < 120 * 50; j++) {
      g.tick(dt, false, away, [], 8)
      assert.ok(gap(pet, owner) < 1.46 && gap(pet, owner) > 0.81)
      pause ||= pet.sniff > 0.9 && owner.speed < 0.01
      resume ||= pause && pet.effort > 0.9 && owner.speed > 0.8
    }
    assert.ok(pause && resume)
  }
  assert.equal(breeds.size, 2)
})
test('A bike slows for a blocking car and its wheel rolls with distance, including the stop', () => {
  const g = outing(
      'ride',
      16,
      [
        [-120, 0],
        [120, 0],
      ],
      stride,
    ),
    rider = g.people[0]
  for (let j = 0; j < 480; j++) g.tick(dt, false, away, [], 8)
  assert.ok(rider.speed > 4)
  const sign = Math.sign(Math.sin(rider.yaw))
  const car = { ...away, x: rider.x + sign * 9, z: 0 }
  let decel = false,
    stopped = false
  for (let j = 0; j < 500; j++) {
    const x = rider.x,
      theta = rider.wheel!
    g.tick(dt, false, away, [car], 8)
    const actual = (rider.wheel! - theta + 2 * Math.PI) % (2 * Math.PI)
    assert.ok(Math.abs(0.345 * actual - Math.abs(rider.x - x)) < 1e-8)
    assert.ok(clearance(car, rider.x, rider.z) >= 1)
    decel ||= rider.speed > 1.4 && rider.speed < 2.6
    if (rider.speed < 0.001) {
      stopped = true
      break
    }
  }
  assert.ok(decel && stopped)
  for (let i = 0; i < 180; i++) g.tick(dt, false, away, [], 8)
  assert.ok(rider.speed > 2)
  const npc = { ...away, x: rider.x - sign * 4, z: 0, dx: sign, speed: 5 }
  protect(npc, rider)
  assert.equal(npc.pedestrianSpeed, 0)
})
test('Local time changes trips, visible props, pace and overnight activity', () => {
  assert.equal(localHour(270, false), 11)
  assert.equal(localHour(360, true), 0)
  assert.equal(dayOff('family', true, 0, 3), true)
  const jog = outing('jog', 41, route, stride)
  const shopping = outing('errand', 1, route, stride)
  const run = (h: number) => {
    for (let t = 0; t < 180; t++) for (const g of [jog, shopping]) g.tick(dt, false, away, [], h)
    assert.equal(jog.people[0].routine, schedule('jog', h, 41))
    return jog.people[0].speed
  }
  const morning = run(8)
  assert.equal(shopping.people[0].bag, false)
  assert.ok(run(12) < morning)
  assert.equal(shopping.people[0].bag, true)
})
