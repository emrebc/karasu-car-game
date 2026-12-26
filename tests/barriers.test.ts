import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { barrierRuns, barrierWalls } from '../src/barriers.ts'
import { Drive } from '../src/drive.ts'
import { inside } from '../src/navigation.ts'

type Point = [number, number]
const district: Parameters<typeof barrierRuns>[0] = JSON.parse(
  readFileSync(new URL('../public/world/yali.json', import.meta.url), 'utf8'),
)
const runs = barrierRuns(district)
const walls = barrierWalls(runs)

test('all Yalı road centreline crossings lie within a physical barrier, including re-entries', () => {
  let crossings = 0
  for (const { points } of district.roads) {
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        dx = points[i][0] - x,
        dz = points[i][1] - z
      for (const [j, [u, v]] of district.boundary.entries()) {
        const [a, b] = district.boundary.at(j - 1)!,
          ex = u - a,
          ez = v - b
        const det = dx * ez - dz * ex
        if (Math.abs(det) < 1e-9) continue
        const s = ((a - x) * ez - (b - z) * ex) / det,
          t = ((a - x) * dz - (b - z) * dx) / det
        if (s < 0 || s > 1 || t < 0 || t > 1) continue
        const px = x + s * dx,
          pz = z + s * dz
        assert.ok(
          walls.some((w) => inside(px, pz, w.points)),
          'Missing barrier at ' + [px, pz],
        )
        crossings++
      }
    }
  }
  assert.equal(crossings, 50)
})

test('district barriers stop high-speed impacts from inside the map at 120 Hz', () => {
  for (const { x, z, dx, dz, length } of runs) {
    const cx = x + (dx * length) / 2,
      cz = z + (dz * length) / 2
    const car = new Drive({ x: cx - dz * 8, z: cz + dx * 8, yaw: Math.atan2(-dz, dx) }, walls)
    car.speed = 78
    let peak = 0
    for (let i = 0; i < 24; i++) {
      car.step({ throttle: 1, brake: 0, handbrake: false, steer: 0 }, 1 / 120, true)
      peak = Math.max(peak, car.impact)
      assert.ok((car.x - cx) * -dz + (car.z - cz) * dx > 2, 'Crossed barrier ' + [cx, cz])
    }
    assert.ok(peak > 0)
  }
})

test('reversed boundary, adjacent exits and duplicated nodes preserve shoulders and leave interior roads open', () => {
  const boundary: Point[] = [
    [0, 0],
    [40, 0],
    [40, 40],
    [0, 40],
  ]
  const roads = [
    {
      points: [
        [10, -10],
        [10, 20],
        [10, 20],
      ] as Point[],
      width: 6,
    },
    {
      points: [
        [16, 20],
        [16, -10],
      ] as Point[],
      width: 6,
    },
    {
      points: [
        [25, 20],
        [25, 8],
      ] as Point[],
      width: 6,
    },
  ]
  for (const ring of [boundary, [...boundary].reverse()]) {
    const runs = barrierRuns({ roads, boundary: ring })
    assert.equal(runs.length, 1)
    assert.equal(runs[0].signs.length, 2)
    const [wall] = barrierWalls(runs)
    for (const x of [7, 10, 13, 16, 19]) assert.ok(inside(x, 0, wall.points))
    assert.ok(!inside(25, 0, wall.points))
    assert.ok(!inside(10, 8, wall.points))
  }
})
