import { Matrix4 } from '../.local/references/opencities/node_modules/three/build/three.module.js'
// Map tint, not an exaggerated second terrain. Project the sea-level datum as
// a plane in the same camera as OpenCities. Only the district overview uses it.
export function hypsometry(hills, outline) {
  const { across, half, steps } = hills,
    cell = (2 * half) / (across - 1)
  const canvas = document.createElement('canvas')
  canvas.id = 'relief'
  canvas.width = canvas.height = (across - 1) * 5
  canvas.style.cssText =
    'position:fixed;top:0;left:0;pointer-events:none;transform-origin:0 0;opacity:.61;display:none'
  const colours = [
    [27, 75, 168],
    [24, 140, 182],
    [26, 184, 163],
    [168, 211, 122],
    [255, 188, 85],
    [211, 75, 46],
  ]
  const ctx = canvas.getContext('2d')
  const raster = document.createElement('canvas')
  raster.width = raster.height = across
  const brush = raster.getContext('2d')
  const pixels = brush.createImageData(across, across)
  let running = 0
  for (const [i, d] of steps.entries()) {
    running += d
    const h = Math.min(5, Math.max(0, running / 10))
    const a = Math.min(4, Math.floor(h)),
      f = h - a
    for (let j = 0; j < 3; j++) pixels.data[i * 4 + j] = colours[a][j] * (1 - f) + colours[a + 1][j] * f
    pixels.data[i * 4 + 3] = 255
  }
  brush.putImageData(pixels, 0, 0)
  const k = canvas.width / (2 * half)
  ctx.beginPath()
  for (const [i, [e, n]] of outline.entries())
    ctx[i ? 'lineTo' : 'moveTo']((e / 2 + half) * k, (-n / 2 + half) * k)
  ctx.closePath()
  ctx.clip()
  ctx.drawImage(raster, 0.5, 0.5, across - 1, across - 1, 0, 0, canvas.width, canvas.height)
  const surface = new Matrix4().set(1 / k, 0, 0, -half, 0, 0, 1, 0, 0, 1 / k, 0, -half, 0, 0, 0, 1)
  const result = new Matrix4()
  document.getElementById('trace').before(canvas)
  return (camera, visible) => {
    canvas.style.display = visible ? 'block' : 'none'
    if (!visible) return
    const u = innerWidth / 2,
      v = innerHeight / 2
    result
      .set(u, 0, 0, u, 0, -v, 0, v, 0, 0, 0, 0, 0, 0, 0, 1)
      .multiply(camera.projectionMatrix)
      .multiply(camera.matrixWorldInverse)
      .multiply(surface)
    // CSS discards singular matrices. Retain the two-dimensional
    // homography and provide an independent depth axis.
    const a = result.elements,
      den = a[15]
    if (Math.abs(den) > 1e-4) for (let i = 0; i < 16; i++) a[i] /= Math.abs(den)
    for (const i of [2, 6, 8, 9, 11, 14]) a[i] = 0
    a[10] = 1
    canvas.style.transform = 'matrix3d(' + result.elements.join(',') + ')'
  }
}
