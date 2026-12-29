import { mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { gzipSync } from 'node:zlib'
const root = resolve(import.meta.dirname, '../..')
process.env.OPENCITIES_CACHE = resolve(root, '.local/atlas-gis/http')
const { overturePieces } = await import(
  resolve(root, '.local/references/opencities/packages/opencities/src/builder/overture.mjs')
)
const messages = []
const buildings = await overturePieces([41.096, 30.659, 41.127, 30.719], (msg) => {
  console.log(msg)
  messages.push(msg)
})
mkdirSync(resolve(root, '.local/atlas-gis'), { recursive: true })
writeFileSync(
  resolve(root, '.local/atlas-gis/overture.json.gz'),
  gzipSync(JSON.stringify({ messages, buildings })),
)
