import * as T from 'three'

// Lower edge y, edge curvature, glass rise per metre of sweep, handedness,
// sweep radius, pivot x and passenger radius. Blade sizes approximate each glass profile.
const glassFit: Record<string, number[]> = {
  juniper: [1.079, 0.034, 0.462, 1, 0.717, -0.449, 0.573],
  mercedes: [0.961, 0, 0.438, 1, 0.65, -0.417, 0.585],
  bmw: [0.895, -0.014, 0.504, -1, 0.66, -0.43, 0.535],
  scirocco: [0.923, 0.038, 0.469, 1, 0.675, -0.438, 0.55],
  ferrari: [0.726, 0.048, 0.366, 1, 0.635, -0.391, 0.515],
  aventador: [0.784, 0.065, 0.31, 1, 0.675, -0.417, 0.56],
  porsche: [0.858, -0.09, 0.484, 1, 0.62, -0.396, 0.535],
}

// Rasterise the forward-most glass surface into a small heightfield once.
// A lookup follows the glass camber even at the blade tips, without a per
// frame raycaster, additional depth pass, or a dependence on triangle seams.
function heightfield(glass: T.Mesh[], base: number) {
  const cols = 145,
    rows = 101
  const z = new Float32Array(cols * rows)
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone()
  for (const mesh of glass) {
    const g = mesh.geometry,
      pt = g.getAttribute('panelPoint'),
      index = g.index
    if (!pt || !index) continue
    function read(v: T.Vector3, i: number) {
      v.fromBufferAttribute(pt, index!.getX(i))
      v.x = v.x * 100 + 72
      v.y = (v.y - base) * 200 + 10
    }
    for (let i = 0; i < index.count; i += 3) {
      read(a, i)
      read(b, i + 1)
      read(c, i + 2)
      if (Math.min(a.z, b.z, c.z) > -0.13) continue
      const left = Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))),
        right = Math.min(cols - 1, Math.floor(Math.max(a.x, b.x, c.x)))
      const low = Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))),
        high = Math.min(rows - 1, Math.floor(Math.max(a.y, b.y, c.y)))
      b.sub(a)
      c.sub(a)
      const det = b.x * c.y - b.y * c.x
      if (Math.abs(det) < 1e-6) continue
      for (let y = low; y <= high; y++)
        for (let x = left; x <= right; x++) {
          const u = ((x - a.x) * c.y - (y - a.y) * c.x) / det
          const v = ((y - a.y) * b.x - (x - a.x) * b.y) / det
          if (u >= -1e-5 && v >= -1e-5 && u + v <= 1.00001) {
            const k = y * cols + x
            z[k] = Math.min(z[k], a.z + u * b.z + v * c.z)
          }
        }
    }
  }
  // Extend only across the narrow black seal at the lower glass edge.
  for (let x = 0; x < cols; x++) {
    for (let i = x + cols * (rows - 2); i >= x; i -= cols) if (!z[i]) z[i] = z[i + cols]
    for (let i = x + cols; i < z.length; i += cols) if (!z[i]) z[i] = z[i - cols]
  }
  return (x: number, y: number) => {
    const u = T.MathUtils.clamp(x * 100 + 72, 0, cols - 1.001),
      v = T.MathUtils.clamp((y - base) * 200 + 10, 0, rows - 1.001)
    const i = Math.floor(u),
      j = Math.floor(v),
      k = i + cols * j
    const mix = T.MathUtils.lerp
    return mix(mix(z[k], z[k + 1], u - i), mix(z[k + cols], z[k + cols + 1], u - i), v - j)
  }
}

export function wipers(glass: T.Mesh[], id: string) {
  const [base, bow, rise, hand, span, pivot, passenger] = glassFit[id]
  const shape = new T.Vector4(base, bow, rise, hand)
  const left = new T.Vector4(pivot, 0.067, span, 1.7)
  const right = new T.Vector4(0.058, 0.028, passenger, 1.62)
  const sample = heightfield(glass, base)
  const geometry = new T.BufferGeometry()
  const faces: number[] = []
  let count = 0
  // Closed faceted sections. The sprung arm rises off the glass and
  // meets the blade carrier at a hinge, with a fixed pivot below.
  const sections = [
    [0, 0.024, 0.026, 0.033, 3],
    [0.01, 0.38, 0.008, 0.014, 12],
    [0.35, 0.407, 0.015, 0.02, 3],
    [0.105, 0, 0.005, 0.009, 24],
  ]
  const inner = 0.105
  for (let side = 0; side < 2; side++)
    for (const [, , , , n] of sections) {
      const start = count
      for (let i = 0; i < n; i++)
        for (let j = 0; j < 4; j++) {
          const a = count + j,
            b = count + ((j + 1) % 4)
          faces.push(a, b, a + 4, a + 4, b, b + 4)
          if (j === 3) count += 4
        }
      faces.push(
        start,
        start + 2,
        start + 1,
        start,
        start + 3,
        start + 2,
        count,
        count + 1,
        count + 2,
        count,
        count + 2,
        count + 3,
      )
      count += 4
    }
  const points = new T.BufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
  geometry.setAttribute('position', points)
  geometry.setIndex(faces)
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      color: 0x16191e,
      roughness: 0.47,
      metalness: 0.32,
      side: T.DoubleSide,
      flatShading: true,
    }),
  )
  mesh.name = 'Silecek • mafsal, kol ve lastik'
  mesh.frustumCulled = false
  let previous = -1
  function sweep(amount: number) {
    if (previous === amount) return
    previous = amount
    let k = 0
    for (const blade of [left, right]) {
      const angle = 0.026 + amount * blade.w,
        cs = Math.cos(angle),
        sn = Math.sin(angle)
      // Centre each hinge on its own rubber strip.
      const hinge = (inner + blade.z) * 0.5
      for (const [start, end, width, height, n] of sections) {
        const shift = hinge - 0.38
        const from = start === 0.35 ? start + shift : start
        const to = end === 0 ? blade.z : end === 0.024 ? end : end + shift
        for (let i = 0; i <= n; i++) {
          const t = i / n,
            r = from + t * (to - from)
          const arc = end === 0.38 ? Math.sin(Math.PI * t) : 0
          const w = end ? width : width * (1 - 0.36 * t)
          for (let j = 0; j < 4; j++) {
            const offset = (j === 0 || j === 3 ? -w : w) + 0.02 * arc
            const x = hand * (blade.x + r * cs - offset * sn)
            const y = base + bow * x * x + (blade.y + r * sn + offset * cs) * rise
            const lift = (end === 0.38 ? 0.009 + 0.011 * arc : 0.002) + (j > 1 ? height : 0)
            points.setXYZ(k++, x, y + lift * 0.8, sample(x, y) - lift * 0.54)
          }
        }
      }
    }
    points.needsUpdate = true
  }
  return { mesh, shape, left, right, sweep }
}
