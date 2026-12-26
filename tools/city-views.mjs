// Street-level visual regression. Use the map as a driver would, keeping the
// car stationary and the look angle identical between captures.
import { chromium } from 'playwright'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const [file = 'play/Karasu.html', label = 'current'] = process.argv.slice(2)
const dir = 'test-results/materials/' + label
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-gpu'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  await page.context().setOffline(true)
  page.setDefaultTimeout(55000)
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(m.text().slice(0, 1800))
      console.error(errors.at(-1))
    }
  })
  page.on('pageerror', (e) => errors.push(e.message))
  await page.goto(pathToFileURL(file).href + '?test')
  await page.waitForSelector('[data-ready]')
  await page.waitForSelector('#menu.setup[open]')
  await page.locator('#quality button').nth(1).click()
  await page.locator('#weather button').nth(0).click()
  await page.click('#settingsDone')
  await page.click('#applyCar')
  await page.keyboard.press('h')
  const locations = {}
  for (const [key, name] of [
    ['vatan', 'Vatan Caddesi'],
    ['plaj', 'Plaj Caddesi'],
    ['sokak', '186. Sokak'],
    ['ankara', 'Ankara Caddesi'],
    ['lozan', 'Lozan Caddesi'],
    ['sahil', 'Sahil Caddesi'],
    ['piri', 'Piri Reis Caddesi'],
  ]) {
    await page.keyboard.press('Tab')
    await page.locator('#mapSearch').fill(name)
    await page.locator('#mapResults button').filter({ hasText: name }).first().click()
    await page.click('#confirmTravel')
    await page.waitForSelector('dialog', { state: 'hidden' })
    await page.waitForTimeout(1050)
    const state = await page.evaluate(() => window.inspectDrive())
    const { x, z, yaw, road, mode, vehicle, triangles } = state
    locations[key] = { x, z, yaw, road, mode, vehicle, triangles }
    console.log(key, road, x, z)
    await page.screenshot({ path: dir + '/' + key + '.png' })
    if (key === 'sokak' || key === 'vatan' || key === 'plaj') {
      await page.mouse.move(720, 405)
      await page.mouse.down()
      await page.mouse.move(584, 396, { steps: 8 })
      await page.waitForTimeout(950)
      await page.screenshot({ path: dir + '/' + key + '-side.png' })
      await page.mouse.move(720, 405, { steps: 8 })
      await page.mouse.up()
    }
  }
  assert.deepEqual(errors, [])
  await writeFile(dir + '/city.json', JSON.stringify(locations, null, 2) + '\n')
} finally {
  await browser.close()
}
