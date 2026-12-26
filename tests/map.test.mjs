import { labelRoad } from '../src/road-labels.ts'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { MapView, clean, coordinate, panorama, directory, footprintAt } from '../src/map/model.ts'

test('Map zoom stays centred at the cursor and fit clears any pan', () => {
  const m = new MapView()
  m.width = 1024
  m.height = 560
  m.focus({ x: 200, z: 150 }, 4)
  const p = m.unproject(379, 291)
  m.magnify(2.5, 379, 291)
  const [a, b] = m.project(p.x, p.z)
  assert.ok(Math.abs(a - 379) < 1e-8 && Math.abs(b - 291) < 1e-8)
  m.move(-55, 340)
  m.magnify(100)
  assert.equal(m.zoom, 64)
  m.fit()
  assert.deepEqual(m.unproject(512, 280), { x: -75, z: 255 })
})
test('A registry name cannot create a fake location', () => {
  const registry = JSON.parse(readFileSync('src/map/directory.json'))
  assert.equal(new Set(registry).size, 250)
  const r = {
    points: [
      [10, 10],
      [20, 10],
    ],
    name: 'Plaj Caddesi',
  }
  const index = directory([r], [], [], registry)
  assert.deepEqual(index.find('PLAJ')[0].spot, { x: 15, z: 10, name: r.name, road: r })
  assert.equal(index.find('173')[0].spot, undefined)
  assert.equal(clean('ÖĞRETMENLER SİTESİ'), clean('ogretmenler sitesi'))
})
test('Selecting a building preserves the actual outline and optional direct place link', () => {
  const b = {
    points: [
      [0, 0],
      [20, 0],
      [20, 10],
      [0, 10],
    ],
    id: 123,
  }
  const shop = { x: 7, z: 7, name: 'İşletme', buildingId: 123 }
  assert.equal(footprintAt([b], { x: 11, z: 8 }), b)
  assert.equal(footprintAt([b], { x: 11, z: 18 }), undefined)
  const index = directory([], [b], [shop, { ...shop, name: 'Diğer', buildingId: undefined }], [])
  assert.equal(index.find('isletme')[0].spot.building, b)
  assert.equal(index.find('diğer')[0].spot.building, undefined)
})
test('Street View uses road coordinates in lat/lon order and looks towards the selected facade', () => {
  const road = { x: 0, z: 0 }
  assert.equal(coordinate(road), '41.110000,30.690000')
  const link = new URL(panorama(road, { x: 20, z: 0 }))
  assert.equal(link.searchParams.get('viewpoint'), coordinate(road))
  assert.equal(link.searchParams.get('heading'), '90')
  assert.equal(new URL(panorama(road, { x: 0, z: -20 })).searchParams.get('heading'), '0')
})

test('Local street labels fill gaps without overriding mapped names or moving roads', () => {
  const { roads } = JSON.parse(readFileSync('public/world/yali.json'))
  const additions = roads.filter((r) => labelRoad(r) !== r)
  assert.equal(additions.length, 16)
  assert.equal(new Set(additions.map((r) => labelRoad(r).name)).size, 13)
  for (const r of additions) {
    const result = labelRoad(r)
    assert.ok(!r.name && result.nameSource.startsWith('local:'))
    assert.equal(result.points, r.points)
    assert.equal(labelRoad(result), result)
    const existing = { ...r, name: 'Atatürk Caddesi' }
    assert.equal(labelRoad(existing), existing)
  }
})
