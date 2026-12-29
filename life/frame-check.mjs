// Real-time sample of the offline game. No film frame-stepping or power settings.
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  page.setDefaultTimeout(90000)
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('requestfailed', (r) => errors.push(r.url().slice(0, 64)))
  await page.context().setOffline(true)
  await page.goto(pathToFileURL('play/Karasu-Kiyi.html').href + '?test')
  await page.waitForSelector('[data-ready]')
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.locator('#weather button').nth(0).click()
  await page.click('#settingsDone')
  await page.click('#applyCar')
  await page.waitForTimeout(4200)
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.inspectDrive().speed > 2)
  const result = await page.evaluate(
    () =>
      new Promise((resolve) => {
        const samples = [],
          first = window.inspectDrive(),
          stamp = performance.now()
        let last = stamp,
          min = Infinity,
          max = 0
        function next(now) {
          if (now > last) samples.push(now - last)
          last = now
          if (samples.length % 10 === 0) {
            const n = window.inspectDrive().life.pedestrians.length
            min = Math.min(min, n)
            max = Math.max(max, n)
          }
          if (now - stamp < 4800) {
            requestAnimationFrame(next)
            return
          }
          const end = window.inspectDrive()
          samples.sort((a, b) => a - b)
          resolve({
            fps: +((samples.length * 1000) / (now - stamp)).toFixed(1),
            p95ms: +samples[Math.floor(samples.length * 0.95)].toFixed(2),
            frames: samples.length,
            ms: Math.round(now - stamp),
            nearby: [min, max],
            quality: end.quality,
            ratio: [first.ratio, end.ratio],
            weather: end.weather,
            road: end.road,
            meters: +Math.hypot(end.x - first.x, end.z - first.z).toFixed(2),
          })
        }
        requestAnimationFrame(next)
      }),
  )
  await page.keyboard.up('w')
  console.log(result)
  assert.ok(result.nearby[0] > 0 && result.meters > 10)
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
}
