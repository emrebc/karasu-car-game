import { createServer } from 'node:http'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import sharp from 'sharp'

const names = ['red_brick', 'pebbles']
const server = createServer(async (req, res) => {
  const path = req.url
  if (path === '/') {
    res.setHeader('Content-Type', 'text/html')
    res.end('<title>Yalı malzeme üretimi</title>')
    return
  }
  if (!/^\/src\/[\w-]+\.js$/.test(path) && !names.some((n) => path === '/presets/ntc-4k/' + n + '.s6k')) {
    res.writeHead(404).end()
    return
  }
  try {
    res.setHeader('Content-Type', path.endsWith('.js') ? 'text/javascript' : 'application/octet-stream')
    res.end(await readFile('.local/references/synth-6k' + path))
  } catch {
    res.writeHead(404).end()
  }
})
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  const page = await browser.newPage()
  page.on('console', (m) => console.log(m.text().slice(0, 550)))
  await page.goto('http://127.0.0.1:' + server.address().port)
  await page.evaluate(async () => {
    const { Synth6kBaker } = await import('/src/s6k-baker.js')
    const a = await navigator.gpu.requestAdapter()
    const d = await a.requestDevice()
    d.onuncapturederror = (e) => console.error(e.error.message)
    window.baker = new Synth6kBaker(d)
  })
  const specs = []
  for (const id of names) {
    const size = 2048
    const result = await page.evaluate(
      async ({ id, size }) => {
        const bytes = await (await fetch('/presets/ntc-4k/' + id + '.s6k')).arrayBuffer()
        const d = baker.device
        const maps = await baker.bakeMaterial(bytes, {
          size,
          format: 'rgba8',
          mode: 'tiled',
          generateMips: false,
        })
        const out = []
        for (const t of [maps.tex0, maps.tex1]) {
          const b = d.createBuffer({
            size: size * size * 4,
            usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
          })
          const enc = d.createCommandEncoder()
          enc.copyTextureToBuffer({ texture: t }, { buffer: b, bytesPerRow: 4 * size }, [size, size])
          d.queue.submit([enc.finish()])
          await b.mapAsync(GPUMapMode.READ)
          out.push(new Uint8Array(b.getMappedRange()).toBase64())
          b.unmap()
          b.destroy()
          t.destroy()
        }
        return out
      },
      { id, size },
    )
    const [albedo, normals] = result.map((b) => Buffer.from(b, 'base64'))
    for (let i = 0; i < normals.length; i += 4) {
      normals[i + 2] = albedo[i + 3]
      normals[i + 3] = albedo[i + 3] = 255
    }
    const mean = []
    for (const [suffix, bytes] of [
      ['c', albedo],
      ['n', normals],
    ]) {
      const src = sharp(bytes, { raw: { width: size, height: size, channels: 4 } }).removeAlpha()
      const { channels } = await src.stats()
      if (channels[0].stdev < 1) throw Error('Boş doku ' + id)
      console.log(
        id,
        suffix,
        channels.map((a) => [a.min, Math.round(a.mean), a.max]),
      )
      if (suffix === 'c') mean.push(...channels.slice(0, 3).map((a) => a.mean / 255))
      await src
        .clone()
        .webp({ quality: 95 })
        .toFile('.local/coast/' + id + '-' + suffix + '.webp')
      await src
        .resize(640)
        .webp({ quality: 94 })
        .toFile('coast/maps/' + id + '-' + suffix + '.webp')
    }
    specs.push({ id, mean, mm: Array(2).fill(id === 'pebbles' ? 1600 : 3200) })
  }
  await writeFile('coast/maps/index.json', JSON.stringify(specs))
} finally {
  await browser.close()
  server.close()
}
