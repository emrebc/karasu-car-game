import assert from 'node:assert/strict'
import { inflateSync } from 'node:zlib'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
import { createServer } from 'vite'
import * as T from 'three'
import { coastPlugin } from './plugin.mjs'
import { archive } from '../atlas/plugin.mjs'
const read = (path) => readFileSync(path, 'utf8')
const { coast } = JSON.parse(read(archive + '/yali.json'))
const layout = JSON.parse(read('coast/promenade.json'))
const world = JSON.parse(read('.local/coast/portable/world/yali.json'))
const ids = new Set(world.buildings.map((b) => b.id))
assert.equal(ids.size, 2824)
assert.equal(layout.removed.length, 113)
assert(layout.removed.every(id => !ids.has(id)))
assert(layout.park.buildings.every(b => ids.has(b.id)))
assert.deepEqual([layout.facilities.length,layout.courts.length,layout.benches.length], [9,10,166])
const grid = JSON.parse(read('coast/transport/probes.json'))
assert.deepEqual([grid.spp,grid.bounces,grid.step],[768,5,6])
const irradiance = inflateSync(Buffer.from(grid.maps, 'base64'))
const area = grid.nx * grid.nz
assert.equal(irradiance.length, area * 6 * 4)
assert.equal(inflateSync(Buffer.from(grid.near, 'base64')).length,area * 4 * 4)
assert(irradiance.some((v,i) => i % 4 !== 3 && v > 48))
assert(irradiance.some((v,i) => i % 4 === 3 && v > 240))
assert(irradiance.some((v,i) => i % 4 === 3 && v < 150))
const server = await createServer({
  configFile: false,
  publicDir: false,
  server: { middlewareMode: true, hmr: false, watch: null },
  optimizeDeps: { noDiscovery: true },
})
try {
  const { scattering, lightCoast } = await server.ssrLoadModule('/coast/lighting.ts')
  const { waterSurface } = await server.ssrLoadModule('/coast/shelf.ts')
  const { lines, medianPaint } = await server.ssrLoadModule('/coast/streets.ts')
  for (const [i, texture] of scattering.entries()) {
    const { data, width, height } = texture.image
    assert.equal(width * height * 4, data.length)
    assert.ok(data.some((v, j) => j % 4 !== 3 && v > 60))
    if (i) assert.notDeepEqual(data, scattering[i - 1].image.data)
  }
  for (let k = 0; k < 6; k++) {
    const axis = new T.Vector3(-1, 0.3, -0.5).normalize()
    const sun = new T.DirectionalLight(),
      hemi = new T.HemisphereLight(),
      fog = new T.FogExp2()
    const uniforms = { air: {}, cloudCover: {} }
    lightCoast(k, axis, sun, hemi, fog, uniforms)
    assert.equal(uniforms.air.value, scattering[k % 3])
    assert.ok(Math.abs(axis.length() - 1) < 1e-6 && axis.y > 0 && sun.intensity > 0 && fog.density < 0.01)
  }
  const sea = waterSurface(coast, new T.ShaderMaterial())
  assert.ok(sea.children.length > 20)
  for (const [index, mesh] of sea.children.entries()) {
    const a = mesh.geometry.attributes.position
    assert(a.array.every(Number.isFinite))
    if (index < 2) continue
    const before = sea.children[index - 1].geometry
    const b = before.attributes.position
    for (let y = 0; y <= mesh.geometry.parameters.heightSegments; y++) {
      const i = y * (mesh.geometry.parameters.widthSegments + 1),
        j = (y + 1) * (before.parameters.widthSegments + 1) - 1
      assert.equal(a.getX(i), b.getX(j))
      assert.equal(a.getY(i), b.getY(j))
    }
  }
  const test = new T.Scene()
  medianPaint(test, [
    [0, 0, 1, 0, 1, 1, 0, 1],
    [0, 1, 2, 0, 2, 3],
  ])
  assert.equal(test.children[0].geometry.index.count, 4 * 12)
  const props = [0, 25, 50].map((x) => ({ kind: 'lamp', road: '184. Sokak', tx: 1, tz: 0, side: 1, x, z: 0 }))
  lines(
    test,
    [{ props }],
    [
      {
        points: [
          [7, -2],
          [14, -2],
          [14, 2],
          [7, 2],
        ],
      },
    ],
  )
  const spans = test.getObjectByName('Yalı · hatlar')
  assert.equal(spans.userData.spans, 1)
  assert.ok(spans.geometry.attributes.position.array.every((a, i) => i % 3 !== 1 || a > 5.2))
  const prod = coastPlugin().transform(read('src/main.ts'), '/src/main.ts')
  assert.doesNotMatch(prod, /window\.studio|shotAt:/)
  for (const { id } of JSON.parse(read('coast/maps/index.json'))) {
    for (const key of ['c', 'n']) {
      const img = sharp('coast/maps/' + id + '-' + key + '.webp')
      const { width, height } = await img.metadata()
      assert.equal(width, 640)
      assert.equal(height, 640)
      assert.ok((await img.stats()).channels[0].stdev > 2)
    }
  }
  console.log('Kıyı şeritleri, refüj, kablo, altı ışık ayarı ve iki PBR malzemesi doğrulandı.')
} finally {
  await server.close()
}
