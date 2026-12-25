import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drive, Controls } from '../drive.ts'

const { abs, cos, sin, max, min, sqrt, PI } = Math
export type P = [number, number, number]
const point = (...p: P) => new T.Vector3(...p)
const ramp = (x: number) => min(1, max(x, 0))
const mix = (a: number, b: number, x: number) => a + (b - a) * x

// Surface of a panel, sampled at evenly spaced parameter values.
function surface(nx: number, ny: number, fn: (u: number, v: number) => P) {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / ny
      positions.push(...fn(u, v))
      uv.push(u, v)
      const k = j * (nx + 1) + i
      if (i && j) index.push(k - nx - 2, k - nx - 1, k, k, k - 1, k - nx - 2)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

function paintedLabel(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export type CarDimensions = {
  id: string
  name: string
  generation: string
  length: number
  width: number
  height: number
  wheelbase: number
  front: number
  colors: [string, string, string][]
  sources: string[]
}
export function coachwork(scene: T.Scene, spec: CarDimensions) {
  const sf = spec.id === 'ferrari'
  // The loft stations below use local design coordinates. Mount the
  // finished front and rear clips against the actual overhangs in finish().
  const front = sf ? -2.448 : -2.475,
    rear = spec.length + front,
    axle = spec.wheelbase / 2
  const root = new T.Group(),
    body = new T.Group()
  scene.add(root)
  root.add(body)

  // Batch static parts locally. Only the wheels, lights and sprung body move.
  function batch(container: T.Group) {
    const parts = new Map<T.Material, T.BufferGeometry[]>()
    function add(m: T.Material, g: T.BufferGeometry) {
      if (!parts.has(m)) parts.set(m, [])
      // Keep shared vertices on lofts and tubes. RoundedBoxGeometry
      // is non-indexed, so give it a sequential index before batching.
      if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i))
      parts.get(m)!.push(g)
    }
    function block(m: T.Material, size: P, center: P, r = 0.008, rot: P = [0, 0, 0]) {
      const g = r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size)
      g.rotateX(rot[0])
        .rotateY(rot[1])
        .rotateZ(rot[2])
        .translate(...center)
      add(m, g)
    }
    function line(m: T.Material, p: P[], r: number, n = 18, sides = 5) {
      const nodes = p
        .map((a) => point(...a))
        .filter((a, i, list) => !i || a.distanceToSquared(list[i - 1]) > 1e-10)
      const path = new T.CatmullRomCurve3(nodes)
      add(m, new T.TubeGeometry(path, n, r, sides))
    }
    function panel(m: T.Material, nx: number, ny: number, fn: (u: number, v: number) => P) {
      add(m, surface(nx, ny, fn))
    }
    function finish() {
      for (const [m, g] of parts) {
        const geometry = mergeGeometries(g)

        const mesh = new T.Mesh(geometry, m)
        mesh.castShadow = !m.transparent
        mesh.receiveShadow = true
        container.add(mesh)
      }
      parts.clear()
    }
    return { block, add, line, panel, finish }
  }
  const { block, add, line, panel, finish: merge } = batch(body)
  root.name = spec.name
  body.name = spec.id + ' • body'
  const mat = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const paint = new T.MeshPhysicalMaterial({
    color: spec.colors[0][2],
    name: 'bodyPaint',
    roughness: 0.204,
    metalness: sf ? 0.32 : 0.4,
    clearcoat: 1,
    clearcoatRoughness: 0.075,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x112128,
    metalness: 0.42,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.74,
    transparent: true,
    side: T.DoubleSide,
  })
  // Paint flakes and fine road spray use body coordinates to stay anchored
  // across the separate UV islands of the fenders, bonnet and tailgate.
  const carVaryings = 'varying vec3 carP; varying vec2 panelCoord;\n'
  const carVertex = (source: string) =>
    carVaryings +
    source.replace('#include <begin_vertex>', '#include <begin_vertex>\ncarP=position; panelCoord=uv;')
  paint.onBeforeCompile = (shader) => {
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      `
      float speck(vec3 p){
        vec3 a=fract(floor(p)*vec3(.1031,.1042,.1197));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float flake=speck(carP*432.);
      float dust=speck(carP*147.);
      float rearSpray=1.-smoothstep(.17,.66,carP.y);
      float film=rearSpray*(.12+.24*smoothstep(.74,.97,dust));
      roughnessFactor+=flake*.035+.31*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.947+flake*.085),vec3(.107,.078,.062),film);
    `,
      )
  }
  const rubber = mat(0x17181b, 0.04, 0.85)
  const graphite = mat(0x21252a, 0.64, 0.33)
  const gunmetal = mat(0x515960, 0.88, 0.24)
  const chrome = mat(0xe7e9ea, 0.86, 0.168)
  const black = mat(0x080a0e, 0.24, 0.55)
  const red = mat(0x710414, 0.38, 0.2)
  const tail = new T.MeshBasicMaterial({ color: 0xff0b18, toneMapped: false, side: T.DoubleSide })
  const brakeLens = new T.MeshBasicMaterial({ color: 0x560408, toneMapped: false })
  const stop = new T.MeshBasicMaterial({ color: 0xff6350, toneMapped: false, side: T.DoubleSide })
  const head = new T.MeshBasicMaterial({ color: 0xeaffff, toneMapped: false, side: T.DoubleSide })
  const reverse = new T.MeshBasicMaterial({ color: 0x767678 })
  const both = [-1, 1]
  // Analytic bloom confined to the brake lenses. This stays legible in
  // daylight, without requiring an expensive screen-space bloom pass.
  const glow = paintedLabel(64, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    for (const i of [0, 0.3, 0.42, 0.49, 0.55, 0.7, 1])
      g.addColorStop(i, 'rgba(255,8,10,' + Math.exp(-abs(i - 0.5) * 11) + ')')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 128)
  })
  glow.side = T.DoubleSide
  glow.blending = T.AdditiveBlending
  glow.toneMapped = false
  glow.opacity = 0.47
  const spill = paintedLabel(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
    g.addColorStop(0, '#e7080afa')
    g.addColorStop(0.54, '#ac080a55')
    g.addColorStop(1, '#ae050800')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  spill.blending = T.AdditiveBlending
  spill.toneMapped = false
  spill.opacity = 0.064
  const splash = new T.Mesh(new T.PlaneGeometry(2.7, 2).rotateX(-PI / 2), spill)
  splash.position.set(0, 0.035, rear + 0.24)
  root.add(splash)
  const carbon = mat(0x16181d, 0.35, 0.29)
  const lacquer = mat(0x101317, 0.5, 0.125)
  const gold = mat(0xffc21b, 0.22, 0.32)
  const seat = mat(0x222127, 0.05, 0.65)
  const tint = mat(0x13232e, 0.59, 0.126)
  const samples = (n: number, fn: (u: number) => P) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
  const blend = (a: P, b: P, t: number): P => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
  // Longitudinal section stations in metres. Columns are Z, half-beam,
  // centre-line bonnet/deck, crest and armature of the wing.
  const stations = sf
    ? [
        [front, 0.838, 0.438, 0.519, 0.425],
        [-2.24, 0.879, 0.503, 0.606, 0.516],
        [-1.94, 0.93, 0.573, 0.713, 0.62],
        [-1.57, 0.964, 0.627, 0.798, 0.699],
        [-1.31, 0.963, 0.648, 0.806, 0.72],
        [-0.97, 0.931, 0.684, 0.772, 0.693],
        [-0.62, 0.897, 0.706, 0.74, 0.673],
        [0, 0.885, 0.72, 0.751, 0.701],
        [0.37, 0.909, 0.742, 0.815, 0.748],
        [0.77, 0.96, 0.769, 0.902, 0.769],
        [1.34, 0.986, 0.796, 0.906, 0.802],
        [1.83, 0.974, 0.808, 0.862, 0.78],
        [2.09, 0.931, 0.844, 0.854, 0.763],
        [rear, 0.88, 0.834, 0.82, 0.74],
      ]
    : [
        [front, 0.852, 0.402, 0.461, 0.391],
        [-2.245, 0.92, 0.495, 0.556, 0.47],
        [-1.91, 0.978, 0.57, 0.708, 0.621],
        [-1.54, 0.996, 0.635, 0.784, 0.709],
        [-1.28, 0.997, 0.653, 0.793, 0.731],
        [-0.96, 0.954, 0.678, 0.742, 0.691],
        [-0.48, 0.913, 0.704, 0.739, 0.681],
        [0.02, 0.9, 0.73, 0.771, 0.73],
        [0.45, 0.924, 0.758, 0.827, 0.75],
        [0.84, 0.988, 0.786, 0.878, 0.789],
        [1.37, 1.015, 0.82, 0.898, 0.805],
        [1.81, 1.004, 0.852, 0.891, 0.818],
        [2.1, 0.966, 0.866, 0.88, 0.814],
        [rear, 0.923, 0.86, 0.851, 0.788],
      ]
  function section(z: number, col: number) {
    let i = 0
    while (i < stations.length - 2 && z > stations[i + 1][0]) i++
    const a = stations[i],
      b = stations[i + 1],
      c = stations[max(0, i - 1)],
      d = stations[min(i + 2, stations.length - 1)]
    const dz = b[0] - a[0],
      u = ramp((z - a[0]) / dz)
    const m = ((b[col] - c[col]) * dz) / (b[0] - c[0]),
      n = ((d[col] - a[col]) * dz) / (d[0] - a[0])
    return mix(a[col], b[col], u * u * (3 - 2 * u)) + u * (1 - u) * (m * (1 - u) - n * u)
  }
  const width = (z: number) => section(z, 1)
  const curveZ = (z: number, k: number) =>
    z -
    Math.sign(z) *
      (z / (z < 0 ? front : rear)) ** 8 *
      ((sf ? 0.126 : 0.08) * k * k + (sf ? 0.123 : 0.104) * k ** 8)
  const top = (z: number, k: number) => {
    const c = section(z, 2),
      a = section(z, 3),
      b = section(z, 4),
      r = abs(k)
    if (sf) {
      const t = ramp((r - 0.34) / 0.477)
      const hump = mix(c, a, t * t * (3 - 2 * t))
      return hump - (a - b) * ramp((r - 0.816) / 0.184) ** 2.85 + 0.008 * (1 - r * r)
    }
    return r < 0.64
      ? mix(c, c + 0.013, r / 0.64)
      : r < 0.83
        ? mix(c + 0.013, a, (r - 0.64) / 0.19)
        : r < 0.921
          ? mix(a, a - 0.013, (r - 0.83) / 0.091)
          : mix(a - 0.013, b, (r - 0.921) / 0.079)
  }
  function deck(x: number, z: number, push = 0): P {
    const k = x / width(z)
    return [x, top(z, k) + push, curveZ(z, k)]
  }
  function breadth(z: number, y: number) {
    const h = section(z, 4),
      low = ramp((h - y) / (h - 0.109))
    const waist = ramp((0.98 - abs(z)) / 0.52)
    const cut = sf ? 0.036 * waist * sin(PI * low) ** 2 : waist * 0.037 * (1 - abs(low - 0.55) * 1.79)
    return width(z) - max(0, cut) - 0.055 * low ** 3
  }
  const side = (s: number, z: number, y: number, push = 0): P => [s * (breadth(z, y) + push), y, curveZ(z, 1)]
  const face = (s: number, x: number, y: number, push = 0): P => {
    const z = s < 0 ? front : rear
    const k = min(1, abs(x) / breadth(z, y))
    const depth =
      (s > 0 ? 0.092 : 0.035) * ramp((0.43 - y) / 0.316) ** 1.6 +
      (s > 0 ? 0.032 : 0.044) * sin(PI * ramp((y - 0.11) / (section(z, 4) - 0.11))) ** 2
    return [x, y, curveZ(z, k) + s * (push - depth * (1 - k ** 6))]
  }
  const back = (x: number, y: number, push = 0.006) => face(1, x, y, push)
  const nose = (x: number, y: number, push = 0.006) => face(-1, x, y, push)
  const tire = (end: number) => (end < 0 ? (sf ? 0.34 : 0.338) : sf ? 0.349 : 0.357)
  const arch = (z: number) => {
    const d = abs(abs(z) - axle),
      r = tire(z),
      radius = r + 0.027
    if (d <= radius) return r + sqrt(max(0, radius * radius - d * d))
    return mix(r, 0.114, ramp((d - radius) / 0.021))
  }
  const center = (z: number) => (z < -0.94 || z > 1.785 ? 0 : z < 0.49 ? 0.622 : 0.416)
  // Use explicit longitudinal cuts at the wheel openings, windscreen and
  // engine bay to preserve exact joins along both sides of each aperture.
  const grid: number[] = []
  for (let i = 0; i <= 68; i++) grid.push(mix(front, rear, i / 68))
  for (const s of both)
    for (const dir of both) {
      const a = tire(s) + 0.027
      for (let i = 0; i <= 12; i++) grid.push(s * axle + dir * a * sin((i * PI) / 24))
      grid.push(s * axle + dir * (a + 0.021))
    }
  grid.push(-0.94, 0.49, 1.785)
  const zs = Array.from(new Set(grid)).sort((a, b) => a - b)
  const zAt = (v: number) => zs[Math.round(v * (zs.length - 1))]
  const N = zs.length - 1
  const boundary = (z: number) => center(z)
  for (const s of both) {
    panel(paint, 30, N, (u, v) => {
      const z = zAt(v)
      return deck(s * mix(boundary(z), width(z), u), z)
    })
    panel(paint, 10, N, (u, v) => {
      const z = zAt(v)
      return side(s, z, mix(arch(z), section(z, 4), u))
    })
    panel(black, 2, N, (u, v) => {
      const z = zAt(v)
      return side(s, z, arch(z), -0.33 * u)
    })
    for (const end of both) {
      const radius = tire(end) + 0.027
      const wheelLip = (u: number) => {
        const z = end * axle + radius * cos(u * PI)
        return side(s, z, tire(end) + radius * sin(u * PI), 0.002)
      }
      line(paint, samples(40, wheelLip), 0.008, 44, 6)
      panel(black, 32, 2, (u, v) => {
        const a = wheelLip(u)
        return [a[0] - s * 0.052, a[1] - 0.014 - v * 0.31, a[2]]
      })
    }
  }
  for (const end of both) {
    const z = end < 0 ? front : rear
    panel(paint, 64, 15, (u, v) => {
      const k = u * 2 - 1
      const y = mix(0.114, top(z, k), v)
      return face(end, k * breadth(z, y), y)
    })
  }
  block(black, [1.33, 0.23, 3.98], [0, 0.213, -0.04], 0.043)
  block(black, [1.81, 0.068, 1.82], [0, 0.138, 0], 0.03)
  for (const s of both) {
    panel(carbon, 2, 32, (u, v) => {
      const z = mix(-0.966, 0.954, v)
      return [s * (width(z) - 0.144 + 0.143 * u), 0.109 + 0.025 * u, z]
    })
    line(
      carbon,
      samples(24, (t) => side(s, mix(-0.949, 0.961, t), 0.145, 0.031)),
      0.023,
      25,
      6,
    )
  }
  // Carry the undertray lip around the corners to the wheel arches.
  for (const s of both) {
    panel(carbon, 18, 3, (u, v) =>
      side(s, mix(front, -axle - 0.405, u), 0.113 + v * (0.026 + 0.023 * (1 - u)), 0.007),
    )
    panel(carbon, 16, 3, (u, v) =>
      side(s, mix(axle + 0.416, rear, u), 0.114 + v * (0.024 + 0.052 * u), 0.006),
    )
    if (!sf)
      line(
        red,
        samples(7, (t) => side(s, rear - 0.308 + 0.124 * t, 0.521 - 0.012 * t, 0.004)),
        0.007,
        8,
      )
  }
  // The canopy is built from four adjacent parametric panels. The roof
  // edges and A-pillars are also the sample curves for each window seal.
  const roofSkin = sf ? lacquer : paint
  const roof = (u: number, k: number): P => {
    const a = sf ? -0.334 : -0.289,
      b = sf ? 0.437 : 0.493
    const z = mix(a, b, u) + k * k * mix(0.069, -0.061, u)
    return [
      k * ((sf ? 0.531 : 0.545) + 0.025 * sin(PI * u)),
      spec.height - 0.034 * k * k - 0.021 * (2 * u - 1) ** 2,
      z,
    ]
  }
  panel(roofSkin, 25, 20, (u, v) => roof(v, 2 * u - 1))
  const cowl = (k: number): P => {
    const z = (sf ? -1.184 : -1.315) + (sf ? 0.269 : 0.389) * k * k
    return deck(k * (sf ? 0.722 : 0.748), z, 0.006)
  }
  const windshield = (k: number, v: number): P => {
    const p = blend(cowl(k), roof(0, k), v)
    p[1] += (sf ? 0.046 : 0.026) * sin(PI * v) * (1 - 0.47 * k * k)
    p[2] -= 0.031 * sin(PI * v)
    return p
  }
  panel(glass, 32, 20, (u, v) => windshield(u * 2 - 1, v))
  for (const v of [0, 1])
    line(
      lacquer,
      samples(28, (t) => windshield(t * 2 - 1, v)),
      0.016,
      32,
      6,
    )
  const quarter = (s: number): P => deck(s * (sf ? 0.751 : 0.795), sf ? 0.755 : 0.874, 0.012)
  const base = (s: number, t: number): P => {
    const p = blend(cowl(s), quarter(s), t)
    p[1] = top(p[2], p[0] / width(p[2])) + 0.008
    p[0] += s * 0.027 * sin(t * PI)
    return p
  }
  const cPillar = (s: number, t: number) => blend(quarter(s), roof(1, s), t)
  const rearCabin = (k: number, t: number): P => {
    const p = blend([k * 0.68, 0.704, 0.608], roof(1, k), t)
    p[2] += 0.03 * sin(t * PI)
    return p
  }
  panel(tint, 20, 5, (u, v) => rearCabin(u * 2 - 1, v))
  for (const s of both) {
    panel(glass, 30, 11, (u, v) => {
      const p = blend(base(s, u), roof(u, s), v)
      const bend = windshield(s, v),
        origin = blend(cowl(s), roof(0, s), v)
      p[1] += (bend[1] - origin[1]) * (1 - u)
      p[2] += (bend[2] - origin[2]) * (1 - u)
      p[0] += s * 0.019 * sin(PI * v) * sin(PI * u)
      return p
    })
    line(
      roofSkin,
      samples(17, (t) => windshield(s, t)),
      sf ? 0.027 : 0.031,
      20,
      8,
    )
    line(
      lacquer,
      samples(20, (t) => base(s, t)),
      0.015,
      22,
      7,
    )
    line(
      roofSkin,
      samples(16, (t) => roof(t, s)),
      0.022,
      20,
      6,
    )
    line(
      lacquer,
      samples(12, (t) => cPillar(s, t)),
      0.025,
      15,
      6,
    )
    const b0 = sf ? 0.788 : 0.838
    line(lacquer, [base(s, b0), roof(b0 + 0.04, s)], 0.019, 2, 6)
    // Raised buttresses taper into the haunches, framing the glazed engine.
    const bridge = (t: number, u: number): P => {
      const p = blend(
        roof(1, s * (0.78 + u * 0.22)),
        deck(s * (0.455 + 0.301 * u), sf ? 1.581 : 1.804, 0.016),
        t,
      )
      p[1] += (sf ? 0.021 : 0.012) * sin(PI * t) - 0.033 * u * sin(PI * t)
      p[0] += s * (sf ? 0.029 : 0.058) * sin(PI * t)
      return p
    }
    panel(paint, 6, 24, (u, v) => bridge(v, u))
    panel(carbon, 4, 19, (u, v) => blend(bridge(v, 0), [s * 0.408, 0.748, mix(0.567, 1.797, v)], u))
    panel(paint, 7, 21, (u, v) => {
      const p = bridge(v, 1)
      const b = deck(s * mix(abs(quarter(s)[0]), 0.758, v), mix(quarter(s)[2], sf ? 1.581 : 1.804, v), 0.009)
      return blend(p, b, u)
    })
    line(
      carbon,
      samples(19, (t) => bridge(t, 0)),
      0.007,
      20,
    )
    // Bucket seat shells, contrasting piping, shoulder bolster and harness.
    const sx = 0.321 * s
    block(seat, [0.438, 0.64, 0.143], [sx, 0.658, 0.188], 0.061, [-0.143, 0, 0])
    block(seat, [0.27, 0.273, 0.132], [sx, 0.903, 0.225], 0.057, [-0.15, 0, 0])
    for (const b of both) {
      line(
        lacquer,
        [
          [sx + 0.2 * b, 0.413, 0.087],
          [sx + 0.201 * b, 0.712, 0.093],
          [sx + 0.14 * b, 0.814, 0.115],
          [sx + 0.117 * b, 0.997, 0.163],
        ],
        0.041,
        12,
        7,
      )
      line(
        sf ? red : gold,
        [
          [sx + 0.18 * b, 0.583, 0.048],
          [sx + 0.175 * b, 0.714, 0.056],
          [sx + 0.112 * b, 0.827, 0.091],
          [sx + 0.104 * b, 0.97, 0.124],
        ],
        0.0044,
        11,
      )
    }
    // A thin forged stalk and two-colour exterior mirror.
    const mirrorX = sf ? 1.02256 : 1.00557
    const foot = deck(s * 0.792, -0.676, 0.008)
    line(lacquer, [foot, [s * 0.93, 0.826, -0.607], [s * mirrorX, 0.857, -0.619]], 0.021, 12, 7)
    add(
      lacquer,
      new T.SphereGeometry(1, 18, 9)
        .scale(0.129, 0.058, 0.093)
        .rotateY(s * 0.212)
        .translate(s * mirrorX, 0.867, -0.629),
    )
    add(
      paint,
      new T.SphereGeometry(1, 20, 8, 0, 2 * PI, 0, 1.52)
        .scale(0.13, 0.057, 0.093)
        .rotateY(s * 0.212)
        .translate(s * mirrorX, 0.877, -0.627),
    )
    add(
      chrome,
      new T.SphereGeometry(1, 16, 7)
        .scale(0.106, 0.043, 0.009)
        .rotateY(-s * 0.167)
        .translate(s * mirrorX, 0.868, -0.554),
    )
  }
  block(seat, [1.31, 0.167, 0.4], [0, 0.619, -0.722], 0.05)
  block(black, [1.34, 0.39, 0.066], [0, 0.55, 0.547], 0.028)
  block(rubber, [0.174, 0.133, 1.05], [0, 0.481, -0.141], 0.026)
  add(lacquer, new T.TorusGeometry(0.15, 0.016, 8, 28).rotateX(-0.32).translate(-0.316, 0.735, -0.452))
  block(black, [0.122, 0.082, 0.045], [-0.316, 0.73, -0.442], 0.016)
  for (const dir of both)
    line(
      gunmetal,
      [
        [-0.316, 0.73, -0.442],
        [-0.316 + dir * 0.146, 0.756, -0.461],
      ],
      0.012,
      2,
    )
  // V8 and V12 service bays. The backing on each side of the glazing
  // hides the underside while allowing parallax over the inboard plenums.
  block(black, [0.94, 0.28, 1.31], [0, 0.506, 1.131], 0.04)
  for (const s of both) {
    block(
      sf ? red : gunmetal,
      [sf ? 0.186 : 0.19, 0.099, sf ? 0.606 : 0.9],
      [s * 0.192, 0.704, 1.116],
      0.035,
      [0, 0, -s * 0.205],
    )
    block(chrome, [0.025, 0.016, sf ? 0.455 : 0.668], [s * 0.169, 0.758, 1.126], 0.006)
    for (let n = 0; n < (sf ? 4 : 6); n++) {
      const z = 0.854 + 0.132 * n
      line(
        gunmetal,
        [
          [s * 0.29, 0.67, z],
          [s * 0.215, 0.721, z],
          [s * 0.111, 0.723, z],
          [s * 0.061, 0.659, z],
        ],
        0.032,
        7,
        5,
      )
    }
    for (let n = 0; n < 3; n++)
      block(graphite, [0.025, 0.023, 0.413], [s * (0.305 + 0.03 * n), 0.723, 1.127], 0.003)
    if (!sf)
      line(
        chrome,
        [
          [s * 0.345, 0.79, 0.629],
          [0, 0.812, 1.169],
          [-s * 0.345, 0.78, 1.676],
        ],
        0.017,
        6,
        7,
      )
  }
  const engineGlass = glass.clone()
  engineGlass.opacity = sf ? 0.45 : 0.55
  engineGlass.depthWrite = false
  const engine = (u: number, v: number): P => {
    const k = u * 2 - 1
    return [
      k * mix(0.43, 0.412, v),
      mix(1.078, sf ? 0.813 : 0.853, v) + 0.015 * (1 - k * k),
      mix(0.495, 1.812, v),
    ]
  }
  panel(carbon, 8, 2, (u, v) => blend(roof(1, 0.8 * (u * 2 - 1)), engine(u, 0), v))
  for (const s of [0, 1])
    line(
      carbon,
      samples(15, (t) => engine(s, t)),
      0.021,
      17,
      6,
    )
  if (sf) {
    panel(engineGlass, 18, 12, engine)
    for (const i of [0, 1])
      line(
        lacquer,
        samples(12, (t) => engine(t, i)),
        0.019,
        13,
        6,
      )
    for (const s of both)
      for (let n = 0; n < 4; n++) {
        const z = 1.61 + 0.056 * n
        line(
          black,
          samples(9, (t) => deck(s * (0.482 + 0.11 * t), z - 0.033 * t, 0.008)),
          0.013,
          11,
          5,
        )
      }
  } else {
    for (let i = 0; i < 3; i++) {
      const plate = (u: number, v: number): P => {
        const p = engine(u, (i + v) / 3)
        p[1] += 0.032 * v
        p[2] -= 0.056 * abs(u * 2 - 1) * v
        return p
      }
      panel(engineGlass, 12, 4, plate)
      line(
        carbon,
        samples(14, (t) => plate(t, 1)),
        0.019,
        14,
      )
      panel(carbon, 16, 2, (u, v) => blend(plate(u, 1), engine(u, (i + 1) / 3), v))
    }
  }
  type UV = [number, number]
  type Mapping = (x: number, y: number, push: number) => P
  // Subdivide convex patches onto the local body surface, avoiding planar
  // decals floating over the rolled corners of a bumper.
  function patch(m: T.Material, map: Mapping, path: UV[], lift = 0.008) {
    const cx = path.reduce((v, p) => v + p[0], 0) / path.length
    const cy = path.reduce((v, p) => v + p[1], 0) / path.length
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length]
      const g = surface(max(2, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.04)), 6, (u, v) =>
        map(mix(cx, mix(a[0], b[0], u), v), mix(cy, mix(a[1], b[1], u), v), lift),
      )
      if (m === mesh) {
        const pos = g.getAttribute('position'),
          uv = g.getAttribute('uv')
        for (let j = 0; j < pos.count; j++) uv.setXY(j, (pos.getX(j) + pos.getZ(j)) * 4.3, pos.getY(j) * 6)
      }
      add(m, g)
    }
  }
  function stroke(m: T.Material, map: Mapping, path: UV[], lift = 0.012, r = 0.004) {
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i]
      const n = max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.042))
      line(
        m,
        samples(n, (t) => map(mix(a[0], b[0], t), mix(a[1], b[1], t), lift)),
        r,
        n,
        5,
      )
    }
  }
  const grate = paintedLabel(192, 128, (c) => {
    c.fillStyle = '#030507'
    c.fillRect(0, 0, 192, 128)
    for (let i = 0; i <= 16; i++)
      for (let j = -1; j < 8; j++) {
        const x = i * 12,
          y = j * 16 + (i % 2) * 8
        c.beginPath()
        for (let n = 0; n <= 6; n++) c.lineTo(x + 8 * cos((n * PI) / 3), y + 8 * sin((n * PI) / 3))
        c.strokeStyle = '#484c50'
        c.lineWidth = 1.25
        c.stroke()
      }
  })
  grate.map!.wrapS = grate.map!.wrapT = T.RepeatWrapping
  const mesh = mat(0xffffff, 0.15, 0.46)
  mesh.map = grate.map
  const emblem = paintedLabel(256, 320, (c) => {
    const path = new Path2D(
      sf
        ? 'M17 12 H239 V170 Q229 256 128 307 Q27 256 17 170 Z'
        : 'M10 29 Q128 -20 246 29 Q256 240 128 303 Q0 240 10 29Z',
    )
    c.fillStyle = sf ? '#ffd009' : '#101012'
    c.fill(path)
    c.strokeStyle = sf ? '#161616' : '#dfb34e'
    c.lineWidth = 10
    c.stroke(path)
    if (sf) {
      for (const [i, dye] of ['#077744', '#ffffff', '#ce0711'].entries()) {
        c.fillStyle = dye
        c.fillRect(24 + i * 69, 18, 69, 22)
      }
      c.fillStyle = '#0d0d0d'
      c.fill(
        new Path2D(
          'M115 192 Q136 177 122 151 L95 139 76 158 64 155 83 126 105 125 80 105 55 122 51 116 79 93 125 112 140 91 121 84 90 94 80 84 108 61 124 52 129 39 139 53 164 47 153 58 Q180 69 167 131 Q196 151 170 179 Q190 170 192 138 Q218 171 175 200 L153 193 170 211 142 238 121 239 151 213 126 198 106 211 127 234 104 234 85 207 Z',
        ),
      )
      c.font = 'bold italic 32px serif'
      c.fillText('S', 62, 243)
      c.fillText('F', 163, 243)
    } else {
      c.fillStyle = '#ecbe5e'
      c.textAlign = 'center'
      c.font = 'bold 23px Arial'
      c.fillText('LAMBORGHINI', 128, 63)
      c.fill(
        new Path2D(
          'M60 165 Q53 115 95 124 Q111 94 153 121 L176 157 202 142 215 112 213 152 195 166 208 185 192 188 179 171 161 182 159 216 186 239 167 238 141 214 137 176 103 168 86 187 70 224 55 219 79 171 Z',
        ),
      )
      c.strokeStyle = '#e5b456'
      c.lineWidth = 6
      c.stroke(new Path2D('M84 127 Q47 141 43 100 T94 89'))
    }
  })
  emblem.side = T.DoubleSide
  const plate = paintedLabel(512, 112, (c) => {
    c.fillStyle = '#111'
    c.fillRect(0, 0, 512, 112)
    c.fillStyle = '#f6f6ef'
    c.fillRect(5, 5, 502, 102)
    c.fillStyle = '#0c3a93'
    c.fillRect(6, 6, 46, 100)
    c.fillStyle = '#fff'
    c.font = 'bold 21px Arial'
    c.fillText('TR', 13, 94)
    c.fillStyle = '#141519'
    c.font = 'bold 86px Arial'
    c.textAlign = 'center'
    c.fillText(sf ? '54 SF 090' : '54 LP 700', 280, 88, 422)
  })
  plate.side = T.DoubleSide
  const word = paintedLabel(768, 136, (c) => {
    c.font = sf ? 'bold 124px Georgia' : 'bold italic 106px Times New Roman'
    c.fillStyle = '#c8c9ca'
    c.textAlign = 'center'
    c.shadowColor = '#090909'
    c.shadowOffsetY = 5
    c.shadowBlur = 4
    c.fillText(sf ? 'Ferrari' : 'Lamborghini', 384, 107, 740)
  })
  word.side = T.DoubleSide
  const plateY = sf ? 0.418 : 0.497
  panel(plate, 16, 3, (u, v) => back((u - 0.5) * 0.495, plateY + (v - 0.5) * 0.108, 0.023))
  panel(word, 16, 3, (u, v) =>
    back((u - 0.5) * (sf ? 0.227 : 0.325), (sf ? 0.722 : 0.701) + (v - 0.5) * 0.046, 0.022),
  )
  panel(emblem, 6, 4, (u, v) =>
    deck((0.5 - u) * (sf ? 0.042 : 0.067), front + 0.149 + 0.078 * (v - 0.5), 0.008),
  )
  // Rotating wheels with staggered tyres, drilled iron rotors, two-tone
  // bevelled spokes and fixed calipers inside the rotating rim.
  const wheels: T.Group[] = []
  const alloy = mat(sf ? 0xc6c8cb : 0x54545a, 0.78, 0.225)
  for (const s of both)
    for (const end of both) {
      const wheel = new T.Group(),
        w = batch(wheel)
      const radius = tire(end),
        rim = !sf && end < 0 ? 0.242 : 0.254
      const half = end > 0 ? (sf ? 0.157 : 0.165) : sf ? 0.1225 : 0.1275
      const axis = end > 0 ? (sf ? 0.826 : 0.85) : sf ? 0.8395 : 0.86
      const hub = (m: T.Material, r: number, d: number, x: number) =>
        w.add(m, new T.CylinderGeometry(r, r, d, 42).rotateZ(PI / 2).translate(x * s, 0, 0))
      const ring = (m: T.Material, r: number, d: number, x: number) =>
        w.add(m, new T.TorusGeometry(r, d, 5, 44).rotateY(PI / 2).translate(x * s, 0, 0))
      const contour = [
        [0, radius],
        [0.62, radius],
        [0.85, radius - 0.006],
        [0.95, radius - 0.019],
        [1, radius - 0.045],
        [1, rim + 0.006],
        [0.94, rim - 0.008],
      ]
      const profile = [
        ...contour
          .slice(1)
          .reverse()
          .map(([x, y]) => [-x, y]),
        ...contour,
      ]
      w.panel(rubber, 48, profile.length - 1, (u, v) => {
        const [x, r] = profile[Math.round(v * (profile.length - 1))]
        return [x * half * s, r * cos(2 * PI * u), r * sin(2 * PI * u)]
      })
      for (const t of [-0.6, -0.22, 0.22, 0.6]) ring(black, radius - 0.002, 0.0034, t * half)
      ring(graphite, radius - 0.058, 0.0015, half)
      ring(black, rim + 0.021, 0.0025, half)
      hub(black, rim - 0.005, 0.128, half - 0.142)
      hub(gunmetal, 0.194, 0.015, half - 0.069)
      ring(graphite, 0.13, 0.003, half - 0.06)
      ring(alloy, rim, 0.008, half - 0.005)
      ring(lacquer, rim - 0.012, 0.009, half - 0.012)
      for (let j = 0; j < 36; j++) {
        const a = (j * PI) / 18,
          r = j % 2 ? 0.163 : 0.18
        w.add(
          black,
          new T.CircleGeometry(0.004, 5)
            .rotateY((s * PI) / 2)
            .translate(s * (half - 0.059), r * cos(a), r * sin(a)),
        )
      }
      for (let i = 0; i < 5; i++) {
        const t = i * PI * 0.4
        for (const dir of both) {
          const spoke = (u: number, v: number): P => {
            const r = mix(0.047, rim, u)
            const angle =
              t +
              (sf ? 0.24 * u * u : 0) +
              dir * (sf ? 0.039 + 0.158 * u : 0.108 + 0.227 * u) +
              ((0.033 - 0.014 * u) * (v - 0.5)) / r
            return [
              s * (half - 0.019 + 0.022 * sin(u * PI * 0.786) - 0.007 * (v - 0.5) ** 2),
              r * cos(angle),
              r * sin(angle),
            ]
          }
          w.panel(alloy, 8, 2, spoke)
          for (const k of [0, 1])
            w.panel(graphite, 7, 1, (u, v) => {
              const [x, y, z] = spoke(u, k)
              return [x - s * 0.026 * v, y, z]
            })
        }
        w.add(
          chrome,
          new T.CylinderGeometry(0.007, 0.007, 0.012, 6)
            .rotateZ(PI / 2)
            .translate(s * (half - 0.006), 0.044 * cos(t), 0.044 * sin(t)),
        )
      }
      hub(alloy, 0.062, 0.028, half - 0.023)
      hub(sf ? gold : black, 0.028, 0.008, half - 0.005)
      ring(sf ? black : gold, 0.026, 0.002, half)
      w.panel(emblem, 1, 1, (u, v) => [s * (half + 0.001), 0.037 * (v - 0.5), s * 0.031 * (0.5 - u)])
      w.finish()
      wheel.position.set(s * axis, radius + 0.0014, end * axle)
      block(
        sf ? gold : red,
        [0.061, 0.172, 0.086],
        [s * (axis + half - 0.064), radius + 0.024, end * axle - end * 0.157],
        0.022,
        [end * 0.1, 0, 0],
      )
      wheels.push(wheel)
      root.add(wheel)
    }
  function finish() {
    merge()
    // The splitter, exhaust lips and wing are part of the quoted length.
    // Only taper the clips ahead of and behind the wheels, leaving the
    // wheel centres, wheel openings and tyre diameters untouched.
    const bounds = new T.Box3().setFromObject(body, true)
    const wheelEdge = axle + 0.392
    const heightScale = spec.height / bounds.max.y
    for (const child of body.children) {
      const g = (child as T.Mesh).geometry
      const pos = g.getAttribute('position'),
        normal = g.getAttribute('normal')
      const nn = new T.Vector3()
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i),
          y = pos.getY(i),
          z = pos.getZ(i)
        const start = wheelEdge
        const target = z < 0 ? spec.front : spec.length - spec.front
        const clip = z < 0 ? -bounds.min.z : bounds.max.z
        const dz = abs(z) <= start ? 1 : (target - start) / (clip - start)
        const depth = max(0, abs(z) - start)
        const newZ = abs(z) <= start ? z : Math.sign(z) * (start + depth * dz)
        const shoulder = ramp((abs(z) - axle - 0.32) / 0.48)
        const low = ramp((0.493 - y) / 0.396)
        const factor = low * low * shoulder * shoulder * (3 - 2 * shoulder)
        const raise = z > 0 ? (sf ? 0.079 : 0.093) : 0.018
        const tighten = z > 0 ? 0.062 : 0.03
        const a = 1 - tighten * factor
        const fz = (low * low * 6 * shoulder * (1 - shoulder) * Math.sign(z)) / 0.48
        const fy = (-2 * low * shoulder * shoulder * (3 - 2 * shoulder)) / 0.396
        pos.setXYZ(i, x * a, heightScale * (y + raise * factor), newZ)
        nn.set(normal.getX(i) / a, normal.getY(i), normal.getZ(i))
        nn.y = (nn.y + x * tighten * fy * nn.x) / (heightScale * (1 + raise * fy))
        nn.z = (nn.z + x * tighten * fz * nn.x - raise * fz * heightScale * nn.y) / dz
        nn.normalize()
        normal.setXYZ(i, nn.x, nn.y, nn.z)
      }
      g.computeBoundingBox()
      g.computeBoundingSphere()
    }
    // Ambient occlusion on the road beneath the chassis and wheel contacts.
    const occlusion = paintedLabel(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 15, 64, 64, 64)
      g.addColorStop(0, '#000d')
      g.addColorStop(0.61, '#000b')
      g.addColorStop(1, '#0000')
      ctx.fillStyle = g
      ctx.fillRect(0, 0, 128, 128)
    })
    const shade = (x: number, z: number, w: number, d: number) => {
      const mesh = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-PI / 2), occlusion)
      mesh.position.set(x, 0.026, z)
      root.add(mesh)
    }
    shade(0, 0.1, 3.27, 6.52)
    for (const w of wheels) shade(w.position.x, w.position.z, 0.65, 0.84)
    return {
      root,
      update(state: Drive, input: Controls, _dt: number) {
        root.position.set(state.x, 0, state.z)
        root.rotation.y = state.yaw
        body.rotation.x = state.longitudinalG * 0.014
        body.rotation.z = state.lateralG * 0.016
        for (const w of wheels) {
          w.rotation.set(-state.travel / w.position.y, w.position.z < 0 ? -state.steering : 0, 0, 'YXZ')
        }
        const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
        tail.color.setHex(braking ? 0xff423c : 0xf31119)
        glow.opacity = braking ? 0.82 : 0.4
        spill.opacity = braking ? 0.35 : 0.055

        brakeLens.color.setHex(braking ? 0xff2723 : 0x560408)
        stop.color.setHex(braking ? 0xff9e58 : 0xff4741)
        reverse.color.setHex(state.gear < 0 ? 0xffffff : 0x767678)
      },
    }
  }
  return {
    root,
    finish,
    add,
    line,
    block,
    panel,
    deck,
    back,
    nose,
    side,
    patch,
    stroke,
    glow,
    samples,
    blend,
    mix,
    ramp,
    both,
    width,
    top,
    emblem,
    paint,
    black,
    graphite,
    gunmetal,
    chrome,
    glass,
    carbon,
    mesh,
    red,
    tail,
    brakeLens,
    head,
    stop,
    reverse,
    tint,
    lacquer,
    front,
    rear,
    mat,
  }
}
