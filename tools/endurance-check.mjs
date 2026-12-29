import { chromium } from 'playwright'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'

// Use the shipping offline game. The steering controller is confined to
// this Playwright page and uses the ordinary gamepad, engine and collisions.
const roads = JSON.parse(readFileSync('.local/coast/portable/world/yali.json')).roads
const path = [1568693011, 996813701, 1568692993, 1568692994]
  .flatMap((id) => roads.find((r) => r.id === id).points)
  .filter((p, i, a) => !i || p[0] !== a[i - 1][0] || p[1] !== a[i - 1][1])
const high = process.argv.includes('--high')
const retina = process.argv.includes('--retina')
const tag = high ? 'high' : retina ? 'retina' : 'auto'
const dir = 'test-results/endurance'
mkdirSync(dir, { recursive: true })
const src = 'play/Karasu-Kiyi.html'
const errors = []
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const p = await browser.newPage({
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: retina ? 2 : 1,
  })
  p.setDefaultTimeout(80000)
  p.on('pageerror', (e) => errors.push(e.message.slice(0, 260)))
  p.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text().slice(0, 300))
  })
  await p.context().setOffline(true)
  await p.goto(pathToFileURL(src).href + '?test')
  await p.waitForSelector('[data-ready]')
  await p.waitForSelector('#loading', { state: 'hidden' })
  if (high) await p.locator('#quality button').nth(1).click()
  await p.locator('#traffic button').first().click()
  await p.click('#settingsDone')
  await p.waitForSelector('#applyCar')
  await p.waitForTimeout(485)
  await p.evaluate((path) => {
    function driver(path, lane, cap) {
      let best = 0
      const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
      return (s) => {
        let min = 1e7,
          at = 0
        const v = Math.max(0, s.speed)
        for (let i = 0; i < path.length - 1; i++) {
          const [x, z] = path[i],
            dx = path[i + 1][0] - x,
            dz = path[i + 1][1] - z
          const u = clamp(((s.x - x) * dx + (s.z - z) * dz) / (dx * dx + dz * dz), 0, 1)
          const dist = (x + dx * u - s.x) ** 2 + (z + dz * u - s.z) ** 2
          if (dist < min) {
            min = dist
            best = i
            at = u
          }
        }
        // Look through the bend into the two-way section at the west end.
        const ahead = clamp(v * (s.x < -430 ? 0.9 : 0.73), 14, 52)
        let gap = ahead,
          right = 0
        for (let i = best; i < path.length - 1; i++) {
          const [x, z] = path[i],
            dx = path[i + 1][0] - x,
            dz = path[i + 1][1] - z,
            len = Math.hypot(dx, dz)
          if (i === best) gap += at * len
          if (gap > len) {
            gap -= len
            continue
          }
          const smooth = (t) => {
            t = clamp(t, 0, 1)
            return t * t * (3 - 2 * t)
          }
          const offset =
            lane +
            (0.78 - lane) * smooth((-s.x - 550) / 100) -
            0.78 * smooth((-s.x - 640) / 55) +
            (1.1 - lane) * smooth((340 - s.x) / 95) * smooth((s.x - 60) / 95)
          const X = x + (dx * gap) / len - (dz * offset) / len - s.x,
            Z = z + (dz * gap) / len + (dx * offset) / len - s.z
          right = X * Math.cos(s.yaw) - Z * Math.sin(s.yaw)
          break
        }
        const steering = ((2 * 2.84 * right) / (ahead * ahead)) * (1 + v * v * 0.00058)
        const steer = clamp(steering / (0.015 + 0.585 / (1 + (v * v) / 134)), -1, 1)
        return { steer, throttle: clamp((cap - v) * 0.55 + 0.35, 0, 1), brake: 0 }
      }
    }
    const pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      connected: true,
      index: 0,
      mapping: 'standard',
    }
    const control = driver(path, -1.4, 57)
    const turn = () => {
      const s = inspectDrive(),
        { steer, throttle } = control(s)
      pad.buttons[7].value = 0.04 + 0.96 * throttle
      pad.axes[0] =
        Math.sign(steer) * (0.12 + (0.88 * (Math.sqrt(0.55 * 0.55 + 1.8 * Math.abs(steer)) - 0.55)) / 0.9)
      return [pad]
    }
    const gl = document.querySelector('#view').getContext('webgl2')
    window.trip = new Promise((resolve) => {
      document.querySelector('#applyCar').addEventListener(
        'click',
        () => {
          Object.defineProperty(navigator, 'getGamepads', { value: turn, configurable: true })
          const rows = []
          const start = performance.now()
          let prev = inspectDrive(),
            last,
            d = 0,
            noMotion = 0
          function tick(t) {
            const s = inspectDrive(),
              step = Math.hypot(prev.x - s.x, prev.z - s.z)
            // An automatic return to the road is not distance driven.
            if (step > 12) {
              delete navigator.getGamepads
              return resolve(rows)
            }
            d += step
            if (last)
              rows.push({
                m: d,
                step,
                t: t - start,
                ms: t - last,
                kph: s.speed * 3.6,
                road: s.onRoad,
                weather: s.weather,
                name: s.road,
                imp: s.traffic.impacts,
                newImpacts: s.traffic.impacts - (rows.at(-1)?.imp ?? 0),
                tri: s.triangles,
                calls: s.calls,
                ratio: s.ratio,
                detail: s.detail,
                contact: s.contact,
                bloom: s.bloom,
                w: gl.drawingBufferWidth,
                h: gl.drawingBufferHeight,
                mount: window.inspectMount(),
                stream: s.streaming,
                x: s.x,
                z: s.z,
                yaw: s.yaw,
              })
            if (t - start > 5000 && step < 0.04) noMotion += t - last
            else noMotion = 0
            if (d >= 2000 || t - start > 100000 || noMotion > 1800) {
              delete navigator.getGamepads
              return resolve(rows)
            }
            prev = s
            last = t
            requestAnimationFrame(tick)
          }
          requestAnimationFrame(tick)
        },
        { once: true },
      )
    })
  }, path)
  await p.click('#applyCar')
  const f = await p.evaluate(() => window.trip)
  writeFileSync(dir + '/' + tag + '.json', JSON.stringify(f))
  const summarize = (rows) => {
    const t = rows.map((x) => x.ms).sort((a, b) => a - b)
    const n = t.length
    const round = (x) => +x.toFixed(1)
    return {
      fps: round((n * 1000) / t.reduce((a, b) => a + b, 0)),
      p95: round(t[Math.ceil(n * 0.95) - 1]),
      worst: round(t.at(-1)),
      over60: t.filter((x) => x > 60).length,
      topKph: round(Math.max(...rows.map((x) => x.kph))),
      impacts: rows.reduce((n, x) => n + x.newImpacts, 0),
      offRoad: rows.filter((r) => !r.road).length,
    }
  }
  const segments = {}
  for (let i = 0; i < 2000; i += 100) {
    const band = f.filter((r) => r.m >= i && (i === 1900 || r.m < i + 100))
    if (band.length) segments[i + '–' + (i + 100)] = summarize(band)
  }
  console.table(segments)
  console.log(tag, f[0].w, f[0].h, summarize(f))
  const fast = f.filter((r) => r.kph >= 180)
  assert.deepEqual(errors, [])
  const startup = f.at(-1).stream.startup
  console.log('Açılışta hazırlanan bölgeler', startup)
  assert(startup.warmed > 0 && startup.hits > 0, 'Hazırlanan cepheler sürüşte kullanılmadı')
  assert(startup.bytes <= 112 * 1024 * 1024, 'Başlangıç geometri bütçesi aşıldı')
  assert(f.at(-1).m >= 2000 && Object.keys(segments).length === 20, 'Sahil rotası tamamlanmadı')
  const fastDistance = fast.reduce((n, x) => n + x.step, 0)
  console.log('180+ km/sa mesafesi', Math.round(fastDistance), 'm')
  assert(fastDistance >= 750, '180 km/sa üzerinde 750 m tamamlanamadı')
  console.log('180+ km/sa', summarize(fast))
  assert(
    f.every(
      (r) => r.w === f[0].w && r.h === f[0].h && r.ratio === 1 && r.detail === 1 && r.contact && r.bloom > 0,
    ),
    'Görüntü kalitesi değişti',
  )
  assert(
    f.every((r) => r.mount.fixed) && f.some((r) => Math.abs(r.mount.pitch) > 0.002),
    'Plaka gövdeyle birlikte hareket etmiyor',
  )
} finally {
  await browser.close()
}
