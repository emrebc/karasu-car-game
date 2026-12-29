import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import sharp from 'sharp'
const data = '.local/atlas/scans/',
  out = 'atlas/finishes/'
mkdirSync(data, { recursive: true })
mkdirSync(out, { recursive: true })
function fetchFile(url, file) {
  if (!existsSync(file))
    execFileSync('curl', [
      '--retry',
      '2',
      '--max-time',
      '50',
      '-A',
      'Karasu-Render/1.0',
      '-fsSL',
      url,
      '-o',
      file,
    ])
  return readFileSync(file)
}
const names = [
  'painted_plaster_wall',
  'grey_plaster_02',
  'clay_plaster',
  'plastered_wall_02',
  'brick_wall_001',
  'painted_brick',
  'sandstone_brick_wall_01',
  'stacked_stone_wall',
  'exterior_wall_cladding',
  'wood_plank_wall',
  'concrete_wall_005',
  'ribbed_concrete_wall',
  'clay_roof_tiles_02',
  'clay_roof_tiles_03',
  'grey_roof_tiles',
  'roof_tiles_14',
]
const meta = JSON.parse(fetchFile('https://api.polyhaven.com/assets?t=textures', '.local/atlas/assets.json'))
const index = []
const size = 640
for (let i = 0; i < names.length; i++) {
  const id = names[i],
    info = JSON.parse(fetchFile('https://api.polyhaven.com/files/' + id, data + id + '.json'))
  const entry = {
    id,
    url: 'https://polyhaven.com/a/' + id,
    creators: Object.keys(meta[id].authors),
    mm: meta[id].dimensions,
    source: [],
  }
  console.log(id, Object.keys(info), entry.mm)
  const raw = await Promise.all(
    ['Diffuse', 'nor_gl', 'rough'].map(async (tag) => {
      const key = Object.keys(info).find(
        (k) => k.toLowerCase() === tag.toLowerCase() || (tag === 'Diffuse' && k === 'diff'),
      )
      const f = info[key]?.['1k']?.jpg || info[key]?.['1k']?.png
      if (!f) throw Error(tag + ': ' + id)
      const bytes = fetchFile(f.url, data + id + '-' + tag)
      if (createHash('md5').update(bytes).digest('hex') !== f.md5) throw Error('hash')
      entry.source.push({ url: f.url, md5: f.md5 })
      return sharp(bytes)
        .resize(size, size, { fit: 'fill' })
        .toColourspace('srgb')
        .removeAlpha()
        .raw()
        .toBuffer()
    }),
  )
  let [albedo, relief, rough] = raw,
    average = [0, 0, 0]
  for (let j = 0; j < relief.length; j += 3) {
    relief[j + 2] = rough[j]
    for (let k = 0; k < 3; k++) average[k] += albedo[j + k]
  }
  entry.mean = average.map((a) => +(a / (size * size * 255)).toFixed(4))
  for (let [channel, buffer] of [
    ['c', albedo],
    ['n', relief],
  ])
    await sharp(buffer, { raw: { width: size, height: size, channels: 3 } })
      .webp({ quality: channel === 'c' ? 93 : 91, smartSubsample: true })
      .toFile(out + id + '-' + channel + '.webp')
  index.push(entry)
}
writeFileSync(out + 'index.json', JSON.stringify(index, null, 2) + '\n')
