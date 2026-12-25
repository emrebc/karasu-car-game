import { inside } from '../src/navigation.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'

const snapshot = (key) => JSON.parse(gunzipSync(readFileSync('tools/gis/snapshot/' + key + '.json.gz')))
const { features, roads, buildings, places, boundary } = JSON.parse(readFileSync('public/world/yali.json'))
const { crossings, skyline } = JSON.parse(readFileSync('public/world/surfaces.json'))
const { elements } = snapshot('ways')
const ways = new Map(elements.filter((e) => e.type === 'way').map((e) => [e.id, e.tags]))
const { scenes, samples } = snapshot('roofs')

test('Measured tags and estimated heights stay distinguishable', () => {
  assert.equal(new Set(buildings.map((b) => b.id)).size, buildings.length)
  for (const b of buildings) {
    const tags = ways.get(b.id)
    assert.ok(b.height > 0)
    if (b.heightSource === 'OSM') {
      assert.equal(b.height, parseFloat(tags.height))
      assert.ok(!b.estimated)
    } else assert.equal(b.estimated, true)
    if (b.levelsSource === 'OSM') assert.equal(b.levels, Number(tags['building:levels']))
    if (b.heightSource === 'GBHM') assert.ok(b.heightSamples > 0)
    if (b.wallColor) assert.ok(['OSM', 'photo:visual', 'Mapillary:visual'].includes(b.colorSource))
    if (b.zoneId) assert.ok(features.some((f) => f.id === b.zoneId && f.kind === b.zone))
  }
})

test('Satellite roof estimates are tied to three dates and never used as facade paint', () => {
  assert.equal(new Set(scenes.map((s) => s.split('_')[2])).size, 3)
  for (const b of buildings) {
    if (b.roofColorSource === 'Sentinel-2:estimate') {
      const [, pixels, values] = samples[b.id]
      assert.equal(pixels, b.roofSamples)
      assert.equal(values.length, 3)
      assert.ok(pixels > 0)
      assert.notEqual(b.colorSource, b.roofColorSource)
    }
    if (b.confirmation === 'Sentinel-2+GBHM') {
      assert.equal(b.source, 'Microsoft')
      assert.ok(b.heightSamples + b.roofSamples >= 3)
      assert.equal(b.heightSource, 'GBHM')
      assert.equal(b.roofColorSource, 'Sentinel-2:estimate')
    }
  }
  const site = places.find((p) => p.name === '66 Evler Öğretmenler Sitesi')
  assert.ok(site?.approximate && !site.buildingId)
})

test('Street width provenance and every mapped pedestrian crossing survive the bake', () => {
  for (const r of roads) {
    const tags = ways.get(r.id)
    assert.ok(r.widthSource)
    if (!r.widthEstimated) assert.equal(r.width, parseFloat(tags['width:carriageway'] ?? tags.width))
    if (r.widthSource.includes('lanes')) assert.equal(r.lanes, Number(tags.lanes))
    if (r.widthSource.endsWith('+clearance')) assert.ok(r.nominalWidth > r.width)
  }
  const tagged = features.filter((f) => f.kind === 'crossing')
  assert.ok(tagged.length >= 6)
  for (const f of tagged) {
    const [[x, z]] = f.points
    assert.ok(roads.some((r) => r.id === f.roadId))
    assert.ok(
      crossings.some(([a, b, c]) => Math.hypot(x - a, z - b) < 1 && Math.abs(c - f.bearing) < 1e-5),
      String(f.id),
    )
  }
})

test('Background footprints stay outside the district and separate from playable addresses', () => {
  const ids = new Set(buildings.map((b) => b.id))
  assert.ok(skyline.length > 0)
  for (const house of skyline) {
    assert.ok(!ids.has(house.id))
    ids.add(house.id)
    assert.ok(house.points.every(([x, z]) => !inside(x, z, boundary)))
    assert.ok(house.height > 0 && house.heightSource)
    if (house.source === 'OSM') assert.ok(ways.get(house.id)?.building)
    else assert.equal(house.source, 'Microsoft')
  }
})
