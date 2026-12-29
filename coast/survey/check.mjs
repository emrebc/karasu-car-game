import { chromium } from 'playwright'
import assert from 'node:assert/strict'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { readFileSync } from 'node:fs'
import sharp from 'sharp'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const out = path.join(root, 'play/Yali-Saha')
const cache = path.join(root, '.local/coast/survey')
const entry = pathToFileURL(path.join(out, 'index.html')).href
const model = JSON.parse(readFileSync(path.join(out, 'saha.json')))
assert.equal(model.views.length, 3)
assert.equal(model.ties, 12)
assert.ok(model.rmsPx < 7)
const ply = readFileSync(path.join(out, 'Yali-bati.ply'))
assert.equal(ply.length - (ply.indexOf('end_header\n') + 11), model.panel.n * 68)
const browser = await chromium.launch({ headless: true })
try {
  const page = await browser.newPage({ viewport: { width: 1344, height: 820 } })
  const errors = []
  page.on('pageerror', (e) => {
    console.error(e.message.slice(0, 500))
    errors.push(e.message)
  })
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text())
      console.error(m.text().slice(0, 600))
    }
  })
  page.on('request', (r) => {
    if (/^https?:/.test(r.url())) errors.push(r.url())
  })
  await page.context().setOffline(true)
  await page.goto(entry)
  async function snapshot(i, tag) {
    try {
      await page.waitForSelector('body[data-loaded="' + i + '"]', { timeout: 12000 })
    } catch (e) {
      console.log('status', await page.locator('#loading').textContent())
      throw e
    }
    await page.waitForTimeout(550)
    const image = await page.screenshot({ path: path.join(cache, tag + '.png') })
    const { channels } = await sharp(image)
      .extract({ left: 130, top: 180, width: 200, height: 250 })
      .stats()
    console.log(
      tag,
      channels.slice(0, 3).map((c) => Math.round(c.stdev)),
      await page.locator('body').getAttribute('data-count'),
    )
    assert.ok(channels[0].stdev > 10)
    return image
  }
  const start = await snapshot(1, 'junction')
  await page.locator('#plus').click()
  await page.mouse.move(700, 450)
  await page.mouse.down()
  await page.mouse.move(870, 510, { steps: 2 })
  await page.mouse.up()
  const after = await page.screenshot()
  assert.notEqual(start.compare(after), 0)
  await page.locator('#reset').click()
  await page.locator('nav button').nth(3).click()
  await snapshot(3, 'panel')
  await page.keyboard.press('3')
  await snapshot(2, 'close')
  await page.setViewportSize({ width: 390, height: 830 })
  await page.keyboard.press('1')
  await snapshot(0, 'mobile')
  assert.ok(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
  await page.locator('#info').click()
  assert.equal(await page.locator('dialog[open]').count(), 1)
  await page.locator('#close').click()
  assert.deepEqual(errors, [])
  console.log('Offline WebGL test passed.')
} finally {
  await browser.close()
}
