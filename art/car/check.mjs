// Optional isolated studio shots: node art/car/check.mjs
import assert from 'node:assert/strict'
import { chromium } from 'playwright'
import { createServer } from 'vite'

const server = await createServer({ server: { port: 0, host: '127.0.0.1' } })
let browser
try {
  await server.listen()
  browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome', headless: true })
  const page = await browser.newPage({ viewport: { width: 1120, height: 708 } })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  for (const id of ['mercedes', 'bmw', 'scirocco', 'porsche', 'ferrari', 'aventador', 'juniper']) {
    await page.goto(server.resolvedUrls.local[0] + 'art/car/preview.html?car=' + id)
    await page.waitForFunction(() => typeof window.shot === 'function', null, { timeout: 15000 })
    const { mirrors, plates, spec, width, height, length, axles } = await page.evaluate(() =>
      window.dimensions(),
    )
    console.log(id, { width, height, length, axles })
    const poses = await page.evaluate(() => [0.4, -0.4, 0].map((angle) => window.driverPose(angle)))
    assert.ok(poses[0].angle * poses[1].angle < 0, id + ' steering')
    for (const pose of poses) {
      assert.ok(pose.pieces > 0 && pose.hands.length === 2)
      for (const [x, y, z] of pose.hands)
        assert.ok(
          Math.abs(x) > 0.09 && Math.abs(x) < 0.22 && Math.abs(y) < 0.06 && Math.abs(z) < 0.06,
          id + ' grip',
        )
    }
    if (id === 'juniper') {
      const inside = await page.evaluate(() => {
        const views = [0, -0.4, 0.4].map((angle) => window.driverPose(angle, true))
        window.driverPose(0)
        return views
      })
      // Compare in wheel space. A rotating wrist must keep the same purchase on the rim.
      for (const pose of [...poses, ...inside])
        for (const [i, hand] of pose.hands.entries())
          assert.ok(
            Math.hypot(...hand.map((v, axis) => v - inside[0].hands[i][axis])) < 0.005,
            'Juniper hand slipped off rim',
          )
    }
    assert.equal(spec.id, id)
    assert.ok(mirrors.length === 3 && mirrors.every((n) => n > 0), id + ' mirror lenses')
    assert.deepEqual(
      plates,
      ['porsche', 'aventador', 'ferrari'].includes(id) ? ['rear'] : ['front', 'rear'],
      id + ' plates',
    )
    assert.ok(spec.sources.length > 0)
    for (const [name, code, hex] of spec.colors) {
      assert.ok(name && code && /^#[0-9a-f]{6}$/i.test(hex))
    }
    assert.ok(width >= spec.width - 0.02 && width < spec.width + 0.42, id + ' width with mirrors')
    assert.ok(
      Math.abs(length - spec.length) < 0.006 && Math.abs(height - spec.height) < 0.006,
      id + ' dimensions',
    )
    assert.equal(axles.length, 2)
    assert.ok(Math.abs(Math.abs(axles[1] - axles[0]) - spec.wheelbase) < 0.005, id + ' wheelbase')
    if (id === 'mercedes') {
      assert.ok(
        Math.abs(width - 1.998) < 0.003 &&
          Math.abs(height - 1.392) < 0.003 &&
          Math.abs(length - 4.676) < 0.003,
      )
      assert.deepEqual(axles.sort(), [-1.42735, 1.42735])
    }
    const views = {
      threeQuarter: [-3.55, 1.3, -4.9],
      brake: [0, 1.31, 5.45, true],
      rear: [0, 2, 6],
      profile: [-5.6, 0.87, 0.2],
      straight: [0, 0.85, -5.5],
      side: [-4, 2, 5],
      front: [5, 0.93, -4],
      opposite: [4, 2, 5],
      lowFront: [-4.3, 0.58, -4.4],
      overhead: [0.01, 8.65, -0.18],
      elevated: [-1.5, 3.6, 6],
    }
    for (const [name, pose] of Object.entries(views)) {
      const stats = await page.evaluate((p) => window.shot(...p), pose)
      assert.ok(stats.calls > 1 && stats.triangles > 500)

      await page.screenshot({
        path: 'test-results/car/' + (id === 'mercedes' ? '' : id + '-') + name + '.png',
      })
    }
    for (const view of ['front', 'back', 'side', 'top']) {
      const holes = await page.evaluate(
        ({ view, spec, axles }) => {
          window.elevation(view)
          if (view !== 'side') return 0
          // A visible studio backdrop above the tire indicates a gap between
          // wheel liner and fender. Sample only the upper half of each arch.
          const source = document.querySelector('canvas')
          const copy = document.createElement('canvas')
          copy.width = source.width
          copy.height = source.height
          const context = copy.getContext('2d')
          context.drawImage(source, 0, 0)
          const { data } = context.getImageData(0, 0, copy.width, copy.height)
          const origin = spec.length * 0.5 - spec.front
          const row = Math.round(copy.height / 2 + (spec.height * 0.5 - 0.75) * 250)
          let count = 0
          for (const axle of axles) {
            const center = Math.round(copy.width / 2 + (axle - origin) * 250)
            for (let y = row; y < row + 83; y++)
              for (let x = center - 67; x <= center + 67; x++) {
                // The LaFerrari nose slopes below 750 mm ahead of the front axle.
                // Exclude only sky connected to the top of the frame, never an
                // enclosed gap between body and tire.
                if (spec.id === 'ferrari' && axle < 0 && y < row + 6 && x < center) {
                  let sky = true
                  for (let above = 0; above < y && sky; above++) {
                    const j = (above * copy.width + x) * 4
                    sky = [0, 1, 2].every((k) => Math.abs(data[j + k] - data[k]) < 3)
                  }
                  if (sky) continue
                }
                const i = (y * copy.width + x) * 4
                if (
                  Math.abs(data[i] - data[0]) < 3 &&
                  Math.abs(data[i + 1] - data[1]) < 3 &&
                  Math.abs(data[i + 2] - data[2]) < 3
                )
                  count++
              }
          }
          return count
        },
        { view, spec, axles },
      )
      assert.equal(holes, 0, id + ' wheel arch background leak')
      await page.locator('canvas').screenshot({ path: 'test-results/car/ortho/' + id + '-' + view + '.png' })
    }
  }
  assert.deepEqual(errors, [])
} finally {
  await browser?.close()
  await server.close()
}
