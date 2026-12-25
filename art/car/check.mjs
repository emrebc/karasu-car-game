// Optional isolated studio shots: node art/car/check.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 0, host: '127.0.0.1' } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1120, height: 708 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  await page.goto(server.resolvedUrls.local[0] + 'art/car/preview.html')
  await page.waitForFunction(() => typeof window.shot === 'function', null, { timeout: 15000 })
  const views = { rear: [0, 2, 6], side: [-4, 2, 5], front: [5, 0.93, -4], elevated: [-1.5, 3.6, 6] }
  for (const [name, pose] of Object.entries(views)) {
    const stats = await page.evaluate((p) => window.shot(...p), pose)
    assert.ok(stats.calls > 1 && stats.triangles > 500)
    console.log(name, stats)
    await page.screenshot({ path: 'test-results/car/' + name + '.png' })
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
