import { createServer } from 'vite'
import { chromium } from 'playwright'
import { readFileSync, writeFileSync } from 'node:fs'
const server = await createServer({
  root: 'coast/bake',
  configFile: false,
  publicDir: false,
  server: { host: '127.0.0.1', port: 0, hmr: false, fs: { allow: ['..'] } },
  optimizeDeps: { include: ['three', '@takram/three-atmosphere'] },
  plugins: [
    {
      name: 'scattering',
      configureServer(v) {
        v.middlewares.use((req, res, next) => {
          if (req.url === '/') {
            res.setHeader('Content-Type', 'text/html')
            res.end('<script type="module" src="/sky.js"></script>')
          } else if (/^\/atm\/[a-z_]+\.bin$/.test(req.url))
            res.end(
              readFileSync('coast/bake/node_modules/@takram/three-atmosphere/assets' + req.url.slice(4)),
            )
          else next()
        })
      },
    },
  ],
})
await server.listen()
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  page.on('console', (m) => console.log(m.text().slice(0, 700)))
  page.on('pageerror', (e) => console.error(e.message))
  await page.goto('http://127.0.0.1:' + server.httpServer.address().port)
  const result = await page.evaluate(() => window.bake())
  writeFileSync('coast/maps/sky.json', JSON.stringify(result))
} finally {
  await browser.close()
  await server.close()
}
