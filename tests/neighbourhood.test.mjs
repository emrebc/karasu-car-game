import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { inside, streets } from '../src/navigation.ts'
import { landing } from '../src/map/model.ts'
import { surveyedPlace, surveyedBuilding } from '../src/map/survey.ts'
import { graveGarden, observedFace, residence } from '../src/neighbourhood.ts'
import { anonymousShop, shopProfile } from '../src/shop-entries.ts'

const load = (path) => JSON.parse(readFileSync(path))
const w = load('public/world/yali.json')
const places = w.places.concat(load('src/map/yali-research.json')).map(surveyedPlace)
const loadRemoved = new Set(load('src/promenade.json').removed)
const remaining = w.buildings.concat(load('src/map/street184.json')).filter((b) => !loadRemoved.has(b.id))
const byId = new Map(remaining.map((b) => [b.id, surveyedBuilding(b)]))

test('Every point has an independent assessment and only usable links enter the game', () => {
  const audit = load('docs/footprint-audit.json')
  assert.equal(audit.length, 287)
  const index = new Map(audit.map((t) => [t.source, t]))
  assert.equal(index.size, places.length)
  const active = places.filter((p) => p.buildingId != null)
  assert.equal(active.length, 45)
  assert.equal(new Set(active.map((p) => p.buildingId)).size, 41)
  for (const p of places) {
    const a = index.get(p.source)
    assert(a)
    assert.equal(p.buildingId ?? null, a.usableBuildingId, p.name)
    if (p.buildingId != null) {
      assert(!p.approximate && byId.has(p.buildingId))
      if (!p.source.startsWith('osm:')) assert.match(p.evidenceURL, /^https:\/\//)
    }
    if (p.warning) assert(p.approximate && !p.buildingId && anonymousShop(a.buildingId))
  }
  assert.equal(places.filter((p) => p.warning).length, 3)
  assert.equal(remaining.filter((b) => shopProfile(b.id)).length, 24)
  assert.equal(remaining.filter((b) => residence(b)).length, 149)
  for (const b of remaining) {
    assert.deepEqual(b.points, byId.get(b.id).points)
    if (!b.estimated && b.id !== 942466046) assert.equal(b.height, byId.get(b.id).height)
  }
})
test('Plaj and the fuel station face their entrances and are accessible', () => {
  const near = streets(w.roads)
  for (const id of [997646850, 1086957872, -68093, 991632030, 998097085, 991632029]) {
    const b = byId.get(id)
    const p = places.find((p) => p.buildingId === id)
    for (let i = 0; i < b.points.length; i++) {
      const rotated = b.points.slice(i).concat(b.points.slice(0, i))
      const j = observedFace(id, rotated, -1)
      assert(j >= 0)
      const [x, z] = rotated[j],
        [u, v] = rotated[(j + 1) % rotated.length]
      assert(Math.abs(x - u) < Math.abs(v - z) * 0.45)
    }
    const target = landing({ ...p, place: p, building: b }, 0, near, w.roads, (x, z) =>
      inside(x, z, w.boundary),
    )
    assert(target, p.name)
    if (id === 997646850) assert.equal(target.name, 'Plaj Caddesi')
  }
})
test('The cemetery is deterministic and stays inside the surveyed boundary', () => {
  const polygon = w.features.find((f) => f.id === 279607639).points,
    markers = graveGarden(polygon)
  assert(markers.length > 100)
  assert.deepEqual(markers, graveGarden(polygon))
  for (const { x, z } of markers)
    for (const dx of [-1.25, 1.25]) for (const dz of [-1.25, 1.25]) assert(inside(x + dx, z + dz, polygon))
})

import { rowPlan, gate66, teachersSource, siteTrees } from '../src/site66.ts'
import { wallClearance } from '../src/city-siting.ts'
import { labelRoad } from '../src/road-labels.ts'

test('66 Evler has eleven attached entrances facing the garden and a reachable gate', () => {
  const rows = remaining.filter(rowPlan)
  assert.equal(rows.length, 2)
  assert.equal(
    rows.reduce((n, h) => n + rowPlan(h).n, 0),
    11,
  )
  const p = places.find((t) => t.source === teachersSource)
  assert(!p.buildingId && !p.approximate)
  assert(p.address.includes('11 blok'))
  const center = { x: 753, z: 309 }
  for (const row of rows)
    for (let i = 0; i < 4; i++) {
      const points = row.points.slice(i).concat(row.points.slice(0, i))
      const { entrance: j } = rowPlan({ ...row, points })
      const [x, z] = points[j],
        [u, v] = points[(j + 1) % 4]
      assert((z - v) * (center.x - x) + (u - x) * (center.z - z) > 0)
    }
  const near = streets(w.roads)
  const p0 = landing({ ...p, place: p }, 0, near, w.roads, (x, z) => inside(x, z, w.boundary))
  assert.equal(p0.roadId, 214782187)
  assert(Math.hypot(p0.x - gate66.x, p0.z - gate66.z) < 12)
  assert.equal(w.roads.map(labelRoad).find((r) => r.id === 214781996).name, '174. Sokak')
  for (const tree of siteTrees) assert(rows.every((b) => !inside(tree.x, tree.z, b.points)))
})

test('All 184. Sokak structures have a facade treatment and restored walls clear every road', () => {
  const segments = w.roads.flatMap((r) =>
    r.points.slice(1).map(([u, v], i) => {
      const [x, z] = r.points[i],
        dx = u - x,
        dz = v - z
      return {
        x,
        z,
        dx,
        dz,
        clearance: r.width / 2,
        inv: 1 / Math.max(1e-8, dx * dx + dz * dz),
        name: r.name,
      }
    }),
  )
  const street = segments.filter((s) => s.name === '184. Sokak').map((s) => ({ ...s, clearance: 0 }))
  const clearance = (b, roads) =>
    Math.min(...b.points.map((a, i) => wallClearance(a, b.points[(i + 1) % b.points.length], roads)))
  const extra = load('src/map/street184.json')
  assert.equal(extra.length, 5)
  for (const b of extra) assert(clearance(b, segments) >= 1.35, b.id)
  // wallClearance clamps to 18 m. Subtract 15 m from each distance first.
  const ring = street.map((s) => ({ ...s, clearance: 15 }))
  const nearby = remaining.filter((b) => clearance(b, ring) < 15)
  assert.equal(nearby.length, 31)
  for (const b of nearby) assert(residence(b) || rowPlan(b) || shopProfile(b.id) || b.kind === 'shed', b.id)
})
