// The hooks below exist only on this disposable Vite server. No edits to the game,
// production bundle or public GIS. A/B differs only by the 184 pilot.
import { build, createServer, preview } from 'vite'
import { chromium } from 'playwright'
import { writeFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { frames as pilotFrames } from './frames.mjs'
import assert from 'node:assert/strict'
import sharp from 'sharp'

const [, , variant = 'pilot', ...requested] = process.argv
const coast = variant === 'coast'
const atlas = coast || variant === 'atlas'
assert(['coast', 'atlas', 'pilot', 'base', 'district', 'original'].includes(variant))
const wide = atlas || variant === 'district' || variant === 'original'
const frames = coast
  ? (await import('../coast/plugin.mjs')).frames
  : atlas
    ? (await import('../atlas/plugin.mjs')).frames
    : wide
      ? (await import('../district/frames.mjs')).frames
      : pilotFrames
const on = variant === 'pilot'
const size = Number(process.env.WIDTH || 1920),
  height = Math.round((size * 9) / 16)
const root = resolve(
  coast
    ? 'test-results/coast'
    : atlas
      ? 'test-results/atlas'
      : wide
        ? 'test-results/yali'
        : 'test-results/pilot184',
  String(size),
  variant,
)
await mkdir(root, { recursive: true })
import { study } from './hooks.mjs'
const config = {
  configFile: false,
  base: './',
  build: { outDir: resolve('.local/yali/photos-' + variant), emptyOutDir: true },
  preview: { host: '127.0.0.1', port: 0 },
}
if (wide)
  await build({
    ...config,
    plugins: [
      coast
        ? (await import('../coast/plugin.mjs')).coastPlugin({
            capture: true,
            width: size,
            studio: process.env.EXPORT_SCENE === '1',
          })
        : atlas
          ? (await import('../atlas/plugin.mjs')).atlasPlugin({ capture: true, width: size })
          : variant === 'district'
            ? (await import('../district/plugin.mjs')).cityPlugin({ capture: true, width: size })
            : study(false, size),
    ],
  })
const server = wide
  ? await preview(config)
  : await createServer({
      configFile: false,
      cacheDir: resolve('.local/pilot184/cache-' + variant),
      server: { host: '127.0.0.1', port: 0, hmr: false },
      resolve: { dedupe: ['three', 'postprocessing'] },
      plugins: [study(on, size)],
    })
let browser
try {
  if (!wide) await server.listen()
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
  const page = await browser.newPage({ viewport: { width: size, height }, deviceScaleFactor: 1 })
  const errors = []
  const fail = (s) => {
    errors.push(s)
    console.error(s.slice(0, 3600))
  }
  page.on('console', (m) => {
    if (m.type() === 'error') fail(m.text())
    else if (/184:|GL_INVALID|WARNING:|KTX2 kaplamaları/.test(m.text())) console.log(m.text().slice(0, 520))
  })
  page.on('pageerror', (e) => fail(e.stack))
  page.on('response', (r) => {
    if (r.status() >= 400) fail(r.status() + ' ' + r.url())
  })
  page.setDefaultTimeout(120000)
  await page.goto(server.resolvedUrls.local[0] + '?test', { waitUntil: 'domcontentloaded' })
  await page.waitForSelector('[data-ready],#retry:not([hidden])')
  if (errors.length) throw Error('init')
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.locator('#quality button').nth(1).click()
  await page.click('#settingsDone')
  await page.click('#applyCar')
  await page.keyboard.press('h')
  await page.addStyleTag({
    content: 'body > :not(#view){visibility:hidden !important} #view{visibility:visible!important}',
  })
  if (atlas)
    console.log(
      'Atlas layers',
      await page.evaluate(() => {
        const { atlasCounts, trees, buildings } = window.inspectDrive()
        return { atlasCounts, trees, buildings }
      }),
    )
  const meta = {}
  for (const [id, label, w, pose, pos = [746, 335, -2.01], night = false] of frames) {
    if (requested.length && !requested.includes(id)) continue
    await page.evaluate((args) => window.shotAt(...args), [pos, pose, w, night])
    await page.waitForFunction((n) => window.shot.count >= n, Number(process.env.SAMPLES || 32), {
      timeout: 60000,
    })
    const record = await page.evaluate(() => {
      const {
        x,
        z,
        terrainHeight,
        vehicle,
        yaw,
        weather,
        night,
        cameraX,
        cameraZ,
        road,
        fov,
        calls,
        triangles,
        quality,
      } = window.inspectDrive()
      const v = window.shot.timings.slice().sort((a, b) => a - b)
      return {
        x,
        z,
        vehicle,
        yaw,
        weather,
        night,
        terrainHeight,
        cameraX,
        cameraZ,
        road,
        fov,
        calls,
        triangles,
        quality,
        frames: v.length,
        medianMs: v[Math.floor(v.length * 0.5)],
        p95Ms: v[Math.floor(v.length * 0.95)],
        width: document.querySelector('#view').width,
      }
    })
    if (errors.length) throw Error(errors[0].slice(0, 300))
    assert(record.weather === w && record.night === night && record.quality === 1)
    if (size === 3840) assert.equal(record.width, size)
    console.log(id, record.road, record.calls, record.triangles, Math.round(record.medianMs), record.width)
    if (atlas && size === 3840) {
      const frame = await page.evaluate(() => window.shot.jpg)
      assert(frame?.startsWith('data:image/jpeg;base64,'))
      const pixels = Buffer.from(frame.split(',')[1], 'base64')
      const info = await sharp(pixels).metadata()
      assert.equal(info.width, size)
      assert.equal(info.height, height)
      assert(pixels.length > 200000)
      await writeFile(root + '/' + id + '.jpg', pixels)
    } else {
      const png = await page.screenshot({ type: 'png', animations: 'disabled' })
      await sharp(png)
        .jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
        .toFile(root + '/' + id + '.jpg')
    }
    if (coast && process.env.EXPORT_SCENE === '1') {
      const { exportScene } = await import('../coast/studio/export.mjs')
      await exportScene(page, id)
    }
    meta[id] = { ...record, pose, label }
    await writeFile(root + '/' + id + '.json', JSON.stringify(meta[id], null, 2) + '\n')
  }
  assert(Object.keys(meta).length)
  assert.equal(errors.length, 0)
} finally {
  await browser?.close()
  await server.close()
}
