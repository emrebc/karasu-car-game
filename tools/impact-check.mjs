// Render the game's collision bus in real Web Audio, without changing device
// output level or needing speakers. The other game sounds are isolated.
import { build } from 'vite'
import { chromium, webkit } from 'playwright'
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
import { resolve } from 'node:path'
const out = 'play/Yali-Yasam'
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    write: false,
    lib: { name: 'Yali', formats: ['iife'], entry: resolve('src/impacts/mix.ts') },
  },
})
const script = (Array.isArray(bundle) ? bundle[0] : bundle).output.find((x) => x.type === 'chunk').code
for (const [engine, boot] of [
  ['Chrome', () => chromium.launch({ channel: 'chrome', args: ['--disable-gpu'] })],
  ['WebKit', () => webkit.launch()],
]) {
  const b = await boot()
  try {
    const page = await b.newPage()
    await page.context().setOffline(true)
    await page.addScriptTag({ content: script })
    const { pcm, meters } = await page.evaluate(async () => {
      const hz = 44100,
        c = new OfflineAudioContext(2, Math.floor(hz * 9.1), hz)
      const bus = c.createGain(),
        bodywork = window.Yali.impactBus(c, bus),
        hp = c.createBiquadFilter(),
        limiter = c.createDynamicsCompressor()
      bus.gain.value = 0.555
      hp.type = 'highpass'
      hp.frequency.value = 30
      hp.Q.value = -3
      bodywork.camera(true, 6.9)
      limiter.threshold.value = -14
      limiter.ratio.value = 5
      limiter.knee.value = 9
      limiter.attack.value = 0.004
      limiter.release.value = 0.17
      bus.connect(hp).connect(limiter).connect(c.destination)
      let update = window.Yali.collisionMixer(c, bodywork.input)
      function hit(t, velocity, side, car = true, slide = 0) {
        update({ velocity, side, car, slide, scrapeSide: side, forward: 0, scrapeForward: 0 }, true, 1, 0, t)
      }
      hit(0.24, 1.55, 0)
      hit(1.34, 5.7, -0.83)
      for (let j = 0; j < 12; j++) hit(2.78 + 0.105 * j, j === 0 ? 1.83 : 0, 0.91, false, 13 - j * 0.77)
      // OfflineAudioContext schedules all cases before any onended callback.
      // Independent voices for each A/B take keep the same pitch variation.
      update = window.Yali.collisionMixer(c, bodywork.input)
      hit(4.87, 17.4, -0.12)
      update = window.Yali.collisionMixer(c, bodywork.input)
      hit(7.18, 17.4, -0.12)
      const rendered = await c.startRendering()
      const arr = [rendered.getChannelData(0), rendered.getChannelData(1)]
      const meters = [
        [0.23, 1],
        [1.33, 2.45],
        [2.77, 4.45],
        [4.85, 6.84],
        [7.16, 9],
      ].map(([s, e]) =>
        arr.map((channel) => {
          let peak = 0,
            power = 0,
            edge = 0
          for (let j = Math.round(s * hz); j < e * hz; j++) {
            peak = Math.max(peak, Math.abs(channel[j]))
            power += channel[j] * channel[j]
            edge += (channel[j] - channel[j - 1]) ** 2
          }
          return {
            peak: +peak.toFixed(3),
            rms: +Math.sqrt(power / ((e - s) * hz)).toFixed(4),
            brightness: +(edge / power).toFixed(4),
          }
        }),
      )
      const data = new Int16Array(2 * rendered.length)
      for (let i = 0; i < data.length; i++) data[i] = Math.round(32767 * arr[i % 2][i >> 1])
      let pcm = ''
      const bytes = new Uint8Array(data.buffer)
      for (let k = 0; k < bytes.length; k += 0x6000)
        pcm += btoa(String.fromCharCode(...bytes.subarray(k, k + 0x6000)))
      return { pcm, meters }
    })
    console.log(engine, JSON.stringify(meters))
    assert.ok(meters.flat().every((x) => x.peak > 0.02 && x.peak < 0.999 && x.rms > 0.0001))
    assert.ok(meters[1][0].rms > meters[1][1].rms * 1.5)
    assert.ok(meters[2][1].rms > meters[2][0].rms * 1.5)
    assert.ok(meters[3][0].rms > meters[0][0].rms * 2)
    assert.ok(meters[4][0].brightness < meters[3][0].brightness)
    assert.ok(meters[4][0].brightness > 0.5 * meters[3][0].brightness)
    if (engine === 'Chrome') {
      await mkdir(out, { recursive: true })
      const file = execFileSync(
        'ffmpeg',
        ['-loglevel', 'error', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', '-', '-f', 'wav', '-'],
        { input: Buffer.from(pcm, 'base64'), maxBuffer: 3e6 },
      )
      file.writeUInt32LE(file.length - 8, 4)
      const offset = file.indexOf('data') + 4
      file.writeUInt32LE(file.length - offset - 4, offset)
      await writeFile(out + '/Carpisma.wav', file)
    }
  } finally {
    await b.close()
  }
}
