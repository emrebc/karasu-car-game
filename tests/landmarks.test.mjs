import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { Box3 } from 'three'
import { inside, streets } from '../src/navigation.ts'
import { directory, landing, placeOrigin } from '../src/map/model.ts'
import { surveyedBuilding, surveyedPlace } from '../src/map/survey.ts'

const json = (path) => JSON.parse(readFileSync(path))
const district = json('public/world/yali.json')
const companies = json('src/map/yali-registry.json')
const extra = json('src/map/yali-research.json')
const index = directory(
  district.roads,
  district.buildings.map(surveyedBuilding),
  district.places.map(surveyedPlace).concat(extra),
  [],
  companies,
)

test('Yalı survey points stay approximate, within the district and reachable', () => {
  const near = streets(district.roads)
  const valid = (x, z) => inside(x, z, district.boundary)
  const ids = new Set(district.places.map((p) => p.source))
  for (const p of extra) {
    assert(!ids.has(p.source))
    ids.add(p.source)
    assert(valid(p.x, p.z), p.name)
    assert.equal(p.approximate, true)
    assert.equal(p.buildingId, undefined)
    const entry = index.find(p.name).find((e) => e.spot?.place === p)
    assert(entry && !entry.spot.building)
    assert(entry.info.includes(placeOrigin(p)))
    for (const angle of [0, Math.PI]) assert(landing(entry.spot, angle, near, district.roads, valid), p.name)
  }
  assert.match(index.find('karasu anaokulu')[0].info, /MEB/)
  assert.match(index.find('sahil park halk plaji')[0].info, /TÜRÇEV/)
})

test('SATSO records have independent sources and never resolve to invented pins', () => {
  assert.equal(new Set(companies.map((c) => c.source)).size, companies.length)
  for (const c of companies) {
    assert.match(c.source, /^https:\/\/ticaret\.satso\.org\.tr\/firma\/\d+\//)
    const result = index.find(c.name + ' ' + c.address).find((e) => e.sourceURL === c.source)
    assert(result && !result.spot)
  }
  const hotels = index.find('koc otel').filter((e) => e.spot)
  assert.equal(hotels.length, 1)
  assert.equal(hotels[0].spot.building.id, 942466046)
  assert.equal(hotels[0].spot.building.levels, 5)
})

test('Compressed landmarks decode in metres with vertex colours, lighting and glazing', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  for (const [name, id] of [
    ['koc', 942466046],
    ['ofis', 1308588666],
  ]) {
    const bytes = readFileSync('public/world/' + name + '.glb')
    const { scene } = await loader.parseAsync(
      bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
      '',
    )
    const materials = new Set()
    let triangles = 0
    scene.traverse((o) => {
      if (!o.isMesh) return
      assert(o.geometry.getAttribute('color'))
      triangles += o.geometry.index.count / 3
      materials.add(o.material.name)
      if (o.material.name === 'Foliage')
        assert(o.userData.crowns.length > 0 && o.userData.crowns.length % 5 === 0)
    })
    const bounds = new Box3().setFromObject(scene, true)
    const b = district.buildings.find((b) => b.id === id)
    const [[x, z], [u, v]] = b.points.slice(2)
    assert(Math.abs(bounds.max.x - bounds.min.x - Math.hypot(u - x, v - z)) < 2)
    assert(bounds.max.y > 14 && bounds.max.y < 19)
    assert(bounds.min.y > -0.1 && bounds.min.y < 0.24)
    for (const key of ['Shopfront', 'Window', 'Warm', 'Foliage']) assert(materials.has(key))
    console.log(name, triangles, 'triangles', bytes.length, 'bytes')
  }
})
test('Office travel reaches the documented street without changing the map pin', () => {
  const office = index.find('filizfidanoglu insaat merkez ofis')[0].spot
  const near = streets(district.roads)
  for (const yaw of [0, Math.PI]) {
    const p = landing(office, yaw, near, district.roads, (x, z) => inside(x, z, district.boundary))
    assert.equal(p.name, 'Doğu Karadeniz Caddesi')
    assert.equal(p.oneway, true)
    assert.equal(near(p.x, p.z).onRoad, true)
    assert.equal(office.x, 1326.94)
  }
})

test('Hotel arrival keeps the chase camera away from the tree on 104. Sokak', () => {
  const hotel = index.find('koc otel')[0].spot
  const near = streets(district.roads)
  const p = landing(hotel, 0, near, district.roads, (x, z) => inside(x, z, district.boundary))
  assert.equal(p.name, '104. Sokak')
  assert(p.z > 46 && p.z < 49)
  assert(near(p.x, p.z).onRoad)
  assert.equal(p.distance, Math.hypot(hotel.x - p.x, hotel.z - p.z))
})
