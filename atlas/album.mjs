import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const coast = process.argv.includes('--coast')
const { frames } = coast ? await import('../coast/plugin.mjs') : await import('./plugin.mjs')

const out = coast ? 'play/Yali-Kiyi/' : 'play/Yali-Galeri/'
const dir = (width) =>
  coast ? 'test-results/coast/' + width + '/coast/' : 'test-results/atlas/' + width + '/atlas/'
const text = (file) => readFileSync(file, 'utf8')
const surfaces = JSON.parse(text('atlas/finishes/index.json'))
const looks = JSON.parse(text('atlas/looks.json'))
const uses = Array(12).fill(0)
for (const [, , code] of Object.values(looks)) uses[(code - 1) % 12]++
const swatches = [1, 2, 1, 1, 2, 2, 2, 1, 1, 1, 1, 1].map(
  (v, i) => 'cephe-' + String(i + 1).padStart(2, '0') + '-' + v,
)
const picks = [
  '184-gezi',
  'cephe-05-2',
  'site',
  'cephe-10-1',
  'ev',
  'kiyi-aksam',
  'vatan-gezi',
  'yali',
  'ev-gece',
]
const groups = {
  Seçki: picks,
  Cepheler: swatches,
  Sokaklar: [
    'site',
    'sokak',
    '184-gezi',
    'ev',
    'plaj-gezi',
    'cephe',
    'daire',
    'egim',
    'barbaros',
    'vatan',
    'plaj',
    'surus',
  ],
  Kıyı: ['kiyi', 'dalga', 'yali', 'kopru', 'dogu', 'sahil', 'panorama', 'kiyi-aksam'],
  'Gece ve yağmur': ['ev-gece', 'gece', 'vatan-gezi', 'yagis', 'piri-yagmur', 'surus-yagmur'],
}
const studio = coast
  ? {
      '184-gezi-webgpu': ['184. Sokak · 180. Sokak kavşağı', 'WebGPU ışın izleme', '184-gezi'],
      'site-threert': ['66 Evler · Işın izleme', 'ThreeRT', 'site'],
    }
  : {}
if (coast) {
  swatches.push('cephe-05-1')
  const n = Object.values(looks).filter((a) => (a[2] - 1) % 24 === 4).length
  uses[4] -= n
  uses.push(n)
  surfaces.push({
    ...JSON.parse(text('coast/maps/index.json'))[0],
    creators: ['Rob Tuytel · Synth-6K'],
    url: 'https://polyhaven.com/a/castle_brick_02_red',
  })
  groups.Kıyı.unshift('kirilan', 'aksam')
  groups.Seçki.splice(3, 0, 'kirilan', ...Object.keys(studio))
  groups.Sokaklar.push(...Object.keys(studio))
}
const ids = [...new Set(Object.values(groups).flat())]
if (process.argv.includes('--ids')) {
  console.log(ids.filter((id) => !studio[id]).join(' '))
  process.exit(0)
}
const cameras = {},
  rows = []
for (const name of ['Render', '4K']) mkdirSync(out + name, { recursive: true })
const preview = async (path, w) =>
  'data:image/jpeg;base64,' +
  (await sharp(path).resize(w).jpeg({ quality: 86 }).toBuffer()).toString('base64')
const files = ['index.html', 'KAYNAKLAR.txt', 'kameralar.json']
for (const id of ids) {
  const trace = studio[id]
  const [, baseLabel, w, , , night, building] = frames.find((f) => f[0] === (trace?.[2] ?? id))
  const label =
    trace?.[0] ?? (coast && id === 'cephe-05-1' ? 'Kırmızı tuğla · Batı Karadeniz Caddesi' : baseLabel)
  const src = 'Render/' + id + '.jpg',
    big = '4K/' + id + '.jpg'
  const tags = Object.keys(groups).filter((group) => groups[group].includes(id))
  const surface = building ? surfaces[swatches.indexOf(id)] : null
  if (surface)
    assert.equal(swatches.indexOf(id) === 12 ? 4 : swatches.indexOf(id), (looks[building][2] - 1) % 12)
  // Derive the preview from the exact same instant as the full-size download.
  const input = (trace ? 'test-results/coast/studio/' : dir(3840)) + id + '.jpg'
  const { width, height } = await sharp(input).metadata()
  assert.equal(width, 3840)
  assert.equal(height, 2160)
  copyFileSync(input, out + big)
  await sharp(input)
    .resize(1920, 1080)
    .jpeg({ quality: 94, chromaSubsampling: '4:4:4' })
    .toFile(out + src)
  files.push(src, big)
  const camera = trace
    ? JSON.parse(text('test-results/coast/studio/' + id + '.json'))
    : JSON.parse(text(dir(3840) + id + '.json'))
  assert.equal(camera.width, 3840)
  if (!trace) assert.equal(camera.label, baseLabel)
  cameras[id] = { ...camera, label, building, material: surface?.id, url: surface?.url }
  const info = trace
    ? trace[1] + ' · Piksel başına ' + camera.spp + ' örnek'
    : surface
      ? 'Temsili cephe · ' + surface.mm.map((v) => (v / 1000).toLocaleString('tr-TR')).join(' × ') + ' m doku'
      : (night ? 'Gece' : ['Yağmur sonrası', 'Gündüz', 'Yağmur'][w]) +
        ' · ' +
        (tags.includes('Kıyı') ? 'Karadeniz kıyısı' : 'Yalı Mahallesi')
  const texture = surface
    ? await preview(
        (surface.id === 'red_brick' ? 'coast/maps/' : 'atlas/finishes/') + surface.id + '-c.webp',
        240,
      )
    : null
  rows.push({
    id,
    label,
    info,
    tags,
    texture,
    buildings: surface ? uses[swatches.indexOf(id)] : undefined,
    creator: surface?.creators.join(', '),
    thumb: await preview(out + src, 212),
    src,
    big,
  })
}
const sources = [
  ...(coast ? ['coast/NOTICE.txt', 'coast/trees/NOTICE.txt', 'coast/studio/NOTICE.txt'] : []),
  'atlas/NOTICE.txt',
  'atlas/street/STREET.md',
  'play/Yali-Atlas/ATTRIBUTION.txt',
  'play/Yali-Atlas/LICENSES.txt',
  'public/NOTICE.txt',
  'public/world/ATTRIBUTION.txt',
  'public/traffic/NOTICE.txt',
  'district/terrain-attribution.txt',
  'pilot184/JakSim-LICENSE.txt',
  ...['three-fenestra', 'n8ao', 'three-hex-tiling'].map(
    (name) => 'pilot184/node_modules/' + name + '/LICENSE',
  ),
]
writeFileSync(
  out + 'KAYNAKLAR.txt',
  sources.map((f) => f + '\n\n' + text(f)).join('\n\n------------------------\n\n'),
)
writeFileSync(out + 'kameralar.json', JSON.stringify(cameras, null, 2) + '\n')
const safeJSON = (value) => JSON.stringify(value).replaceAll('<', '\\u003c')
writeFileSync(
  out + 'index.html',
  text('atlas/album.html')
    .replace('Karasu · Yalı Mahallesi', coast ? 'Karasu · Yalı Mahallesi · Kıyı' : 'Karasu · Yalı Mahallesi')
    .replace(
      'Görüntüler oyun motorundan alındı.',
      coast
        ? `Kıyı sürümünde Takram atmosferi, Lumio ışıkları, Tidewater dalgaları, Synth-6K tuğla ve çakıl dokuları ile TreeGen bitki örtüsü bulunur. Türler ve sığ su eğimi tahminidir.</p><p><b>Işın izleme</b> · 184. Sokak ve 66 Evler’in iki özel karesi, aynı geometri kesitleriyle WebGPU ve ThreeRT üzerinden ayrı olarak üretildi. Işık ve yüzeyler bu karelere özel ayarlandı. Diğer görüntüler sürüş sahnesinden alındı.`
        : 'Görüntüler oyun motorundan alındı.',
    )
    .replace('/*ALBUM*/', () => safeJSON(rows))
    .replace('/*GROUPS*/', () => safeJSON(groups)),
)
execFileSync('zip', ['-q', '-0', '-FS', 'Yali-Render.zip', ...files], { cwd: out })
console.log('Galeri', rows.length, '4K', swatches.length, 'cephe')
