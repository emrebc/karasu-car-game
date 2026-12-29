// Check the actual offline game. Keep probes in the test browser only.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import { chromium } from 'playwright'

const fast = process.argv.includes('--fast')
const file = process.argv.slice(2).find((v) => v !== '--fast') || 'play/Karasu-Kiyi.html'
const dir = fast ? 'test-results/streaming' : 'test-results/stability'
await mkdir(dir, { recursive: true })

function summarize(rows) {
  const times = rows.map((row) => row.ms).sort((a, b) => a - b)
  const n = times.length
  assert(n > 0)
  const rounded = (n) => +n.toFixed(1)
  return {
    fps: rounded((1000 * n) / times.reduce((a, b) => a + b)),
    p95: rounded(times[Math.ceil(n * 0.95) - 1]),
    max: rounded(times.at(-1)),
    over60ms: times.filter((ms) => ms > 60).length,
  }
}

// Run inside the page. Start on the same animation frame as the drive,
// including engine start. Use distance travelled rather than a fixed timer.
function installRecorder(fast) {
  const gl = document.querySelector('#view').getContext('webgl2')
  const checks = []
  const original = gl.getProgramInfoLog
  const start = window.inspectDrive()
  gl.getProgramInfoLog = function (program) {
    const { x, z } = window.inspectDrive()
    const t = performance.now()
    const log = original.call(this, program)
    checks.push({ ms: performance.now() - t, m: Math.hypot(x - start.x, z - start.z) })
    return log
  }
  window.ride = new Promise((resolve) => {
    document.querySelector('#applyCar').addEventListener(
      'click',
      () => {
        const frames = []
        let distance = 0,
          previous = start,
          last
        const deadline = performance.now() + 45000
        function frame(now) {
          const current = window.inspectDrive()
          distance += Math.hypot(current.x - previous.x, current.z - previous.z)
          if (last !== undefined) {
            const row = {
              m: distance,
              ms: now - last,
              detail: current.detail,
              width: gl.drawingBufferWidth,
              height: gl.drawingBufferHeight,
              bloom: current.bloom,
              contact: current.contact,
            }
            if (fast)
              Object.assign(row, {
                kph: current.speed * 3.6,
                onRoad: current.onRoad,
                ...current.streaming,
              })
            frames.push(row)
          }
          previous = current
          last = now
          if (distance < (fast ? 250 : 200) && now < deadline) return requestAnimationFrame(frame)
          gl.getProgramInfoLog = original
          const { vehicle, quality, weather, mode, road } = current
          resolve({ frames, checks, vehicle, quality, weather, mode, road })
        }
        requestAnimationFrame(frame)
      },
      { once: true },
    )
  })
}

for (const [name, quality, weather] of fast
  ? [['fast', 0, 0]]
  : [
      ['auto', 0, 0],
      ['rain', 1, 2],
    ]) {
  const browser = await chromium.launch({
    channel: process.env.CHROME_CHANNEL || 'chrome',
    args: ['--enable-gpu'],
  })
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 })
    const errors = []
    page.setDefaultTimeout(65000)
    page.on('pageerror', (e) => errors.push(e.message))
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 500))
    })
    await page.context().setOffline(true)
    const t = performance.now()
    await page.goto(pathToFileURL(file).href + '?test')
    await page.waitForSelector('[data-ready]')
    const readyMs = Math.round(performance.now() - t)
    await page.waitForSelector('#loading', { state: 'hidden' })
    if (fast) await page.locator('#traffic button').first().click()
    if (quality) await page.locator('#quality button').nth(1).click()
    if (weather) await page.locator('#weather button').nth(1).click()
    await page.click('#settingsDone')
    await page.waitForSelector('#applyCar')
    await page.evaluate(installRecorder, fast)
    await page.click('#applyCar')
    await page.keyboard.down('w')
    const result = await page.evaluate(() => window.ride)
    await page.keyboard.up('w')
    const { frames, checks } = result
    await writeFile(
      dir + '/' + name + '.json',
      JSON.stringify({ readyMs, browser: browser.version(), ...result, errors }),
    )
    assert.deepEqual(errors, [])
    assert.deepEqual(
      [result.vehicle, result.quality, result.weather, result.mode],
      ['mercedes', quality, weather, 0],
    )
    assert.equal(result.road, 'Doğu Karadeniz Caddesi')
    assert(
      frames.every((f) => f.width === frames[0].width && f.height === frames[0].height),
      'Sürüş sırasında çözünürlük değişti',
    )
    assert(
      frames.every((f) => f.detail === 1 && f.bloom > 0 && f.contact),
      'Sürüş sırasında yüzey veya ışık kalitesi azaldı',
    )
    assert(frames.at(-1)?.m >= 200, 'Araç 200 metreyi tamamlayamadı')
    const split = frames.findIndex((frame) => frame.m >= 100) + 1
    console.log(name, readyMs, 'ms')
    if (fast) {
      const peak = (key) => Math.max(...frames.map((r) => r[key]))
      const moving = frames.filter((r) => r.kph > 120)
      assert(frames.at(-1).m >= 250 && frames.every((r) => r.onRoad))
      assert(peak('kph') > 140 && moving.length > 0)
      assert(peak('prepared') > 0 && peak('blending') > 0)
      assert(peak('ahead') >= 70 && peak('ahead') <= 90)
      assert(moving.every((r) => r.nearAt > 154 && r.midAt > 284 && r.firstAt > 610))
      console.log({
        topKph: +peak('kph').toFixed(1),
        ahead: +peak('ahead').toFixed(1),
        ready: peak('prepared'),
        minNearAt: Math.min(...moving.map((r) => r.nearAt)),
        above120: summarize(moving),
      })
    }
    console.table({
      '0–100 m': summarize(frames.slice(0, split)),
      '100–200 m': summarize(frames.slice(split).filter((f) => f.m < 200)),
      ...(fast ? { '200–250 m': summarize(frames.filter((f) => f.m >= 200)) } : {}),
    })
    // Timing varies by GPU. The regression is a deferred WebGL program check
    // after launch, as wheels and then the hotel enter the view.
    assert.deepEqual(
      checks.filter((c) => c.m >= 1 && c.m < 100),
      [],
      'İlk 100 metrede geciken grafik programı',
    )
  } finally {
    await browser.close()
  }
}
