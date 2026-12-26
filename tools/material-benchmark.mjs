// Run against a self-contained build. Each run starts from a fresh profile.
import { chromium } from 'playwright'
import { mkdir, stat, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

const [file = 'play/Karasu.html', label = 'current'] = process.argv.slice(2)
const flags = process.argv.slice(4)
const legacy = flags.includes('--legacy')
const compact = flags.includes('--compact')
const dir = 'test-results/materials/' + label
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-gpu'],
})
try {
  const viewport = { width: 1280, height: 720 }
  const page = await browser.newPage({ viewport, deviceScaleFactor: 1 })
  await page.context().setOffline(true)
  const errors = []
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text().slice(0, 1600))
  })
  page.on('pageerror', (e) => errors.push(e.message))
  page.setDefaultTimeout(55000)
  const start = performance.now()
  await page.goto(
    pathToFileURL(file).href + '?test' + (legacy ? '&legacyTextures' : compact ? '&compactTextures' : ''),
  )
  await page.waitForSelector('[data-ready]').catch((e) => {
    console.error(errors)
    throw e
  })
  const results = {
    viewport,
    browser: browser.version(),
    bytes: (await stat(file)).size,
    readyMs: Math.round(performance.now() - start),
    samples: {},
  }
  await page.waitForSelector('#menu.setup[open]')
  const choose = (selector, i) =>
    page
      .locator('#' + selector + ' button')
      .nth(i)
      .click()
  await choose('quality', 1)
  await choose('weather', 0)
  await page.click('#settingsDone')
  await page.click('#applyCar')
  await page.keyboard.press('h')
  const shot = (name) => page.screenshot({ path: dir + '/' + name + '.png' })
  async function measure(name) {
    const sample = await page.evaluate(async () => {
      const frames = []
      const next = () => new Promise(requestAnimationFrame)
      for (let i = 0; i < 40; i++) await next()
      let t = await next()
      for (let i = 0; i < 120; i++) {
        const u = await next()
        frames.push(u - t)
        t = u
      }
      const avg = frames.reduce((a, b) => a + b) / frames.length
      frames.sort((a, b) => a - b)
      const { x, z, yaw, road, mode, weather, night, quality, ratio, vehicle, calls, triangles, materials } =
        window.inspectDrive()
      return {
        x,
        z,
        yaw,
        road,
        mode,
        weather,
        night,
        quality,
        ratio,
        vehicle,
        calls,
        triangles,
        materials,
        fps: +(1000 / avg).toFixed(1),
        meanMs: +avg.toFixed(2),
        p95Ms: +frames[113].toFixed(2),
      }
    })
    await shot(name)
    results.samples[name] = sample
    console.log(name, sample.road, sample.fps, sample.p95Ms)
    if (name === 'clear') {
      await page.keyboard.press('c')
      await page.keyboard.press('c')
      await page.waitForTimeout(900)
      await shot('hood')
      await page.keyboard.press('c')
      await page.mouse.move(600, 350)
      await page.mouse.down()
      for (const [x, view] of [
        [790, 'facade'],
        [400, 'beach'],
        [600, null],
      ]) {
        await page.mouse.move(x, 350, { steps: 6 })
        if (view) {
          await page.waitForTimeout(1200)
          await shot(view)
        }
      }
      await page.mouse.up()
    }
  }
  await measure('clear')
  await page.keyboard.press('Escape')
  await page.click('#settingsOpen')
  await choose('weather', 1)
  await page.click('#settingsDone')
  if (await page.isVisible('#resume')) await page.click('#resume')
  await measure('rain')
  assert.equal(results.samples.clear.weather, 1)
  assert.equal(results.samples.rain.weather, 2)
  for (const k of ['x', 'z', 'yaw', 'ratio', 'mode', 'quality', 'vehicle'])
    assert.equal(results.samples.clear[k], results.samples.rain[k])
  const maps = results.samples.clear.materials
  if (maps || legacy || compact) {
    assert.equal(maps.length, legacy ? 7 : 12)
    if (!legacy) {
      assert.equal(maps.find((m) => m.name === 'asphalt')?.width, compact ? 2048 : 4096)
      assert.equal(maps.find((m) => m.name === 'asphalt-surface')?.width, compact ? 1024 : 2048)
    }
    results.materialMiB = +(maps.reduce((n, m) => n + m.bytes, 0) / 1048576).toFixed(2)
  }
  for (const [name, hour, sky] of [
    ['after', 0, 2],
    ['night', 1, 0],
    ['night-rain', 1, 1],
    ['night-after', 1, 2],
    ['', 0, 1],
  ]) {
    await page.keyboard.press('Escape')
    await page.click('#settingsOpen')
    await choose('timeOfDay', hour)
    await choose('weather', sky)
    await page.click('#settingsDone')
    if (await page.isVisible('#resume')) await page.click('#resume')
    await page.waitForTimeout(1350)
    const info = await page.evaluate(() => window.inspectDrive())
    assert.equal(info.weather, [1, 2, 0][sky])
    assert.equal(info.night, Boolean(hour))
    if (name) await shot(name)
  }
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.inspectDrive().speed > 5)
  await measure('drive')
  await page.keyboard.up('w')
  assert.deepEqual(errors, [])
  await writeFile(dir + '/stats.json', JSON.stringify(results, null, 2) + '\n')
  console.log('Ready (ms)', results.readyMs)
} finally {
  await browser.close()
}
