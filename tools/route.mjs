import { models } from '../src/car.ts'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { inside, streets } from '../src/navigation.ts'
import { verifyClearance } from './gis/check-clearance.mjs'
import { Drive } from '../src/drive.ts'
const location = process.argv.includes('--coast')
  ? '../.local/coast/portable/world/'
  : process.argv.includes('--atlas') ? '../.local/atlas/world/' : '../public/world/'
const read = (name) => JSON.parse(readFileSync(new URL(location + name + '.json', import.meta.url)))
const { roads, buildings, spawn, boundary, coast } = read('yali')
const surface = read('surfaces')
const near = streets(roads)
let meters = 0
for (const { points, width } of roads) {
  assert.ok(width > 0 && points.length > 1)
  for (let i = 1; i < points.length; i++) {
    const [x, z] = points[i],
      [u, v] = points[i - 1]
    const distance = Math.hypot(x - u, z - v)
    assert.ok(Number.isFinite(distance))
    meters += distance
    assert.ok(near((x + u) / 2, (z + v) / 2).distance < 0.001)
  }
}
for (const b of buildings) {
  assert.ok(b.height > 0 && b.points.length >= 3 && b.points.flat().every(Number.isFinite))
}
for (const field of ['ground', 'outside', 'grass', 'sand', 'road', 'walk', 'curb', 'median']) {
  const [vertices, indices] = surface[field]
  assert.ok(vertices.length > 0 && vertices.every(Number.isFinite))
  assert.ok(
    indices.length % 3 === 0 &&
      indices.every((i) => Number.isInteger(i) && i >= 0 && i < vertices.length / 2),
  )
}
assert.ok(inside(spawn.x, spawn.z, boundary) && coast.length > 5)
const sim = new Drive(spawn, buildings)
for (let i = 0; i < 600; i++) {
  const n = near(sim.x, sim.z, sim.yaw)
  assert.ok(n.onRoad && inside(sim.x, sim.z, boundary), 'Spawn alignment')
  sim.step({ throttle: 1, steer: 0, brake: 0, handbrake: false }, 1 / 120, n.onRoad)
}
assert.ok(sim.speed > 20)
console.log({
  clearance: verifyClearance(roads, [...buildings, ...surface.skyline], surface, models),
  roadSegments: roads.length,
  km: meters / 1000,
  buildings: buildings.length,
  microsoft: buildings.filter((b) => b.source?.endsWith('Microsoft')).length,
  estimated: buildings.filter((b) => b.estimated).length,
  spawn: near(spawn.x, spawn.z, spawn.yaw),
})
