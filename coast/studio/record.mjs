import { readFileSync, writeFileSync } from 'node:fs'
import sharp from 'sharp'
export async function record(id, engine, spp, width) {
  const key = id + '-' + engine
  const root = 'test-results/coast/studio/' + key
  const meta = await sharp(root + '.png').metadata()
  if (meta.width !== width || meta.height !== Math.round((width * 9) / 16))
    throw Error(key + ' boyutları hatalı')
  const { entries, ...view } = JSON.parse(readFileSync('.local/coast/shots/' + id + '/scene.json', 'utf8'))
  const triangles = entries.reduce((total, item) => total + item.triangles, 0)
  writeFileSync(
    root + '.json',
    JSON.stringify({ width, height: meta.height, engine, spp, triangles, ...view }, null, 2),
  )
}
