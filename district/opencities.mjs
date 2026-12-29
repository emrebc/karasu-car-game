import { sampleGrid, profile } from './elevation.mjs'
import { stepsOf } from '../.local/references/opencities/packages/opencities/src/builder/ground.mjs'
import assert from 'node:assert/strict'
import { writeFileSync, readFileSync } from 'node:fs'
export function terrainLayer({ scene, place, data, inventory, roads, grid, records, removed, root, half }) {
  const elevation = sampleGrid(grid)
  const sx = 83995 / (111320 * Math.cos((41.11 * Math.PI) / 180)),
    sz = 111063 / 111320
  const extent = 2580,
    across = 259
  const heights = Array.from({ length: across * across }, (_, k) =>
    elevation(((k % across) * 20 - extent) * sx, (Math.floor(k / across) * 20 - extent) * sz),
  )
  assert(heights.every(Number.isFinite))
  const sorted = heights.slice().sort((a, b) => a - b)
  const relief = sorted[Math.floor(sorted.length * 0.98)] - sorted[Math.floor(sorted.length * 0.02)]
  assert(relief > 0.25)
  scene.hills = { half: extent, across, low: 0, steps: stepsOf(heights, 0) }
  const credit = 'Copernicus DEM GLO-30 · 2021'
  place.sources.push({
    name: credit,
    license: 'Copernicus DEM licence',
    url: 'https://registry.opendata.aws/copernicus-dem/',
    used: 'Yumuşatılmış arazi kotu. ' + grid.credit,
  })
  place.heights =
    'Bina yüksekliklerinin 6’sı doğrudan kayıtlı, 3’ü kat sayısından türetildi. Arazi, yüzey modelinden hesaplanan yaklaşık zemin kotudur.'
  place.relief = +relief.toFixed(2)
  const roads3d = roads
    .map(({ name, id, points }) => {
      const { length, samples, best } = profile(points, elevation)
      const r = (x) => Math.round(x * 100) / 100
      return {
        name: name || 'Adsız yol',
        id,
        length: r(length),
        slope: best ? r(best.slope) : null,
        from: best ? r(best.from.d) : null,
        samples: samples.map(({ x, z, h, d }) => [...half([x, z]), r(h), r(d)]),
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'tr') || b.length - a.length)
  const stretch = roads3d
    .filter((a) => a.name !== 'Adsız yol' && a.slope !== null)
    .sort((a, b) => Math.abs(b.slope) - Math.abs(a.slope))[0]
  const all = roads3d.flatMap((r) => r.samples.map((s) => s[2]))
  inventory.terrain = { ...grid, heights: undefined }
  inventory.caveats =
    '25 Aralık 2026 tarihli izler ve 2021 sürümü Copernicus GLO-30. Zemin kotları yaklaşık, bina yükseklikleri ayrı verilerdir. 20 m çıktı aralığı ölçüm çözünürlüğünü artırmaz.'
  const bridge = {
    revision: inventory.source,
    buildings: [...records].filter(([id]) => !removed.has(id)).map(([id, b]) => [id, b.layer, b.index]),
    roads: roads.map((r) => r.id),
  }
  assert.equal(bridge.buildings.length, 2410)
  writeFileSync(root + '/district/map-index.json', JSON.stringify(bridge) + '\n')
  console.log(
    'OpenCities',
    across,
    'cells across, relief',
    place.relief,
    'roads',
    all.length,
    Math.min(...all),
    Math.max(...all),
    '200m',
    stretch.name,
    stretch.slope,
  )
  return {
    roads3d,
    range: [Math.min(...all), Math.max(...all)],
    strong: stretch.id,
    source: credit,
    notice: readFileSync(root + '/district/terrain-attribution.txt', 'utf8'),
  }
}
