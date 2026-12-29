import { pathToFileURL } from 'node:url'
const coast = process.argv.includes('--coast')
const atlas = coast || process.argv.includes('--atlas')
const extended = atlas || process.argv.includes('--district')
const game = coast
  ? 'play/Karasu-Kiyi.html'
  : atlas
    ? 'play/Karasu-Atlas.html'
    : extended
      ? 'play/Karasu-Yali.html'
      : 'play/Karasu.html'
const portable = process.argv.includes('--portable')
// Browser test against the packaged game. No external map or test server required.
import { chromium, webkit } from 'playwright'
import { preview } from 'vite'
import { verifyClearance } from './gis/check-clearance.mjs'
import { mkdir, readFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
await mkdir('test-results', { recursive: true })
const server = portable ? null : await preview({ preview: { host: '127.0.0.1', port: 4198 } })
const apple = process.argv.includes('--webkit')
let browser
try {
  browser = apple
    ? await webkit.launch()
    : await chromium.launch({
        channel: process.env.CHROME_CHANNEL || 'chrome',
        headless: true,
        args: ['--enable-gpu'],
      })
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 }, hasTouch: false })
  page.setDefaultTimeout(extended ? 90000 : 18000)
  const errors = []
  page.on('pageerror', (err) => errors.push(err.message))
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text())
  })
  page.on('response', (r) => {
    if (!r.ok() && r.status() !== 304) errors.push(r.url() + ': ' + r.status())
  })
  const inspect = () => page.evaluate(() => window.inspectDrive())
  const shot = async (name) => {
    await page.waitForTimeout(550)
    await page.screenshot({ path: 'test-results/' + (apple ? 'webkit-' : '') + name + '.jpg', quality: 93 })
  }
  const press = (key) => page.keyboard.press(key)
  if (portable) await page.context().setOffline(true)
  await page.goto((portable ? pathToFileURL(game).href : server.resolvedUrls.local[0]) + '?test')
  await page.waitForSelector('[data-ready]').catch((err) => {
    console.error(errors)
    throw err
  })
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.waitForSelector('#menu.setup[open]')
  assert.equal(await page.locator('#settings [role=group] [aria-pressed=true]').count(), 6)
  for (const night of [true, false]) {
    await page.locator('#timeOfDay button').nth(Number(night)).click()
    for (const [index, weather] of [1, 2, 0].entries()) {
      await page.locator('#weather button').nth(index).click()
      const state = await inspect()
      assert.equal(state.night, night)
      assert.equal(state.weather, weather)
    }
  }
  await page.click('#settingsDone')
  await page.click('#setupBack')
  await page.click('#bindings')
  await page.waitForSelector('#keyPanel[open]')
  await press('Escape')
  await page.waitForSelector('#keyPanel', { state: 'hidden' })
  assert.equal(
    await page
      .locator('#conditions img')
      .evaluateAll((photos) => photos.filter((photo) => photo.naturalWidth > 0).length),
    4,
  )
  await page.click('#settingsDone')
  await page.waitForSelector('#garage[open]')
  assert.ok(await page.isHidden('#garageClose'))
  await press('Escape')
  assert.ok(await page.isVisible('#garage'))
  await page.click('#applyCar')
  const start = await inspect()
  assert.ok(start.onRoad && start.buildings > 1000)
  if (atlas) {
    assert.equal(start.buildings, coast ? 2824 : 2942)
    assert.ok(start.trees > 800 && start.atlasCounts[0][0] > 500 && start.atlasCounts[1][1] > 25)
    if (coast) {
      console.log('Kablo açıklıkları', start.spans)
      assert.ok(start.spans > 0)
      assert.ok(start.life.passages.length >= 80 && start.life.passages.includes(103) && start.life.passages.includes(102))
      assert.ok(start.life.longer > 900 && start.life.companions > 20)
      const roles = start.life.routines
      assert.ok(roles.ride >= 45 && roles.jog >= 55 && roles.family >= 150 && roles.pet >= 120 && roles.errand >= 140)
      assert.ok(start.life.pedestrians.some(p=>p.child) && start.life.pedestrians.some(p=>p.pet))
      assert.ok(start.life.pedestrians.length >= 5 && start.life.pedestrians.every(p=>Number.isFinite(p.yaw)))
      console.log('Yaya geçitleri, uzatılan yollar, yan yana yürüyüş',start.life.passages.length,start.life.longer,start.life.companions)
    }
    console.log('OpenCities', start.buildings, start.trees, start.atlasCounts)
  }
  if (!apple && !portable) {
    const objects = await page.evaluate(() => window.inspectRoadside())
    assert.ok(objects.length > 0)
    const { roads } = JSON.parse(await readFile('public/world/yali.json', 'utf8'))
    console.log(
      'Roadside clearance',
      verifyClearance(
        roads,
        objects.map((points, i) => ({ id: 'prop ' + i, points })),
      ),
    )
  }
  assert.equal(start.running, false)
  assert.equal(start.rpm, 0)
  assert.equal(await page.locator('#ignition').count(), 0)
  await press('k')
  assert.equal((await inspect()).running, false)
  await shot('coast')
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.inspectDrive().starting)
  const cranking = await inspect()
  assert.equal(cranking.speed, 0)
  assert.ok(cranking.rpm > 0)
  await page.waitForFunction(() => window.inspectDrive().speed > 10)
  assert.ok((await inspect()).running)
  const rate = await page.evaluate(
    () =>
      new Promise((resolve) => {
        let n = 0,
          first = performance.now()
        function sample(t) {
          n++
          if (t - first > 1300) resolve(Math.round((n * 1000) / (t - first)))
          else requestAnimationFrame(sample)
        }
        requestAnimationFrame(sample)
      }),
  )
  await page.keyboard.up('w')
  const moving = await inspect()
  assert.ok(moving.speed > 12 && moving.x < start.x - 8)
  console.log('1440×810 headless moving FPS', rate, moving)
  await page.keyboard.down('d')
  await page.waitForFunction((a) => window.inspectDrive().yaw < a - 0.04, start.yaw)
  await page.keyboard.up('d')
  await page.keyboard.down('s')
  await page.waitForFunction(() => window.inspectDrive().speed < 1)
  await page.keyboard.up('s')
  await press('Escape')
  await page.waitForSelector('dialog[open]')
  const paused = await inspect()
  await shot('pause')
  const cards = await page
    .locator('#pauseHome .tile')
    .evaluateAll((tiles) => tiles.map((t) => ({ id: t.id, left: t.getBoundingClientRect().left })))
  assert.deepEqual(
    cards.map((c) => c.id),
    ['openAtlas', 'garageOpen', 'settingsOpen'],
  )
  assert.ok(cards[0].left < cards[1].left && cards[1].left < cards[2].left)
  assert.equal((await inspect()).x, paused.x)
  await page.click('#settingsOpen')
  await page.locator('#weather').getByText('Açık', { exact: true }).click()
  await page.locator('#quality button').nth(1).click()
  await page.locator('#cameraSetting button').nth(2).click()
  assert.equal((await inspect()).mode, 2)
  await page.locator('#cameraSetting button').first().click()
  await page.locator('#soundSetting button').nth(1).click()
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  await page.locator('#soundSetting button').first().click()
  await shot('settings')
  await page.click('#restart')
  await page.waitForFunction(() => window.inspectDrive().quality === 1)
  assert.equal((await inspect()).weather, 1)
  await press('c')
  assert.equal((await inspect()).mode, 1)
  await shot('cockpit')
  await press('c')
  await shot('hood')
  assert.equal((await inspect()).virtualMirror, true)
  await press('v')
  assert.equal((await inspect()).virtualMirror, false)
  await press('v')
  assert.equal((await inspect()).virtualMirror, true)
  // High mode must restore the HDR chain after its GPU targets were released.
  if (portable) {
    const high = await inspect()
    if (high.hdr) {
      assert.ok(high.contact && high.bloom > 0)
      assert.equal(high.blur, 0)
    }
    for (const quality of [2, 1]) {
      await page.click('#pause')
      await page.click('#settingsOpen')
      await page.locator('#quality button').nth(quality).click()
      await press('Escape')
      await page.click('#resume')
      await page.waitForFunction(
        ([q, hdr]) => {
          const frame = window.inspectDrive()
          return frame.quality === q && frame.hdr === hdr && frame.temporal === hdr
        },
        [quality, quality === 1 && high.hdr],
      )
      if (quality === 2) {
        const eco = await inspect()
        assert.ok(!eco.contact && !eco.blur && !eco.bloom)
      }
    }
  }
  await page.click('#sound')
  assert.equal(await page.getAttribute('#sound', 'aria-pressed'), 'false')
  await page.click('#camera')
  await page.click('#pause')
  await page.click('#openAtlas')
  await shot('map')
  for (const key of ['Buildings', 'Streets', 'Places']) {
    const layer = page.locator('#toggle' + key)
    for (const expected of ['false', 'true']) {
      await layer.click()
      assert.equal(await layer.getAttribute('aria-pressed'), expected)
    }
  }
  const map = page.locator('#full')
  async function centeredMap() {
    const box = await map.boundingBox()
    const { width, height } = page.viewportSize()
    assert.ok(Math.abs(box.x + box.width / 2 - width / 2) < 1, 'Map is horizontally centred')
    assert.ok(Math.abs(box.y + box.height / 2 - height / 2) < 1, 'Map is vertically centred')
    assert.ok(box.width >= width - 1, 'Map fills available width')
    assert.ok(await page.isHidden('#destination'))
    assert.equal(await page.locator('#atlas footer a:visible').count(), 4)
    return box
  }
  await centeredMap()
  await page.click('#expandMap')
  await page.click('#settingsOpen')
  await page.locator('#weather').getByText('Yağmurlu', { exact: true }).click()
  await press('Escape')
  await page.click('#resume')
  await page.click('#mapOpen')
  const screen = () =>
    page.evaluate(() => {
      const view = document.querySelector('#view')
      const { x, z, fov, aspect, mode } = window.inspectDrive()
      return [x, z, fov, aspect, mode, view.clientWidth, view.clientHeight, visualViewport.scale]
    })
  const initialView = await screen()
  const box = await centeredMap()
  const center = [box.x + box.width / 2, box.y + box.height / 2]
  await page.click('#zoomIn')
  await page.mouse.move(...center)
  await page.mouse.down()
  await page.mouse.move(center[0] + 55, center[1] + 20, { steps: 5 })
  await page.mouse.up()
  assert.equal(await page.isVisible('#actions'), false)
  await press('Escape')
  await page.waitForTimeout(150)
  assert.deepEqual(await screen(), initialView)
  await page.click('#mapOpen')
  assert.ok(await page.isDisabled('#zoomOut'))
  const query = page.locator('#mapSearch')
  await query.fill('koctas satso')
  assert.match(
    await page.locator('#mapResults a').first().getAttribute('href'),
    /^https:\/\/ticaret\.satso\.org\.tr\/firma\//,
  )
  assert.equal(await page.locator('#mapResults button').count(), 0)
  await query.fill('karasu anaokulu')
  await page.locator('#mapResults button').first().click()
  assert.match(await page.innerText('#mapDetails'), /MEB · Yaklaşık konum/)
  await query.fill('koc otel')
  await page.locator('#mapResults button').first().click()
  assert.equal(await page.innerText('#street'), 'Koç Otel')
  assert.match(await page.innerText('#mapDetails'), /Fotoğraftan tahmin 5 kat/)
  await query.fill('ogretmenler')
  await page.locator('#mapResults button').filter({ hasText: '66 Evler Öğretmenler Sitesi' }).click()
  assert.match(await page.innerText('#mapDetails'), /Yerleşke doğrulandı · Giriş tahmini/)
  assert.match(await page.innerText('#mapDetails'), /184. Sokak · 11 blok · Ortak bahçe/)
  assert.equal(await page.isVisible('#actions'), true)
  await shot('site')
  await query.fill('emek apt')
  assert.equal(await page.isVisible('#actions'), false)
  await page.locator('#mapResults button').filter({ hasText: 'Emek Apt.' }).first().click()
  assert.equal(await page.innerText('#street'), 'Emek Apt.')
  assert.match(await page.getAttribute('#streetView', 'href'), /map_action=pano.*viewpoint=41/)
  assert.match(await page.getAttribute('#googleMaps', 'href'), /google.com.*query=41/)
  await shot('building')
  await page.click('#cancelTravel')
  await page.click('#fitMap')
  await query.fill('plaj')
  await query.press('Enter')
  assert.equal(await page.innerText('#street'), 'Plaj Caddesi')
  await page.click('#cancelTravel')
  await page.click('#fitMap')
  await page.mouse.click(...center)
  assert.match(await page.innerText('#street'), /Adı kayıtlı değil.*Sahil Caddesi/)
  await page.click('#cancelTravel')
  assert.equal(await page.isVisible('#actions'), false)
  assert.deepEqual(await screen(), initialView)
  await page.mouse.click(box.x + box.width * 0.65, box.y + box.height * 0.19)
  assert.equal(await page.isVisible('#actions'), false)
  // Plaj Caddesi near (221,67) m, from the full extent of the 5250 × 2870 m map.
  const unit = Math.min(box.width / 5250, box.height / 2870)
  const pick = () => page.mouse.click(center[0] + 296 * unit, center[1] - 188 * unit)
  await pick()
  await page.mouse.move(...center)
  assert.equal(await page.innerText('#street'), 'Plaj Caddesi')
  assert.deepEqual(await screen(), initialView)
  await press('Escape')
  assert.equal(await page.isVisible('#actions'), false)
  await pick()
  assert.ok(await page.isVisible('#mapFrame #destination #actions'))
  await shot('confirm')
  await page.click('#confirmTravel')
  await page.waitForSelector('dialog', { state: 'hidden' })
  await page.waitForTimeout(550)
  const dest = await inspect()
  assert.equal(dest.road, 'Plaj Caddesi')
  assert.ok(Math.hypot(dest.x - 221, dest.z - 67) < 15)
  assert.ok(dest.onRoad && Math.abs(dest.x - start.x) > 150)
  await shot('city')
  // Verify a genuine map arrival. Rendering from a tripod misses the
  // opposite balcony overhanging the 184. Sokak chase camera.
  if (dest.mode === 0) {
    await page.click('#mapOpen')
    await query.fill('66 evler')
    await page.locator('#mapResults button').filter({ hasText: '66 Evler Öğretmenler Sitesi' }).click()
    await page.click('#confirmTravel')
    await page.waitForFunction(
      () => window.inspectDrive().road === '184. Sokak' && window.inspectDrive().fov > 68,
    )
    await page.waitForTimeout(450)
    const visit = await inspect()
    assert(visit.onRoad && Math.hypot(visit.x - 741.94, visit.z - 333.5) < 1)
    const boom = Math.hypot(visit.cameraX - visit.x, visit.cameraZ - visit.z)
    assert(boom > 1 && boom < 3.95, 'Avoid opposite lamp post and balconies')
    await shot('site-arrival')
  }
  await press('r')
  await page.setViewportSize({ width: 844, height: 390 })
  if (!apple) {
    const dev = await page.context().newCDPSession(page)
    await dev.send('Emulation.setTouchEmulationEnabled', { enabled: true })
    await page.waitForSelector('[data-key="KeyW"]')
    const pad = page.locator('[data-key="KeyW"]')
    const b = await pad.boundingBox()
    await dev.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: b.x + 20, y: b.y + 20 }],
    })
    await page.waitForFunction(() => window.inspectDrive().speed > 2)
    await dev.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await shot('mobile')
    await page.click('#mapOpen')
    const mobileMap = await centeredMap()
    const pinch = (type, distance) =>
      dev.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: distance
          ? [-1, 1].map((side, id) => ({
              id,
              x: mobileMap.x + mobileMap.width / 2 + distance * side,
              y: mobileMap.y + mobileMap.height / 2,
            }))
          : [],
      })
    await pinch('touchStart', 30)
    await pinch('touchMove', 77)
    await pinch('touchEnd', 0)
    await page.waitForSelector('#zoomOut:enabled')
    assert.equal(await page.isVisible('#actions'), false)
    assert.equal(await page.evaluate(() => visualViewport.scale), 1)
    await page.click('#mapClose')
    assert.ok(await page.isHidden('#menu'))
  }
  await page.setViewportSize({ width: 390, height: 844 })
  await shot('portrait')
  await page.click('#mapOpen')
  await centeredMap()
  await page.click('#mapClose')
  await page.click('#pause')
  await page.click('#settingsOpen')
  assert.equal(await page.isVisible('#actions'), false)
  await page.click('#restart')
  assert.ok(Math.abs((await inspect()).x - start.x) < 0.01)
  // Exercise the actual game key bindings, including simultaneous throttle.
  await page.keyboard.down('w')
  await page.waitForFunction(() => window.inspectDrive().speed >= 16)
  const entry = await inspect()
  await page.keyboard.down('Space')
  await page.keyboard.down('d')
  await page.waitForFunction((t) => window.inspectDrive().elapsed >= t + 0.65, (await inspect()).elapsed)
  const drift = await inspect()
  for (const key of ['d', 'Space', 'w']) await page.keyboard.up(key)
  const degrees = ((entry.yaw - drift.yaw) * 180) / Math.PI
  console.log('Handbrake heading change (degrees)', degrees)
  assert.ok(degrees > 38 && degrees < 98 && drift.speed < entry.speed)
  assert.deepEqual(errors, [])
  console.log(
    'Drive, steering, brake, resume, weather, map, camera, audio switch, mobile pedal and recovery passed',
  )
} finally {
  await browser?.close()
  await server?.close()
}
