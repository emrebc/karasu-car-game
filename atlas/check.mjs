import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { planDistrict } from '../district/arch-plan.ts'
import { surveyedBuilding } from '../src/map/survey.ts'
import { labelRoad } from '../src/road-labels.ts'
import sharp from 'sharp'
const data = (name) => JSON.parse(readFileSync(name + '.json'))
const source = data('atlas/gis/world'),
  actors = data('atlas/map-index'),
  driven = data('.local/atlas/world/yali'),
  rejected = data('.local/atlas/world/excluded')
const scene = data('play/Yali-Atlas/scene')
assert.equal(source.snapshot, driven.snapshot)
assert.equal(scene.buildings.length + scene.parts.length, 2959)
assert.equal(actors.buildings.length, 2942)
assert.equal(actors.buildings.length + Object.keys(rejected).length, source.buildings.length)
assert.deepEqual(
  actors.roads,
  driven.roads.map((r) => r.id),
)
assert.equal(actors.roads.length, 495)
assert.equal(data('.local/atlas/world/promenade').removed.length, 0)
const footprints = new Map(source.buildings.map((b) => [b.id, b]))
const sx = 83995 / (111320 * Math.cos((41.11 * Math.PI) / 180)),
  sz = 111063 / 111320
let unchanged = 0
for (const [i, [id, layer, index]] of actors.buildings.entries()) {
  const src = footprints.get(id),
    b = driven.buildings[i]
  assert.equal(b.id, id)
  assert.equal(index, src.openCities.index)
  assert.equal(layer, src.openCities.layer)
  assert.ok(b.points.length > 2 && b.height > 0 && !rejected[id])
  const xy = scene[layer][index].slice(layer === 'parts' ? 10 : 2)
  assert.equal(xy.length / 2, src.points.length)
  src.points.forEach(([x, z], n) =>
    assert.ok(Math.hypot(x - (xy[n * 2] * sx) / 2, z + (xy[n * 2 + 1] * sz) / 2) < 0.001),
  )
  if (
    src.points.length === b.points.length &&
    b.points.every(([x, z]) => src.points.some(([a, c]) => Math.hypot(a - x, c - z) < 0.01))
  )
    unchanged++
}
const material = data('atlas/finishes/index'),
  looks = data('atlas/looks')
assert.equal(material.length, 16)
for (const scan of material)
  for (const channel of ['c', 'n']) {
    const im = await sharp('atlas/finishes/' + scan.id + '-' + channel + '.webp').metadata()
    assert.equal(im.width, 640)
    assert.equal(im.height, 640)
  }
const { sites } = planDistrict({
  ...driven,
  buildings: driven.buildings.map(surveyedBuilding),
  roads: driven.roads.map(labelRoad),
})
const styled = sites.filter((s) => looks[s.house.id])
const swatches = new Set()
for (const s of styled) {
  const l = looks[s.house.id]
  assert(!s.profile && !s.custom && !s.institutional && !s.house.wallColor && !s.house.wallMaterial)
  const k = (l[2] - 1) % 12
  swatches.add(k)
}
assert.equal(swatches.size, 12)
assert.equal(styled.length, 2727)
const combinations = new Set(Object.values(looks).map(([a, b, c]) => [a, b, (c - 1) % 12].join('/')))
assert.equal(combinations.size, 2605)
for (const [photo, , , , , , id] of data('atlas/shots')) {
  assert.equal(Number(photo.split('-')[1]), 1 + ((looks[id][2] - 1) % 12))
}
const sum = (file) => createHash('sha256').update(readFileSync(file)).digest('hex')
for (const name of ['surfaces.json', 'yali.json'])
  assert.equal(sum('.local/atlas/world/' + name), sum('.local/atlas/portable/world/' + name))
console.log({
  unchanged,
  adjusted: driven.buildings.length - unchanged,
  extraTrees: data('atlas/trees').length,
  styles: styled.length,
  roofColours: driven.buildings.filter((b) => b.roofColor).length,
  roadsWithMatchingIds: driven.roads.filter((b) => b.openCities).length,
})
