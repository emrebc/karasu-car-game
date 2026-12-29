// The fixed-step recorder shares the game's unmodified traffic and pedestrian decisions.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'
export async function run({ start, frame, inspect, folder }) {
  const out = 'play/Yali-Yasam'
  await mkdir(out, { recursive: true })
  const spawnPoint = [729.43, 196.17, 1.118139]
  const ff = spawn(
    'ffmpeg',
    [
      '-loglevel',
      'error',
      '-y',
      '-f',
      'image2pipe',
      '-vcodec',
      'mjpeg',
      '-r',
      '24',
      '-i',
      '-',
      '-an',
      '-vf',
      'scale=1280:720:in_range=pc:out_range=tv,format=yuv420p',
      '-c:v',
      'libx264',
      '-threads',
      '2',
      '-preset',
      'fast',
      '-crf',
      '17',
      '-movflags',
      '+faststart',
      out + '/Sokakta.mp4',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const finished = once(ff, 'close')
  const report = []
  async function take(label, at, weatherId, seconds, count, camera, still) {
    if (seconds !== null) {
      await start({ at, weatherId, seconds, view: camera(0), hide: at !== spawnPoint })
      for (let i = 0; i < 5; i++) await frame(1)
    }
    let photo
    for (let i = 0; i < count; i++) {
      const data = await frame(5, null, camera(i / (count - 1)))
      if (i === still) {
        photo = await inspect()
        await writeFile(out + '/' + label + '.jpg', data)
      }
      if (!ff.stdin.write(data)) await once(ff.stdin, 'drain')
    }
    report.push({
      label,
      seconds,
      count,
      still,
      weatherId,
      at,
      camera: camera(still / (count - 1)),
      life: photo.life,
    })
    console.log(
      label,
      photo.life.yields,
      photo.life.crossings.filter((q) => q.id === 103),
      photo.life.pedestrians.length,
    )
  }
  // The camera follows the same simulated path at the actor's speed.
  function track(view, dx, dz) {
    return (t) => view.map((n, i) => n + t * (i === 0 || i === 3 ? dx : i === 2 || i === 5 ? dz : 0))
  }
  try {
    await take(
      'Bisiklet',
      [...spawnPoint],
      1,
      2.47,
      66,
      track([740.99, 1.32, 187.25, 738.05, 1.08, 189.68, 39], 11.8, 5.51),
      13,
    )
    await take(
      'Kosu',
      [...spawnPoint],
      1,
      2.31,
      68,
      track([730.2, 1.4, 191.9, 734.18, 1.04, 190.4, 37], -7.16, -2.34),
      16,
    )
    await take(
      'Aile',
      [...spawnPoint],
      1,
      2.13,
      92,
      track([715.08, 1.32, 201.62, 711.54, 1.05, 202.47, 38], 4.31, 2.1),
      42,
    )
    await take(
      'Gezinti',
      [899, 304, -0.5],
      1,
      1.62,
      82,
      track([906.48, 1.19, 306.48, 904.01, 0.95, 304.24, 38], -1.62, 3.41),
      38,
    )
    await take(
      'Tasma',
      [...spawnPoint],
      1,
      7.32,
      75,
      track([725.22, 1.22, 205.44, 723.74, 0.97, 208.81, 37], 3.16, 1.54),
      41,
    )
    await take(
      'Gecit',
      spawnPoint,
      1,
      6.65,
      112,
      (t) => [758.42, 1.29, 221.35, 752.36, 1.04, 219.5 - 0.22 * t, 42],
      90,
    )
    await take(
      'Yol-verme',
      spawnPoint,
      1,
      null,
      109,
      (t) => [755.1 - 0.98 * t, 1.26, 211.56, 752.25 + 2.46 * t, 1.02, 219.37 - 4.97 * t, 30 + 17 * t],
      49,
    )
    await take(
      'Sohbet',
      [765, 290, -2.01],
      1,
      0.62,
      100,
      (t) => [767.05 + 0.38 * t, 1.32, 289.67, 769.18, 1.13, 285.8, 39],
      55,
    )
    await take(
      'Yagmur',
      [765, 290, -2.01],
      2,
      0.43,
      84,
      (t) => [767.4, 1.41, 290.52 - 0.22 * t, 769.18, 1.32, 285.8, 42],
      48,
    )
    assert.ok(report.find((r) => r.label === 'Gecit').life.passages.includes(103))
    for (const [name, check] of [
      ['Bisiklet', (p) => p.ride && p.speed > 3],
      ['Kosu', (p) => p.jog && p.speed > 2],
      ['Aile', (p) => p.child],
      ['Gezinti', (p) => p.pet?.breed === 0 && p.hand],
      ['Tasma', (p) => p.pet?.breed === 1 && p.hand],
    ]) {
      assert.ok(report.find((r) => r.label === name).life.pedestrians.some(check), name)
    }
  } finally {
    ff.stdin.end()
    assert.equal((await finished)[0], 0)
  }
  await writeFile(folder + '/frames.json', JSON.stringify(report))
  for (const [weatherId, key] of [
    [1, 'Gunduz'],
    [2, 'Yagis'],
  ]) {
    await start({ at: spawnPoint, weatherId, seconds: 4.2, view: null })
    for (let i = 0; i < 8; i++) await frame(1, i === 7 ? out + '/' + key : null)
  }
}
