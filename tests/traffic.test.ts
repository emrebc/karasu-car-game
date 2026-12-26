import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import test from 'node:test'
import { Drive } from '../src/drive.ts'
import { streets, inside } from '../src/navigation.ts'
import { makeNetwork, type Network } from '../src/traffic/network.ts'
import { trafficFlow, contact, visibility, visibilityLimit, capacity } from '../src/traffic/simulation.ts'

const world: Network & { spawn: { x: number; z: number; yaw: number } } = JSON.parse(
  readFileSync(new URL('../public/world/yali.json', import.meta.url), 'utf8'),
)
const spec = { length: 4.676, width: 1.899, front: 2.25 }
const dt = 1 / 120

test('lane paths stay on pavement and inside the district, including junctions', () => {
  const near = streets(world.roads)
  const lanes = new Set(makeNetwork(world).map((s) => s.lane))
  assert.ok(lanes.size > 1000)
  const sea: [number, number][] = [...world.coast, [4500, -4500], [-4500, -4500]]
  for (const lane of lanes) {
    assert.ok(lane.exits.length)
    for (const { lane: next, points } of lane.exits) {
      lanes.add(next)
      for (const [x, z] of points) {
        assert.ok(inside(x, z, world.boundary))
        assert.ok(!inside(x, z, sea))
        assert.ok(near(x, z).onRoad)
      }
    }
  }
})
test('three traffic densities respect spawn clearance and reset at teleport', () => {
  const player = new Drive(world.spawn, [])
  const traffic = trafficFlow(world)
  for (const [level, count] of [10, 22, 38].entries()) {
    traffic.step(player, spec, dt, level)
    assert.equal(traffic.cars.length, count)
    for (const c of traffic.cars) assert.ok(Math.hypot(c.x - player.x, c.z - player.z) > 31)
  }
  traffic.reset()
  assert.equal(traffic.cars.length, 0)
  player.reset({ x: 221, z: 67, yaw: 0 })
  traffic.step(player, spec, dt, 1)
  for (const c of traffic.cars) assert.ok(Math.hypot(c.x - player.x, c.z - player.z) > 31)
})
test('a rear-end collision transfers momentum without carrying the other car out of its lane', () => {
  const player = new Drive(world.spawn, [])
  const traffic = trafficFlow(world)
  traffic.step(player, spec, dt, 1)
  const other = traffic.cars[0]
  const gap = spec.front + other.length / 2 - 0.24
  player.reset({
    x: other.x - other.dx * gap,
    z: other.z - other.dz * gap,
    yaw: Math.atan2(-other.dx, -other.dz),
  })
  const initial = other.speed
  player.speed = 20
  assert.equal(contact(player, spec, other), true)
  assert.ok(player.speed < 20 && player.impact > 1)
  assert.ok(other.speed > initial && other.brake > 0)
  assert.ok(Math.hypot(other.x - player.x, other.z - player.z) >= gap + 0.23)
})
test('normal traffic leaves the passing lane clear for a straight start', () => {
  const p = new Drive(world.spawn, [])
  const traffic = trafficFlow(world)
  for (let i = 0; i < 500; i++) {
    p.step({ throttle: 1, brake: 0, steer: 0, handbrake: false }, dt, true)
    traffic.step(p, spec, dt, 1)
  }
  assert.ok(p.speed > 20)
  assert.equal(traffic.stats.impacts, 0)
})
test('heavy traffic continues through the roundabout without stacking vehicles', () => {
  const p = new Drive({ x: 221, z: 67, yaw: 0 }, [])
  const traffic = trafficFlow(world)
  let crossed = 0
  for (let i = 0; i < 120 * 45; i++) {
    traffic.step(p, spec, dt, 2)
    if (i % 60 === 0) {
      for (const a of traffic.cars) {
        if (a.lane.ring && a.speed > 2) crossed++
        assert.ok(Math.abs(Math.hypot(a.dx, a.dz) - 1) < 0.001)
        for (const b of traffic.cars) if (a.id < b.id) assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.65)
      }
    }
  }
  assert.ok(crossed > 15)
})

test('Moving the simulation window and lowering density never recycles visible cars', () => {
  const player = new Drive(world.spawn, [])
  const traffic = trafficFlow(world)
  const alpha = (a: { x: number; z: number }) => visibility(Math.hypot(a.x - player.x, a.z - player.z))
  let previous = new Map<number, number>()
  let added = 0,
    removed = 0
  for (let i = 0; i < 120 * 27; i++) {
    player.x = world.spawn.x - i * dt * 30
    // Track parallel to the road from the beach. Avoid forced vehicle penetrations.
    player.z = world.spawn.z - 65 - i * dt * 13.2
    traffic.step(player, spec, dt, i < 120 * 14 ? 2 : 0)
    assert.ok(traffic.cars.length <= capacity)
    const current = new Map(traffic.cars.map((a) => [a.id, alpha(a)]))
    if (i > 0) {
      for (const [id, v] of current) {
        if (!previous.has(id)) {
          added++
          assert.equal(v, 0)
        } else assert.ok(Math.abs(v - previous.get(id)!) < 0.013)
      }
      for (const [id, v] of previous)
        if (!current.has(id)) {
          removed++
          assert.equal(v, 0)
        }
    }
    previous = current
  }
  assert.ok(added > 10 && removed > 10)
  assert.equal(visibility(visibilityLimit), 0)
  assert.equal(visibility(190), 1)
})

test('through traffic clears the junction before a conflicting turn without either car reversing', () => {
  const p = new Drive({ x: 50, z: 220, yaw: 0 }, [])
  const traffic = trafficFlow(world)
  traffic.step(p, spec, dt, 2)
  // Actual perpendicular approaches to the junction near (113, 61).
  // The turning vehicle has the smaller ID; a pure ID tie-break is unsafe.
  const at = (x: number, z: number) => {
    const car = traffic.cars.find((a) => Math.hypot(a.x - x, a.z - z) < 0.5)
    assert.ok(car)
    return car
  }
  const turning = at(109.46, 73.65),
    straight = at(99.73, 55.74)
  const direct = (a: typeof turning) => a.lane.dx * a.turn.lane.dx + a.lane.dz * a.turn.lane.dz
  assert.ok(direct(straight) > 0.95 && direct(turning) < 0.1)
  const turnLane = turning.turn.lane,
    exitLane = straight.turn.lane
  let through = false,
    turned = false
  for (let i = 0; i < 10 * 120; i++) {
    traffic.step(p, spec, dt, 2)
    if (straight.lane === exitLane) through = true
    if (turning.lane === turnLane) {
      assert.ok(through)
      turned = true
    }
    assert.equal(straight.yieldFor + turning.yieldFor, 0)
    assert.ok(Math.hypot(straight.x - turning.x, straight.z - turning.z) > 3.4)
  }
  assert.ok(through && turned)
  assert.ok(straight.travel > 35 && turning.travel > 27)
})

test('four-way stops and crossing queues release without a stationary cycle', () => {
  for (const [x, z] of [
    [-200, -239],
    [680, 141],
    [1410, 512],
    [820, 390],
    [-1190, -649],
  ]) {
    const p = new Drive({ x, z, yaw: 0 }, [])
    const traffic = trafficFlow(world)
    const idle = new Map<number, { x: number; z: number; step: number }>()
    for (let i = 0; i < 100 * 120; i++) {
      traffic.step(p, spec, dt, 2)
      if (i % 60) continue
      for (const a of traffic.cars) {
        const last = idle.get(a.id)
        if (!last || Math.hypot(last.x - a.x, last.z - a.z) > 2) idle.set(a.id, { x: a.x, z: a.z, step: i })
        else assert.ok((i - last.step) * dt < 24, 'Stalled vehicle ' + a.id + ' near ' + x + ',' + z)
      }
    }
  }
})
