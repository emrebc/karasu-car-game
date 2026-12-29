import assert from 'node:assert/strict'
import { readFile, writeFile, mkdir, rename } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
import sharp from 'sharp'
import { frames as pilotFrames } from './frames.mjs'
const wide = process.argv.includes('--district')
const edition = wide ? await import('../district/frames.mjs') : null
const frames = edition?.frames ?? pilotFrames

const out = resolve(wide ? 'play/Yali-Render' : 'play/Yali-184')
const photos = [],
  stats = []
const targets = ['Once', 'Yeni', '4K']
for (const directory of targets) await mkdir(out + '/' + directory, { recursive: true })
const labels = edition?.labels ?? {
  zemin: 'Alçak açıdan asfaltın pürüzlerine ve su birikintilerindeki yansımalara bakın.',
  kapi: 'Girişte kiremitleri, aydınlatmayı ve bahçe yolunu karşılaştırın.',
  avlu: 'İki sıra arasındaki çim, çiçeklikler ve bank çevresindeki gölgeler.',
  surus: 'Aracın arkasından yakın cepheler ve yol kenarındaki renk değişimi.',
  balkon: 'Tenteleri, korkulukları, yağmur oluklarını ve dış üniteleri inceleyin.',
  yakin: 'Yakın planda sıva, kapı, merdiven ve pencerelerin arkasındaki temsili odalar.',
  sira: 'Saçak ve denizlik gölgeleri ile değişen panjur yüksekliklerine bakın.',
  bati: 'Gölgede kalan cepheler ve ağaçların arasından geçen ışık.',
  ust: 'Ortak avluya bakan iki sıra ve saçak çizgileri. Blokların 5 + 6 dağılımı tahminidir.',
  aks: 'Site önünden 184. Sokak boyunca asfalt ve kaldırım birleşimi.',
  dogu: 'Sahil yönüne doğru yapı köşeleri ve yan cephelerdeki aşınma.',
  kose: 'Kavşak yönünde balkon çıkmaları ve uzaktaki binalar.',
  islak: 'Araç kamerasından ıslak zemindeki yansımalar ve su birikintileri.',
  yagmur: 'Yağışta giriş, saçak altı ve bahçe aydınlığı.',
  aksam: 'Karşı kaldırımdan kapı ve bahçe duvarı.',
  'gece-kapi': 'Gece giriş aydınlatması ve sokaktan görünen pencereler.',
  gece: 'Bahçe lambaları ve daireler arasındaki ışık farkları.',
}
const uhd = edition?.uhd ?? ['avlu', 'kapi', 'yakin', 'balkon', 'ust', 'surus', 'zemin', 'gece-kapi']
const dataUri = (raw) => 'data:image/jpeg;base64,' + raw.toString('base64')
async function capture(id, set, w, directory) {
  const prefix = (wide ? 'test-results/yali/' : 'test-results/pilot184/') + w + '/' + set + '/' + id
  const meta = JSON.parse(await readFile(prefix + '.json'))
  const jpg = await readFile(prefix + '.jpg')
  const m = await sharp(jpg).metadata()
  assert.equal(m.width, w)
  assert.equal(m.height, (w * 9) / 16)
  assert.equal(meta.width, w === 3840 ? 3840 : 2400)
  if (!wide) assert.equal(meta.road, '184. Sokak')
  else if (set === 'district') assert(Number.isFinite(meta.terrainHeight))
  assert(meta.frames > 0 && meta.calls > 100 && meta.triangles > 1e6)
  const sample = await sharp(jpg).resize(100).stats()
  assert(sample.channels[1].stdev > 10)
  await writeFile(out + '/' + directory + '/' + id + '.jpg', jpg)
  return { meta, jpg }
}
const compare = (a, b, id) => {
  for (const k of [
    'x',
    'z',
    'vehicle',
    'yaw',
    'weather',
    'night',
    'cameraX',
    'cameraZ',
    'road',
    'fov',
    'pose',
    'quality',
    'label',
  ])
    assert.deepEqual(a[k], b[k], id + ' ' + k)
}
assert.equal(Object.keys(labels).length, frames.length)
for (const [id, note] of Object.entries(labels)) {
  const [, name, weather, pose, , night = false] = frames.find((f) => f[0] === id)
  const a = await capture(id, wide ? 'original' : 'base', 1920, 'Once')
  const b = await capture(id, wide ? 'district' : 'pilot', 1920, 'Yeni')
  compare(a.meta, b.meta, id)
  assert.deepEqual(b.meta.pose, pose)
  assert.equal(b.meta.night, night)
  assert.equal(b.meta.weather, weather)
  assert.equal(b.meta.label, name)
  assert(!a.jpg.equals(b.jpg))
  const metric = { id, base: a.meta, pilot: b.meta }
  if (uhd.includes(id)) {
    const u = await capture(id, wide ? 'district' : 'pilot', 3840, '4K')
    compare(b.meta, u.meta, id)
    metric.uhd = u.meta
  }
  stats.push(metric)
  const group = wide
    ? 'Kot ≈ ' + b.meta.terrainHeight.toFixed(1).replace('.', ',') + ' m'
    : ['surus', 'aks', 'dogu', 'kose', 'islak', 'zemin'].includes(id)
      ? '184. Sokak'
      : '66 Evler'
  const condition = night ? 'Gece' : weather === 1 ? 'Gündüz' : weather === 0 ? 'Islak zemin' : 'Yağmur'
  const thumb = await sharp(b.jpg).resize(272, 153).jpeg({ quality: 85 }).toBuffer()
  photos.push({
    id,
    note,
    name,
    condition,
    group,
    thumb: dataUri(thumb),
    base: dataUri(a.jpg),
    pilot: dataUri(b.jpg),
  })
}
const licenses = (
  await Promise.all(
    [
      'public/NOTICE.txt',
      'public/world/ATTRIBUTION.txt',
      'public/world/ODbL-1.0.txt',
      'public/world/CDLA-Permissive-2.0.txt',
      'public/world/Apache-2.0.txt',
      ...(wide
        ? [
            'play/Yali-Arazi/ATTRIBUTION.txt',
            'play/Yali-Arazi/LICENSES.txt',
            'district/terrain-attribution.txt',
          ]
        : ['play/OpenCities-Yali/ATTRIBUTION.txt', 'play/OpenCities-Yali/LICENSES.txt']),
      'pilot184/JakSim-LICENSE.txt',
      ...['three-hex-tiling', 'three-fenestra', 'n8ao'].map((p) => 'pilot184/node_modules/' + p + '/LICENSE'),
    ].map(async (p) => p + '\n' + (await readFile(p, 'utf8'))),
  )
).join('\n\n')
const safe = (x) => JSON.stringify(x).replaceAll('<', '\\u003c')
let template = await readFile('pilot184/review.html', 'utf8')
if (wide)
  template = template
    .replaceAll('184. Sokak ve 66 Evler', 'Mahalle genelinde sürüş')
    .replace('Pilot çalışma', 'Yeni Yalı Mahallesi')
    .replace('Yali-184-', 'Yali-')
    .replace(
      /Görüntüler,\s+184\. Sokak[\s\S]*?1080 piksel\./,
      edition.description + ' Sağdaki kot, aracın bulunduğu yol üzerindeki yaklaşık değerdir.',
    )
const html = template.replace('__LICENSES__', () => safe(licenses)).replace('__PHOTOS__', () => safe(photos))
const med = (values) => values.sort((a, b) => a - b)[Math.floor(values.length / 2)].toFixed(1)
const ms = (key) => med(stats.map((v) => v[key].medianMs)).replace('.', ',')
const notes =
  [
    wide ? 'Yalı Mahallesi • Mahalle genelinde sürüş' : 'Yalı Mahallesi • 184. Sokak ve 66 Evler',
    'Karasu, Sakarya · Harita kesiti 25 Aralık 2026',
    '',
    'Once ve Yeni klasörlerinde aynı adlı karelerin kamera konumu, görüş açısı ve hava ayarı eşleşir. 4K klasöründe seçilen yeni kareler 3840 × 2160 piksel olarak bulunur. 1080p çıktıların render tamponu 2400 × 1350 pikseldir.',
    '',
    wide
      ? edition.description
      : 'OpenCities mahalle verisi ile eşleştirilen 31 bina izi ve iki yol kaydı kullanıldı. 66 Evler’de avluya bakan iki sıra ve toplam 11 blok doğrulandı. 5 + 6 dağılımı, üç kat, çatı ve cephe ayrıntıları, odalar ve peyzaj temsili. Bina izleri ve sokak ölçüleri oyundaki metre cinsinden koordinatlarında korundu.',
    '',
    'Çekimler Chrome ve Three.js ile oyunun ayrı bir önizlemesinde yapıldı. MapSynth, JakSim, three-fenestra, three-hex-tiling ve N8AO kullanıldı.',
    wide
      ? 'Kotlar, aracın bulunduğu yol üzerindeki tahmini yüksekliklerdir. Görsel arazi eğimi araç fiziğini değiştirmez.'
      : '1080p çekimlerde 17 kameranın kare süresi medyanlarının ortanca değeri eski sahnede ' +
        ms('base') +
        ' ms, önizlemede ' +
        ms('pilot') +
        ' ms. Tarayıcıda sabit kamera ölçümüdür. Sürüş veya telefon performansını göstermez.',
    '',
    ...photos.map(
      (f) =>
        f.id + ' • ' + f.group + ' / ' + f.name + ' / ' + f.condition + (uhd.includes(f.id) ? ' / 4K' : ''),
    ),
    '',
    'OpenCities · © OpenStreetMap katkıda bulunanları, ODbL 1.0 · Microsoft Global ML Building Footprints · GBHM, Chen vd. · Copernicus Sentinel-2. Diğer kaynaklar ve lisanslar LISANSLAR.txt dosyasındadır.',
  ].join('\n') + '\n'
await writeFile(out + '/index.html', html)
await writeFile(out + '/LISANSLAR.txt', licenses)
await writeFile(out + '/CEKIMLER.txt', notes)
await writeFile(out + '/kameralar.json', JSON.stringify(stats, null, 2) + '\n')
const temp = 'kareler-' + process.pid + '.zip'
execFileSync(
  'zip',
  [
    '-q',
    '-X',
    temp,
    'CEKIMLER.txt',
    'LISANSLAR.txt',
    'kameralar.json',
    ...photos.flatMap((f) =>
      ['Once', 'Yeni', ...(uhd.includes(f.id) ? ['4K'] : [])].map((d) => d + '/' + f.id + '.jpg'),
    ),
  ],
  { cwd: out },
)
execFileSync('unzip', ['-tq', temp], { cwd: out })
await rename(out + '/' + temp, out + (wide ? '/Yali-renderlar.zip' : '/Yali-184-renderlar.zip'))
console.log(photos.length, 'matched pairs', uhd.length, 'UHD', ms('base'), ms('pilot'))
