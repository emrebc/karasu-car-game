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
  }
  await page.goto(pathToFileURL('play/Karasu.html').href + '?test')
  await ready()
  const inspect = () => page.evaluate(() => window.inspectDrive())
  const press = (k) => page.keyboard.press(k)
  const shot = async (name) => {
    await page.waitForTimeout(260)
    await page.screenshot({ path: dir + '/' + name + '.jpg', quality: 94 })
  }
  await page.click('#pause')
  await page.click('#garageOpen')
  const ids = await page.locator('[data-car]').evaluateAll((all) => all.map((x) => x.dataset.car))
  assert.deepEqual(ids, ['mercedes', 'bmw', 'scirocco', 'ferrari', 'aventador', 'porsche'])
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
    assert.equal(active.paint, pick)
    await page.keyboard.down('w')
    await page.waitForFunction(() => window.inspectDrive().speed > 2)
    await page.keyboard.up('w')
    await shot(id + '-drive')
    await press('r')
  }
  await page.reload()
  await ready()
  assert.equal((await inspect()).vehicle, ids.at(-1))
  await page.setViewportSize({ width: 390, height: 844 })
  await press('g')
  for (const [id, paint] of paints) {
    await page.click('[data-car="' + id + '"]')
    assert.equal(await page.getAttribute('#swatches [aria-pressed=true]', 'data-code'), paint)
  }
  await page.click('[data-car=mercedes]')
  await shot('mobile')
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
