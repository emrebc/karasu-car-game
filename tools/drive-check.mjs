import { pathToFileURL } from 'node:url'
const portable = process.argv.includes('--portable')
// Browser test against the packaged game. No external map or test server required.
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('test-results', { recursive: true })
const server = portable ? null : await preview({ preview: { host: '127.0.0.1', port: 4198 } })
const apple = process.argv.includes('--webkit')
let browser
try {
  browser = apple
    ? await webkit.launch()
    : await chromium.launch({
        channel: process.env.CHROME_CHANNEL || 'chrome',
        headless: true,
        args: ['--enable-gpu'],
      })
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, hasTouch: false })
  page.setDefaultTimeout(18000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url() + ': ' + r.status())
  })
  const inspect = () => page.evaluate(() => window.inspectDrive())
  const shot = async (name) => {
    await page.waitForTimeout(550)
    await page.screenshot({ path: 'test-results/' + (apple ? 'webkit-' : '') + name + '.jpg', quality: 93 })
  }
  const press = (key) => page.keyboard.press(key)
  if (portable) await page.context().setOffline(true)
  await page.goto(
    (portable ? pathToFileURL('play/Karasu.html').href : server.resolvedUrls.local[0]) + '?test',
  )
  await page.waitForSelector('[data-ready]').catch((err) => {
    console.error(errors)
    throw err
  })
  await page.waitForSelector('#loading', { state: 'hidden' })
  const start = await inspect()
  assert.ok(start.onRoad && start.buildings > 1000)
  await shot('coast')
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.inspectDrive().speed > 10)
  const rate = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0,
          first = performance.now()
        function sample(t) {
          n++
          if (t - first > 1300) resolve(Math.round((n * 1000) / (t - first)))
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }),
  )
  await page.keyboard.up('w')
  const moving = await inspect()
  assert.ok(moving.speed > 12 && moving.x < start.x - 8)
  console.log('1440×810 headless moving FPS', rate, moving)
  await page.keyboard.down('d')
  await page.waitForFunction((a) => window.inspectDrive().yaw < a - 0.04, start.yaw)
  await page.keyboard.up('d')
  await page.keyboard.down('s')
  await page.waitForFunction(() => window.inspectDrive().speed < 1)
  await page.keyboard.up('s')
  await press('Escape')
  await page.waitForSelector('dialog[open]')
  const paused = await inspect()
  await shot('map')
  assert.equal((await inspect()).x, paused.x)
  await page.click('#weather')
  await page.click('#quality')
  await page.click('#restart')
  await page.waitForFunction(() => window.inspectDrive().quality === 1)
  assert.equal((await inspect()).weather, 1)
  await press('c')
  assert.equal((await inspect()).mode, 1)
  await press('c')
  await shot('hood')
  await page.click('#sound')
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  await page.click('#camera')
  await page.click('#mapOpen')
  await page.click('#weather')
  const box = await page.locator('#full').boundingBox()
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.5)
  await page.waitForSelector('dialog', { state: 'hidden' })
  await page.waitForTimeout(550)
  const dest = await inspect()
  assert.ok(dest.onRoad && Math.abs(dest.x - start.x) > 150)
  await shot('city')
  await press('r')
  await page.setViewportSize({ width: 844, height: 390 })
  if (!apple) {
    const dev = await page.context().newCDPSession(page)
    await dev.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await page.waitForSelector('[data-key="KeyW"]')
    const pad = page.locator('[data-key="KeyW"]')
    const b = await pad.boundingBox()
    await dev.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: b.x + 20, y: b.y + 20 }],
    })
    await page.waitForFunction(() => window.inspectDrive().speed > 2)
    await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await shot('mobile')
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('portrait')
  await page.click('#pause')
  await page.click('#restart')
  assert.ok(Math.abs((await inspect()).x - start.x) < 0.01)
  assert.deepEqual(errors, [])
  console.log(
    'Drive, steering, brake, resume, weather, map, camera, audio switch, mobile pedal and recovery passed',
  )
} finally {
  await browser?.close()
  await server?.close()
}
