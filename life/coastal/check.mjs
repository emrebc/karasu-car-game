// Check continuous clearance against game objects independently of GEOS.
import assert from 'node:assert/strict'
import { wallClearance } from '../../src/city-siting.ts'
import { curbHeight } from '../../src/curbs.ts'
import world from '../../.local/atlas/world/yali.json' with { type: 'json' }
import surface from '../../.local/atlas/world/surfaces.json' with { type: 'json' }
import beach from '../../.local/atlas/world/promenade.json' with { type: 'json' }
import runtime from '../../.local/life/obstacles.json' with { type: 'json' }
import sites from '../../atlas/street/sites.json' with { type: 'json' }
import { crossingRoutes } from '../routes/index.ts'
import { corridors, corridorSource, doubles } from './index.ts'

function capsule([x, z], [u, v], clearance) {
  const dx = u - x,
    dz = v - z
  return { x, z, dx, dz, inv: 1 / Math.max(dx * dx + dz * dz, 1e-9), clearance, boulevard: false }
}
const path = (points, r) => points.slice(1).map((p, i) => capsule(points[i], p, r))
const ring = (points, r) => path([...points, points[0]], r)
const fixed = [
  ...world.buildings.flatMap((o) => ring(o.points, 0.24)),
  ...runtime.objects.flatMap(([k, p]) => ring(p, k === 'prop' ? 0.08 : 0.24)),
  ...runtime.trees.map((p) => capsule(p, p, 0.4)),
  ...sites
    .filter(([k]) => k > 0)
    .map(([k, x, z, u, v]) => capsule([x, z], [u, v], [0, 0.42, 0.39, 0.31][k] + 0.15)),
  ...world.roads.flatMap((r) => path(r.points, r.width / 2 + 0.13)),
  ...crossingRoutes.flatMap((r) => path(r.points, 0.68)),
  ...ring(world.boundary, 0),
]

// Test centre and edge samples against the original render triangles.
const paving = new Map()
const cell = (x, z) => Math.floor(x / 12) + Math.floor(z / 12) * 65536
for (const [xy, ix] of [surface.walk, beach.walk, beach.border]) {
  for (let i = 0; i < ix.length; i += 3) {
    const [[x, z], [u, v], [a, b]] = ix.slice(i, i + 3).map((k) => [xy[2 * k], xy[2 * k + 1]])
    const dx = u - x,
      dz = v - z,
      ux = a - x,
      uz = b - z,
      det = dx * uz - dz * ux
    if (Math.abs(det) < 1e-9) continue
    const tri = { x, z, dx, dz, ux, uz, det }
    for (let p = Math.floor(Math.min(x, u, a) / 12); p <= Math.floor(Math.max(x, u, a) / 12); p++)
      for (let q = Math.floor(Math.min(z, v, b) / 12); q <= Math.floor(Math.max(z, v, b) / 12); q++) {
        const key = p + q * 65536
        if (!paving.has(key)) paving.set(key, [])
        paving.get(key).push(tri)
      }
  }
}
function onPaving(x, z) {
  return (paving.get(cell(x, z)) ?? []).some((t) => {
    const a = x - t.x,
      b = z - t.z
    const u = (a * t.uz - b * t.ux) / t.det,
      v = (b * t.dx - a * t.dz) / t.det
    return u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001
  })
}
const used = [],
  ids = new Set()
let staticGap = Infinity,
  pairGap = Infinity,
  nearestBike = Infinity,
  nearestRun = Infinity,
  total = 0
const spawn = [world.spawn.x, world.spawn.z]
assert.ok(corridorSource.estimated)
for (const item of corridors) {
  const { id, points, y, length, width } = item
  assert.ok(!ids.has(id))
  ids.add(id)
  assert.equal(y, curbHeight)
  const r = width * 0.5
  assert.ok(r >= 0.58 && length >= 35)
  const segments = path(points, r)
  const nearby = fixed.filter(
    (o) =>
      Math.hypot(o.x - points[0][0], o.z - points[0][1]) < length + o.clearance + Math.hypot(o.dx, o.dz) + 4,
  )
  let measured = 0
  for (let i = 0; i < segments.length; i++) {
    const { x, z, dx, dz } = segments[i]
    const span = Math.hypot(dx, dz)
    assert.ok(span > 0 && span <= 12)
    measured += span
    const fixedRoom = wallClearance(points[i], points[i + 1], nearby) - r
    const otherRoom = wallClearance(points[i], points[i + 1], used) - r
    assert.ok(fixedRoom >= 0, 'Obstacle on corridor ' + id + ' gap ' + fixedRoom)
    assert.ok(otherRoom >= 0.15, 'Nearest route to ' + id + ' gap ' + otherRoom)
    staticGap = Math.min(staticGap, fixedRoom)
    pairGap = Math.min(pairGap, otherRoom)
    const n = Math.ceil(span / 0.4)
    for (let j = 0; j <= n; j++) {
      const ax = x + dx * (j / n),
        az = z + dz * (j / n)
      for (const shift of [-r, 0, r])
        assert.ok(onPaving(ax + (shift * dz) / span, az - (shift * dx) / span), 'Off paving ' + id)
      const delta = Math.hypot(ax - spawn[0], az - spawn[1])
      if (width >= 1.7) nearestBike = Math.min(nearestBike, delta)
      else nearestRun = Math.min(nearestRun, delta)
    }
  }
  assert.ok(Math.abs(measured - length) < 0.0001)
  total += measured
  used.push(...segments)
}
const bikes = corridors.filter((c) => c.width >= 1.7)
assert.ok(corridors.length >= 30 && bikes.length >= 30 && nearestBike < 20 && nearestRun < 20)
console.log({
  corridors: corridors.length,
  bikeWidth: bikes.length,
  metres: Math.round(total),
  staticGap,
  pairGap,
  nearestBike,
  nearestRun,
})
const pairPaths = []
let pairStatic = Infinity,
  pairRoute = Infinity
for (const {
  id,
  points,
  beside: [dx, dz],
} of doubles) {
  const gap = Math.hypot(dx, dz)
  assert.ok(gap >= 1.15 && gap <= 1.36)
  const [x, z] = points[0],
    [u, v] = points.at(-1)
  assert.ok(Math.hypot(u - x, v - z) >= 13)
  const nearby = fixed.filter(
    (o) => Math.hypot(o.x - x, o.z - z) < Math.hypot(u - x, v - z) + o.clearance + Math.hypot(o.dx, o.dz) + 5,
  )
  for (const shift of [0, 0.5, 1]) {
    const next = points.map(([a, b]) => [a + shift * dx, b + shift * dz])
    for (const [j, p] of next.slice(1).entries()) {
      const a = next[j]
      const f = wallClearance(a, p, nearby)
      const g = wallClearance(a, p, used)
      assert.ok(f >= 0.57, 'Fixed collision ' + id + ' ' + f)
      assert.ok(g >= 0.7, 'Overlap with existing corridor ' + id + ' ' + g)
      assert.ok(wallClearance(a, p, pairPaths) >= 1.2)
      pairStatic = Math.min(pairStatic, f)
      pairRoute = Math.min(pairRoute, g)
      for (let k = 0; k <= 20; k++)
        for (let side = 0; side < 12; side++)
          assert.ok(
            onPaving(
              a[0] + ((p[0] - a[0]) * k) / 20 + 0.5 * Math.cos((side * Math.PI) / 6),
              a[1] + ((p[1] - a[1]) * k) / 20 + 0.5 * Math.sin((side * Math.PI) / 6),
            ),
            'Family outside paving ' + id,
          )
    }
  }
  pairPaths.push(
    ...path(points, 0.57),
    ...path(
      points.map(([a, b]) => [a + dx, b + dz]),
      0.57,
    ),
  )
}
assert.ok(doubles.length >= 22)
console.log({ doubleRoutes: doubles.length, pairStatic, pairRoute })
