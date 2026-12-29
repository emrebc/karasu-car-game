import assert from 'node:assert/strict'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { sampleGrid } from '../../district/elevation.mjs'
const root = resolve(import.meta.dirname, '../..')
const dir = join(root, '.local/references/opencities/packages/opencities/src')
const oc = (n) => import(join(dir, n))
const { buildScene, bridgesIn } = await oc('builder/scene.mjs')
const { unmapped } = await oc('builder/rio.mjs')
const { project, simplify, tidy } = await oc('builder/geo.mjs')
const { asAccess } = await oc('builder/ways.mjs')
const { ROADS, flowOf } = await oc('builder/roads.mjs')
const { roadFactsFrom } = await oc('builder/road-facts.mjs')
const { stepsOf } = await oc('builder/ground.mjs')
const read = (name) => JSON.parse(readFileSync(join(root, name)))
const cache = join(root, '.local/atlas-gis')
const out = join(root, 'play/Yali-Atlas')
mkdirSync(out, { recursive: true })
const save = (file, o) => writeFileSync(file, JSON.stringify(o) + '\n')
const write = (name, o) => save(join(out, name), o)
const raw = read('.local/atlas-gis/input.json')
const center = [41.11, 30.69],
  reach = 2550,
  p = project(center)
const sx = 83995 / (111320 * Math.cos((41.11 * Math.PI) / 180)),
  sz = 111063 / 111320
const grid = read('district/terrain.json'),
  height = sampleGrid(grid)
const half = 2580,
  across = 259,
  steps = stepsOf(
    Array.from({ length: across * across }, (_, k) =>
      height(((k % across) * 20 - half) * sx, (Math.floor(k / across) * 20 - half) * sz),
    ),
    0,
  )
const hills = { low: 0, half, across, steps }
const base = raw.ways.filter((w) => ROADS[w.tags.highway])
const access = asAccess(
  raw.ways.filter((w) => w.tags.highway === 'service'),
  base,
)
const roads = bridgesIn(
  [...base, ...access, ...raw.ways.filter((w) => w.tags.highway === 'footway' && w.tags.bridge)],
  'city',
  p,
)
const map = { ground: [...roads, ...raw.ground], parts: [], buildings: raw.footprints }
const more = unmapped(
  raw.more,
  map.buildings.map((e) => e.geometry.map(({ lon, lat }) => [lon, lat])),
)
const { scene, counts, trees, facts } = buildScene({
  center,
  reach,
  kind: 'city',
  map,
  more,
  hills,
  home: 3.1,
  leafy: true,
})
const id = 'tr/yali-atlas',
  date = raw.snapshot.slice(0, 10)
const ll = ([x, z]) => [41.11 - z / 111063, 30.69 + x / 83995]
const place = {
  id,
  center,
  reach,
  kind: 'city',
  style: 'city',
  name: 'Yalı Mahallesi',
  region: 'Karasu, Sakarya',
  country: 'Türkiye',
  osm: 'relation/11174169',
  built: date,
  counts,
  relief: 5,
  maintainers: [],
  photos: null,
  view: { at: ll([787, 362]), facing: 24, rise: 0.88, distance: 340, lookUp: 4 },
  heights:
    'Kayıtlı OSM yükseklikleri, kat sayıları ve OpenCities tahminleri. Zemin Copernicus yüzey modelinden hesaplandı.',
  sources: [
    {
      name: 'OpenStreetMap contributors · ODbL',
      license: 'ODbL 1.0',
      url: 'https://www.openstreetmap.org/copyright',
      used: 'Yollar, kıyı ve yapı izleri',
    },
    {
      name: 'Overture Maps · Microsoft',
      license: 'ODbL 1.0',
      url: 'https://docs.overturemaps.org/attribution/',
      used: '2026-12-16.0 bina izleri',
    },
    {
      name: 'Copernicus DEM',
      url: 'https://registry.opendata.aws/copernicus-dem/',
      license: 'Copernicus WorldDEM-30',
      used: grid.credit,
    },
  ],
}
const roadFacts = { ...roadFactsFrom(roads, scene, { id, center }), read: date }
const border = {
  source: 'https://www.openstreetmap.org/relation/11174169',
  checked: date,
  rings: [raw.boundary.map(ll)],
}
const street = {
  source: 'OpenStreetMap contributors',
  license: 'ODbL',
  read: date,
  timeZone: 'Europe/Istanbul',
  raised: {},
  buried: [],
  shops: [],
}
console.log(
  counts,
  'roads',
  scene.roads.length,
  'decks',
  scene.decks?.length,
  'more',
  more.length,
  'land',
  scene.land.length,
  'parts',
  scene.parts.length,
)
for (const [name, o] of Object.entries({
  'scene.json': scene,
  'place.json': place,
  'street.json': street,
  'road-facts.json': roadFacts,
  'facts.json': facts,
  'border.json': border,
}))
  write(name, o)
writeFileSync(join(out, 'trees.bin'), trees)
save(join(cache, 'roads.json'), roads)
save(join(cache, 'more.json'), more)
const XZ = (flat) =>
  Array.from({ length: flat.length / 2 }, (_, i) => [(flat[2 * i] * sx) / 2, (-flat[2 * i + 1] * sz) / 2])
const local = new Map(
  more.map((q) => [
    tidy(
      simplify(
        q.ring.map(([lon, lat]) => p.to({ lon, lat })),
        0.7,
      ),
    )
      .flat()
      .join(),
    q.local,
  ]),
)
const byId = new Map(raw.houses.map((q) => [q.id, q]))
const records = new Map()
function building(layer, index, id, top, ring) {
  const key = id ? Number(id.slice(1)) : local.get(ring.join())
  const b = byId.get(key)
  assert(b && !records.has(key), 'missed ' + key)
  const openCities = { layer, index, id, builderHeight: top / 2 }
  records.set(key, openCities)
  const modeled = b.heightSource === 'footprint'
  return {
    ...b,
    points: XZ(ring),
    height: modeled ? top / 2 : b.height,
    heightSource: modeled ? 'OpenCities' : b.heightSource,
    openCities,
  }
}
const buildings = [
  ...scene.buildings.map(([id, h, ...r], i) => building('buildings', i, id, h, r)),
  ...scene.parts.map((part, i) => building('parts', i, part[9], part[0], part.slice(10))),
]
const remaining = new Set(roads.map((_, i) => i))
const endpoints = roads.map((w) => {
  const a = w.geometry.map((q) => p.to(q))
  if (flowOf(w.tags) < 0) a.reverse()
  return [...a[0], ...a.at(-1)]
})
const roadRows = scene.roads.map(([width, ...flat], index) => {
  const pair = [...flat.slice(0, 2), ...flat.slice(-2)]
  let k = -1,
    delta = Infinity
  for (const j of remaining) {
    const diff = endpoints[j].reduce((s, n, i) => s + Math.abs(pair[i] - n), 0)
    if (diff < delta) {
      k = j
      delta = diff
    }
    if (!delta) break
  }
  assert(delta < 5, 'road endpoints ' + index + ' ' + delta)
  remaining.delete(k)
  const { id, tags: t } = roads[k]
  return {
    id,
    points: XZ(flat),
    width,
    widthEstimated: true,
    widthSource: 'OpenCities',
    name: t.name ?? '',
    kind: t.highway === 'access' ? 'service' : t.highway,
    oneway: !!flowOf(t),
    lanes: parseInt(t.lanes) || undefined,
    speedLimit: parseInt(t.maxspeed) || undefined,
    surface: t.surface,
    sidewalk: t.sidewalk,
    openCities: { id: 'w' + id, layer: 'roads', index, builderWidth: width },
  }
})
assert(!remaining.size && buildings.length === counts.drawn)
const world = {
  center,
  snapshot: raw.snapshot,
  boundary: raw.boundary,
  coast: raw.coast,
  features: raw.features,
  places: raw.places,
  buildings,
  roads: roadRows,
}
const destination = join(import.meta.dirname, 'world.json')
if (process.argv.includes('--check'))
  assert.deepEqual(JSON.parse(readFileSync(destination)), JSON.parse(JSON.stringify(world)))
else save(destination, world)
console.log(
  'world.json',
  buildings.length,
  roadRows.length,
  'tones',
  buildings.filter((b) => b.roofColor).length,
)
