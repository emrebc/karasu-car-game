import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { paving, curbHeight } from '../src/curbs.ts'

const data = JSON.parse(readFileSync('public/world/yali.json'))
const plan = JSON.parse(readFileSync('src/promenade.json'))

test('Recreational shoreline keeps the mapped park and its sails', () => {
  const removed = new Set(plan.removed)
  assert.equal(removed.size, 76)
  assert.equal(data.buildings.filter((h) => removed.has(h.id)).length, removed.size)
  const park = data.buildings.filter((h) => h.zone === 'park')
  assert.ok(park.length >= 8)
  for (const h of park) assert.ok(!removed.has(h.id))
  assert.ok(removed.has(-15330))
})

test('Promenade keeps beach equipment clear of the playground pads and of other loungers', () => {
  assert.equal(plan.playgrounds.length, 6)
  assert.ok(plan.shades.length > 1450 && plan.shades.length < 1900)
  assert.equal(plan.courts.length, 10)
  assert.ok(plan.sand[1].length > 0)
  for (const [x, z] of plan.courts) {
    assert.ok(plan.playgrounds.every(([a, b]) => Math.hypot(a - x, b - z) > 25))
  }
  const occupied = []
  for (const [x, z] of plan.shades) {
    assert.ok(plan.playgrounds.every(([a, b]) => (a - x) ** 2 + (b - z) ** 2 > 12 ** 2))
    assert.ok(plan.courts.every(([a, b]) => Math.hypot(a - x, b - z) > 15))
    for (const [a, b] of occupied) assert.ok((a - x) ** 2 + (b - z) ** 2 > 4.5 ** 2)
    occupied.push([x, z])
  }
})

test('All new benches and stops stand on the same raised surface used by the suspension', () => {
  const surface = JSON.parse(readFileSync('public/world/surfaces.json'))
  const height = paving([surface.walk, plan.walk, plan.border].map((g) => [g, curbHeight]))
  assert.equal(plan.stops.length, 14)
  assert.equal(plan.benches.length, 166)
  for (const [x, z, angle] of [...plan.stops, ...plan.benches]) {
    assert.ok(Math.abs(height(x, z, -angle, 0.33, 0.23) - curbHeight) < 1e-6)
  }
})

test('Every playground has a clear timber link from the promenade to its pad', () => {
  const surface = JSON.parse(readFileSync('public/world/surfaces.json'))
  const height = paving([surface.walk, plan.walk, plan.border].map((g) => [g, curbHeight]))
  assert.equal(plan.playPaths.length, plan.playgrounds.length)
  for (const [i, [x, z, u, v]] of plan.playPaths.entries()) {
    const [a, b, t] = plan.playgrounds[i]
    assert.ok(height(x, z, -t, 0.15, 0.15) > 0.1)
    assert.ok(Math.abs((u - a) * Math.cos(t) + (v - b) * Math.sin(t) - 1.17) < 0.02)
    assert.ok(Math.abs((v - b) * Math.cos(t) - (u - a) * Math.sin(t) + 4.83) < 0.02)
    const dx = u - x,
      dz = v - z
    for (const [items, r] of [
      [plan.benches, 2.5],
      [plan.stops, 4],
      [plan.shades, 3.2],
      [plan.courts, 12],
    ]) {
      for (const [h, k] of items) {
        const f = Math.max(0, Math.min(1, ((h - x) * dx + (k - z) * dz) / (dx * dx + dz * dz)))
        assert.ok(Math.hypot(h - x - f * dx, k - z - f * dz) >= r)
      }
    }
  }
})

test('WC and rinse decks touch boardwalks without taking over play areas or courts', () => {
  assert.equal(plan.facilities.length, 9)
  for (const [i, [x, z, t]] of plan.facilities.entries()) {
    const c = Math.cos(t),
      s = Math.sin(t)
    assert.ok(
      plan.paths.some(
        ([a, b, u, v]) =>
          Math.hypot(a + 5.88 * c - 8 * s - x, b + 5.88 * s + 8 * c - z) < 0.02 &&
          Math.hypot(u - a, v - b) > 11,
      ),
    )
    for (const [sites, r] of [
      [plan.courts, 12],
      [plan.playgrounds, 12],
      [plan.shades, 4],
      [plan.facilities.slice(i + 1), 175],
    ]) {
      for (const [a, b] of sites) {
        const u = Math.abs((a - x) * c + (b - z) * s),
          v = Math.abs((b - z) * c - (a - x) * s)
        assert.ok(Math.hypot(Math.max(0, u - 5), Math.max(0, v - 2.5)) >= r)
      }
    }
  }
})

test('Every lifeguard tower has an access path and clears nearby beach furniture', () => {
  const sites = JSON.parse(readFileSync('src/street-details.json'))
  assert.equal(sites.guards.length, 24)
  for (const [x, z] of sites.guards) {
    assert.ok(plan.paths.some(([, , a, b]) => Math.abs(Math.hypot(a - x, b - z) - 4) < 0.01))
    assert.ok(plan.shades.every(([a, b]) => Math.hypot(a - x, b - z) > 4.79))
  }
  const surfaces = JSON.parse(readFileSync('public/world/surfaces.json'))
  const height = paving([surfaces.walk, surfaces.curb, plan.walk, plan.border].map((g) => [g, curbHeight]))
  assert.ok(sites.ramps.length > 150)
  for (const [x, z, t] of sites.ramps) {
    assert.ok(height(x - 0.57 * Math.sin(t), z + 0.57 * Math.cos(t), -t, 0.06, 0.08) > 0)
  }
})
