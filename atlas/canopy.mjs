// Use the pinned OpenCities reader with the tile at Karasu. Upstream
// exports peaksIn but currently keeps its V2 tile selector private.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
mkdirSync('.local/atlas', { recursive: true })
process.env.OPENCITIES_CACHE = resolve('.local/atlas/tree-cache')
const src = resolve('.local/references/opencities/packages/opencities/src/builder')
const original = readFileSync(src + '/crowns.mjs', 'utf8')
const adapter = original
  .replace('async function crownsIn(', 'export async function crownsIn(')
  .replaceAll('from "./', 'from "' + pathToFileURL(src) + '/')
writeFileSync('.local/atlas/chm.mjs', adapter)
const { crownsIn } = await import('../.local/atlas/chm.mjs')
const crowns = await crownsIn([41.096, 30.658, 41.123, 30.718], ['1203232333'])
console.log(crowns.length, crowns[0])
if (!crowns.length) throw Error('Coverage missing')
writeFileSync('atlas/crowns.json.gz', gzipSync(JSON.stringify(crowns)))
