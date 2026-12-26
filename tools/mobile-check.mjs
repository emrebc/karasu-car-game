// node tools/mobile-check.mjs [--webkit] after npm run build.
// DURATION sets drive time in ms. Timing percentiles (p50, p95, p99, max)
// depend on the host GPU, so only the rendering budgets are hard assertions.
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

const apple = process.argv.includes('--webkit')
const dir = 'test-results/' + (process.env.RUN || 'mobile') + (apple ? '-webkit' : '')
await mkdir(dir, { recursive: true })
const server = await preview({
  build: { outDir: process.env.BUILD || 'dist' },
  preview: { host: '127.0.0.1', port: 4208 },
})
const browser = apple
  ? await webkit.launch()
  : await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  // A high-DPI PC must retain the full automatic budget and quality controls.
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 2 })
  await desktop.goto(server.resolvedUrls.local[0] + '?test')
  await desktop.waitForSelector('#menu.setup[open]')
  assert(await desktop.isVisible('#qualitySetting'))
  const pc = await desktop.evaluate(() => {
    const canvas = document.querySelector('#view')
    return { mobile: inspectDrive().mobileRender, pixels: canvas.width * canvas.height }
  })
  if (!process.env.BUILD) assert.equal(pc.mobile, false)
  assert(pc.pixels > 2_290_000 && pc.pixels <= 2_300_000)
  await desktop.close()

  for (const weather of [0, 2]) {
    const page = await browser.newPage({
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 3,
      viewport: { width: 844, height: 390 },
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text())
    })
    await page.goto(server.resolvedUrls.local[0] + '?test')
    await page.waitForSelector('#loading', { state: 'hidden' })
    assert.equal(await page.isVisible('#qualitySetting'), false)
    if (weather) await page.locator('#weather button').nth(1).tap()
    await page.tap('#settingsDone')
    await page.tap('#applyCar')
    await page.waitForTimeout(2500)
    const start = await page.evaluate(() => inspectDrive())
    assert.equal(start.weather, weather)
    if (!process.env.BUILD) assert.equal(start.mobileRender, true)
    await page.screenshot({ path: dir + '/' + weather + '.png' })
    await page.evaluate(() => {
      window.framesLog = []
      const canvas = document.querySelector('#view')
      let last = performance.now()
      function sample() {
        const now = performance.now(),
          { speed, calls, triangles, x, z } = inspectDrive()
        framesLog.push({
          ms: now - last,
          speed,
          calls,
          triangles,
          x,
          z,
          width: canvas.width,
          height: canvas.height,
        })
        last = now
        if (!window.stopSample) requestAnimationFrame(sample)
      }
      requestAnimationFrame(sample)
    })
    const pad = await page.locator('[data-key="KeyW"]').boundingBox()
    const dev = apple ? null : await page.context().newCDPSession(page)
    if (dev)
      await dev.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x: pad.x + pad.width / 2, y: pad.y + pad.height / 2 }],
      })
    else await page.keyboard.down('w')
    await page.waitForTimeout(Number(process.env.DURATION || 8000))
    if (dev) await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    else await page.keyboard.up('w')
    const frames = await page.evaluate(() => {
      window.stopSample = true
      return framesLog
    })
    await writeFile(dir + '/' + weather + '.json', JSON.stringify(frames))
    const moving = frames.filter((f) => f.speed > 1)
    assert(moving.length > 30)
    const stats = {}
    for (const field of ['ms', 'triangles', 'calls']) {
      const sorted = moving.map((f) => f[field]).sort((a, b) => a - b)
      stats[field] = [0.5, 0.95, 0.99, 1].map((p) => +sorted[Math.ceil(sorted.length * p) - 1].toFixed(2))
    }
    const { width, height } = moving[0]
    console.log({
      weather,
      width,
      height,
      frames: moving.length,
      over33ms: moving.filter((f) => f.ms > 33.4).length,
      ...stats,
    })
    if (start.mobileRender) {
      assert(width * height <= 1050000)
      assert(stats.triangles[2] < 5000000, 'Mobile reflection or shadow budget exceeded')
    }
    assert.deepEqual(errors, [])
    await page.close()
  }
} finally {
  await browser.close()
  await server.close()
}
