/** Independent offline check of the baked render triangles and footpath contract. */
import assert from 'node:assert/strict'
import { wallClearance } from '../../src/city-siting.ts'
import data from '../../.local/atlas/world/yali.json' with { type: 'json' }
import surfaces from '../../.local/atlas/world/surfaces.json' with { type: 'json' }
import promenade from '../../.local/atlas/world/promenade.json' with { type: 'json' }
import detail from '../../src/street-details.json' with { type: 'json' }
import sites from '../../atlas/street/sites.json' with { type: 'json' }
import trees from '../../atlas/trees.json' with { type: 'json' }
import { crossingRoutes, refugeMedian, refugePaving } from './index.ts'

const capsule = ([x, z], [a, b], clearance = 0) => {
  const dx = a - x,
    dz = b - z
  return { x, z, dx, dz, inv: 1 / Math.max(1e-8, dx * dx + dz * dz), clearance, boulevard: false }
}
const edges = (p, closed = false, r = 0) =>
  p.slice(closed ? 0 : 1).map((a, i) => capsule(closed ? p[(i + 1) % p.length] : p[i], a, r))
const length = ([x, z], [a, b]) => Math.hypot(x - a, z - b)
const mixed = ([x, z], [a, b], t) => [x + (a - x) * t, z + (b - z) * t]
const fixed = [
  ...data.buildings.flatMap((b) => edges(b.points, true)),
  ...sites.map(([k, x, z, u, v]) => capsule([x, z], [u, v], [0.57, 0.42, 0.39, 0.31][k])),
  ...[
    [trees, 0.4],
    [detail.bins, 0.42],
    [promenade.benches, 1.12],
    [promenade.stops, 1.95],
  ].flatMap(([points, r]) => points.map((p) => capsule(p, p, r))),
]
const boundary = edges(data.boundary, true)
const axes = data.roads.flatMap((r) => edges(r.points, false, r.width / 2))
const roads = new Map(data.roads.map((r) => [r.id, r]))
const observed = data.features.filter((f) => f.kind === 'crossing')

// Point-in-triangle lookup. Do not reuse the generator's polygon operations.
function index(...sets) {
  const grid = new Map()
  const key = (x, z) => x + z * 65536
  let area = 0
  const centers = []
  for (const [xy, ii] of sets) {
    assert.equal(xy.length % 2, 0)
    assert.equal(ii.length % 3, 0)
    for (let j = 0; j < ii.length; j += 3) {
      const [a, b, c] = [ii[j] * 2, ii[j + 1] * 2, ii[j + 2] * 2]
      const x = xy[a],
        z = xy[a + 1],
        u = xy[b],
        v = xy[b + 1],
        q = xy[c],
        r = xy[c + 1]
      const cross = (u - x) * (r - z) - (v - z) * (q - x)
      assert.ok(Number.isFinite(cross))
      if (Math.abs(cross) < 1e-9) continue
      area += Math.abs(cross) / 2
      centers.push([(x + u + q) / 3, (z + v + r) / 3, Math.abs(cross) / 2])
      const t = { x, z, u: u - x, v: v - z, q: q - x, r: r - z, cross }
      for (let k = Math.floor(Math.min(x, u, q) / 16); k <= Math.floor(Math.max(x, u, q) / 16); k++)
        for (let l = Math.floor(Math.min(z, v, r) / 16); l <= Math.floor(Math.max(z, v, r) / 16); l++) {
          const h = key(k, l)
          if (!grid.has(h)) grid.set(h, [])
          grid.get(h).push(t)
        }
    }
  }
  const has = ([x, z]) =>
    (grid.get(key(Math.floor(x / 16), Math.floor(z / 16))) ?? []).some((t) => {
      const dx = x - t.x,
        dz = z - t.z
      const u = (dx * t.r - dz * t.q) / t.cross,
        v = (dz * t.u - dx * t.v) / t.cross
      return u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001
    })
  return { has, area, centers }
}
const road = index(surfaces.road)
const walk = index(surfaces.walk, surfaces.curb, promenade.walk, promenade.border, refugePaving)
const original = index(surfaces.median),
  grass = index(refugeMedian),
  pads = index(refugePaving)
// Millimetre snapping makes some of the source triangles overlap along
// narrow slivers. The generator also compares the true polygon union to 0.01 m².
assert.ok(Math.abs(original.area - grass.area - pads.area) < 0.25)
for (const [layer, other] of [
  [pads, grass],
  [grass, pads],
]) {
  for (const q of layer.centers)
    if (q[2] > 0.0001) {
      assert.ok(original.has(q), 'Median replacement outside original grass')
      assert.ok(!other.has(q), 'Overlapping grass and paving')
      assert.ok(!road.has(q), 'Median replacement covers asphalt')
    }
}
const saved = []
let shortest = Infinity,
  minWalk = Infinity,
  minAxis = Infinity
let islands = 0,
  mapped = 0
const ids = new Set()
for (const route of crossingRoutes) {
  const { id, center, angle, halfWidth, edges: dist, points, ramps, estimated, roadId, name } = route
  assert.ok(Number.isInteger(id) && !ids.has(id))
  ids.add(id)
  assert.equal(estimated, true)
  assert.deepEqual([...center, angle, halfWidth], surfaces.crossings[id])
  const [x, z] = center,
    c = Math.cos(angle),
    d = Math.sin(angle)
  const way = roads.get(roadId)
  assert.equal(way.name, name)
  assert.ok(Math.abs(way.width / 2 - halfWidth) < 0.08)
  assert.ok(wallClearance(center, center, edges(way.points)) < 0.06)
  const source = observed.find((f) => length(f.points[0], center) < 0.001)
  assert.equal(route.osmId, source?.id)
  if (source) {
    mapped++
    assert.equal(source.roadId, roadId)
  }
  assert.ok(road.has(center))
  assert.equal(points.length, 4)
  const [start, a, b, end] = points
  assert.ok(length(a, b) >= 2 * halfWidth + 1)
  shortest = Math.min(shortest, length(a, b))
  let asphalt = false,
    entries = 0
  // The centreline must meet a single strip of asphalt. This also rejects
  // walks cutting over an unmarked second carriageway or traffic island.
  for (let j = 0; j <= 320; j++) {
    const q = mixed(a, b, j / 320)
    const on = road.has(q)
    if (on && !asphalt) entries++
    asphalt = on
    if (!on) assert.ok(walk.has(q), id + ' crossing leaves paving')
    assert.ok(!grass.has(q), id + ' crossing enters a planted median')
  }
  assert.equal(entries, 1)
  for (const [k, wait, target, sign] of [
    [0, a, start, -1],
    [1, b, end, 1],
  ]) {
    const across = ((wait[1] - z) * c - (wait[0] - x) * d) * sign
    assert.ok(Math.abs(route.offset) + 0.55 < 1.45)
    assert.ok(Math.abs((wait[0] - x) * c + (wait[1] - z) * d - route.offset) < 0.0001)
    assert.ok(across - dist[k] > 0.598)
    assert.ok(Math.abs(dist[k] - halfWidth) < 0.45)
    for (const delta of [-0.02, 0.02]) {
      const t = sign * (dist[k] + delta)
      assert.equal(road.has([x + c * route.offset - d * t, z + d * route.offset + c * t]), delta < 0)
    }
    const ramp = detail.ramps.some(
      ([rx, rz, t]) =>
        Math.abs((rx - x) * c + (rz - z) * d) < 0.16 &&
        Math.abs(sign * ((rz - z) * c - (rx - x) * d) - dist[k]) < 0.4 &&
        Math.cos(t - angle) * sign > 0.995,
    )
    assert.equal(ramps[k], ramp)
    minAxis = Math.min(minAxis, wallClearance(wait, target, axes))
    assert.ok(length(wait, target) > 1.1)
    let touches = false
    for (let j = 0; j <= 40; j++) {
      const q = mixed(wait, target, j / 40)
      for (let h = -1; h < 16; h++) {
        const dr = h < 0 ? 0 : 0.59
        const p = [q[0] + dr * Math.cos((h * Math.PI) / 8), q[1] + dr * Math.sin((h * Math.PI) / 8)]
        assert.ok(!road.has(p) && walk.has(p) && !grass.has(p), id + ' unsafe approach ' + p.join(','))
        if (pads.has(p)) touches = true
      }
    }
    if (touches) assert.equal(sign, route.refugeSide)
  }
  if (route.refuge) islands++
  assert.equal(route.refuge, route.refugeSide !== 0)
  const lines = edges(points)
  for (const [j, p] of points.slice(1).entries()) {
    const room = wallClearance(points[j], p, fixed)
    assert.ok(room > 0.66, id + ' static obstruction ' + room)
    assert.ok(wallClearance(points[j], p, saved) > 1.3)
    assert.ok(wallClearance(points[j], p, boundary) > 0.66)
    minWalk = Math.min(minWalk, room)
  }
  saved.push(...lines)
}
for (const id of [33, 37, 77, 80, 102, 103, 104]) assert.ok(ids.has(id), 'Priority route ' + id + ' missing')
assert.ok(crossingRoutes.length > 75 && islands > 0 && mapped > 0)
assert.ok(minAxis > 0.59)
const spawn = [data.spawn.x, data.spawn.z]
const site = data.places.find((p) => p.name.includes('66 Evler'))
const street = data.roads.filter((r) => r.name === '184. Sokak').flatMap((r) => edges(r.points))
assert.ok(crossingRoutes.some((r) => length(spawn, r.center) < 34))
assert.ok(crossingRoutes.some((r) => length([site.x, site.z], r.center) < 94))
assert.ok(crossingRoutes.some((r) => wallClearance(r.center, r.center, street) < 11))
assert.ok(crossingRoutes.some((r) => r.name === 'Plaj Caddesi' && r.center[1] < 10))
console.log(
  JSON.stringify({
    routes: ids.size,
    islands,
    mapped,
    painted: surfaces.crossings.length,
    shortestCrossing: +shortest.toFixed(3),
    minFixedClearance: +minWalk.toFixed(3),
    minNominalRoadGap: +minAxis.toFixed(3),
    reusedMedianArea: +pads.area.toFixed(2),
  }),
)
