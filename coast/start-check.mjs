import sharp from 'sharp'
import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { access } from 'node:fs/promises'
import assert from 'node:assert/strict'
const target = pathToFileURL(resolve('play/Yali-Basla.html')).href
for (const [app, boot] of [
  ['chrome', () => chromium.launch({ channel: 'chrome' })],
  ['webkit', () => webkit.launch()],
]) {
  const browser = await boot()
  try {
    const page = await browser.newPage()
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('requestfailed', (req) => errors.push([req.url(), req.failure()?.errorText]))
    await page.context().setOffline(true)
    await page.goto(target)
    await page.locator('#view').evaluate((im) => im.decode())
    const urls = await page.locator('a').evaluateAll((links) => links.map((link) => link.href))
    assert.equal(urls.length, 7)
    assert.ok(urls.some(url=>url.endsWith('/Yali-Yasam/Cepheler.mp4')))
    assert.ok(urls.some(url=>url.endsWith("/Yali-Yasam/Carpisma.wav")))
    for (const url of urls) await access(new URL(url))
    const seconds = await page.evaluate(() => new Promise((resolve, reject) => {
      const sample = new Audio()
      sample.preload = 'auto'
      sample.oncanplaythrough = () => resolve(sample.duration)
      sample.onerror = () => reject(new Error('Ses örneği açılamadı'))
      sample.src = document.querySelector('a[href$="Carpisma.wav"]').href
    }))
    assert.ok(Math.abs(seconds - 9.1) < .05)
    for (const [width, height] of [
      [1440, 900],
      [390, 844],
      [844, 390],
    ]) {
      await page.setViewportSize({ width, height })
      const fits = await page.evaluate(
        () =>
          document.documentElement.scrollWidth <= innerWidth &&
          document.documentElement.scrollHeight <= innerHeight + 1,
      )
      assert.ok(fits, app + ' ' + width)
      await page.screenshot({ path: '.local/coast/start-' + app + '-' + width + '.jpg' })
    }
    const photo = await sharp('.local/coast/start-' + app + '-390.jpg')
      .extract({ left: 10, top: 92, width: 365, height: 268 })
      .toBuffer()
    assert.ok((await sharp(photo).stats()).channels[0].stdev > 18, app + ' görseli')
    for (let i = 0; i < 6; i++) {
      await page.locator('button').last().click()
      await page.locator('#view').evaluate(async (im) => {
        await im.decode()
        const width = im.src.endsWith('/Yali-Yasam/Konut.jpg') ? 2400 : 1920
        if (im.naturalWidth !== width || im.naturalHeight !== (width * 9) / 16) throw Error(im.src)
      })
    }
    assert.equal(await page.locator('#frame').textContent(), '01 / 06')
    await page.keyboard.press('ArrowLeft')
    assert.equal(await page.locator('#frame').textContent(), '06 / 06')
    await page.getByText('4K galeri', { exact: true }).click()
    await page.waitForSelector('#shot')
    assert.deepEqual(errors, [])
    console.log(app, '6 kare,', urls.length, 'bağlantı, üç ekran,', seconds, 'saniye ses')
  } finally {
    await browser.close()
  }
}
