// X east and Z south in the original metre grid, not OpenCities half metres.
export function sampleGrid(grid) {
  const { x0, z0, step, nx, nz, heights } = grid
  if (
    !Number.isInteger(nx) ||
    !Number.isInteger(nz) ||
    step <= 0 ||
    nx * nz !== heights.length ||
    !heights.every(Number.isFinite)
  )
    throw Error('Yükseklik verisi eksik')
  return (x, z) => {
    const u = Math.min(nx - 1, Math.max(0, (x - x0) / step)),
      v = Math.min(nz - 1, Math.max(0, (z - z0) / step))
    const i = Math.min(nx - 2, Math.floor(u)),
      j = Math.min(nz - 2, Math.floor(v)),
      a = u - i,
      b = v - j,
      k = j * nx + i
    return (
      (1 - b) * ((1 - a) * heights[k] + a * heights[k + 1]) +
      b * ((1 - a) * heights[k + nx] + a * heights[k + nx + 1])
    )
  }
}

export function profile(line, elevation) {
  const offsets = [0]
  for (let i = 1; i < line.length; i++)
    offsets.push(offsets[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]))
  const length = offsets.at(-1)
  const at = (d) => {
    let i = 1
    while (i < line.length - 1 && offsets[i] < d) i++
    const f = (d - offsets[i - 1]) / Math.max(1e-7, offsets[i] - offsets[i - 1])
    const [x, z] = line[i].map((v, k) => v * f + (1 - f) * line[i - 1][k])
    return { x, z, h: elevation(x, z), d }
  }
  const n = Math.max(1, Math.ceil(length / 15))
  const samples = Array.from({ length: n + 1 }, (_, i) => at((i * length) / n))
  // Compare points a fixed horizontal distance apart. Never present
  // adjacent raster cell differences as measured street gradients.
  let best = null
  for (let d = 0; d + 200 <= length; d += 20) {
    const from = at(d),
      to = at(d + 200)
    const slope = (to.h - from.h) * 0.5
    if (!best || Math.abs(best.slope) < Math.abs(slope)) best = { from, to, slope }
  }
  return { samples, length, best }
}
