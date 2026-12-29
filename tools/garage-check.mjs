import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'
import { mkdir } from 'node:fs/promises'
import assert from 'node:assert/strict'

const dir = 'test-results/garage'
await mkdir(dir, { recursive: true })
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || 'chrome',
  args: ['--enable-gpu'],
})
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 810 } })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text())
  })
  page.setDefaultTimeout(16000)
  await page.context().setOffline(true)
  const ready = async () => {
    await page.waitForSelector('[data-ready]')
    await page.waitForSelector('#loading', { state: 'hidden' })
    await page.waitForSelector('#menu.setup[open]')
    assert.equal(await page.locator('#settings [role=group] [aria-pressed=true]').count(), 6)
    await page.click('#settingsDone')
    await page.waitForSelector('#garage[open]')
  }
  await page.goto(pathToFileURL('play/Karasu.html').href + '?test')
  await ready()
  const inspect = () => page.evaluate(() => window.inspectDrive())
  const press = (k) => page.keyboard.press(k)
  const shot = async (name) => {
    await page.waitForTimeout(260)
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })
  }
  await shot('start')
  const plate = page.locator('#plateInput')
  assert.equal(await plate.inputValue(), '54 FB 054')
  await plate.fill('34 çığ 1234')
  await press('ArrowLeft')
  assert.equal(await plate.inputValue(), '34 CIG 123')
  await press('Enter')
  await shot('plate')
  await page.click('#nextCar')
  assert.equal(await page.getAttribute('#choices [aria-pressed=true]', 'data-car'), 'bmw')
  assert.equal(await plate.inputValue(), '54 FB 054')
  await page.click('#previousCar')
  assert.equal(await plate.inputValue(), '34 CIG 123')
  assert.ok(
    await page
      .locator('#choices img')
      .evaluateAll((images) => images.length === 7 && images.every((img) => img.naturalWidth > 0)),
  )
  // A standard controller must be able to get past the initial selection.
  await page.evaluate(() => {
    const pad = { connected: true, mapping: 'standard', index: 0, buttons: [], axes: [0] }
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad], configurable: true })
  })
  const tapPad = (index) =>
    page.evaluate(async (i) => {
      const buttons = navigator.getGamepads()[0].buttons
      buttons[i] = { pressed: true, value: 1 }
      await new Promise(requestAnimationFrame)
      await new Promise(requestAnimationFrame)
      buttons[i] = { pressed: false, value: 0 }
      await new Promise(requestAnimationFrame)
    }, index)
  await tapPad(15)
  assert.equal(await page.getAttribute('#choices [aria-pressed=true]', 'data-car'), 'bmw')
  await tapPad(14)
  await tapPad(0)
  await page.waitForSelector('#garage', { state: 'hidden' })
  await page.evaluate(() => {
    delete navigator.getGamepads
  })
  await page.click('#pause')
  await page.click('#garageOpen')
  const ids = await page.locator('[data-car]').evaluateAll((all) => all.map((x) => x.dataset.car))
  assert.deepEqual(ids, ['mercedes', 'bmw', 'scirocco', 'ferrari', 'aventador', 'porsche', 'juniper'])
  const paints = new Map()
  let count = 0
  for (const id of ids) {
    if (paints.size) await press('g')
    await page.click('[data-car="' + id + '"]')
    await shot(id)
    const codes = await page.locator('#swatches button').evaluateAll((all) => all.map((x) => x.dataset.code))
    assert.ok(codes.length >= 2 && codes.length === new Set(codes).size)
    for (const code of codes) {
      await page.locator('[data-code="' + code + '"]').click()
      assert.equal(await page.getAttribute('#swatches [aria-pressed=true]', 'data-code'), code)
      count++
    }
    const pick = id === 'bmw' ? '490-moonstone' : codes.at(-1)
    if (id === 'bmw') await page.click('[data-code="490-moonstone"]')
    paints.set(id, pick)
    await page.locator('#studio').focus()
    await press('ArrowLeft')
    await press('ArrowRight')
    await page.click('#applyCar')
    assert.ok(!(await page.isVisible('#menu')))
    const active = await inspect()
    assert.equal(active.vehicle, id)
    assert.equal(active.plate, id === 'mercedes' ? '34 CIG 123' : '54 FB 054')
    assert.equal(active.running, false)
    assert.equal(active.rpm, 0)
    assert.equal(active.paint, pick)
    await page.keyboard.down('w')
    await page.waitForFunction(() => window.inspectDrive().speed > 2)
    const mount = await page.evaluate(() => window.inspectMount())
    assert(mount.fixed, id + ' plaka ve çerçeve gövdeden ayrıldı')
    await page.keyboard.up('w')
    await shot(id + '-drive')
    await press('r')
  }
  await press('g')
  for (const [id, paint] of paints) {
    await page.click('[data-car="' + id + '"]')
    assert.equal(await page.getAttribute('#swatches [aria-pressed=true]', 'data-code'), paint)
  }
  await page.reload()
  await ready()
  assert.equal((await inspect()).vehicle, ids.at(-1))
  await page.click('#applyCar')
  await page.setViewportSize({ width: 390, height: 844 })
  await press('g')
  for (const id of ids) {
    await page.click('[data-car="' + id + '"]')
    assert.equal(await page.locator('#swatches button').first().getAttribute('aria-pressed'), 'true')
  }
  await page.click('[data-car=mercedes]')
  assert.equal(await plate.inputValue(), '34 CIG 123')
  await shot('mobile')
  await plate.fill('')
  await press('Enter')
  assert.equal(await plate.inputValue(), '54 FB 054')
  assert.ok(
    await page.evaluate(() =>
      ['garage', 'choices', 'swatches'].every((id) => {
        const e = document.getElementById(id)
        return e.scrollWidth <= e.clientWidth + 1
      }),
    ),
  )
  await press('Escape')
  await page.waitForSelector('#garage', { state: 'hidden' })
  assert.ok(await page.isVisible('#menu'))
  await press('Escape')
  assert.equal((await inspect()).vehicle, ids.at(-1))
  assert.deepEqual(errors, [])
  console.log(
    ids.length,
    'models,',
    count,
    'paint selections, offline driving, reload, mobile and cancel passed',
  )
} finally {
  await browser.close()
}
