import { build } from 'esbuild'
import { resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
const n = '.local/coast/native/'
const name = process.argv[2] || 'site'
if (!/^[a-z0-9-]+$/.test(name)) throw Error(name)
const w = Number(process.env.WIDTH || 1600),
  spp = Number(process.env.SPP || 16)
const out = 'test-results/coast/studio/'
mkdirSync(out, { recursive: true })
const config = { format: 'iife', target: 'es2022', bundle: true, minify: true }
await build({
  ...config,
  platform: 'neutral',
  entryPoints: [n + 'path/js/index.ts'],
  outfile: n + 'runtime.js',
})
await build({
  ...config,
  platform: 'browser',
  entryPoints: ['coast/studio/native.js'],
  outfile: n + 'yali.js',
  alias: {
    '@threert/three/path': resolve(n + 'packages/three/src/path.ts'),
    three: resolve('coast/studio/node_modules/three'),
  },
})
execFileSync(
  n + 'path/target/release/threert-path-sample',
  [
    '--runtime',
    n + 'runtime.js',
    '--script',
    n + 'yali.js',
    '--assets',
    '.local/coast/shots/' + name,
    '--presets',
    n + 'presets',
    '--size',
    w + 'x' + Math.round((w * 9) / 16) + '@1',
    '--bounces',
    '3',
    '--spp',
    '1',
    '--scale',
    '1',
    '--frames',
    '2',
    '--timeout',
    '180',
    '--reference-spp',
    String(spp),
    '--shot',
    out + name + '-threert.png',
  ],
  { stdio: 'inherit' },
)
import { record } from './record.mjs'
await record(name, 'threert', spp, w)
