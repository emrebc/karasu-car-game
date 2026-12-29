import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
const coast = process.argv.includes('--coast')
const dir = coast ? '.local/coast/' : '.local/atlas/'
const path = pathToFileURL(resolve(coast ? 'play/Yali-Kiyi/index.html' : 'play/Yali-Galeri/index.html')).href
mkdirSync(dir, { recursive: true })
for (const apple of [false, true]) {
  const browser = apple ? await webkit.launch() : await chromium.launch({ channel: 'chrome' })
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    await page.context().setOffline(true)
    await page.goto(path)
    const loaded = async (width = 1920) =>
      await page.waitForFunction((w) => {
        const im = document.querySelector('#shot')
        return im.complete && im.naturalWidth === w
      }, width)
    const shape = async () =>
      assert.ok(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            document.documentElement.scrollHeight <= innerHeight,
        ),
      )
    await loaded()
    await shape()
    const nav = page.locator('nav button')
    const ids = new Set()
    for (let n = 0; n < 5; n++) {
      await nav.nth(n).click()
      await loaded()
      const items = page.locator('#list button')
      const total = await items.count()
      assert.equal(total, (coast ? [12, 13, 14, 10, 6] : [9, 12, 12, 8, 6])[n])
      if (n === 1) {
        await page.click('#sample')
        await page.waitForFunction(() => document.querySelector('#pattern').naturalWidth === 240)
        await page.locator('#material button').click()
        await page.click('#large')
        await loaded(3840)
        await page.click('#close')
        await loaded()
        await page.keyboard.press('ArrowRight')
        assert.match(await page.innerText('h1'), /İnce sıva/)
        await items.nth(4).click()
        await loaded()
        await page.screenshot({ path: dir + 'album-' + (apple ? 'webkit' : 'chrome') + '.png' })
      }
      for (let k = 0; k < total; k++) {
        await items.nth(k).click()
        await loaded()
        const url = await page.locator('#save').getAttribute('href')
        assert.match(url, /^4K\//)
        ids.add(url)
        assert.equal(await items.nth(k).getAttribute('aria-current'), 'true')
      }
    }
    assert.equal(ids.size, coast ? 43 : 38)
    await page.click('#about')
    await page.locator('#details button').click()
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path + '#cepheler')
    await page.reload()
    await loaded()
    await shape()
    await page.click('#next')
    await page.click('#prev')
    assert.match(await page.innerText('h1'), /Boyalı sıva/)
    await page.screenshot({ path: dir + 'album-mobile-' + (apple ? 'webkit' : 'chrome') + '.png' })
    await page.setViewportSize({ width: 844, height: 390 })
    await shape()
    assert.deepEqual(errors, [])
    console.log(apple ? 'WebKit' : 'Chrome', ids.size, 'kare')
  } finally {
    await browser.close()
  }
}
