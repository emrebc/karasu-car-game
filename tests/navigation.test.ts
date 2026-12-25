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
