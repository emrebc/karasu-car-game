// Build tileable game textures from the pinned CC0 scans. Never runs in the browser.
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, copyFile, rename } from 'node:fs/promises'
import sharp from 'sharp'

const scans = JSON.parse(await readFile('art/materials/scans.json', 'utf8'))
const cache = '.local/pbr/scans'
const bin = (name) => (existsSync('.local/ktx/bin/' + name) ? '.local/ktx/bin/' + name : name)
const digest = (data) => createHash('sha256').update(data).digest('hex')
await mkdir(cache, { recursive: true })
async function pixels(source, size) {
  const { url, sha256 } = source
  const path = cache + '/' + url.split('/').at(-1)
  if (!existsSync(path)) {
    const u = new URL(url)
    if (u.origin !== 'https://dl.polyhaven.org') throw Error('Unknown source ' + url)
    execFileSync('curl', ['-fsSL', '--retry', '2', '-o', path + '.part', url])
    if (digest(await readFile(path + '.part')) !== sha256) throw Error('Scan changed ' + url)
    await rename(path + '.part', path)
  }
  const bytes = await readFile(path)
  if (digest(bytes) !== sha256) throw Error('Check cached source ' + path)
  return sharp(bytes).resize(size, size).removeAlpha().raw().toBuffer()
}
async function encode(name, data, width, channels, linear) {
  const png = '.local/pbr/' + name + '.png'
  const file = '.local/pbr/' + name + '.ktx2'
  await sharp(data, { raw: { width, height: width, channels } })
    .png()
    .toFile(png)
  // Three.js expects the same orientation as a flipped TextureLoader JPEG.
  const options =
    linear || name === 'asphalt'
      ? ['--encode', 'uastc', '--uastc_quality', '2', '--zcmp', '8']
      : ['--encode', 'etc1s', '--qlevel', '250', '--clevel', '2']
  execFileSync(
    bin('toktx'),
    [
      '--t2',
      '--genmipmap',
      '--lower_left_maps_to_s0t0',
      '--assign_oetf',
      linear ? 'linear' : 'srgb',
      ...options,
      '--threads',
      '4',
      file,
      png,
    ],
    { stdio: 'inherit' },
  )
  execFileSync(bin('ktx'), ['validate', file], { stdio: 'inherit' })
  await copyFile(file, 'public/materials/' + name + '.ktx2')
  console.log(name, width)
}
const selected = process.argv.slice(2)
for (const name of selected.length ? selected : Object.keys(scans)) {
  const spec = scans[name]
  if (!spec) throw Error('Unknown material ' + name)
  if (name === 'leaves') {
    const side = 2048
    const rgb = await pixels(spec.leaves_diff, side)
    const mask = await pixels(spec.leaves_alpha, side)
    const rgba = Buffer.alloc(side * side * 4)
    for (let i = 0; i < side * side; i++) {
      rgba[4 * i] = rgb[3 * i]
      rgba[4 * i + 1] = rgb[3 * i + 1]
      rgba[4 * i + 2] = rgb[3 * i + 2]
      rgba[4 * i + 3] = mask[3 * i + 1]
    }
    await encode(name, rgba, side, 4, false)
    continue
  }
  const plaster = name === 'plaster'
  const size = spec.Diffuse.url.includes('/4k/') ? 4096 : 2048
  const rgb = await pixels(spec.Diffuse, size)
  const arm = await pixels(spec.arm, size)
  // Bake only short-range cavity occlusion. Building and vehicle shadows remain dynamic.
  for (let i = 0; i < rgb.length; i += 3) {
    const k = Math.sqrt(1 - (1 - arm[i] / 255) * (name === 'asphalt' ? 0.22 : 0.46))
    for (let j = i; j < i + 3; j++) rgb[j] = Math.round(rgb[j] * k)
  }
  if (!plaster) await encode(name, rgb, size, 3, false)
  const n = 2048
  const xy = await pixels(spec.nor_gl, n)
  const orm = await pixels(spec.arm, n)
  const channels = plaster ? 4 : 3
  const packed = Buffer.alloc(n * n * channels)
  for (let i = 0; i < n * n; i++) {
    const j = i * channels
    packed[j] = xy[i * 3]
    packed[j + 1] = xy[i * 3 + 1]
    packed[j + 2] = orm[i * 3 + 1]
    if (plaster) packed[j + 3] = rgb[i * 3 + 1]
  }
  await encode(name + '-surface', packed, n, channels, true)
}
