import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import base from '../../.local/atlas/world/yali.json' with { type: 'json' }
import beach from '../../.local/atlas/world/promenade.json' with { type: 'json' }
import { wallClearance } from '../../src/city-siting.ts'
import { walk, addStreet } from './index.ts'
import { place, radii } from './placement.ts'
import { bakeGait, limit } from './pedestrian.ts'
import { streetMesh } from './objects.ts'
import { streetFrames } from './frames.mjs'

const world = { ...base, buildings: base.buildings.filter((b) => !beach.removed.includes(b.id)) }
const sites = place(world)
const counts = radii.map((_, k) => sites.filter((p) => p.k === k).length)
assert.ok(counts.every((n) => n > 10))
const capsule = ([x, z], [a, b], clearance = 0) => {
  const dx = a - x,
    dz = b - z
  return { x, z, dx, dz, inv: 1 / Math.max(0.000001, dx * dx + dz * dz), clearance, boulevard: false }
}
const roads = world.roads.flatMap((r) =>
  r.points.slice(1).map((a, j) => capsule(r.points[j], a, r.width / 2)),
)
const edges = world.buildings.flatMap((b) =>
  b.points.map((a, j) => capsule(a, b.points[(j + 1) % b.points.length])),
)
const current = []
let roadGap = Infinity,
  wallGap = Infinity,
  pairGap = Infinity
for (const s of sites) {
  const point = (u) => [s.x + u * s.dx, s.z + u * s.dz]
  const a = point(-s.length * 0.5),
    b = point(s.length * 0.5)
  const radius = radii[s.k]
  roadGap = Math.min(roadGap, wallClearance(a, b, roads) - radius)
  wallGap = Math.min(wallGap, wallClearance(a, b, edges) - radius)
  pairGap = Math.min(pairGap, wallClearance(a, b, current) - radius)
  current.push(capsule(a, b, radius))
  if (s.k === 0)
    for (let i = 0; i < 160; i++) {
      const p = walk(s, i * 0.37)
      assert.ok(Math.abs((p.x - s.x) * s.dx + (p.z - s.z) * s.dz) < s.length / 2 + 0.001)
      assert.ok(Math.abs((p.z - s.z) * s.dx - (p.x - s.x) * s.dz) < 0.022)
      assert.ok(p.effort >= 0 && p.effort <= 1)
    }
}
assert.ok(roadGap > 0.126 && wallGap > 0.236 && pairGap > 0.145)
for (const k of [0, 1, 2, 3, 4]) {
  const { geometry: g } = streetMesh(k, 1)
  const p = g.attributes.position
  const half = [0, 0.775, 0.68, 0.06, 0][k]
  const r = radii[k] ?? radii[0]
  for (let j = 0; j < p.count; j++) {
    const gap = Math.hypot(Math.max(0, Math.abs(p.getX(j)) - half), p.getZ(j))
    assert.ok(gap <= r)
  }
  assert.ok(g.attributes.normal.array.every(Number.isFinite))
}
// Inspect the original local rig without needing a browser image decoder.
const bytes = readFileSync(new URL('../../public/driver.glb', import.meta.url))
const end = 20 + bytes.readUInt32LE(12)
const glb = JSON.parse(bytes.subarray(20, end))
glb.buffers[0].uri = 'data:application/octet-stream;base64,' + bytes.slice(end + 8).toString('base64')
delete glb.images
delete glb.textures
delete glb.materials[0].pbrMetallicRoughness.baseColorTexture
globalThis.ProgressEvent ??= class {}
const model = (await new GLTFLoader().parseAsync(JSON.stringify(glb), '')).scene
const crowd = bakeGait(model)
const poses = crowd.mesh.geometry.morphAttributes.position
for (const p of poses) {
  const bb = new T.Box3().setFromBufferAttribute(p)
  assert.ok(Math.abs(bb.min.y) < 1e-6 && bb.max.y > 1.83 && bb.max.y < 1.99)
  for (let i = 0; i < p.count; i++) assert.ok(Math.hypot(p.getX(i), p.getZ(i)) * 0.962 + 0.021 < radii[0])
}
for (let i = 0; i < limit; i++) {
  const lift = crowd.place(i, new T.Matrix4(), i / 7, i % 2 === 0, i, Math.min(1, i / 4))
  assert.ok(Number.isFinite(lift))
}
crowd.flush(limit)
assert.equal(crowd.mesh.count, limit)
const scene = new T.Scene()
const update = addStreet(scene, world)
for (const [name, , , pose] of streetFrames) {
  update(pose[0], pose[2], 3, false, 1)
  const items = scene.children[0].children
  assert.ok(scene.children[1].userData.sites.some((s) => Math.hypot(s.x - pose[0], s.z - pose[2]) < 64))
  // Narrow 184. Sokak has footways only; do not crowd them with furniture.
  if (name === '184-gezi') assert.ok(items.every((m) => m.count === 0))
  else assert.ok(items.some((m) => m.count > 0))
  assert.ok(items.every((m) => m.instanceMatrix.array.every(Number.isFinite)))
}
update(7000, 7000, 9, false, 1)
assert.ok(scene.children[0].children.every((m) => m.count === 0))
console.log({ counts, roadGap, wallGap, pairGap, poses: poses.length, cameras: streetFrames.length })
