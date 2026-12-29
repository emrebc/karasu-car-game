// CPU integration check. Use the actual Atlas transform and Three.js runtime.
import { strict as assert } from 'node:assert'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import * as T from 'three'
import { atlasPlugin } from '../../atlas/plugin.mjs'
import trees from '../../atlas/trees.json' with { type: 'json' }
import { siteTrees } from '../../src/site66.ts'
import { treesPlugin } from './plugin.mjs'
import { speciesIndex } from './library.ts'

const path = new URL('../../.local/coast/trees/', import.meta.url)
mkdirSync(path, { recursive: true })
const id = '/src/plants.ts'
const source = readFileSync(new URL('../../src/plants.ts', import.meta.url), 'utf8')
assert.equal(treesPlugin('untouched', '/src/city.ts'), 'untouched')
assert.throws(() => treesPlugin(source, id), /atlasPlugin/)
const output = treesPlugin(atlasPlugin().transform(source, id), id)
const relocated = output
  .replace('../coast/trees/library.ts', '../../../coast/trees/library.ts')
  .replace("from './city'", "from '../../../src/city'")
const actual = new URL('actual.ts', path)
writeFileSync(actual, relocated)
const { vegetation } = await import(actual)
const clock = { value: 0 }
const build = vegetation(clock)
const names = ['Doğu çınarı', 'Karaçam', 'Gümüşi ıhlamur', 'Ortanca', 'Zakkum']
// Tree raster candidates before Atlas road, building and duplicate filters.
// Synthetic bushes ensure that both flowering species and grass are exercised.
const props = [
  ...siteTrees.map((p) => ({ ...p, kind: 'tree' })),
  ...trees.map(([x, z, h]) => ({ x, z, kind: 'tree', chm: Math.max(0.55, Math.min(1.75, h / 8.3)) })),
  ...Array.from({ length: 64 }, (_, i) => ({ kind: 'bush', x: 17 + i * 3.7, z: 13 + i * 7.2 })),
]
const batches = names.map((_, i) => props.filter((p) => speciesIndex(p) === i))
const seen = new Map()
for (const lod of [0, 1, 2]) {
  const parent = new T.Group()
  build(parent, props, lod)
  assert.equal(parent.children.length, [5, 10, 11][lod])
  let plants = 0
  const budgets = names.map(() => 0)
  for (const m of parent.children) {
    assert.ok(m.isInstancedMesh && m.receiveShadow)
    const g = m.geometry
    for (const a of Object.values(g.attributes)) {
      assert.equal(a.count, g.attributes.position.count)
      assert.ok(a.array.every(Number.isFinite))
    }
    assert.ok(g.index.array.every((i) => i < g.attributes.position.count))
    if (m.name === 'Kıyı otları') {
      assert.equal(lod, 2)
      assert.ok(m.count >= 6 * 64 && m.count <= 11 * 64)
      continue
    }
    assert.equal(m.castShadow, lod === 2)
    const [label, part] = m.name.split(' · ')
    const j = names.indexOf(label)
    assert.ok(j >= 0)
    const items = batches[j]
    assert.equal(m.count, items.length)
    budgets[j] += g.index.count / 3
    if (part !== 'dal') {
      plants += m.count
      assert.equal(part, lod ? 'yaprak' : 'siluet')
      const material = m.material
      assert.equal(material.map.mipmaps.length, lod ? 10 : 9)
      const shader = { ...T.ShaderLib.lambert, uniforms: {} }
      material.onBeforeCompile(shader)
      if (lod) {
        assert.equal(shader.uniforms.treeClock, clock)
        assert.ok(shader.vertexShader.includes('groveBend'))
        const p = g.attributes.position
        if (j >= 3)
          for (let k = 0; k < p.count; k++) assert.ok(Math.hypot(p.getX(k), p.getZ(k)) * 1.17 * 1.1 < 1.35)
        g.computeBoundingBox()
        assert.ok(Math.abs(g.boundingBox.max.y - [8.3, 8.3, 8.3, 1.23, 1.38][j]) < 0.001)
      } else assert.ok(shader.fragmentShader.includes('viewMatrix[1]'))
    } else {
      assert.ok(m.material.normalMap)
      g.computeBoundingBox()
      assert.ok(g.boundingBox.min.y < 0.001)
    }
    const prior = seen.get(label)
    if (prior) assert.deepEqual(m.instanceMatrix.array, prior)
    else seen.set(label, m.instanceMatrix.array)
    const matrix = new T.Matrix4()
    items.forEach(({ x, z, chm }, i) => {
      m.getMatrixAt(i, matrix)
      const a = matrix.elements
      assert.ok(a.every(Number.isFinite))
      assert.equal(a[12], Math.fround(x))
      assert.equal(a[14], Math.fround(z))
      if (chm) assert.equal(a[5], Math.fround(chm))
    })
  }
  assert.equal(plants, props.length)
  assert.ok(Math.max(...budgets) <= [6, 2100, 3300][lod])
  console.log('LOD', lod, 'roots', plants, 'triangles', budgets)
}
console.log(
  'Three.js r' + T.REVISION,
  'site',
  siteTrees.map((t) => names[speciesIndex(t)]),
)
