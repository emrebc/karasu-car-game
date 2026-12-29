// Record the production Kıyı mesh and materials via the offline inspection camera.
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, writeFile } from 'node:fs/promises'
import assert from 'node:assert/strict'

// Anchors are on the actual wall planes. Camera offsets are along / above / out.
function view(site, a, y, d, b, v, fov) {
  const [x, z, tx, tz] = site ? [766.86, 320.43, -0.42565, 0.90489] : [710.025, 208.765, -0.90569, -0.42396]
  return [x + tx * a - tz * d, y, z + tz * a + tx * d, x + tx * b, v, z + tz * b, fov]
}

export async function run({ start, frame }) {
  const out = 'play/Yali-Yasam'
  await mkdir(out, { recursive: true })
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
      'scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p',
      '-c:v',
      'libx264',
      '-threads',
      '2',
      '-preset',
      'fast',
      '-crf',
      '16',
      '-movflags',
      '+faststart',
      out + '/Cepheler.mp4',
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  )
  const finished = once(ff, 'close')
  async function take(label, site, a, b, count, still, weatherId = 1, dark = false) {
    const at = site ? [748, 318, -2.01] : [729.43, 196.17, 1.118139]
    await start({ at, seconds: 1.22, view: view(site, ...a), weatherId, dark, hide: true })
    for (let i = 0; i < 7; i++) await frame(1)
    for (let i = 0; i < count; i++) {
      const t = i / (count - 1)
      const pose = a.map((value, k) => value + (b[k] - value) * (0.64 * t + 0.36 * t * t * (3 - 2 * t)))
      const data = await frame(5, null, view(site, ...pose))
      if (i === still) await writeFile(out + '/' + label + '.jpg', data)
      if (!ff.stdin.write(data)) await once(ff.stdin, 'drain')
    }
    console.log(label, count)
  }
  try {
    await take('Konut', true, [5.12, 1.5, 4.29, 0.54, 2.11, 49], [3.21, 1.64, 4.47, 0.24, 2.15, 49], 65, 9)
    await take(
      'Pencere',
      true,
      [4.74, 4.48, 1.78, 1.97, 4.93, 42],
      [2.82, 4.67, 2.41, 1.97, 4.93, 42],
      78,
      19,
    )
    await take('Giris', true, [-2, 1.48, 3.35, 0, 1.51, 45], [1.55, 1.72, 3.32, 0, 1.5, 46], 109, 106)
    await take('Cadde', false, [0.15, 4.18, 2.46, 3.13, 4.3, 41], [1.7, 4.35, 2.78, 3.13, 4.35, 41], 75, 11)
    await take(
      'Gece',
      true,
      [-2.08, 1.54, 3.43, 0, 1.56, 47],
      [0.97, 1.57, 3.25, 0, 1.56, 47],
      95,
      8,
      2,
      true,
    )
  } finally {
    ff.stdin.end()
    assert.equal((await finished)[0], 0)
  }
}
