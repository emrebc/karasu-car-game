import { readFileSync } from 'node:fs'
import { directory, landing } from '../src/map/model.ts'
import test from 'node:test'
import assert from 'node:assert/strict'
import { streets, inside } from '../src/navigation.ts'
test('map projection keeps the nearest lane and heading across the north discontinuity', () => {
  const near = streets([
    {
      points: [
        [0, 40],
        [0, -40],
      ],
      width: 7,
      name: 'A',
    },
    {
      points: [
        [220, 300],
        [260, 300],
      ],
      width: 4,
      name: 'B',
    },
  ])
  assert.equal(near(1, 0).onRoad, true)
  assert.equal(near(-6, 0).onRoad, false)
  assert.equal(near(0, 3, 3).yaw, Math.PI)
  assert.equal(near(1050, 720).x, 260)
  assert.equal(near(232, 300).name, 'B')
})
test('district excludes notches and offshore points', () => {
  const ring: [number, number][] = [
    [0, 0],
    [8, 0],
    [8, 8],
    [4, 3],
    [0, 8],
  ]
  assert.ok(inside(1, 1, ring))
  assert.ok(!inside(4, 6, ring))
  assert.ok(!inside(-1, 4, ring))
})
test('camera shortens at the wall behind the car, not the one ahead', async () => {
  const { cameraClearance } = await import('../src/navigation.ts')
  const limit = cameraClearance([
    {
      points: [
        [-5, 4],
        [8, 4],
        [8, 10],
        [-5, 10],
      ],
    },
  ])
  assert.ok(Math.abs(limit(0, 0, 0, 7) - 3.65) < 1e-6)
  assert.equal(limit(0, 0, Math.PI, 7), 7)
  assert.equal(limit(0, 0, Math.PI / 2, 7), 7)
})

test('one-way map destinations retain the recorded direction even when reversing', () => {
  const road = streets([
    {
      id: 133,
      name: 'A',
      points: [
        [0, 0],
        [0, -100],
      ],
      width: 7,
      oneway: true,
    },
  ])
  const hit = road(0, -50, Math.PI)
  assert.ok(Math.abs(hit.yaw) < 1e-6)
  assert.equal(hit.roadId, 133)
})
test('camera extension is damped and independent of refresh rate; walls still stop it immediately', async () => {
  const { followDistance } = await import('../src/navigation.ts')
  assert.equal(followDistance(6, 1, 0.017), 1)
  const a = followDistance(1, 6, 1 / 30)
  const b = followDistance(followDistance(1, 6, 1 / 60), 6, 1 / 60)
  assert.ok(Math.abs(a - b) < 1e-8 && a > 1 && a < 2)
})

test('All mapped search targets have a landing on a road within the district', () => {
  const w = JSON.parse(readFileSync('public/world/yali.json', 'utf8'))
  const valid = (x: number, z: number) =>
    inside(x, z, w.boundary) && !inside(x, z, [...w.coast, [4500, -4500], [-4500, -4500]])
  const near = streets(w.roads)
  const targets = directory(w.roads, w.buildings, w.places, []).find('')
  assert.ok(targets.length >= 300)
  for (const { spot, title } of targets) {
    assert.ok(spot)
    for (const yaw of [0, Math.PI]) {
      const point = landing(spot, yaw, near, w.roads, valid)
      assert.ok(point && valid(point.x, point.z), title)
      assert.ok(near(point.x, point.z, point.yaw).distance < 0.01, title)
      if (spot.road) assert.equal(point.name, title)
      else assert.ok(point.distance <= 85, title)
    }
  }
})
