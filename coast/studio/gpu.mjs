import { build } from 'esbuild'
import { chromium } from 'playwright'
import { createServer } from 'node:http'
import { readFile, mkdir } from 'node:fs/promises'
const name = process.argv[2] || '184-gezi'
if (!/^[a-z0-9-]+$/.test(name)) throw Error(name)
const dir = '.local/coast/shots/' + name
const width = Number(process.env.WIDTH || 1600),
  height = Math.round((width * 9) / 16),
  spp = Number(process.env.SPP || 24)
const { outputFiles } = await build({
  entryPoints: ['coast/studio/gpu.js'],
  write: false,
  minify: true,
  bundle: true,
  format: 'iife',
  target: 'es2022',
  plugins: [
    {
      name: 'webgpu',
      setup(build) {
        build.onResolve({ filter: /^three$/ }, () => ({ path: import.meta.resolve('three/webgpu').slice(7) }))
      },
    },
  ],
})
const server = createServer(async (req, res) => {
  if (req.url === '/')
    return res
      .setHeader('Content-Type', 'text/html')
      .end('<style>body{margin:0}</style><link rel="icon" href="data:,"><script src="/studio.js"></script>')
  if (req.url === '/studio.js')
    return res.setHeader('Content-Type', 'text/javascript').end(outputFiles[0].contents)
  if (!/^\/[\w-]+\.(json|jpg|bin|png|hdr)$/.test(req.url)) return res.writeHead(404).end()
  try {
    res.end(await readFile(dir + req.url))
  } catch {
    res.writeHead(404).end()
  }
})
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const page = await browser.newPage({ viewport: { width, height } })
  page.on('console', (m) => console.log(m.type(), m.text().slice(0, 550)))
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto('http://127.0.0.1:' + server.address().port)
  const counts = await page.evaluate((spp) => window.trace(spp), spp)
  if (counts.avg < spp - 0.1) throw Error(JSON.stringify(counts))
  console.log(counts)
  await mkdir('test-results/coast/studio', { recursive: true })
  await page.screenshot({ path: 'test-results/coast/studio/' + name + '-webgpu.png' })
} finally {
  await browser.close()
  server.close()
}
import { record } from './record.mjs'
await record(name, 'webgpu', spp, width)
