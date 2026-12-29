// Test the standalone local map without a server or external network.
import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { join, resolve } from 'node:path'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
const root = resolve(import.meta.dirname, '../..')
const terrain = true
const output = join(root, '.local/atlas-gis')
mkdirSync(output, { recursive: true })
const apple = process.argv.includes('--webkit')
const browser = await (apple
  ? webkit.launch()
  : chromium.launch({ channel: 'chrome', headless: true, args: ['--enable-gpu'] }))
try {
  const page = await browser.newPage({ viewport: { width: 1360, height: 800 } })
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.on('pageerror', (e) => errors.push(e.stack))
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  page.setDefaultTimeout(35000)
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(join(root, 'play/Yali-Atlas/index.html')).href)
  await page.waitForSelector('#loading', { state: 'hidden' }).catch((err) => {
    console.warn(errors)
    throw err
  })
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#city canvas')).opacity === '1')
  async function capture(name) {
    await page.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve))),
        ),
    )
    await page.screenshot({ path: join(output, (apple ? 'webkit-' : '') + name + '.png') })
  }
  if (terrain) {
    await page.click('[data-view="profile"]')
    assert.equal(await page.locator('#profile option').count(), 495)
    await capture('profile')
    await page.click('#gradeBtn')
    await page.locator('#chart').hover({ position: { x: 15, y: 12 } })
    assert((await page.textContent('#change')).includes('200 m'))
    await capture('grade')
    await page.click('[data-view="poi"]')
    await page.selectOption('#place', { label: 'Ulu Camii' })
    assert.equal(await page.textContent('#title'), 'Ulu Camii')
    await capture('poi')
  }
  for (const tab of ['street', 'district', 'site']) {
    await page.click('[data-view="' + tab + '"]')
    assert.equal(await page.getAttribute('[data-view="' + tab + '"]', 'aria-pressed'), 'true')
    await capture(tab)
    if (tab === 'site') {
      assert.equal(await page.isVisible('#key'), false)
      await page.mouse.click(460, 370)
      await page.waitForSelector('#details', { state: 'visible', timeout: 3000 })
      await capture('selection')
      await page.click('#close')
    } else {
      const bounds = await page.locator('#route').boundingBox()
      assert(bounds && bounds.width > 300 && bounds.height > 100, tab + ' map key missing')
      await page.uncheck('#overlay')
      assert.equal(await page.isVisible('#trace'), false)
      await page.check('#overlay')
      if (tab === 'district') {
        if (terrain) {
          await page.check('#tint')
          await capture('height')
          assert(await page.isVisible('#relief'))
          const pixels = async (tag) =>
            sharp(join(output, (apple ? 'webkit-' : '') + tag + '.png'))
              .extract({ top: 317, left: 525, width: 360, height: 120 })
              .raw()
              .toBuffer()
          const a = await pixels('height'),
            b = await pixels('district')
          const delta = a.reduce((sum, x, i) => sum + Math.abs(x - b[i]), 0) / a.length
          console.log('Relief tint delta', delta)
          assert(delta > 6)

          await page.uncheck('#tint')
          await page.waitForSelector('#relief', { state: 'hidden' })
        }
        const pin = await page.locator('#city button[aria-label*="66 Evler"]').boundingBox()
        assert(pin)
        await page.mouse.click(pin.x + pin.width / 2, pin.y + pin.height / 2)
        await page.waitForSelector('[data-view="site"][aria-pressed="true"]')
      }
    }
  }
  for (const button of ['zoomIn', 'zoomOut', 'rotate', 'tilt', 'reset', 'rain'])
    await page.click('#' + button)
  await page.selectOption('#time', 'night')
  await page.waitForTimeout(1200)
  await capture('night')
  await page.setViewportSize({ width: 390, height: 844 })
  if (terrain) {
    await page.click('[data-view="profile"]')
    await capture('mobile-profile')
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  }
  await page.click('[data-view="street"]')
  await page.selectOption('#time', 'afternoon')
  await page.click('#rain')
  await page.waitForTimeout(1200)
  await capture('mobile')
  await page.click('[data-view="site"]')
  await capture('mobile-site')
  await page.click('[data-view="district"]')
  await capture('mobile-district')
  assert.equal(await page.evaluate(() => document.body.scrollWidth <= innerWidth), true)
  assert.deepEqual(errors, [])
  console.log(
    'Offline',
    browser.browserType().name(),
    'views + weather / camera controls, desktop and mobile widths OK',
  )
} finally {
  await browser.close()
}
