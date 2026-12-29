import test from 'node:test'
import assert from 'node:assert/strict'
import { Drive } from '../src/drive.ts'
import { trafficFlow } from '../src/traffic/simulation.ts'
import { driver, clearance, negotiate, crossingRisk, type Vehicle } from '../life/right-of-way.ts'
import { neighborhood, crossing, sidewalk } from '../life/simulation.ts'
import { crossingRoutes, type CrossingRoute } from '../life/routes/index.ts'
import { readFileSync } from 'node:fs'
import { existsSync } from 'node:fs'

const dt = 1 / 120,
  spec = { front: 2.23, width: 1.84, length: 4.7 }
const stride = (_seed: number, hurry: boolean) => (hurry ? 1.9 : 1.46)
const road: CrossingRoute = {
  id: 103,
  angle: 0,
  halfWidth: 3.8,
  center: [0, 0],
  offset: 0,
  edges: [3.8, 3.8],
  ramps: [false, true],
  refugeSide: -1,
  refuge: true,
  roadId: 1,
  name: 'Test',
  estimated: true,
  points: [
    [-3, -4.6],
    [0, -4.6],
    [0, 4.6],
    [3, 4.6],
  ],
}
const vehicle = (x: number, z: number, speed = 0, sign = 1): Vehicle => ({
  ...spec,
  x,
  z,
  speed,
  dx: sign,
  dz: 0,
})
const player = vehicle(90, 0)
test('crossings wait for both directions, allow a late arrival through, and distinguish a queue from a second lane', () => {
  const front = vehicle(-5, 1.65),
    queue = vehicle(-28, 1.64, 10),
    other = vehicle(18, -1.65, 10, -1)
  assert.equal(negotiate(road, [queue, front], player, false, false).safe, true)
  assert.equal(negotiate(road, [front, other, queue], player, false, false).safe, false)
  assert.equal(negotiate(road, [front, vehicle(-17, -1.65, 8)], player, false, false).safe, false)
  const late = vehicle(-7, 1.5, 16)
  assert.equal(negotiate(road, [late], player, false, true).safe, false)
  assert.equal(late.pedestrianSpeed, undefined)
  assert.equal(negotiate(road, [vehicle(-8, 7, 6)], player, false, false).safe, true)
  assert.equal(negotiate(road, [vehicle(1, 1.6)], player, false, false).safe, false)
})
test('a parked car across the paint never draws the pedestrian into its body', () => {
  const g = crossing(road, stride)
  const parked = vehicle(0, 1.6)
  for (let j = 0; j < 120 * 32; j++) {
    g.tick(dt, false, player, [parked])
    assert.ok(g.people[0].z >= 4.59)
  }
  for (let j = 0; j < 120 * 36; j++) g.tick(dt, false, player, [])
  assert.ok(g.state().passed >= 1)
})
test('an accelerating player keeps full control while the pedestrian clears the lane', () => {
  for (const wet of [false, true]) {
    const origin = { x: -24, z: 1.64, yaw: -Math.PI / 2 }
    const p = new Drive(origin, [])
    const control = new Drive(origin, [])
    const sim = neighborhood([], [road], stride)
    let gap = Infinity,
      escaped = false
    for (let j = 0; j < 120 * 10; j++) {
      const input = { throttle: j >= 120 * 4.5 ? 1 : 0, brake: 0, steer: 0, handbrake: false }
      sim.step(p, spec, [], dt, false, wet ? 2 : 1)
      p.step(input, dt, true)
      control.step(input, dt, true)
      assert.equal(p.speed, control.speed)
      assert.equal(p.x, control.x)
      const [w] = sim.poses(p.x, p.z)
      if (w) {
        gap = Math.min(gap, clearance(driver(p, spec), w.x, w.z))
        escaped ||= w.action === 'hurry' && !!sim.inspect().crossings[0]?.evading
      }
    }
    assert.ok(escaped && gap > 0.6 && p.x > 5, JSON.stringify({ escaped, gap, x: p.x, wet }))
  }
})
test('an occupied crossing clears toward the nearer safe curb, without jumping or reversing the car', () => {
  for (const reverse of [false, true]) {
    for (const approachSide of [true, false]) {
      const g = crossing(road, stride)
      const w = g.people[0]
      const car = new Drive({ x: -22, z: 0, yaw: reverse ? Math.PI / 2 : -Math.PI / 2 }, [])
      for (let j = 0; j < 120 * 14 && w.z > (approachSide ? 0.85 : -0.85); j++) g.tick(dt, false, player, [])
      assert.equal(g.state().leg, 2)
      car.speed = reverse ? -14 : 14
      let minGap = Infinity,
        evaded = false
      for (let j = 0; j < 120 * 4; j++) {
        const v = driver(car, spec)
        const before = w.z
        g.tick(dt, false, v, [v])
        assert.ok(Math.abs(w.z - before) <= 3.66 * dt)
        evaded ||= g.state().evading
        minGap = Math.min(minGap, clearance(v, w.x, w.z))
        assert.equal(v.pedestrianSpeed, undefined)
        car.x += 14 * dt
      }
      assert.ok(evaded && minGap > 0.6)
      assert.equal(g.state().passed, approachSide ? 0 : 1)
      assert.ok(approachSide ? w.z > 4.5 : w.z < -4.5)
    }
  }
})
test('a fast player outside the normal NPC braking range delays entry, departing cars do not', () => {
  const g = crossing(road, stride)
  const fast = vehicle(-104, 1.3, 33)
  for (let j = 0; j < 120 * 7; j++) g.tick(dt, false, fast, [fast])
  assert.equal(g.state().leg, 1)
  assert.equal(fast.pedestrianSpeed, undefined)
  assert.equal(crossingRisk(vehicle(6, 0, 16), g.people[0], road.points[1], 1.2), undefined)
  const away = vehicle(10, 0, 16)
  for (let j = 0; j < 120 * 12; j++) g.tick(dt, false, away, [away])
  assert.equal(g.state().passed, 1)
})
const site = { x: 0, z: 0, k: 0, road: 1, dx: 1, dz: 0, length: 20, seed: 60 }
test('friends meet, take conversational turns, separate and keep step phase continuous', () => {
  const g = sidewalk(site, stride)
  const speaking = new Set<number>()
  let minGap = Infinity,
    maxGap = 0
  for (let i = 0; i < 120 * 28; i++) {
    const [a, b] = g.people
    const old = a.x,
      phase = a.phase
    g.tick(dt, false, player, [])
    minGap = Math.min(minGap, b.x - a.x)
    maxGap = Math.max(maxGap, b.x - a.x)
    for (const p of g.people) if (p.action === 'talk') speaking.add(p.seed)
    assert.ok(Math.abs(a.x - old) < 0.022)
    if (Math.abs(a.x - old) > 0.0001)
      assert.ok(Math.abs(((a.phase - phase + 1) % 1) - Math.abs(a.x - old) / a.step) < 1e-6)
  }
  assert.ok(minGap > 1.3 && maxGap > 17 && speaking.size === 2)
})
test('neighbours keep separate paths through turns and orient toward one another at rest', () => {
  const g = sidewalk(
    {
      ...site,
      path: [
        [-9, 0],
        [0, 1],
        [8, 0],
      ],
      beside: [0, 1.36],
    },
    stride,
  )
  for (let j = 0; j < 120 * 42; j++) {
    g.tick(dt, true, player, [])
    const [a, b] = g.people
    assert.ok(Math.abs(b.x - a.x) < 1e-5 && Math.abs(b.z - a.z - 1.36) < 1e-5)
    assert.ok(a.rain === b.rain)
  }
})
test('every baked crossing can be completed in both directions with a waiting pause and no jump', () => {
  for (const r of crossingRoutes) {
    const g = crossing(r, stride),
      p = g.people[0]
    let waited = 0
    for (let i = 0; i < 120 * 72 && g.state().passed < 2; i++) {
      const { x, z } = p
      g.tick(dt, i > 120 * 32, player, [])
      if (g.state().leg === 1) waited++
      assert.ok(Math.hypot(x - p.x, z - p.z) < 0.021)
    }
    assert.equal(g.state().passed, 2, 'route ' + r.id)
    assert.ok(waited >= 120 * 2.65)
  }
})
const atlas = '.local/atlas/world/yali.json'
test(
  'Doğu Karadeniz Caddesi · a real traffic queue brakes, yields and restarts at crossing 103',
  { skip: !existsSync(atlas) },
  () => {
    const world = JSON.parse(readFileSync(atlas, 'utf8'))
    const flow = trafficFlow(world)
    const p = new Drive({ x: 729.43, z: 196.17, yaw: 1.118139 }, [])
    const sim = neighborhood(
      [],
      crossingRoutes.filter((r) => r.id === 103),
      stride,
    )
    let nearest = Infinity,
      stopped = false,
      passed = false,
      waved = false
    const yielding = new Set<number>()
    for (let i = 0; i < 120 * 26; i++) {
      sim.step(p, spec, flow.cars, dt, false, 1)
      flow.step(p, spec, dt, 2)
      const [w] = sim.poses(p.x, p.z)
      waved ||= w.action === 'wave'
      for (const v of flow.cars) {
        nearest = Math.min(nearest, clearance(v, w.x, w.z))
        if ((v.pedestrianSpeed ?? Infinity) < v.target && v.brake > 0) yielding.add(v.id)
        if (yielding.has(v.id) && v.speed < 0.3) stopped = true
        if (stopped && yielding.has(v.id) && v.x > 758 && v.speed > 2) passed = true
      }
    }
    assert.ok(stopped && passed && waved && nearest > 0.46)
  },
)
