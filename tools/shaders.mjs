import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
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
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  if (extended) {
    page.setDefaultTimeout(90000)
    page.on('console', (m) => {
      if (m.type() === 'error') console.error(m.text().slice(0, 1300))
    })
    page.on('pageerror', (e) => console.error(e.message))
  }
  await page.addInitScript(() => {
    window.sources = new Map()
    const gl = WebGL2RenderingContext.prototype,
      origin = gl.shaderSource
    gl.shaderSource = function (shader, source) {
      const type = this.getShaderParameter(shader, this.SHADER_TYPE)
      window.sources.set(source, type === this.VERTEX_SHADER ? 'vert' : 'frag')
      return origin.call(this, shader, source)
    }
  })
  await page.goto(pathToFileURL(game).href)
  await page.waitForSelector('[data-ready]')
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.waitForSelector('#menu.setup[open]')
  assert.equal(await page.locator('#settings [role=group] [aria-pressed=true]').count(), 6)
  await page.click('#settingsDone')
  await page.waitForSelector('#garage[open]')
  const sources = await page.evaluate(() => Array.from(window.sources))
  assert.ok(sources.length > 12)
  if (extended) {
    const terrain = sources.filter(([source]) => source.includes('liftYali=gradeAt('))
    assert(terrain.length > 5, 'Terrain vertex program missing')
    assert(
      sources.some(([s]) => s.includes('p.y-=yaliBase;')),
      'Sea height missing',
    )
    console.log(terrain.length, 'terrain vertex programs checked')
  }
  if (coast) {
    for (const signature of [
      'whitewater=profile.y',
      'vec3 rays=texture2D(air',
      'wallScales[18]',
      'treeClock',
      'p.y+=profile.x;p.y-=yaliBase;',
    ])
      assert.ok(
        sources.some(([s]) => s.includes(signature)),
        signature,
      )
  }
  if (atlas) {
    for (const signature of ['textureGrad(wallBook', 'float sunDensity=', 'float mixRoof='])
      assert.ok(
        sources.some(([s]) => s.includes(signature)),
        signature,
      )
  }
  for (const [src, type] of sources) {
    // glslang reserves the Three.js common chunk helper "average" as a built-in.
    // WebGL compiles the unmodified strings. Rename only for the independent check.
    try {
      execFileSync(process.env.GLSLANG_VALIDATOR || 'glslangValidator', ['--stdin', '-S', type], {
        input: src.replace(/\baverage\b/g, 'three_average'),
      })
    } catch (e) {
      console.error(e.stdout?.toString())
      throw e
    }
  }
  console.log(sources.length, 'different GLSL shaders checked')
} finally {
  await browser.close()
}
