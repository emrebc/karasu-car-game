import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
import { resolve, join } from 'node:path'
import { execFileSync } from 'node:child_process'
import { gunzipSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import assert from 'node:assert/strict'
import { rolldown } from 'rolldown'
import { sections, lawns } from './site.mjs'
import { canopy } from './canopy.mjs'
import { styleCity } from '../../district/oc-style.mjs'
const here = import.meta.dirname,
  root = resolve(here, '../..'),
  up = join(root, '.local/references/opencities'),
  out = join(root, 'play/Yali-Atlas')
const oc = (name) => import(join(up, 'packages/opencities/src', name))
const { shopsFrom, liftedFrom } = await oc('builder/street.mjs')
const { checkBuilding, checkRoadFacts, checkStreet, checkBorder, checkJoins, outlinesOf } =
  await oc('check.mjs')
const { applyEdits } = await oc('engine/data.ts')
const { cut } = await oc('engine/squares.ts')
const read = (n) => readFileSync(join(out, n)),
  json = (n) => JSON.parse(read(n)),
  save = (n, v) => writeFileSync(join(out, n), JSON.stringify(v) + '\n')
const raw = (n) => JSON.parse(gunzipSync(readFileSync(join(here, 'source', n + '.json.gz'))))
const world = JSON.parse(readFileSync(join(here, 'world.json')))
const place = json('place.json'),
  scene = json('scene.json'),
  street = json('street.json'),
  border = json('border.json'),
  facts = json('facts.json'),
  roads = json('road-facts.json')
const center = place.center
delete place.elevation
const { elements } = raw('ways')
const names = new Set(world.places.map((n) => n.source))
const trees = canopy(world, scene, elements)
console.log('freeCrowns', trees.counts)
place.counts.trees = trees.counts.total
place.counts.mappedTrees = trees.counts.osm
writeFileSync(join(out, 'trees.bin'), trees.forest)
const poi = shopsFrom(elements.filter((e) => names.has('osm:' + e.type + '/' + e.id)))
Object.assign(
  street,
  liftedFrom(elements.filter((e) => e.type === 'way' && world.buildings.some((b) => b.id === e.id))),
)
// Never attach a point-only business to an arbitrary nearby facade.
const edits = { buildings: {}, businesses: [] }
for (const b of world.buildings.filter((b) => [846948674, 846948675].includes(b.id))) {
  const id = b.openCities.id,
    name = '66 Evler · ' + (b.id === 846948674 ? 'Batı' : 'Doğu') + ' sırası'
  const shape = { id, name, by: 'Karasu', shapeSources: ['https://www.openstreetmap.org/way/' + b.id] }
  edits.buildings[id] = shape
  facts[id] = { name }
}
assert.deepEqual(checkRoadFacts(roads, scene), [])
assert.deepEqual(checkStreet(street, place), [])
assert.deepEqual(checkBorder(border, place), [])
assert.deepEqual(checkJoins(place, scene), [])
const roofColors = JSON.parse(
  execFileSync(
    resolve(root, '.venv/bin/python'),
    [
      '-B',
      '-c',
      `
import sys,json
from pathlib import Path
sys.path.insert(0,'tools/gis')
import roof
roof.CACHE=Path('atlas/roofs.json.gz')
houses=json.load(open('atlas/gis/world.json'))['buildings']
for h in houses:h.pop('roofColor',None)
roof.apply(houses)
print(json.dumps({h['id']:h['roofColor'] for h in houses if h.get('roofColor')}))
`,
    ],
    { cwd: root, encoding: 'utf8' },
  ),
)
for (const b of world.buildings) b.roofColor = roofColors[b.id]
console.log('Sentinel-2', Object.keys(roofColors).length)
const display = styleCity(scene, world.buildings, new Map(world.buildings.map((b) => [b.id, b.openCities])))
lawns(display, world)
for (const b of world.buildings.filter((b) => [846948674, 846948675].includes(b.id))) {
  const shape = edits.buildings[b.openCities.id]
  shape.sections = sections(b)
  shape.notes =
    'İki sıra ve bahçeye açılan on bir blok yerel olarak doğrulandı. 5 + 6 bölünme, giriş, peyzaj, kat yüksekliği ve renkler tahminidir.'
  assert.deepEqual(checkBuilding(shape, shape.id + '.json', { center, outlines: outlinesOf(scene) }), [])
}
const corrected = applyEdits(display, edits, center)
assert.equal(
  corrected.buildings.length + new Set(corrected.parts.map((row) => row[8])).size,
  world.buildings.length,
)
const { spots } = cut(corrected, center)
const extra = [
  {
    name: 'Meta & WRI · CHMv2',
    license: 'CC BY 4.0',
    url: 'https://registry.opendata.aws/dataforgood-fb-forestsv2/',
    used: '2026 v2 örtü yüksekliği modeli. Görüntü çekim tarihi bilinmiyor.',
  },
  {
    name: 'GBHM · Chen vd.',
    license: 'CC BY 4.0',
    used: 'Yaklaşık bina yükseklikleri',
    url: 'https://doi.org/10.5281/zenodo.13285155',
  },
  {
    name: 'Sentinel-2',
    license: 'Copernicus',
    used: 'Contains modified Copernicus Sentinel data 2026.',
    url: 'https://registry.opendata.aws/sentinel-2-l2a-cogs/',
  },
]
for (const s of extra) if (!place.sources.some((q) => q.name === s.name)) place.sources.push(s)
const payload = {
  'place.json': place,
  'scene.json': scene,
  'street.json': street,
  'facts.json': facts,
  'road-facts.json': roads,
  'edits.json': edits,
  'edits-light.json': edits,
  'border.json': border,
}
for (const [k, v] of Object.entries(payload)) save(k, v)
const hashes = Object.fromEntries(
  ['ways', 'boundary', 'overture'].map((k) => [
    k,
    createHash('sha256')
      .update(readFileSync(join(here, 'source', k + '.json.gz')))
      .digest('hex'),
  ]),
)
const inventory = {
  worldSha256: createHash('sha256')
    .update(readFileSync(join(here, 'world.json')))
    .digest('hex'),
  roofColors: Object.keys(roofColors).length,
  canopy: trees.counts,
  timestamp: world.snapshot,
  upstream:
    'https://github.com/william-wei-zhu/opencities/tree/' +
    execFileSync('git', ['rev-parse', 'HEAD'], { cwd: up, encoding: 'utf8' }).trim(),
  overpass: 'https://overpass-api.de/api/interpreter',
  boundary: border.source,
  overture: raw('overture').messages,
  hashes,
  counts: place.counts,
  roads: world.roads.length,
  points: world.places.length,
  shops: poi.length,
  squares: spots.length,
  displayParts: corrected.parts.length,
  sourceCounts: Object.fromEntries(
    Object.entries(Object.groupBy(world.buildings, (b) => b.heightSource)).map(([k, v]) => [k, v.length]),
  ),
  caveats:
    'Raw scene uses OpenCities heights. The standalone map uses per-building GBHM estimates where available and estimated materials. Negative local identifiers refer to Overture snapshot row offsets. Modelled ground is reused from the independently prepared GLO-30 grid.',
}
save('inventory.json', inventory)
save('places.json', { places: world.places, osmShopPoints: poi })
console.log('Verified', inventory.sourceCounts, 'OC squares', spots.length, 'POI', poi.length)
const rights = ['LICENSE', 'node_modules/three/LICENSE']
  .map((k) => readFileSync(join(up, k), 'utf8'))
  .join('\n\n')
writeFileSync(join(out, 'LICENSES.txt'), rights)
for (const f of ['ODbL-1.0.txt', 'CDLA-Permissive-2.0.txt'])
  copyFileSync(join(root, 'public/world', f), join(out, f))
const credit = readFileSync(join(root, 'public/world/ATTRIBUTION.txt'), 'utf8')
const notices = [
  'Meta and World Resources Institute, Canopy Height Maps v2 (2026), CC BY 4.0. CHM source imagery © 2016 Vantor. Local image acquisition date unknown. Accessed 27 December 2026. Canopy samples filtered with OpenCities freeCrowns and clipped to the neighbourhood.',
  'https://registry.opendata.aws/dataforgood-fb-forestsv2/',
  'https://creativecommons.org/licenses/by/4.0/',
  'OpenCities · https://opencities.dev',
  inventory.upstream,
  'Overture Maps Foundation · Buildings 2026-12-16.0 · Microsoft ML Buildings · ODbL 1.0',
  'https://docs.overturemaps.org/attribution/',
  'https://www.openstreetmap.org/copyright',
  credit.slice(credit.indexOf('GBHM, High-resolution'), credit.indexOf('Estimated road centrelines')),
  credit.slice(credit.indexOf('Contains modified'), credit.indexOf('Selected approximate wall')),
  readFileSync(join(root, 'district/terrain-attribution.txt'), 'utf8'),
].join('\n')
writeFileSync(join(out, 'ATTRIBUTION.txt'), notices)
if (process.argv.includes('--data')) process.exit(0)
const bundler = await rolldown({ input: join(here, 'view.mjs'), platform: 'browser' })
const { output } = await bundler.generate({ format: 'iife', minify: true, codeSplitting: false })
await bundler.close()
assert.equal(output.length, 1)
const displayData = { ...payload, 'scene.json': display }
const { sampleGrid, profile } = await import('../../district/elevation.mjs')
const height = sampleGrid(JSON.parse(readFileSync(join(root, 'district/terrain.json'))))
const sx = 83995 / (111320 * Math.cos((41.11 * Math.PI) / 180)),
  sz = 111063 / 111320
const pair = ([x, z]) => [(x * 2) / sx, (-z * 2) / sz, +height(x, z).toFixed(2)]
const roads3d = world.roads
  .map(({ name, id, points }) => {
    const { length, samples, best } = profile(points, height)
    const r = (x) => Math.round(x * 100) / 100
    return {
      name: name || 'Adsız yol',
      id,
      length: r(length),
      slope: best ? r(best.slope) : null,
      from: best ? r(best.from.d) : null,
      samples: samples.map(({ x, z, d }) => [...pair([x, z]), r(d)]),
    }
  })
  .sort((a, b) => a.name.localeCompare(b.name, 'tr') || b.length - a.length)
const all = roads3d.flatMap((r) => r.samples.map((s) => s[2]))
const strong = roads3d
  .filter((a) => a.name !== 'Adsız yol' && a.slope !== null)
  .sort((a, b) => Math.abs(b.slope) - Math.abs(a.slope))[0].id
const ui = {
  places: world.places,
  buildings: world.buildings.map((b) => ({
    id: b.id,
    name: b.name,
    source: b.source,
    height: b.height,
    how: b.heightSource,
    roof: b.roofColor,
    ring: b.points.map(pair),
  })),
  hills: scene.hills,
  district: [[...world.boundary, world.boundary[0]].map(pair)],
  street: roads3d.filter((r) => r.name === '184. Sokak').map((r) => r.samples),
  terrain: { roads3d, strong, range: [Math.min(...all), Math.max(...all)], notice: notices },
  trees: trees.counts.total,
}
save('road-profiles.json', roads3d)
const tag = (s) => s.replace(/<\/script/gi, '<\\/script')
const script = `<script type="application/json" id="gis">${tag(JSON.stringify(ui))}</script>
<script>/* ${rights} */
(()=>{
const data=${tag(JSON.stringify(displayData))};
const trees=Uint8Array.from(atob('${read('trees.bin').toString('base64')}'),a=>a.charCodeAt(0));
const fetch=async path=>{const k=String(path).split('/').pop();return k==='trees.bin'?new Response(trees):Object.hasOwn(data,k)?Response.json(data[k]):new Response(null,{status:404})};
${tag(output[0].code)}
})()</script>`
const html = readFileSync(join(here, 'index.html'), 'utf8').replace('<!-- ATLAS -->', () => script)
writeFileSync(join(out, 'index.html'), html)
copyFileSync(join(here, 'README.md'), join(out, 'README.md'))
const files = [
  'README.md',
  ...Object.keys(payload),
  'ATTRIBUTION.txt',
  'LICENSES.txt',
  'ODbL-1.0.txt',
  'CDLA-Permissive-2.0.txt',
  'trees.bin',
  'inventory.json',
  'places.json',
  'road-profiles.json',
  'index.html',
]
writeFileSync(
  join(out, 'Yali-Atlas.zip'),
  execFileSync('zip', ['-Xq', '-', ...files], { cwd: out, maxBuffer: 8e6 }),
)
execFileSync('unzip', ['-tq', 'Yali-Atlas.zip'], { cwd: out })
