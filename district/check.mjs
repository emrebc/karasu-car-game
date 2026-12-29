import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { groundOf } from '../.local/references/opencities/packages/opencities/src/engine/hills.ts'
import { sampleGrid, profile } from './elevation.mjs'
import { labelRoad } from '../src/road-labels.ts'

const read = (name) => readFileSync(new URL('../' + name, import.meta.url))
const digest = (path) => createHash('sha256').update(read(path)).digest('hex')
const load = (file) => JSON.parse(read('play/Yali-Arazi/' + file + '.json'))
const scene = load('scene'),
  styled = load('styled-scene'),
  manifest = load('inventory')
const index = JSON.parse(read('district/map-index.json'))
const grid = JSON.parse(read('district/terrain.json'))
const world = JSON.parse(read('public/world/yali.json'))
const rows = load('road-profiles')
for (const [name, hash] of Object.entries(manifest.inputs)) assert.equal(digest(name), hash, name)
assert.equal(digest('play/Yali-Arazi/scene.json'), manifest.sceneSHA256)
assert.equal(index.revision, manifest.source)
assert.equal(grid.snapshot, world.snapshot)
assert.deepEqual(styled.hills, scene.hills)
assert.equal(scene.hills.steps.length, scene.hills.across ** 2)
assert.equal(manifest.buildings.length, 2486)
assert.equal(scene.buildings.length + scene.parts.length, 2486)
const excluded = new Set(JSON.parse(read('src/promenade.json')).removed)
assert.deepEqual(
  index.buildings.toSorted((a, b) => a[0] - b[0]),
  manifest.buildings.filter(([id]) => !excluded.has(id)).toSorted((a, b) => a[0] - b[0]),
)
assert.equal(index.buildings.length, 2410)
for (const [, kind, i] of index.buildings) assert.ok(scene[kind][i])
// The styled scene converts many plain buildings into parts to carry roof and wall attributes.
const footprints = (s) =>
  [...s.buildings.map((b) => b.slice(2).join(',')), ...s.parts.map((p) => p.slice(10).join(','))].sort()
assert.deepEqual(footprints(scene), footprints(styled))
assert.deepEqual(
  index.roads,
  world.roads.map((r) => r.id),
)
assert.equal(scene.roads.length, 495)
// Boundary clipping splits one OSM way into two separate road records.
const key = (id, length) => [id, Math.round(length * 100)].join('/')
const segments = new Map(rows.map((r) => [key(r.id, r.length), r]))
assert.equal(segments.size, 495)
const height = sampleGrid(grid),
  ground = groundOf(scene.hills)
let maxDiff = 0,
  count = 0
const close = (x, y) => assert.ok(Number.isFinite(x) && Math.abs(x - y) <= 0.00501, x + ' / ' + y)
for (const { id, points } of world.roads.map(labelRoad)) {
  const expected = profile(points, height)
  const row = segments.get(key(id, expected.length))
  close(row.length, expected.length)
  assert.equal(row.samples.length, expected.samples.length)
  assert.equal(row.from, expected.best?.from.d ?? null)
  if (expected.best) close(row.slope, expected.best.slope)
  else assert.equal(row.slope, null)
  for (const [i, [east, north, h, d]] of row.samples.entries()) {
    close(h, expected.samples[i].h)
    close(d, expected.samples[i].d)
    assert.ok(h >= 0 && h <= 5.2)
    // Half-metre coordinates, north positive in OpenCities, south positive in the game.
    const diff = Math.abs(ground(east / 2, -north / 2) - h)
    // One OpenCities vertical step covers rounding plus triangular vs bilinear interpolation.
    assert.ok(diff < 0.1, id + ' / ' + diff)
    maxDiff = Math.max(maxDiff, diff)
    count++
  }
}
assert.equal(count, 7529)
const steepest = rows.filter((r) => r.slope != null).sort((a, b) => Math.abs(b.slope) - Math.abs(a.slope))[0]
assert.deepEqual([steepest.id, steepest.from, steepest.slope], [214781982, 180, 0.8])
assert.ok(grid.stats.shoreMaxM < 0.05)
console.log(count, 'profile samples, maximum OpenCities / game difference (m)', maxDiff.toFixed(3))
