import assert from 'node:assert/strict'
import { chromium, webkit } from 'playwright'
import { pathToFileURL } from 'node:url'
const wide = process.argv.includes('--district')
const { frames } = await import(wide ? '../district/frames.mjs' : './frames.mjs')
const dir = wide ? '.local/yali/' : '.local/pilot184/'
import { mkdir, stat } from 'node:fs/promises'
await mkdir(dir, { recursive: true })
for (const [engine, name] of [
  [chromium, 'chrome'],
  [webkit, 'webkit'],
]) {
  const browser = await engine.launch(name === 'chrome' ? { channel: 'chrome' } : {})
  try {
    const page = await browser.newPage({
      offline: true,
      viewport: { width: 1420, height: 930 },
      acceptDownloads: true,
    })
    const errors = []
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('request', (r) => {
      if (/^https?:/.test(r.url())) errors.push(r.url())
    })
    page.setDefaultTimeout(12000)
    const ready = () =>
      page.evaluate(async () => {
        const pair = [...document.querySelectorAll('#photo img')]
        await Promise.all(pair.map((i) => i.decode()))
        return pair.every((i) => i.naturalWidth === 1920 && i.naturalHeight === 1080)
      })
    await page.goto(pathToFileURL(wide ? 'play/Yali-Render/index.html' : 'play/Yali-184/index.html').href)
    assert.equal(await page.locator('.tile').count(), frames.length)
    assert(await ready())
    await page.screenshot({ path: dir + name + '-review.jpg', quality: 87 })
    const check = async (v) =>
      assert.equal(await page.locator('#photo').getAttribute('aria-valuenow'), String(v))
    await check(0)
    await page.click('#compare')
    await check(50)
    const box = await page.locator('#photo').boundingBox()
    await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.5)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width * 0.31, box.y + box.height * 0.3, { steps: 7 })
    await page.mouse.up()
    await check(31)
    await page.locator('#photo').focus()
    await page.keyboard.press('ArrowRight')
    await check(36)
    await page.keyboard.press('d')
    assert.equal(await page.textContent('#caption'), wide ? '226. Sokak · İç kesimden kıyıya' : 'Site girişi')
    await page.click('#initial')
    await check(100)
    await page.click('#current')
    await check(0)
    const download = page.waitForEvent('download')
    await page.click('#save')
    const saved = await download
    assert.equal(
      (await stat(await saved.path())).size,
      (await stat(wide ? 'play/Yali-Render/Yeni/egim.jpg' : 'play/Yali-184/Yeni/kapi.jpg')).size,
    )
    await page.click('#expand')
    await page.waitForSelector('#reduce', { state: 'visible' })
    await page.click('#reduce')
    await page.waitForSelector('header')
    for (const [width, height] of [
      [390, 844],
      [320, 574],
      [860, 525],
      [1280, 720],
    ]) {
      await page.setViewportSize({ width, height })
      await page.click('#compare')
      if (width === 390) await page.screenshot({ path: dir + name + '-mobile.jpg', quality: 87 })
      const layout = await page.evaluate(() => ({
        w: document.documentElement.scrollWidth,
        ph: document.querySelector('#photo').getBoundingClientRect().right,
      }))
      assert(layout.w <= width + 1 && layout.ph <= width + 1, JSON.stringify({ name, width, layout }))
    }
    const seen = new Set()
    for (let i = 0; i < frames.length; i++) {
      await page.locator('.tile').nth(i).click()
      assert(await ready())
      seen.add(await page.textContent('#caption'))
    }
    assert.equal(seen.size, frames.length)
    assert.deepEqual(errors, [])
    console.log(
      name,
      seen.size,
      'views, comparison, slider, keys, fullscreen mode, JPG download, mobile layout OK',
    )
  } finally {
    await browser.close()
  }
}
