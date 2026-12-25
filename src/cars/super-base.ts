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
    metalness: 0.33,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.776,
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
      float film=rearSpray*(.092+.13*smoothstep(.74,.97,dust));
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
  const brakeLens = new T.MeshBasicMaterial({ color: 0x560408, toneMapped: false, side: T.DoubleSide })
  const stop = new T.MeshBasicMaterial({ color: 0xff6350, toneMapped: false, side: T.DoubleSide })
  const head = new T.MeshBasicMaterial({ color: 0xeaffff, toneMapped: false, side: T.DoubleSide })
  const reverse = new T.MeshBasicMaterial({ color: 0x767678, side: T.DoubleSide })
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
  // Fade the woven finish into satin black once each strand occupies
  // less than a pixel. This keeps distant trim stable while driving.
  carbon.onBeforeCompile = (shader) => {
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      vec2 weave=vec2(carP.x+carP.y,carP.y-carP.z)*184.;
      float coverage=1.-smoothstep(.28,.79,max(fwidth(weave.x),fwidth(weave.y)));
      float twill=sin(weave.x*3.14159)*sin((weave.y+weave.x*.5)*3.14159);
      roughnessFactor+=coverage*twill*.033;
      diffuseColor.rgb*=1.+coverage*twill*.18;
    `,
      )
  }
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
        [front, 0.891, 0.417, 0.467, 0.401],
        [-2.24, 0.932, 0.483, 0.56, 0.465],
        [-1.94, 0.953, 0.577, 0.694, 0.593],
        [-1.57, 0.964, 0.629, 0.77, 0.694],
        [-1.31, 0.963, 0.662, 0.79, 0.724],
        [-0.97, 0.931, 0.688, 0.783, 0.702],
        [-0.62, 0.889, 0.717, 0.78, 0.702],
        [0, 0.878, 0.742, 0.796, 0.718],
        [0.37, 0.908, 0.787, 0.841, 0.763],
        [0.77, 0.958, 0.827, 0.931, 0.798],
        [1.34, 0.986, 0.834, 0.934, 0.817],
        [1.83, 0.965, 0.816, 0.884, 0.764],
        [2.09, 0.918, 0.82, 0.851, 0.741],
        [rear, 0.88, 0.834, 0.82, 0.74],
      ]
    : [
        [front, 0.913, 0.409, 0.519, 0.457],
        [-2.245, 0.943, 0.514, 0.584, 0.524],
        [-1.91, 0.973, 0.591, 0.686, 0.623],
        [-1.54, 0.995, 0.65, 0.765, 0.7],
        [-1.28, 0.997, 0.681, 0.787, 0.725],
        [-0.96, 0.953, 0.692, 0.756, 0.695],
        [-0.48, 0.913, 0.705, 0.764, 0.703],
        [0.02, 0.909, 0.756, 0.812, 0.755],
        [0.45, 0.927, 0.809, 0.866, 0.805],
        [0.84, 0.981, 0.842, 0.912, 0.856],
        [1.37, 1.015, 0.859, 0.948, 0.883],
        [1.81, 1.004, 0.853, 0.913, 0.855],
        [2.1, 0.982, 0.841, 0.863, 0.832],
        [rear, 0.935, 0.823, 0.836, 0.794],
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
  const smooth = (t: number) => ramp(t) ** 2 * (3 - 2 * ramp(t))
  const bell = (x: number, r: number) => Math.exp(-((x / r) ** 2))
  // Keep wheel openings concentric. Beyond the wheel arch the transverse
  // sections curl through the corners with a finite tangent at the end cap.
  function curveZ(z: number, k: number, y: number) {
    const end = z < 0 ? front : rear
    const start = axle + 0.365
    const t = ramp((abs(z) - start) / (abs(end) - start))
    const depth = sf ? (z < 0 ? 0.346 : 0.312) : z < 0 ? 0.32 : 0.263
    const mag = sf ? (z < 0 ? 0.674 : 0.52) : 0.33
    const plan =
      !sf && z < 0
        ? 0.406 * abs(k) + 0.274 * softHinge(abs(k) - 0.514, 0.032) + 0.46 * abs(k) ** 7
        : mag * k * k + (1 - mag) * k ** 8
    const slope = z < 0 ? (sf ? 1.53 : 1.82) : sf ? 1.05 : 1.22
    const weight = t * t * (3 - slope + (slope - 2) * t)
    // Curl the bumper around the rear tyre and undercut the lower
    // valance. The middle of the tail still carries the full overhang.
    const lower = smooth((0.612 - y) / 0.517)
    const tail = z > 0 ? (sf ? 0.097 : 0.111) * lower + (sf ? 0.035 : 0.018) * smooth((y - 0.714) / 0.136) : 0
    return z - Math.sign(z) * weight * (depth * plan + tail * (0.44 + 0.56 * k * k))
  }
  // A smoothing radius at the change of slope preserves the LP 700-4's
  // knife line without a discontinuous normal or a dead-flat highlight.
  function softHinge(x: number, r: number) {
    return x < -r ? 0 : x > r ? x : (x + r) ** 2 / (4 * r)
  }
  const top = (z: number, k: number) => {
    const c = section(z, 2),
      crest = section(z, 3),
      edge = section(z, 4),
      r = min(1, abs(k))
    const tip = z < 0 ? z - front : rear - z
    const crown = sf ? 0.011 : 0.005
    const fairing = bell(tip, sf ? 0.092 : 0.064) * (z < 0 ? 0.007 : sf ? 0.026 : 0.014)
    let y
    if (sf) {
      const t = smooth((r - 0.305) / 0.511)
      const q = ramp((r - 0.816) / 0.184)
      // Superelliptic outer radius rolls the deck into the wheel flank.
      y = mix(c, crest, t) - (crest - edge) * (1 - sqrt(max(0, 1 - q ** 2.56)))
    } else {
      const a = 0.014 / 0.602,
        b = (crest - c - 0.014) / 0.245,
        d = -0.013 / 0.079
      const slope = a * r + (b - a) * softHinge(r - 0.602, 0.063) + (d - b) * softHinge(r - 0.847, 0.038)
      const q = ramp((r - 0.926) / 0.074)
      y = c + slope - (crest - 0.013 + d * 0.074 - edge) * (1 - sqrt(max(0, 1 - q * q)))
    }
    if (!sf && z < -1.298) {
      // The wing climbs smoothly into the wheel arch from the lower
      // edge of the lamp. Its steepest part lies under the projector.
      const recessed = 0.03 * bell(z + 2.203, 0.241) * smooth((r - 0.432) / 0.294)
      const camber = mix(c, crest, smooth((r - 0.432) / 0.479)) - recessed
      const roll = ramp((r - 0.916) / 0.084)
      const facet = edge + (camber - edge) * sqrt(max(0, 1 - roll * roll))
      y = mix(y, facet, smooth((-1.298 - z) / 0.493))
    }
    const hood = bell(z + 1.754, 0.507)
    const crease = sf
      ? 0.018 * bell(r - 0.31 - 0.175 * smooth((z + 2.24) / 1.11), 0.074)
      : 0.007 * bell(r - 0.492, 0.101)
    return y + crown * (1 - r * r) - fairing * (1 - r ** 6) - hood * crease
  }
  // Depth of the front air duct, separate from the outline in plan.
  // The Aventador carries a tall painted crash bar between its intakes.
  function setback(end: number, y: number, k: number, edge: number) {
    if (end > 0) {
      const rim = 1 - smooth((abs(k) - 0.87) / 0.13)
      if (sf)
        return (
          edge +
          0.066 * smooth((0.4 - y) / 0.269) +
          0.061 * bell(y - 0.429, 0.158) -
          0.018 * bell(y - 0.645, 0.058) +
          0.012 * bell(y - 0.735, 0.045)
        )
      return (
        edge * 0.52 +
        0.061 * smooth((0.34 - y) / 0.22) +
        0.074 * rim * smooth((y - 0.388) / 0.115) * smooth((0.84 - y) / 0.129) -
        0.023 * bell(y - 0.389, 0.061)
      )
    }
    if (sf) return edge + 0.118 * smooth((0.398 - y) / 0.166) - 0.082 * smooth((0.234 - y) / 0.122)
    const central = 1 - smooth((abs(k) - 0.377) / 0.116)
    const start = 0.392 + 0.008 * central
    return (
      edge * 0.42 +
      (0.085 + 0.052 * central) * smooth((start - y) / (0.154 + 0.051 * central)) +
      0.02 * smooth((0.407 - y) / 0.195) -
      (0.063 + 0.058 * central) * smooth((0.21 - y) / 0.094)
    )
  }
  function deck(x: number, z: number, push = 0): P {
    const k = x / width(z)
    const outerX = k * breadth(z, section(z, 4))
    // The extra return at the end of each bonnet matches the bumper below.
    const tip = z < 0 ? z - front : rear - z
    const t = ramp(1 - tip / 0.087)
    const y = top(z, k)
    const end = z < 0 ? -1 : 1
    const lift = sf ? 0.021 : 0.015
    return [outerX, y + push, curveZ(z, k, y) - end * setback(end, y, k, lift) * (1 - k ** 6) * t * t]
  }
  function breadth(z: number, y: number) {
    const h = section(z, 4)
    y = min(y, h)
    const low = ramp((h - y) / (h - 0.114))
    const waist = smooth((1.031 - abs(z)) / 0.59)
    const wing = bell(abs(z) - axle, 0.483)
    const sculpt = sf ? 0.054 * sin(PI * low) ** 2 : 0.041 * (1 - Math.sqrt((low - 0.56) ** 2 + 0.006) * 1.71)
    const outer = max(0, abs(z) - axle - 0.41)
    const tuck = z < -axle ? 0.01 : sf ? 0.077 : 0.062
    const drop = smooth((0.5 - y) / 0.46)
    const tail = smooth((z - axle - 0.273) / 0.461)
    const shoulder = (sf ? 0.029 : 0.013) * smooth((y - 0.582) / 0.198)
    const hollow = (sf ? 0.033 : 0.022) * bell(y - 0.47, 0.131)
    const upper = 0.639 + 0.126 * (z + 0.88)
    const lower = 0.235 + 0.085 * (z + 0.88)
    const door = sf
      ? 0.034 *
        smooth((z + 1.02) / 1.48) *
        smooth((1.18 - z) / 0.78) *
        smooth((0.664 + 0.072 * z - y) / 0.237) *
        smooth((y - 0.14 - 0.15 * smooth((z + 0.47) / 0.88)) / 0.213)
      : 0.082 *
        smooth((z + 1.04) / 1.56) *
        smooth((0.856 - z) / 0.244) *
        smooth((upper - y) / 0.091) *
        smooth((y - lower) / 0.067)
    return (
      width(z) -
      waist * max(0, sculpt) -
      door -
      tuck * low ** 3.05 -
      0.017 * wing * low ** 1.25 -
      (z < 0 ? 0.016 : 0.059) * outer * drop +
      0.012 * sin(PI * low) * bell(outer - 0.32, 0.33) -
      tail * (shoulder + hollow + 0.028 * drop)
    )
  }
  const side = (s: number, z: number, y: number, push = 0): P => [
    s * (breadth(z, y) + push),
    y,
    curveZ(z, 1, y),
  ]
  const face = (s: number, x: number, y: number, push = 0): P => {
    const z = s < 0 ? front : rear
    const k = min(1, abs(x) / breadth(z, y))
    const cap = top(z, k)
    const t = ramp((cap - y) / 0.092)
    const edge = (sf ? 0.021 : 0.015) * (1 - t) ** 2
    return [x, y, curveZ(z, k, y) + s * (push - setback(s, y, k, edge) * (1 - k ** 6))]
  }
  const wrap = (z: number, x: number, y: number) => {
    const available = breadth(z, y)
    const maxX = z < 0 ? (sf ? 0.932 : 0.938) : sf ? 0.835 : 0.892
    return x - Math.sign(x) * max(0, maxX - available + 0.006) * smooth((abs(x) - 0.36) / (maxX - 0.36))
  }
  const back = (x: number, y: number, push = 0.006) => face(1, wrap(rear, x, y), y, push)
  const nose = (x: number, y: number, push = 0.006) => face(-1, wrap(front, x, y), y, push)
  const tire = (end: number) => (end < 0 ? (sf ? 0.34 : 0.338) : sf ? 0.349 : 0.357)
  const arch = (z: number) => {
    const d = abs(abs(z) - axle),
      r = tire(z),
      radius = r + 0.027
    if (d <= radius) return r + sqrt(max(0, radius * radius - d * d))
    return mix(r, 0.114, ramp((d - radius) / 0.021))
  }
  // Use explicit longitudinal cuts at the wheel openings, windscreen and
  // engine bay to preserve exact joins along both sides of each aperture.
  const grid: number[] = []
  for (let i = 0; i <= 78; i++) grid.push(mix(front, rear, i / 78))
  for (const d of [0.006, 0.015, 0.029, 0.048, 0.081, 0.13, 0.211, 0.29, 0.35]) grid.push(front + d, rear - d)
  for (const s of both)
    for (const dir of both) {
      const a = tire(s) + 0.027
      for (let i = 0; i <= 12; i++) grid.push(s * axle + dir * a * sin((i * PI) / 24))
      grid.push(s * axle + dir * (a + 0.021))
    }
  grid.push(sf ? -1.021 : -1.132, 0.49, 1.785)
  const zs = Array.from(new Set(grid)).sort((a, b) => a - b)
  const zAt = (v: number) => zs[Math.round(v * (zs.length - 1))]
  const N = zs.length - 1
  // Weld the bonnet, quarters and both bumper skins into one continuous
  // indexed shell. Sampling the same boundary vertices is important for
  // reflection continuity, especially at the three-way fender junction.
  function bodySkin() {
    const pos: number[] = [],
      uv: number[] = [],
      tri: number[] = []
    const M = 36,
      H = sf ? 18 : 22
    const sectionK = (i: number) => 1 - (1 - i / M) ** 1.48
    const heightT = (i: number) => 0.5 - 0.5 * cos((i / H) * PI)
    // Sample both door folds explicitly. A coarse grid across a deep
    // chamfer would leave the edge of the intake behind its own door.
    function flankY(z: number, j: number) {
      const h = section(z, 4),
        base = arch(z)
      const linear = mix(h, base, heightT(j))
      if (sf || abs(z) > 0.928) return linear
      const upper = min(h - 0.006, 0.639 + 0.126 * (z + 0.88))
      const lower = 0.235 + 0.085 * (z + 0.88)
      const slices = [
        [0, h],
        [2, upper],
        [7, upper - 0.091],
        [13, lower + 0.067],
        [18, lower],
        [22, base],
      ]
      let q = 1
      while (j > slices[q][0]) q++
      const [a, y0] = slices[q - 1],
        [b, y1] = slices[q]
      return mix(linear, mix(y0, y1, (j - a) / (b - a)), smooth((0.928 - abs(z)) / 0.087))
    }
    function vertex(p: P) {
      const idx = pos.length / 3
      pos.push(...p)
      uv.push(p[0], p[2])
      return idx
    }
    function quad(a: number, b: number, c: number, d: number, flip: boolean) {
      if (flip) tri.push(a, d, b, b, d, c)
      else tri.push(a, b, d, b, c, d)
    }
    const centerLine = zs.map((z) => vertex(deck(0, z)))
    const faceCenter: number[][] = [[], []]
    for (const s of both) {
      const ids: number[][] = []
      for (let i = 0; i <= N; i++) {
        const row: number[] = []
        const z = zs[i]
        for (let j = 0; j <= M; j++)
          row.push(j === 0 ? centerLine[i] : vertex(deck(s * sectionK(j) * width(z), z)))
        for (let j = 1; j <= H; j++) row.push(vertex(side(s, z, flankY(z, j))))
        ids.push(row)
        if (i === 0) continue
        const mid = (zs[i - 1] + z) * 0.5
        const cut = mid < (sf ? -1.021 : -1.132) || mid > 1.785 ? 0 : mid < 0.49 ? 0.64 : 0.443
        for (let j = 1; j < row.length; j++) {
          if (j <= M && sectionK(j) * width(mid) < cut) continue
          quad(ids[i - 1][j - 1], ids[i - 1][j], row[j], row[j - 1], s > 0)
        }
      }
      for (const end of both) {
        const edge = ids[end < 0 ? 0 : N]
        const z = end === -1 ? front : rear
        const mid = faceCenter[end === -1 ? 0 : 1]
        let prev = edge
        for (let i = 1; i <= H; i++) {
          const row: number[] = []
          for (let j = 0; j <= M; j++) {
            const k = sectionK(j),
              y = mix(top(z, k), 0.114, heightT(i))
            if (j === M) row.push(edge[M + i])
            else if (j === 0 && s > 0) row.push(mid[i])
            else {
              const idx = vertex(face(end, s * k * breadth(z, y), y))
              if (j === 0) mid[i] = idx
              row.push(idx)
            }
            if (j > 0) quad(prev[j - 1], prev[j], row[j], row[j - 1], s === end)
          }
          prev = row
        }
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(tri)
    // A small triangle bordering a wheel opening has the same influence
    // per degree as the large adjacent panel, independent of tessellation.
    const normals = new Float32Array(pos.length)
    const a = new T.Vector3(),
      b = new T.Vector3(),
      c = new T.Vector3()
    const normal = new T.Vector3()
    for (let i = 0; i < tri.length; i += 3) {
      for (let corner = 0; corner < 3; corner++) {
        const offset = 3 * tri[i + corner]
        a.fromArray(pos, offset)
        b.fromArray(pos, 3 * tri[i + ((corner + 1) % 3)]).sub(a)
        c.fromArray(pos, 3 * tri[i + ((corner + 2) % 3)]).sub(a)
        normal.crossVectors(b, c)
        const angle = Math.atan2(normal.length(), b.dot(c))
        normal.normalize().multiplyScalar(angle)
        normals[offset] += normal.x
        normals[offset + 1] += normal.y
        normals[offset + 2] += normal.z
      }
    }
    g.setAttribute('normal', new T.BufferAttribute(normals, 3))
    g.normalizeNormals()
    add(paint, g)
  }
  bodySkin()
  for (const s of both) {
    panel(black, 2, N, (u, v) => {
      const z = zAt(v)
      return side(s, z, arch(z), -0.33 * u)
    })
    for (const end of both) {
      const radius = tire(end) + 0.027
      // A returned, radiused flange follows the wheel opening instead of a
      // visible pipe sitting proud of the fender.
      panel(paint, 36, 5, (u, v) => {
        const angle = u * PI
        const radial = radius - 0.003 + 0.017 * v
        return side(
          s,
          end * axle + radial * cos(angle),
          tire(end) + radial * sin(angle),
          0.001 + 0.004 * sin(v * PI),
        )
      })
      panel(black, 32, 2, (u, v) => {
        const z = end * axle + radius * cos(PI * u)
        const y = tire(end) + radius * sin(PI * u)
        // Overlap the underside of the flange to avoid a strip of sky
        // through the arch when the wheel is viewed exactly in profile.
        return side(s, z, mix(y + 0.006, 0.138, v), -0.068)
      })
    }
  }
  block(black, [1.33, 0.23, 3.98], [0, 0.213, -0.04], 0.043)
  block(black, [1.81, 0.068, 1.82], [0, 0.138, 0], 0.03)
  for (const s of both) {
    panel(carbon, 2, 32, (u, v) => {
      const z = mix(-0.966, 0.954, v)
      return [s * (width(z) - 0.144 + 0.114 * u), 0.109 + 0.019 * u, z]
    })
    panel(carbon, 32, 6, (u, v) => {
      const z = mix(-0.946, 0.951, u)
      const height = 0.052 + 0.014 * sin(u * PI)
      return side(s, z, 0.108 + height * v, 0.008 + 0.047 * sin(PI * v) * (0.49 + 0.51 * sin(PI * u)))
    })
  }
  // Carry the undertray lip around the corners to the wheel arches.
  for (const s of both) {
    for (const end of both) {
      const terminal = end < 0 ? front : rear
      const lipHeight = (u: number) =>
        end < 0 ? 0.021 + 0.013 * u : sf ? 0.037 + 0.084 * u * u : 0.031 + 0.023 * u
      panel(carbon, 18, 5, (u, v) => {
        const z = mix(end * (axle + 0.402), terminal, u)
        const y = 0.106 + v * lipHeight(u)
        return side(s, z, y, 0.006 + 0.005 * sin(PI * v))
      })
      // Continue the sill around the end cap. Use the skin's actual beam
      // at each height, since the hem narrows significantly under the car.
      panel(carbon, 18, 5, (u, v) => {
        const y = 0.106 + v * lipHeight(1)
        const k = mix(0.76, 1, u)
        const p = face(end, s * k * breadth(terminal, y), y, 0.009 * (1 - u))
        p[0] += s * u * (0.006 + 0.005 * sin(PI * v))
        return p
      })
    }
    if (!sf)
      line(
        red,
        samples(7, (t) => side(s, rear - 0.308 + 0.124 * t, 0.528 + 0.017 * t, 0.004)),
        0.007,
        8,
      )
  }
  // The canopy is built from four adjacent parametric panels. The roof
  // edges and A-pillars are also the sample curves for each window seal.
  const roofSkin = sf ? lacquer : paint
  const roof = (u: number, k: number): P => {
    const a = sf ? -0.403 : -0.368,
      b = sf ? 0.408 : 0.532
    const z = mix(a, b, u) + k * k * mix(0.097, -0.078, u)
    const arc = 2 * u - 1
    const rise = sf ? 0.048 : 0.034
    return [
      k * ((sf ? 0.531 : 0.552) + 0.021 * sin(PI * u) - 0.011 * u),
      spec.height - (sf ? 0.048 : 0.04) * k * k - rise * arc * arc * (1 - 0.24 * k * k),
      z,
    ]
  }
  panel(roofSkin, 32, 20, (u, v) => roof(v, 2 * u - 1))
  if (sf) {
    // Teardrop aerial seated at the leading edge of the glass engine cover.
    panel(lacquer, 20, 9, (u, v) => {
      const a = 2 * PI * u
      const radius = sqrt(max(0, 1 - v * v))
      return [
        0.022 * sin(a) * radius,
        1.12 + 0.064 * v,
        0.315 + 0.049 * v + 0.075 * cos(a) * radius * (1 - 0.54 * v),
      ]
    })
  }
  const cowl = (k: number): P => {
    const z = (sf ? -1.306 : -1.508) + (sf ? 0.283 : 0.374) * k * k
    return deck(k * (sf ? 0.737 : 0.759), z, 0.005)
  }
  // Join the roof tangentially at every lateral section. Near the posts
  // the screen has less rake and less belly than at its leading centre.
  const windshield = (k: number, v: number): P => {
    const a = cowl(k),
      b = roof(0, k)
    const p = blend(a, b, v)
    const run = b[2] - a[2],
      rise = b[1] - a[1]
    const crown = (sf ? 0.048 : 0.034) * (1 - 0.24 * k * k)
    const headSlope = (4 * crown) / (roof(1, k)[2] - b[2])
    const pull = 0.045 * (1 - 0.6 * k * k)
    p[2] -= pull * 4 * v * (1 - v)
    p[1] += v * (1 - v) * ((sf ? 0.04 : 0.041) * (1 - v) + (rise - headSlope * (run + 4 * pull)) * v)
    return p
  }
  panel(glass, 36, 24, (u, v) => windshield(2 * u - 1, v))
  for (const v of [0, 1]) {
    panel(lacquer, 34, 3, (u, t) => {
      const p = windshield(2 * u - 1, v ? 1 - 0.033 * t : 0.031 * t)
      p[1] += 0.0025 + 0.003 * sin(PI * t)
      return p
    })
  }
  // Low-profile blades and offset pivot arms seated on the cowl.
  for (const s of both) {
    const blade = (u: number, v: number): P => {
      const p = windshield(s * (0.068 + 0.785 * u), 0.038 + 0.015 * u + 0.014 * v)
      p[1] += 0.007
      return p
    }
    panel(lacquer, 20, 3, blade)
    line(
      graphite,
      samples(10, (t) => blade(0.391 + 0.544 * t, 1)),
      0.004,
      10,
      5,
    )
  }
  const quarter = (s: number): P => {
    const p = deck(s * (sf ? 0.748 : 0.795), sf ? 0.615 : 0.818, 0.012)
    if (sf) p[1] += 0.061
    return p
  }
  const base = (s: number, t: number): P => {
    const p = blend(cowl(s), quarter(s), t)
    p[1] = top(p[2], p[0] / width(p[2])) + 0.008 + (sf ? 0.061 * smooth((t - 0.683) / 0.317) : 0)
    p[0] += s * 0.027 * sin(t * PI)
    return p
  }
  const rearCabin = (k: number, t: number): P => {
    const p = blend([k * 0.68, 0.704, 0.608], roof(1, k), t)
    p[2] += 0.03 * sin(t * PI)
    return p
  }
  panel(tint, 20, 5, (u, v) => rearCabin(u * 2 - 1, v))
  for (const s of both) {
    panel(paint, 28, 5, (u, v) => {
      const p = base(s, u)
      return blend(p, deck(p[0] + s * 0.037, p[2], 0.003), v)
    })
    const sideGlass = (u: number, v: number): P => {
      const p = blend(base(s, u), roof(u, s), v)
      const bend = windshield(s, v),
        origin = blend(cowl(s), roof(0, s), v)
      p[1] += (bend[1] - origin[1]) * (1 - u)
      p[2] += (bend[2] - origin[2]) * (1 - u)
      p[0] += s * 0.028 * sin(PI * v) * sin(PI * u)
      return p
    }
    panel(glass, 36, 17, sideGlass)
    // Continuous header and pillar. Narrow, flat, tangent strips match
    // the glazing rather than exposing circular tube ends at the corners.
    const frame = (t: number, v: number): P => {
      let p: P
      if (t < 1) {
        const left = windshield(s * (1 - (sf ? 0.033 : 0.038) * (1 - v)), t)
        const right = sideGlass((sf ? 0.024 : 0.032) * v, t)
        p = blend(left, right, v)
        p[0] += s * (0.002 + 0.004 * sin(v * PI))
        p[1] += 0.002 + 0.003 * sin(v * PI)
      } else {
        const u = t - 1
        const trim = smooth(u / 0.097)
        const edge = (sf ? 0.024 : 0.032) * v * (1 - trim)
        p = blend(
          roof(u, s * (1 - (sf ? 0.033 : 0.038) * (1 - v))),
          sideGlass(u + edge, 1 - 0.068 * v * trim),
          v,
        )
        p[0] += s * (0.002 + 0.004 * sin(v * PI))
        p[1] += 0.002 + 0.003 * sin(v * PI)
      }
      return p
    }
    panel(roofSkin, 46, 8, (u, v) => frame(u * 2, v))
    line(
      lacquer,
      samples(29, (t) => base(s, t)),
      0.009,
      31,
      7,
    )
    const bar = (at: number, span: number) => {
      panel(lacquer, 5, 12, (u, v) => {
        const p = sideGlass(at - span * u, v)
        p[0] += s * (0.004 + 0.004 * sin(u * PI))
        return p
      })
    }
    bar(1, sf ? 0.028 : 0.038)
    bar(sf ? 0.807 : 0.829, sf ? 0.024 : 0.025)
    // Raised buttresses taper into the haunches, framing the glazed engine.
    const bridge = (t: number, u: number): P => {
      const p = blend(
        roof(1, s * (0.78 + u * 0.22)),
        deck(s * (0.455 + 0.301 * u), sf ? 1.581 : 1.804, 0.004),
        t,
      )
      p[1] += ((sf ? 0.024 : 0.028) + 0.013 * sin(u * PI) - 0.033 * u * u) * sin(PI * t)
      p[0] += s * (sf ? 0.029 : 0.058) * sin(PI * t)
      return p
    }
    panel(paint, 6, 24, (u, v) => bridge(v, u))
    panel(carbon, 4, 19, (u, v) => blend(bridge(v, 0), [s * 0.408, 0.748, mix(0.567, 1.797, v)], u))
    // Close the raised SF90 quarter against the deck using exactly
    // the same rail as the buttress, including its curved lower edge.
    const shoulderRail = (v: number): P => {
      const b = deck(s * mix(abs(quarter(s)[0]), 0.758, v), mix(quarter(s)[2], sf ? 1.581 : 1.804, v), 0.009)
      if (sf) b[1] += 0.064 * (1 - v) ** 4
      return b
    }
    if (sf)
      panel(paint, 5, 21, (u, v) => {
        const p = shoulderRail(v)
        const h = (1 - v) ** 4
        p[0] += s * 0.044 * h * u
        p[1] -= 0.076 * u * h
        return p
      })
    panel(paint, 7, 21, (u, v) => {
      const p = bridge(v, 1)
      const b = shoulderRail(v)
      const wall = blend(p, b, u)
      const roll = sin(PI * u) * sin(PI * v)
      wall[1] += (sf ? 0.028 : 0.014) * roll
      wall[0] += s * (sf ? 0.034 : 0.02) * roll
      return wall
    })
    line(
      carbon,
      samples(19, (t) => bridge(t, 0)),
      0.007,
      20,
    )
    // A continuous black well hides the cut edges of the underlying
    // deck when seen laterally through the transparent service cover.
    panel(black, 4, 22, (u, v) => {
      const z = 0.506 + 1.277 * v
      const p = deck(s * (0.372 + 0.081 * u), z, 0.005)
      p[1] -= 0.024 * (1 - u)
      return p
    })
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
    const mirrorX = sf ? 1.01645 : 1.00465
    const foot = side(s, sf ? -0.607 : -0.708, sf ? 0.676 : 0.66, -0.01)
    const stem = sf ? carbon : paint
    const mount = side(s, foot[2], foot[1] + 0.017, 0.002)
    add(stem, new T.SphereGeometry(1, 14, 6).scale(0.021, 0.023, 0.053).translate(...mount))
    panel(stem, 14, 9, (u, v) => {
      const a = 2 * PI * u
      const p = blend(foot, [s * (mirrorX - 0.005), sf ? 0.836 : 0.817, sf ? -0.712 : -0.791], v)
      p[0] += s * (0.017 + 0.007 * v) * cos(a)
      p[2] += (sf ? 0.032 : 0.037) * sin(a) - 0.006 * sin(v * PI)
      return p
    })
    // The section at the glass is a rounded trapezoid on the LP and
    // an elongated superellipse on the SF90. Each shell shares the end
    // ring with its graphite surround and recessed mirror.
    const glassZ = sf ? -0.63 : -0.707
    const mirror = (u: number, t: number, scale = 1, depth = 0): P => {
      const angle = 2 * PI * u
      const signed = (q: number, p: number) => Math.sign(q) * abs(q) ** p
      const a = signed(cos(angle), sf ? 0.857 : 0.556)
      const b = signed(sin(angle), sf ? 0.791 : 0.669)
      const radius = scale * sqrt(max(0, 1 - (1 - t) ** (sf ? 2.17 : 2.43)))
      const x = (sf ? 0.132 : 0.126) * a * radius * (1 - 0.077 * b)
      const y = (sf ? 0.052 : 0.058) * b * radius
      return [
        s * (mirrorX + x),
        (sf ? 0.842 : 0.834) + y + (sf ? 0.022 : 0.107) * x,
        glassZ - (sf ? 0.173 : 0.207) * (1 - t) - 0.166 * x + depth,
      ]
    }
    panel(paint, 24, 10, (u, v) => mirror(u * 0.5, v))
    panel(sf ? lacquer : paint, 24, 10, (u, v) => mirror(0.5 + 0.5 * u, v))
    panel(graphite, 48, 3, (u, v) => mirror(u, 1, 1 - v * 0.137, 0.006 * sin(PI * v)))
    panel(chrome, 48, 5, (u, v) => mirror(u, 1, v * 0.871, 0.005 * (1 - v * v)))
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
  engineGlass.opacity = sf ? 0.4 : 0.46
  engineGlass.depthWrite = false
  const engine = (u: number, v: number): P => {
    const k = u * 2 - 1
    return [
      k * mix(0.43, 0.412, v),
      mix(sf ? 1.092 : 1.039, sf ? 0.812 : 0.834, v) + 0.023 * (1 - k * k) + 0.017 * sin(PI * v),
      mix(0.495, 1.812, v),
    ]
  }
  panel(sf ? paint : carbon, 20, 4, (u, v) => blend(roof(1, 0.8 * (u * 2 - 1)), engine(u, 0), v))
  if (!sf)
    for (const s of [0, 1])
      line(
        carbon,
        samples(15, (t) => engine(s, t)),
        0.011,
        17,
        6,
      )
  if (sf) {
    // The SF90 has a short recessed hexagonal window. A transverse
    // painted bridge separates the roof from the hot-air outlet.
    const pane = (u: number, v: number): P => {
      const t = 2 * u - 1
      const half = 0.304 + 0.072 * smooth(v / 0.241) - 0.164 * smooth((v - 0.256) / 0.691)
      const p = engine(0.5 + (0.5 * t * half) / 0.419, 0.267 + 0.706 * v)
      p[2] += t * t * (0.049 - 0.117 * v)
      p[1] -= 0.215 * t * t * (0.049 - 0.117 * v)
      return p
    }
    panel(engineGlass, 28, 22, pane)
    for (const t of [0, 1]) {
      line(
        lacquer,
        samples(20, (u) => pane(u, t)),
        0.012,
        22,
        6,
      )
      line(
        lacquer,
        samples(24, (v) => pane(t, v)),
        0.013,
        26,
        6,
      )
    }
    panel(paint, 24, 6, (u, v) => blend(engine(u, 0.116), pane(u, 0), v))
    panel(paint, 22, 6, (u, v) => blend(pane(u, 1), deck((u - 0.5) * 0.729, 1.883, 0.004), v))
    panel(black, 24, 6, (u, v) => engine(u, 0.116 * v))
    panel(paint, 24, 4, (u, v) => {
      const p = engine(u, 0.047 * v)
      p[1] += 0.005 * sin(v * PI)
      return p
    })
    for (const s of both) {
      const side = (s + 1) * 0.5
      const aperture = (u: number, v: number, push = 0): P => {
        const p = pane(side, v)
        const outer = engine(side, 0.267 + 0.706 * v)
        outer[0] += s * (-0.038 + 0.151 * sin(PI * v))
        outer[1] += 0.009 + 0.027 * sin(PI * v)
        const q = blend(p, outer, u)
        q[1] += push
        return q
      }
      panel(carbon, 8, 26, (u, v) => aperture(u, v))
      panel(paint, 8, 20, (u, v) => blend(aperture(1, v), deck(s * 0.693, 0.894 + 0.956 * v, 0.003), u))
      panel(paint, 8, 10, (u, v) => {
        const a = engine(side, 0.116 * v)
        const b = aperture(1 - u, 0)
        return blend(blend(a, engine(0.5 + (side - 0.5) * 0.78, 0.116), u), b, v)
      })
      panel(paint, 10, 4, (u, v) => blend(aperture(u, 1), deck(s * (0.362 + 0.232 * u), 1.883, 0.003), v))
      for (let row = 0; row < 7; row++)
        for (let col = 0; col < 5; col++) {
          const at = aperture(0.113 + 0.181 * col, 0.398 + 0.063 * row + 0.013 * (col % 2), 0.002)
          panel(black, 8, 1, (u, v) => [
            at[0] + v * 0.008 * cos(2 * PI * u),
            at[1] - 0.0015 * v * sin(2 * PI * u),
            at[2] + v * 0.008 * sin(2 * PI * u),
          ])
        }
      line(
        graphite,
        samples(32, (t) =>
          deck(s * (0.679 + 0.062 * cos(2 * PI * t)), 1.227 + 0.07 * sin(2 * PI * t), 0.003),
        ),
        0.0018,
        34,
        4,
      )
    }
  } else {
    for (let i = 0; i < 3; i++) {
      const plate = (u: number, v: number): P => {
        const p = engine(u, (i + v) / 3)
        p[1] += 0.018 * v
        p[2] -= 0.056 * abs(u * 2 - 1) * v
        return p
      }
      panel(engineGlass, 12, 4, plate)
      line(
        carbon,
        samples(14, (t) => plate(t, 1)),
        0.009,
        14,
      )
      panel(carbon, 16, 2, (u, v) => blend(plate(u, 1), engine(u, (i + 1) / 3), v))
    }
  }
  type UV = [number, number]
  type Mapping = (x: number, y: number, push: number) => P
  // Round each physical corner of an aperture before projecting it onto
  // the body. Neighbouring small fillets must never overlap.
  function fillet(path: UV[], radius: number): UV[] {
    return path.flatMap(([x, y], i) => {
      function toward([a, b]: UV): UV {
        const t = min(0.41, radius / Math.hypot(x - a, y - b))
        return [mix(x, a, t), mix(y, b, t)]
      }
      const a = toward(path[(i + path.length - 1) % path.length]),
        b = toward(path[(i + 1) % path.length])
      return [0, 1 / 3, 2 / 3, 1].map((t): UV => [
        x + (a[0] - x) * (1 - t) ** 2 + (b[0] - x) * t * t,
        y + (a[1] - y) * (1 - t) ** 2 + (b[1] - y) * t * t,
      ])
    })
  }
  const clearLens = glass.clone()
  clearLens.color.setHex(0xaebed1)
  clearLens.opacity = 0.042
  clearLens.depthWrite = false
  clearLens.metalness = 0.22
  clearLens.roughness = 0.118
  // A flared perimeter, a return wall, and the recessed grille. All
  // three share the same boundary so they read as one opening from low angles.
  function duct(mapping: Mapping, path: UV[], depth: number, wall: T.Material = black) {
    const cx = path.reduce((n, p) => n + p[0], 0) / path.length
    const cy = path.reduce((n, p) => n + p[1], 0) / path.length
    const count = path.length
    const inner = path.map(([x, y]): UV => [mix(x, cx, 0.1), mix(y, cy, 0.18)])
    patch(mesh, mapping, inner, 0.009)
    for (let i = 0; i < count; i++) {
      const a = path[i],
        b = path[(i + 1) % count],
        c = inner[i],
        d = inner[(i + 1) % count]
      const n = max(1, Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.031))
      panel(wall, n, 4, (u, v) => {
        const x = mix(mix(a[0], b[0], u), mix(c[0], d[0], u), v)
        const y = mix(mix(a[1], b[1], u), mix(c[1], d[1], u), v)
        return mapping(x, y, mix(depth, 0.009, v * v))
      })
      panel(wall, n, 2, (u, v) => mapping(mix(a[0], b[0], u), mix(a[1], b[1], u), mix(depth, 0.001, v)))
    }
  }
  // Subdivide convex patches onto the local body surface, avoiding planar
  // decals floating over the rolled corners of a bumper.
  function patch(m: T.Material, map: Mapping, path: UV[], lift = 0.008) {
    const cx = path.reduce((v, p) => v + p[0], 0) / path.length
    const cy = path.reduce((v, p) => v + p[1], 0) / path.length
    // One shared centre and welded rings prevent radial reflection seams.
    // Small corner fillets need a single edge sample, not a whole patch.
    const outline: UV[] = []
    let span = 0
    for (let i = 0; i < path.length; i++) {
      const a = path[i],
        b = path[(i + 1) % path.length]
      span = max(span, Math.hypot(a[0] - cx, a[1] - cy))
      const count = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1]) / 0.038)
      for (let j = 0; j < count; j++) {
        outline.push([mix(a[0], b[0], j / count), mix(a[1], b[1], j / count)])
      }
    }
    const pos: number[] = [],
      uv: number[] = [],
      tri: number[] = []
    function insert(x: number, y: number) {
      const p = map(x, y, lift)
      pos.push(...p)
      if (m === mesh) uv.push((p[0] + p[2]) * 4.3, p[1] * 6)
      else uv.push(x, y)
    }
    insert(cx, cy)
    const rings = min(7, max(3, Math.ceil(span / 0.051)))
    const n = outline.length
    for (let j = 1; j <= rings; j++) {
      const start = 1 + (j - 1) * n
      for (let i = 0; i < n; i++) {
        const [x, y] = outline[i]
        insert(mix(cx, x, j / rings), mix(cy, y, j / rings))
        const a = start + i,
          b = start + ((i + 1) % n)
        if (j === 1) tri.push(0, b, a)
        else tri.push(a - n, b - n, b, a - n, b, a)
      }
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
    g.setIndex(tri)
    g.computeVertexNormals()
    add(m, g)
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
        c.strokeStyle = '#42454a'
        c.lineWidth = 1.25
        c.stroke()
      }
  })
  grate.map!.wrapS = grate.map!.wrapT = T.RepeatWrapping
  const mesh = mat(0xced0d4, 0.31, 0.61)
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
  const plateY = sf ? 0.411 : 0.544
  panel(plate, 16, 3, (u, v) => back((u - 0.5) * 0.495, plateY + (v - 0.5) * 0.108, 0.036))
  if (sf) panel(word, 16, 3, (u, v) => [(u - 0.5) * 0.216, 0.884 - 0.005 * v, 1.985 + (0.5 - v) * 0.049])
  else panel(word, 16, 3, (u, v) => back((u - 0.5) * 0.309, 0.749 + (v - 0.5) * 0.051, 0.024))
  panel(emblem, 6, 4, (u, v) =>
    deck((0.5 - u) * (sf ? 0.042 : 0.067), front + 0.149 + 0.078 * (v - 0.5), 0.008),
  )
  // Rotating wheels with staggered tyres, drilled iron rotors, two-tone
  // bevelled spokes and fixed calipers inside the rotating rim.
  const wheels: T.Group[] = []
  const alloy = mat(sf ? 0xe2e2df : 0x55565e, 0.78, 0.225)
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
      w.panel(rubber, 60, profile.length - 1, (u, v) => {
        const [x, r] = profile[Math.round(v * (profile.length - 1))]
        return [x * half * s, r * cos(2 * PI * u), r * sin(2 * PI * u)]
      })
      for (const t of [-0.6, -0.22, 0.22, 0.6]) ring(black, radius - 0.002, 0.0034, t * half)
      ring(graphite, radius - 0.058, 0.0015, half)
      ring(black, rim + 0.021, 0.0025, half)
      hub(black, rim - 0.005, 0.128, half - 0.142)
      const discRadius = sf ? (end < 0 ? 0.199 : 0.18) : end < 0 ? 0.2 : 0.19
      hub(gunmetal, discRadius, 0.015, half - 0.069)
      ring(graphite, discRadius - 0.005, 0.002, half - 0.06)
      hub(graphite, 0.104, 0.018, half - 0.063)
      ring(gunmetal, 0.102, 0.003, half - 0.05)
      for (let i = 0; i < 10; i++) {
        const angle = (PI * i) / 5
        w.add(
          alloy,
          new T.CircleGeometry(0.006, 6)
            .rotateY((s * PI) / 2)
            .translate(s * (half - 0.051), 0.088 * cos(angle), 0.088 * sin(angle)),
        )
      }
      ring(graphite, 0.13, 0.003, half - 0.06)
      ring(alloy, rim, 0.008, half - 0.005)
      ring(lacquer, rim - 0.012, 0.009, half - 0.012)
      for (let j = 0; j < 36; j++) {
        const a = (j * PI) / 18,
          r = discRadius - (j % 2 ? 0.032 : 0.016)
        w.add(
          black,
          new T.CircleGeometry(0.004, 5)
            .rotateY((s * PI) / 2)
            .translate(s * (half - 0.059), r * cos(a), r * sin(a)),
        )
      }
      for (let i = 0; i < 5; i++) {
        const t = i * PI * 0.4
        // Machined SF90 five-spoke face, compared with the pentagonal
        // split-Y pockets on the original LP 700 wheel.
        for (const dir of sf ? [1] : both) {
          const spoke = (u: number, v: number): P => {
            const r = mix(0.041, rim, u)
            const fork = sf ? 0.114 * u : dir * (0.1 + 0.245 * smooth((u - 0.11) / 0.764))
            const span = sf ? 0.042 + 0.05 * bell(u - 0.894, 0.211) : 0.042 + 0.014 * u ** 4
            const a = t + fork + (span * (v - 0.5)) / r
            const x = half - 0.022 + 0.024 * sin(u * PI * 0.76) - 0.024 * (v - 0.5) ** 2
            return [s * x, r * cos(a), r * sin(a)]
          }
          w.panel(sf ? lacquer : alloy, 10, 5, spoke)
          if (sf)
            w.panel(alloy, 10, 4, (u, v) => {
              const p = spoke(u, 0.105 + v * (0.453 + 0.27 * u))
              p[0] += s * 0.0018
              return p
            })
          else
            w.panel(graphite, 9, 2, (u, v) => {
              const p = spoke(u, 0.22 + v * 0.625)
              p[0] += s * 0.0011
              return p
            })
          for (const edge of [0, 1])
            w.panel(graphite, 9, 1, (u, v) => {
              const [x, y, z] = spoke(u, edge)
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
      hub(sf ? graphite : alloy, 0.062, 0.028, half - 0.023)
      hub(sf ? gold : black, 0.028, 0.008, half - 0.005)
      ring(sf ? black : gold, 0.026, 0.002, half)
      w.panel(emblem, 1, 1, (u, v) => [s * (half + 0.001), 0.037 * (v - 0.5), s * 0.031 * (0.5 - u)])
      w.finish()
      wheel.position.set(s * axis, radius + 0.0014, end * axle)
      // Brake calipers remain fixed to the upright while the disc
      // and wheel rotate. The end caps taper around the rotor.
      const caliper = (u: number, v: number, push: number): P => {
        const a = mix(-0.573, 0.669, u)
        const r = 0.143 + 0.052 * v + 0.009 * sin(PI * u)
        return [s * (axis + half - 0.058 + push), radius + r * sin(a), end * (axle - r * cos(a))]
      }
      const enamel = sf ? red : graphite
      panel(enamel, 16, 6, (u, v) => caliper(u, v, 0.017 * sin(PI * v) * sin(PI * u)))
      for (const edge of [0, 1]) {
        panel(enamel, 12, 2, (u, v) => caliper(u, edge, -0.037 * v))
        panel(enamel, 5, 2, (u, v) => caliper(edge, u, -0.037 * v))
      }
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
    const smoothDerivative = (t: number) => 6 * t * (1 - t)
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
        const shoulder = ramp((abs(z) - axle - 0.285) / 0.412)
        const low = ramp((0.493 - y) / 0.396)
        const factor = low * low * shoulder * shoulder * (3 - 2 * shoulder)
        const raise = z > 0 ? (sf ? 0.035 : 0.015) : 0.006
        const tighten = z > 0 ? 0.082 : 0.01
        const a = 1 - tighten * factor
        const fz = (low * low * 6 * shoulder * (1 - shoulder) * Math.sign(z)) / 0.412
        const fy = (-2 * low * shoulder * shoulder * (3 - 2 * shoulder)) / 0.396
        pos.setXYZ(i, x * a, heightScale * (y + raise * factor), newZ)
        nn.set(normal.getX(i) / a, normal.getY(i), normal.getZ(i))
        nn.y = (nn.y + x * tighten * fy * nn.x) / (heightScale * (1 + raise * fy))
        nn.z = (nn.z + x * tighten * fz * nn.x - raise * fz * heightScale * nn.y) / dz
        // The rear skid plate stays low below the exhaust, while
        // the corner cuts climb toward the tread. Transform the normals
        // by the inverse transpose of this second, independent lift.
        if (z > axle + 0.2) {
          const xx = x * a
          const yy = heightScale * (y + raise * factor)
          const outer = ramp((abs(xx) - 0.365) / 0.457)
          const tip = ramp((newZ - axle - 0.223) / 0.222)
          const low = ramp((0.517 - yy) / 0.394)
          const h = sf ? 0.055 : 0.066
          const ds = smoothDerivative
          const rise = h * smooth(outer) * smooth(tip) * smooth(low)
          const dx = ((h * ds(outer) * Math.sign(xx)) / 0.457) * smooth(tip) * smooth(low)
          const dy = (-h * smooth(outer) * smooth(tip) * ds(low)) / 0.394
          const dz = ((h * smooth(outer) * ds(tip)) / 0.222) * smooth(low)
          pos.setY(i, yy + rise)
          nn.y /= 1 + dy
          nn.x -= nn.y * dx
          nn.z -= nn.y * dz
        }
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
        tail.color.setHex(braking ? 0xff493c : 0xe61421)
        glow.opacity = braking ? 0.6 : 0.085
        spill.opacity = braking ? 0.35 : 0.055

        brakeLens.color.setHex(braking ? 0xff2723 : sf ? 0x200714 : 0x410409)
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
    fillet,
    duct,
    clearLens,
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
