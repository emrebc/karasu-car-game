// Regenerate the menu cutouts from the same meshes used on the road.
import { mkdir, writeFile } from 'node:fs/promises'
import { createServer } from 'vite'
import { chromium } from 'playwright'
import { models } from '../../src/car.ts'
const dir = 'public/garage/'
await mkdir(dir, { recursive: true })
const server = await createServer({ server: { host: '127.0.0.1', hmr: false, port: 0 } })
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  await server.listen()
  const page = await browser.newPage()
  for (const { spec } of models) {
    await page.goto(server.resolvedUrls.local[0] + 'art/car/preview.html?thumbnail&car=' + spec.id)
    await page.waitForFunction(() => typeof window.thumbnail === 'function')
    const image = await page.evaluate(() => window.thumbnail())
    await writeFile(dir + spec.id + '.webp', Buffer.from(image.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
  await server.close()
}
