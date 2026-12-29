// Offline Karasu adapter for the upstream OpenCities scene builder. See opencities.md.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { gunzipSync } from 'node:zlib'
import { gardenPoint, siteTrees } from '../../src/site66.ts'
import { surveyedBuilding } from '../../src/map/survey.ts'
import { labelRoad } from '../../src/road-labels.ts'

const root = resolve(import.meta.dirname, '../..')
const upstream = join(root, '.local/references/opencities')
const revision = '22e5ba38c69c4f889f582b9324677199d864d60b'
assert.equal(execFileSync('git', ['rev-parse', 'HEAD'], { cwd: upstream, encoding: 'utf8' }).trim(), revision)
const builder = join(upstream, 'packages/opencities/src/builder')
const { buildScene } = await import(join(builder, 'scene.mjs'))
const { project, tidy, simplify, inside, area } = await import(join(builder, 'geo.mjs'))
const { roadFactsFrom } = await import(join(builder, 'road-facts.mjs'))
const terrain = process.argv.includes('--terrain')
const output = join(root, terrain ? 'play/Yali-Arazi' : 'play/OpenCities-Yali')
const pilot = join(root, 'pilot184')
const read = (path) => readFileSync(join(root, path))
const readJSON = (path) => JSON.parse(read(path))
const data = readJSON('public/world/yali.json')
const extra = readJSON('src/map/street184.json')
const snapshot = JSON.parse(gunzipSync(read('tools/gis/snapshot/ways.json.gz')))
assert.equal(snapshot.osm3s.timestamp_osm_base, data.snapshot)
const elements = new Map(snapshot.elements.filter((e) => e.type === 'way').map((e) => [e.id, e]))
const center = [41.11, 30.69]
const toLL = ([x, z]) => ({ lat: center[0] - z / 111063, lon: center[1] + x / 83995 })
const prj = project(center)
const half = (pt) => prj.to(toLL(pt))
const polygon = (pts) => [...pts, pts[0]].map(toLL)
const way = (id, tags, geometry) => ({ type: 'way', id, tags, geometry })
const types = { park: 'park', swimming_pool: 'swimming_pool', playground: 'playground', pitch: 'pitch' }
const roads = data.roads.map(labelRoad)
const buildings = data.buildings.concat(extra).map(surveyedBuilding)
const osm = buildings.filter((b) => b.id > 0)
const microsoft = buildings.filter((b) => b.id < 0)
const roadsIn = roads.map((r) => {
  const tags = { ...elements.get(r.id).tags, highway: r.kind === 'service' ? 'access' : r.kind }
  // Game roads already follow the driving direction. Avoid reversing -1 twice.
  if (r.oneway) tags.oneway = 'yes'
  return way(r.id, tags, r.points.map(toLL))
})
const ground = [
  ...roadsIn,
  ...snapshot.elements.filter((e) => ['coastline', 'beach'].includes(e.tags?.natural)),
]
for (const f of data.features) {
  if (f.kind === 'tree')
    ground.push({ type: 'node', id: f.id, tags: { natural: 'tree' }, ...toLL(f.points[0]) })
  if (types[f.kind]) ground.push(way(f.id, { leisure: types[f.kind] }, polygon(f.points)))
  if (f.kind === 'cemetery') ground.push(way(f.id, { landuse: 'cemetery' }, polygon(f.points)))
  // City scenes omit narrow linear waterways. Give the builder a water
  // polygon derived from the canal's mapped width instead.
  if (f.kind === 'channel') {
    const bank = (side) =>
      f.points.map(([x, z], i, pts) => {
        const a = pts[Math.max(i - 1, 0)],
          b = pts[Math.min(i + 1, pts.length - 1)]
        const dx = b[0] - a[0],
          dz = b[1] - a[1]
        const scale = (side * f.width) / (2 * Math.hypot(dx, dz))
        return [x - dz * scale, z + dx * scale]
      })
    ground.push(way(f.id, { natural: 'water', water: 'canal' }, polygon([...bank(1), ...bank(-1).reverse()])))
  }
}
// Preserve the district selection and original OSM tags. More provides the builder's
// unnumbered extra outlines. Never assign a fictitious OSM way ID to a Microsoft row.
const map = {
  buildings: osm.map((b) => way(b.id, elements.get(b.id).tags, polygon(b.points))),
  parts: [],
  ground,
}
const more = microsoft.map((b) => ({
  ring: b.points.map((pt) => {
    const { lon, lat } = toLL(pt)
    return [lon, lat]
  }),
}))
const reach = 2550
const planted = siteTrees.map(({ x, z }, i) => ({ ...toLL([x, z]), tall: 5 + ((i * 2) % 5) * 0.5 }))
const { scene, trees, counts, facts } = buildScene({ center, reach, kind: 'city', map, more, planted })
// The garden and paths are estimates based on the pilot's block spacing.
for (const [u1, u2] of [
  [-10.4, -1.3],
  [1.3, 10.4],
])
  for (const [d1, d2] of [
    [-16.7, -2],
    [-34.3, -18.6],
  ]) {
    const corners = [
      [u1, d1],
      [u2, d1],
      [u2, d2],
      [u1, d2],
    ].map(([u, d]) => {
      const { x, z } = gardenPoint(u, d)
      return half([x, z])
    })
    scene.green.push(tidy(corners).flat())
  }
console.log(counts, {
  roads: scene.roads.length,
  land: scene.land.length,
  parks: scene.green.length,
  water: scene.water.length,
})
assert.equal(counts.mapped, osm.length)
assert.equal(counts.drawn, buildings.length)
assert.equal(counts.drawn, scene.buildings.length + scene.parts.length)
assert.equal(scene.land.length, 1)
assert.equal(scene.sand.length, 2)
assert.equal(scene.water.length, 12)
const ringOf = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => flat.slice(i * 2, i * 2 + 2))
assert(inside(half([746, 325]), ringOf(scene.land[0])))
assert(!inside(half([746, -900]), ringOf(scene.land[0])))
const msIndex = new Map(
  microsoft.map((b) => [
    tidy(simplify(b.points.map(half), 0.7))
      .flat()
      .join(),
    b,
  ]),
)
assert.equal(msIndex.size, microsoft.length)
const byId = new Map(osm.map((b) => ['w' + b.id, b]))
const records = new Map()
const register = (layer, index, id, height, flat) => {
  const b = id ? byId.get(id) : msIndex.get(flat.join())
  assert(b && !records.has(b.id), 'Unmatched or duplicate OpenCities feature ' + (id || flat))
  assert(area(ringOf(flat)) > 0)
  records.set(b.id, { layer, index, id, builderHeight: height / 2 })
}
scene.buildings.forEach(([id, h, ...flat], i) => register('buildings', i, id, h, flat))
scene.parts.forEach((row, i) => register('parts', i, row[9], row[0], row.slice(10)))
assert.equal(records.size, buildings.length)
const smallRoads = roads.filter((q) => [214782187, 1568785083].includes(q.id))
assert.equal(smallRoads.length, 2)
const roadRows = smallRoads.map((r) => {
  const coordinates = simplify(r.points.map(half), 1.2).flat()
  const index = scene.roads.findIndex((v) => v.slice(1).join() === coordinates.join())
  assert(index >= 0, 'Missing road ' + r.id)
  return { ...r, openCities: { layer: 'roads', index, builderWidth: scene.roads[index][0] } }
})
// The road axes never cross a lot. Segment distance is the minimum of
// the endpoint-to-opposite-segment distances in either direction.
function dist([x, z], [a, b], [c, d]) {
  const u = c - a,
    v = d - b
  const k = Math.max(0, Math.min(1, ((x - a) * u + (z - b) * v) / (u * u + v * v || 1)))
  return Math.hypot(x - a - u * k, z - b - v * k)
}
const edges = (points) => points.slice(1).map((p, i) => [points[i], p])
const axes = smallRoads.flatMap((r) => edges(r.points))
const removed = new Set(readJSON('src/promenade.json').removed)
const lots = buildings.filter(
  (b) =>
    !removed.has(b.id) &&
    edges([...b.points, b.points[0]]).some(([a, b]) =>
      axes.some(([c, d]) => Math.min(dist(a, c, d), dist(b, c, d), dist(c, a, b), dist(d, a, b)) <= 30),
    ),
)
const expected = [
  ...read('docs/66-EVLER.md')
    .toString()
    .matchAll(/^\| (-?\d+) \| (?:Microsoft|OSM)/gm),
].map((a) => Number(a[1]))
assert.equal(lots.length, 31)
assert.deepEqual(new Set(lots.map((q) => q.id)), new Set(expected))
const credit =
  'OpenCities · © OpenStreetMap contributors, ODbL 1.0 · Microsoft Global ML Building Footprints · GBHM (Chen et al.) · Copernicus Sentinel-2'
const payload = {
  center,
  snapshot: data.snapshot,
  credit,
  revision,
  buildings: lots.map((b) => ({ ...b, openCities: records.get(b.id) })),
  roads: roadRows,
}
mkdirSync(pilot, { recursive: true })
const pilotData = JSON.stringify(payload) + '\n'
const path = join(pilot, 'data.json')
if (!existsSync(path) || readFileSync(path, 'utf8') !== pilotData) writeFileSync(path, pilotData)

// The base layer intentionally keeps the upstream building height and road width
// estimates. Pilot overlays never edit the scene indices used by the data bridge.
const engine = join(builder, '../engine')
const { checkBuilding, checkStreet, checkRoadFacts, checkBorder, outlinesOf, checkJoins } = await import(
  join(builder, '../check.mjs')
)
const { roadFactsOf } = await import(join(engine, 'road-facts.ts'))
const { applyEdits } = await import(join(engine, 'data.ts'))
const placeId = 'tr/karasu-yali'
const date = data.snapshot.slice(0, 10)
const ll = (pt) => {
  const { lat, lon } = toLL(pt)
  return [lat, lon].map((q) => +q.toFixed(9))
}
const border = {
  source: 'https://www.openstreetmap.org/relation/11174169',
  checked: date,
  rings: [data.boundary.map(ll)],
}
const roadFacts = { ...roadFactsFrom(roadsIn, scene, { id: placeId, center }), read: date }
const street = {
  source: 'OpenStreetMap contributors',
  license: 'ODbL',
  read: date,
  timeZone: 'Europe/Istanbul',
  raised: {},
  buried: [],
  shops: [],
}
// The game's directory contains approximate and disputed points. An empty shop
// list prevents the OpenCities browser from hanging signs on unverified facades.
const opening = { at: ll([787, 362]), facing: 24, distance: 335, rise: 0.91, lookUp: 4 }
const place = {
  id: placeId,
  name: 'Yalı Mahallesi',
  region: 'Karasu, Sakarya',
  country: 'Türkiye',
  kind: 'city',
  center,
  reach,
  elevation: 0,
  osm: 'relation/11174169',
  style: 'city',
  maintainers: [],
  photos: null,
  counts,
  relief: 0,
  built: new Date().toISOString().slice(0, 10),
  view: opening,
  heights:
    '6 doğrudan kayıt, 3 kat sayısından türetilmiş değer. Diğer yükseklikler algoritmik tahmin. Oyun koordinat sisteminde düz zemin kullanıldı.',
  sources: [
    {
      name: 'OpenStreetMap contributors · ODbL',
      license: 'ODbL 1.0',
      url: 'https://www.openstreetmap.org/copyright',
      used: 'Yollar, yapılar, kıyı ve sınır',
    },
    {
      name: 'Microsoft',
      license: 'CDLA Permissive 2.0',
      url: 'https://github.com/microsoft/GlobalMLBuildingFootprints',
      used: 'Global ML Building Footprints, Türkiye 120323233',
    },
    {
      name: 'Chen vd. · GBHM',
      license: 'CC BY 4.0',
      url: 'https://doi.org/10.5281/zenodo.13285155',
      used: 'Ek bina doğrulaması ve pilot yükseklik tahminleri',
    },
    {
      name: 'Copernicus Sentinel-2',
      license: 'Copernicus Sentinel data',
      url: 'https://registry.opendata.aws/sentinel-2-l2a-cogs/',
      used: 'Contains modified Copernicus Sentinel data 2026. Çatı rengi ve ek bina doğrulaması.',
    },
  ],
}
const edits = { buildings: {}, businesses: [] }
for (const lot of payload.buildings.filter((q) => q.id > 0)) {
  const id = lot.openCities.id,
    west = lot.id === 846948674
  const name = '66 Evler · ' + (west ? 'Batı' : 'Doğu') + ' sırası'
  facts[id] = { name }
  // One continuous clay roof per footprint, as in src/site66.ts.
  const shape = {
    id,
    name,
    by: 'Karasu',
    sections: [
      {
        outline: lot.points.map(ll),
        top: lot.height + 2.16,
        roof: 'pointed',
        roofHeight: 2.16,
        wall: '#e7cfab',
        roofColor: lot.roofColor,
        windows: 'separate',
      },
    ],
    shapeSources: [
      'https://www.openstreetmap.org/way/' + lot.id,
      'https://registry.opendata.aws/sentinel-2-l2a-cogs/',
    ],
    notes:
      'Ortak bahçeye bakan iki sıra ve 11 bitişik blok yerel olarak doğrulandı. Batıda 5, doğuda 6 blok, kat sayısı, saçak, çatı ve renkler tahminidir.',
  }
  assert.deepEqual(checkBuilding(shape, id + '.json', { center, outlines: outlinesOf(scene) }), [])
  edits.buildings[id] = shape
}
assert.deepEqual(checkRoadFacts(roadFacts, scene), [])
assert.deepEqual(checkStreet(street, place), [])
assert.deepEqual(checkBorder(border, place), [])
assert.deepEqual(checkJoins(place, scene), [])
const corrected = applyEdits(scene, edits, center)
assert.equal(corrected.parts.length, scene.parts.length + 2)
assert.equal(corrected.buildings.length, scene.buildings.length - 2)
const readRoads = roadFactsOf(roadFacts, scene)
for (const road of roadRows) assert.equal(readRoads.road(road.openCities.index).name, road.name)
assert.equal(trees.length, counts.trees * 6)
assert.equal(scene.roads.length, roads.length)
const digest = (data) => createHash('sha256').update(data).digest('hex')
const inputs = [
  'tools/gis/opencities.mjs',
  'tools/gis/opencities-view.mjs',
  'tools/gis/opencities.html',
  'tools/gis/snapshot/ways.json.gz',
  'public/world/yali.json',
  'src/map/street184.json',
  'src/site66.ts',
  'src/map/survey.ts',
  'src/road-labels.ts',
  'src/promenade.json',
  'docs/66-EVLER.md',
]
const inventory = {
  source: 'https://github.com/william-wei-zhu/opencities/tree/' + revision,
  snapshot: data.snapshot,
  center,
  inputs: Object.fromEntries(inputs.map((n) => [n, digest(read(n))])),
  sceneSHA256: digest(JSON.stringify(scene) + '\n'),
  values: {
    osm: osm.length,
    microsoft: microsoft.length,
    supplemental: extra.length,
    roads: roads.length,
    pilot: lots.length,
    matched: records.size,
    osmTrees: counts.mappedTrees - planted.length,
    estimatedSiteTrees: planted.length,
    generatedTrees: counts.trees - counts.mappedTrees,
  },
  buildings: buildings.map((b) => [b.id, records.get(b.id).layer, records.get(b.id).index]),
  schema: ['gameId', 'layer', 'index'],
  units:
    'scene.json = [east,north] in 0.5 m, height in 0.5 m, road width in m. pilot184.json = [east,south] in game metres, east=(lon−30.69)×83995, south=(41.11−lat)×111063.',
  caveats:
    'OpenCities buildScene with the local street and footprint snapshot. Flat ground and estimated heights. Microsoft rows have map id 0. Five supplementary lots included. Street-level pilot keeps established higher-precision coordinates, elevations and widths. No commercial or address data added.',
}
let terrainInfo
if (terrain) {
  const { terrainLayer } = await import('../../district/opencities.mjs')
  terrainInfo = terrainLayer({
    scene,
    place,
    data,
    inventory,
    roads,
    grid: readJSON('district/terrain.json'),
    records,
    removed,
    root,
    half,
  })
  for (const name of [
    'district/hypsometry.mjs',
    'district/elevation.mjs',
    'district/opencities.mjs',
    'district/terrain.json',
    'district/terrain-attribution.txt',
    'src/architecture.ts',
    'district/oc-style.mjs',
  ])
    inventory.inputs[name] = digest(read(name))
  inventory.sceneSHA256 = digest(JSON.stringify(scene) + '\n')
}
const payloads = {
  'place.json': place,
  'scene.json': scene,
  'facts.json': facts,
  'road-facts.json': roadFacts,
  'street.json': street,
  'border.json': border,
  'edits.json': edits,
  'edits-light.json': edits,
}
const write = (name, bytes) => writeFileSync(join(output, name), bytes)
const save = (name, obj) => write(name, JSON.stringify(obj) + '\n')
mkdirSync(output, { recursive: true })
for (const [name, obj] of Object.entries(payloads)) save(name, obj)
write('trees.bin', trees)
save('inventory.json', inventory)
save('pilot184.json', payload)
for (const name of ['ODbL-1.0.txt', 'CDLA-Permissive-2.0.txt'])
  copyFileSync(join(root, 'public/world', name), join(output, name))
const rights = ['LICENSE', 'node_modules/three/LICENSE']
  .map((n) => readFileSync(join(upstream, n), 'utf8'))
  .join('\n\n')
write('LICENSES.txt', rights)
const original = read('public/world/ATTRIBUTION.txt').toString()
const credits =
  original
    .split('Place data from')[0]
    .replace('(yali.json and surfaces.json)', '(Karasu · Yalı data adapted for OpenCities)') +
  original.slice(original.indexOf('GBHM, High-resolution'), original.indexOf('Visual reference')) +
  original.slice(original.indexOf('Contains modified'), original.indexOf('Selected approximate wall')) +
  original.slice(original.indexOf('66 Evler ve 184. Sokak'))
write(
  'ATTRIBUTION.txt',
  credit + '\n' + inventory.source + '\n\n' + credits + (terrain ? '\n' + terrainInfo.notice : ''),
)
console.log('Verified OpenCities base, boundary, road facts and pilot overlay', inventory.values)

// Bundle the upstream viewer as an isolated, offline document. The local fetch
// binding only exists inside the IIFE. Nothing changes the game's fetch.
const { rolldown } = await import('rolldown')
const bundle = await rolldown({
  input: join(import.meta.dirname, 'opencities-view.mjs'),
  platform: 'browser',
})
const built = await bundle.generate({ format: 'iife', codeSplitting: false, minify: true })
await bundle.close()
assert.equal(built.output.length, 1)
const tag = (s) => s.replaceAll('</script', '<\\/script')
const html = read('tools/gis/opencities.html').toString()
const overlay = {
  terrain: terrainInfo,
  hills: terrain ? scene.hills : undefined,
  district: [[...data.boundary, data.boundary[0]].map(half)],
  street: roadRows.map((r) => ringOf(scene.roads[r.openCities.index].slice(1))),
}
if (terrain) {
  const { styleCity } = await import('../../district/oc-style.mjs')
  payloads['scene.json'] = styleCity(scene, buildings, records)
  const style = applyEdits(payloads['scene.json'], edits, center)
  assert.equal(style.buildings.length + style.parts.length, buildings.length)
  save('styled-scene.json', payloads['scene.json'])
  write('ATTRIBUTION.txt', credit + '\n' + inventory.source + '\n\n' + original + '\n' + terrainInfo.notice)
}
const page = `<script type="application/json" id="layers">${JSON.stringify(overlay)}</script><script>
/* ${rights} */
(()=>{
 const files=${tag(JSON.stringify(payloads))};
 const forest=Uint8Array.from(atob('${trees.toString('base64')}'),c=>c.charCodeAt(0));
 const fetch = async path=>{
   const name=String(path).split('/').pop()
   if(name==='trees.bin')return new Response(forest)
   return Object.hasOwn(files,name)?Response.json(files[name]):new Response(null,{status:404})
 };
 ${tag(built.output[0].code)}
})()
</script>`
write(
  'index.html',
  html.replace('<!-- opencities -->', () => page),
)

const files = [
  ...Object.keys(payloads),
  'trees.bin',
  'inventory.json',
  'pilot184.json',
  'ODbL-1.0.txt',
  'CDLA-Permissive-2.0.txt',
  'LICENSES.txt',
  'ATTRIBUTION.txt',
  'index.html',
  'README.md',
]
copyFileSync(join(root, 'tools/gis/opencities.md'), join(output, 'README.md'))
if (terrain) {
  save('road-profiles.json', terrainInfo.roads3d)
  copyFileSync(join(root, 'district/terrain-attribution.txt'), join(output, 'terrain-attribution.txt'))
  files.push('road-profiles.json', 'terrain-attribution.txt', 'styled-scene.json')
  write('README.md', read('district/MAP.md'))
}
const zipped = execFileSync('zip', ['-Xq', '-', ...files], { cwd: output, maxBuffer: 16 * 1024 ** 2 })
write('Yali-OpenCities.zip', zipped)
execFileSync('unzip', ['-tq', 'Yali-OpenCities.zip'], { cwd: output })
console.log('Standalone OpenCities viewer and data package ready at', output)
