import { chromium } from 'playwright'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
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
  await page.goto(pathToFileURL('play/Karasu.html').href)
  await page.waitForSelector('[data-ready]')
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.waitForSelector('#menu.setup[open]')
  assert.equal(await page.locator('#settings [role=group] [aria-pressed=true]').count(), 5)
  await page.click('#settingsDone')
  await page.waitForSelector('#garage[open]')
  const sources = await page.evaluate(() => Array.from(window.sources))
  assert.ok(sources.length > 12)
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
