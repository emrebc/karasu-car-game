// Run with node district/arch-check.mjs. Uses the same in-memory world as the
// street renderer, but needs neither WebGL nor a browser.
import assert from 'node:assert/strict'
import { Group } from 'three'
import { pathAhead } from '../src/lookahead.ts'
import base from '../public/world/yali.json' with { type: 'json' }
import shoreline from '../src/promenade.json' with { type: 'json' }
import extra from '../src/map/street184.json' with { type: 'json' }
import research from '../src/map/yali-research.json' with { type: 'json' }
import { labelRoad } from '../src/road-labels.ts'
import { surveyedBuilding, surveyedPlace } from '../src/map/survey.ts'
import { wallClearance } from '../src/city-siting.ts'
import { east66, west66, gate66 } from '../src/site66.ts'
import { addArchitecture } from '../pilot184/architecture.ts'
import { districtDetails } from './architecture.ts'
import { planDistrict } from './arch-plan.ts'
import { builders } from './decor.ts'

const removed = new Set(shoreline.removed)
const world = {
  buildings: base.buildings
    .concat(extra)
    .filter((b) => !removed.has(b.id))
    .map(surveyedBuilding),
  places: base.places
    .filter((p) => !removed.has(p.buildingId))
    .concat(research)
    .map(surveyedPlace),
  roads: base.roads.map(labelRoad),
  coast: base.coast,
}
const segments = world.roads.flatMap(({ points, width }) =>
  points.slice(1).map(([u, v], j) => {
    const [x, z] = points[j],
      dx = u - x,
      dz = v - z
    return { x, z, u, v, dx, dz, clearance: width / 2, inv: 1 / Math.max(1e-10, dx * dx + dz * dz) }
  }),
)
const { sites, roadsNear } = planDistrict(world)
const plans = new Map(sites.map((s) => [s.house.id, s]))
assert.equal(plans.size, sites.length)
assert.equal(sites.filter((s) => s.custom).length, 2)
assert.equal(sites.length, 2398)
assert.equal(world.buildings.length, 2410)
let nearest = Infinity,
  ground = Infinity,
  triangleCount = 0
for (const site of sites) {
  const group = new Group()
  const { id } = site.house
  if (site.custom) addArchitecture(group, [site.house])
  else {
    const b = builders()
    b.add(site, roadsNear(site))
    b.body.finish(group, 'matte', 0.86, 0.02)
    b.metal.finish(group, 'metal', 0.55, 0.26)
  }
  assert.ok(group.children.length > 0, 'Boş mimari katman ' + id)
  for (const { geometry: g, material } of group.children) {
    const pos = g.attributes.position.array,
      normals = g.attributes.normal.array,
      indices = g.index.array
    assert.ok(pos.every(Number.isFinite) && normals.every(Number.isFinite), 'Geçersiz geometri ' + id)
    for (let i = 0; i < normals.length; i += 3) {
      const n = normals[i] ** 2 + normals[i + 1] ** 2 + normals[i + 2] ** 2
      if (Math.abs(n - 1) > 0.001) throw Error('Geçersiz normal ' + id + ' ' + n)
    }
    g.computeBoundingBox()
    const { min, max } = g.boundingBox
    const close = segments.filter(
      ({ x, z, u, v, clearance: r }) =>
        Math.min(x, u) - r < max.x + 1 &&
        Math.max(x, u) + r > min.x - 1 &&
        Math.min(z, v) - r < max.z + 1 &&
        Math.max(z, v) + r > min.z - 1,
    )
    triangleCount += indices.length / 3
    for (let i = 0; i < indices.length; i++) {
      const a = indices[i] * 3,
        b = indices[i % 3 === 2 ? i - 2 : i + 1] * 3
      if (a >= pos.length) throw Error('Geçersiz yüzey ' + id)
      if (!close.length) continue
      const d = wallClearance([pos[a], pos[a + 2]], [pos[b], pos[b + 2]], close)
      if (d < 0.01) throw Error('Yola taşan geometri ' + id)
      nearest = Math.min(nearest, d)
      if (Math.min(pos[a + 1], pos[b + 1]) < 2) ground = Math.min(ground, d)
    }
    g.dispose()
    material.dispose()
  }
}

const parent = new Group()
const update = districtDetails(parent, world)
assert.equal(parent.children.length, 0)
let maxVisible = 0,
  maxTriangles = 0,
  maxMeshes = 0
function checkActive(x, z) {
  const ids = parent.children.flatMap((t) => t.userData.buildings)
  const meshes = parent.children.flatMap((t) => t.children)
  maxVisible = Math.max(maxVisible, ids.length)
  maxTriangles = Math.max(
    maxTriangles,
    meshes.reduce((a, m) => a + m.geometry.index.count / 3, 0),
  )
  maxMeshes = Math.max(maxMeshes, meshes.length)
  assert.ok(ids.length <= 100)
  assert.equal(new Set(ids).size, ids.length)
  for (const id of ids) {
    const s = plans.get(id)
    assert.ok(Math.hypot(s.x - x, s.z - z) < 156, 'Uzak bina yüklü ' + id)
  }
  return new Set(ids)
}
const locations = [
  [gate66.x, gate66.z],
  [base.spawn.x, base.spawn.z],
  [-1525, -34],
  [1264, 721],
  [-123, 207],
  [1782, 1075],
]
for (const [x, z] of locations) {
  update(x, z, true)
  const ids = checkActive(x, z)
  assert.ok(ids.size > 0)
  for (const site of sites) {
    if (Math.hypot(site.x - x, site.z - z) < 60) assert.ok(ids.has(site.house.id))
  }
  if (x === gate66.x) assert.ok(ids.has(west66) && ids.has(east66))
  const current = [...parent.children]
  update(x, z)
  assert.ok(parent.children.every((t, i) => t === current[i]))
  const unavailable = new Set()
  parent.traverse((m) => {
    if (!m.isMesh) return
    unavailable.add(m.geometry)
    m.geometry.addEventListener('dispose', () => unavailable.delete(m.geometry))
  })
  update(6500, 6500, true)
  assert.equal(parent.children.length, 0)
  assert.equal(unavailable.size, 0)
  for (let j = 0; j < 150; j++) update(x, z)
  assert.deepEqual(checkActive(x, z), ids)
}
for (let k = 0; k < 240; k++) {
  const x = gate66.x + k * 0.8,
    z = gate66.z + k * 0.4
  update(x, z)
  checkActive(x, z)
}
// Accelerate past the pilot, then reverse. No empty near-field gaps, no
// duplicate rows and no retained geometry after a far teleport.
let aheadOnly = 0
for (const sign of [1,-1]) {
  const path = pathAhead({speed: sign * 41, yaw: Math.PI / 2, lateralSpeed: 0})
  const z = gate66.z
  update(gate66.x + sign * 185,z,true)
  for (let k = 0; k <= 370; k++) {
    const x = gate66.x + sign * (185-k)
    update(x,z,false,path)
    const ids = parent.children.flatMap(t => t.userData.buildings)
    assert.equal(ids.length,new Set(ids).size)
    assert(ids.length <= 136)
    const visible = new Set(parent.children.filter(t => t.visible).flatMap(t => t.userData.buildings))
    if (visible.size < ids.length) aheadOnly++
    if (Math.abs(x-gate66.x)<45) assert(visible.has(west66) && visible.has(east66))
  }
}
assert(aheadOnly > 0)
update(6500,6500,true)
assert.equal(parent.children.length,0)
console.log(
  JSON.stringify({
    world: world.buildings.length,
    eligible: sites.length,
    designs: sites.filter((s) => !!s.design).length,
    segments: segments.length,
    triangleCount,
    nearest,
    ground,
    locations: locations.length,
    maxVisible,
    maxTriangles,
    maxMeshes,
  }),
)
