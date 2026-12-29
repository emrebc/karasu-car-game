import { readFileSync } from 'node:fs'
import { inject } from '../../pilot184/hooks.mjs'

function between(code, a, b, replacement) {
  const start = code.indexOf(a),
    end = code.indexOf(b, start + 1)
  if (start < 0 || end <= start) throw Error('Ağaç bağlantısı değişti: ' + a)
  return code.slice(0, start) + replacement + code.slice(end)
}

// Apply after atlasPlugin.transform. Keep its exact root matrices, its
// canopy-height adjustment, dune grass, terrain hook and city tile lifecycle.
export function treesPlugin(code, id) {
  if (!id.endsWith('/src/plants.ts')) return code
  if (!code.includes('const factor=plants[i].chm??h')) throw Error('Önce atlasPlugin çağrılmalı')
  const payload = readFileSync(new URL('./grove.gz', import.meta.url), 'base64')
  code = inject(
    code,
    "import { bark, leaf, mask, reliefFor } from './materials'",
    "import { loadGrove, foliageMaterials, speciesIndex } from '../coast/trees/library.ts'",
  )
  code = between(
    code,
    '// Separate upright',
    '// Small fans',
    "const grove = await loadGrove('" + payload + "')\n",
  )
  code = between(
    code,
    '  const forms =',
    '  const grass =',
    '  const materials = foliageMaterials(grove,clock)\n',
  )
  code = between(code, '  const barkProfile =', '  const m = new T.Matrix4()', '')
  code = between(
    code,
    '    for (const variant of',
    '        const fans =',
    `
    const collections = Array.from({length:grove.length},()=>[] as (CityPlant & {chm?:number})[])
    for(const root of props) collections[speciesIndex(root)].push(root)
    for(const [variant, plants] of collections.entries()){
      const shrub = variant>=3
      if(variant===3 && lod===2 && (plants.length||collections[4].length)){
        const plants = collections[3].concat(collections[4])
`,
  )
  code = inject(
    code,
    'const form = shrub ? bushes[lod] : forms[variant][lod]',
    `
    if(!plants.length) continue
    const model=grove[variant]
    const form=model.levels[lod]
    const trunk=model.bark
    const canopy=lod?materials[variant].close:materials[variant].far`,
  )
  code = inject(
    code,
    "batch.name = shrub ? 'Kıyı çalısı' : index ? 'Ağaç • yaprak' : 'Ağaç • dal'",
    "batch.name = model.name + (index ? (lod?' · yaprak':' · siluet') : ' · dal')",
  )
  return inject(
    code,
    'tint.setRGB((shrub ? 0.73 : 0.58) + 0.44 * c, 0.83 + 0.33 * a, 0.66 + 0.39 * b)',
    'tint.setRGB(.83+.4*c,.9+.25*a,.83+.32*b).multiplyScalar(shrub?1.32:variant===1?1.21:1.0)',
  )
}
