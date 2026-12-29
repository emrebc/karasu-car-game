// Generate external material data offline. The pilot uses no network at runtime.
import { execFileSync } from 'node:child_process'
import { readdir, mkdir } from 'node:fs/promises'
import sharp from 'sharp'
const temp = '.local/pilot184/pbr'
await mkdir(temp, { recursive: true })
for (const name of ['worn_cracked_plaster', 'road_damaged', 'grass_path_2']) {
  execFileSync(
    '.local/references/Mapsynth/target/release/mapsynth',
    ['preset', name, '--out', temp, '--size', '1024'],
    { stdio: 'inherit' },
  )
  const files = await readdir(temp)
  const map = (suffix) => sharp(temp + '/' + files.find((s) => s.startsWith(name + '_' + suffix + '_')))
  if (name !== 'grass_path_2')
    await map('diff')
      .webp({ quality: 94 })
      .toFile('pilot184/assets/' + name + '.webp')
  const rgb = await map('nor_gl').removeAlpha().raw().toBuffer()
  const rough = await map('rough').greyscale().raw().toBuffer()
  if (rgb.length !== rough.length * 3) throw new Error(name)
  for (let i = 0; i < rough.length; i++) rgb[3 * i + 2] = rough[i]
  const packed = sharp(rgb, { raw: { width: 1024, height: 1024, channels: 3 } })
  if (name === 'grass_path_2') {
    const brightness = await map('diff').greyscale().raw().toBuffer()
    packed.joinChannel(brightness, { raw: { width: 1024, height: 1024, channels: 1 } })
  }
  await packed.webp({ lossless: true }).toFile('pilot184/assets/' + name + '_surface.webp')
}
