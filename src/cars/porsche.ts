import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drive, Controls } from '../drive.ts'

// Manufacturer dimensions (PASM). Swatches are screen approximations.
export const spec = {
  id: 'porsche',
  name: 'Porsche 911 Carrera',
  generation: '992.2 · 2026',
  length: 4.542,
  width: 1.852,
  height: 1.302,
  wheelbase: 2.45,
  front: 2.241,
  colors: [
    ['GT Silver Metallic', 'M7Z', '#a4a5a5'],
    ['Guards Red', '84A', '#e62823'],
    ['Gentian Blue Metallic', 'M5D', '#25477b'],
    ['Jet Black Metallic', 'C9X', '#1a1c21'],
    ['White', 'C9A', '#ecece9'],
    ['Carmine Red', 'M3C', '#a41727'],
    ['Cartagena Yellow Metallic', 'M1Q', '#eac766'],
    ['Lugano Blue', 'Q5G', '#297ab4'],
    ['Provence', 'M4C', '#b4a6be'],
    ['Aventurine Green Metallic', 'M6T', '#686f63'],
    ['Oak Green Metallic Neo', 'M6E', '#344638'],
    ['Shade Green Metallic', 'M6F', '#879992'],
    ['Chalk', 'M9A', '#c6c5bd'],
    ['Ice Gray Metallic', 'M7N', '#dbdfe2'],
    ['Vanadium Gray Metallic', 'M7B', '#62696f'],
    ['Slate Gray Neo', 'M7J', '#747b81'],
    ['Black', '741', '#090b0d'],
  ],
  sources: [
    'https://www.porsche.com/uk/models/911/carrera-models/911-carrera/',
    'https://newsroom.porsche.com/en/press-kits/911/Exterior--design-and-body.html',
    'https://penang.porsche.com/en/inventory/porsche/porsche-911-carrera-new-QOQV0W',
    'https://download.newsroom.porsche.com/dam/jcr%3A7f3751ae-477c-48a5-b087-31f4fde1c124/pag-911-carrera-en.pdf.PDF#page=3',
    'https://autopaintusa.com/paint/2026/porsche/911',
    'https://www.carsdirect.com/porsche/911/2026/colors',
    'https://www.carwhere.com/porsche/colors/911',
    'https://autocolorcode.com/color-codes/porsche/911/',
  ],
}

const { abs, cos, sin, max, min, sqrt, PI } = Math
type P = [number, number, number]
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

export function createCar(scene: T.Scene) {
  const root = new T.Group(),
    body = new T.Group()
  scene.add(root)
  root.add(body)

  // Shared continuous undercut for both aprons. Transform every attached
  // part, including normals via the inverse transpose of this deformation.
  function undercut(g: T.BufferGeometry) {
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    const n = new T.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const a = ramp((abs(z) - 1.579) / 0.413)
      if (a === 0) continue
      const influence = a * a * (3 - 2 * a),
        derivative = (Math.sign(z) * 6 * a * (1 - a)) / 0.413
      const h = max(0, (0.568 - y) / 0.449)
      const crown = max(0, (y - 0.545) / 0.325)
      const lower = z > 0 ? 0.2 : 0.117
      const pinch = lower * h * h + 0.078 * crown * crown
      const dp = (-2 * lower * h) / 0.449 + (0.156 * crown) / 0.325
      const scale = 1 - pinch * influence
      const roll = z > 0 ? 0.082 : 0.039
      const rise = roll * h * h
      const sx = -x * dp * influence,
        sz = -x * pinch * derivative
      const sy = 1 - (2 * roll * h * influence) / 0.449
      n.x = normal.getX(i) / scale
      n.y = (normal.getY(i) - n.x * sx) / sy
      n.z = normal.getZ(i) - n.x * sz - n.y * rise * derivative
      n.normalize()
      pos.setXYZ(i, x * scale, y + rise * influence, z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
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
        if (container === body) undercut(geometry)

        const mesh = new T.Mesh(geometry, m)
        mesh.castShadow = !m.transparent
        mesh.receiveShadow = true
        container.add(mesh)
      }
      parts.clear()
    }
    return { block, add, line, panel, finish }
  }
  const { block, add, line, panel, finish } = batch(body)
  root.name = 'Porsche 911 Carrera • 992.2'
  body.name = '992.2 • GT Silver Metallic'
  const mat = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const silver = new T.MeshPhysicalMaterial({
    color: 0xa4a5a5,
    name: 'bodyPaint',
    roughness: 0.187,
    metalness: 0.62,
    clearcoat: 1,
    clearcoatRoughness: 0.105,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x112128,
    metalness: 0.42,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.775,
    transparent: true,
    side: T.DoubleSide,
  })
  // Paint flakes and fine road spray use body coordinates to stay anchored
  // across the separate UV islands of the fenders, bonnet and tailgate.
  const carVaryings = 'varying vec3 carP; varying vec2 panelCoord;\n'
  const carVertex = (source: string) =>
    carVaryings +
    source.replace('#include <begin_vertex>', '#include <begin_vertex>\ncarP=position; panelCoord=uv;')
  silver.onBeforeCompile = (shader) => {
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
      float film=rearSpray*(.07+.14*smoothstep(.74,.97,dust));
      roughnessFactor+=flake*.035+.31*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.947+flake*.085),vec3(.107,.078,.062),film);
    `,
      )
  }
  // The broad rear screen has thin resistive heating wires, a ceramic
  // perimeter and a soft centre highlight visible from the chase camera.
  const brakingLight = { value: 0 }
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.brakingLight = brakingLight
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      'uniform float brakingLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(carP.z>.67 && abs(carP.x)<.58){
        outgoingLight+=vec3(.22,.014,.002)*brakingLight*exp(-abs(carP.x)*15.)*smoothstep(1.1,1.62,carP.z);
        vec2 edge=min(panelCoord,1.-panelCoord);
        float border=smoothstep(.005,.04,min(edge.x,edge.y));
        float defrost=abs(fract(panelCoord.y*11.5)-.5);
        float width=max(.019,fwidth(panelCoord.y)*5.75);
        float wire=(1.-smoothstep(0.,width,defrost))*.014/width;
        outgoingLight=mix(outgoingLight,vec3(.14,.084,.06),wire*border);
        outgoingLight=mix(vec3(.006,.008,.01),outgoingLight,border);
        diffuseColor.a=mix(1.,diffuseColor.a,border);
      }
      #include <opaque_fragment>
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
  splash.position.set(0, 0.035, 2.66)
  root.add(splash)
  const samples = (n: number, f: (u: number) => P) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
  const seam = (f: (u: number) => P, m: T.Material = black, r = 0.0026, n = 34) =>
    line(m, samples(n, f), r, n)
  const ease = (x: number) => ramp(x) ** 2 * (3 - 2 * ramp(x))
  const bell = (x: number, spread: number) => Math.exp(-((x / spread) ** 2))
  const front = -2.222,
    rear = 2.277
  const width = (z: number) => {
    const side = 0.831 + 0.076 * bell(z + 1.247, 0.581) + 0.095 * bell(z - 1.271, 0.556)
    const t = ramp((abs(z) - 1.49) / ((z > 0 ? rear : -front) - 1.49))
    return mix(side, z > 0 ? 0.818 : 0.807, t * t * (3 - 2 * t)) + 0.141 * t * t * (1 - t)
  }
  const deck = (z: number) =>
    0.803 +
    0.014 * z +
    0.048 * bell(z - 1.47, 0.724) -
    0.23 * ramp((-z - 0.886) / 1.336) ** 1.72 -
    0.039 * ease((z - 2.046) / 0.248)
  const peak = (z: number) => deck(z) + 0.162 * bell(z + 1.67, 0.644) + 0.121 * bell(z - 1.28, 0.514) - 0.062
  const arch = (z: number) => {
    const r = z > 0 ? 0.391 : 0.369,
      h = z > 0 ? 0.357 : 0.335,
      d = abs(abs(z) - 1.225)
    return d < r ? h + sqrt(r * r - d * d) : mix(h, 0.15, ease((d - r) / 0.034))
  }
  // An elliptical plan-view wrap and a radiused top edge are shared by the
  // light carriers, fascia, grilles and shoulder. Both meet the flank tangent.
  const edgeDrop = (k: number) => 0.058 * k ** 4 + 0.016 * k ** 8
  function bumper(end: number, x: number, y: number, d = 0): P {
    const z = end < 0 ? front : rear,
      k = x / width(z)
    const corner = 0.104 * k * k + 0.103 * k ** 4 + 0.121 * k ** 12
    const ymax = deck(z) - edgeDrop(k)
    const radius = end > 0 ? 0.052 : 0.061
    const roll = ramp(1 - (ymax - y) / radius)
    const upper = radius * 0.8 * roll ** 2
    const lower = (end > 0 ? 0.114 : 0.07) * max(0, (0.49 - y) / 0.35) ** 2
    const pinch = (end > 0 ? 0.038 : 0.015) * ease((y - 0.425) / 0.251)
    const flute =
      end > 0 ? 0.013 * bell(y - 0.606, 0.052) * (1 - 0.75 * k * k) : 0.003 * bell(y - 0.383, 0.079)
    const plinth = end > 0 ? 0.023 * bell(y - 0.481, 0.082) * (1 - ease((abs(x) - 0.2) / 0.274)) : 0
    return [x, y, z + end * (plinth + d - corner - lower - upper - pinch - flute)]
  }
  // Cubic uniform splines carry the reflections from the door into the
  // rear haunch. The cross section tightens around the wheel opening.
  const profile = (a: number[], t: number) => {
    const j = Math.floor(t),
      v = t - j
    const last = a.length - 1,
      A = a[max(j - 1, 0)],
      B = a[j],
      C = a[min(last, j + 1)],
      D = a[min(last, j + 2)]
    if (t === 0 || t === last) return B
    return (
      (A * (1 - v) ** 3 +
        B * (4 - 6 * v * v + 3 * v ** 3) +
        C * (1 + 3 * v + 3 * v * v - 3 * v ** 3) +
        D * v ** 3) /
      6
    )
  }
  const haunch = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0.004, 0.013, 0.027, 0.047, 0.055, 0.038, 0.026, 0.01, 0, 0, 0, 0, 0, 0,
  ]
  const lateral = [
    0.957, 0.985, 0.996, 1, 0.996, 0.987, 0.978, 0.987, 0.998, 1, 0.989, 0.966, 0.929, 0.881, 0.809, 0.728,
    0.647, 0.566, 0.52, 0.44, 0.29, 0.16, 0,
  ]
  const door = lateral.map(
    (_, i) => -0.056 * (1 - ease((i - 3) / 5.8)) + 0.016 * (bell(i - 5.2, 0.93) - bell(i - 7, 1.05)),
  )
  function section(z: number, s: number, t: number): P {
    const w = width(z),
      h = peak(z),
      l = arch(z),
      a = deck(z)
    const f = z < 0 ? front : rear,
      end = Math.sign(f)
    const k = ramp((abs(z) - 1.566) / (abs(f) - 1.566)) ** 1.58
    const mid = bell(z, 0.719),
      bulge = bell(z - 1.29, 0.825)
    const x = profile(lateral, t) - profile(haunch, t) * bulge + profile(door, t) * mid
    const u = mix(x, 1, k * (1 - ease((t - 9) / 5)))
    const curve = [
      l,
      l + 0.005,
      l + 0.009,
      l + 0.018,
      max(l + 0.023, 0.221),
      max(l + 0.026, 0.261),
      max(l + 0.031, 0.336),
      max(l + 0.036, 0.432),
      max(l + 0.04, min(h - 0.188, 0.545)),
      max(l + 0.044, h - 0.141),
      max(l + 0.048, h - 0.092),
      max(l + 0.052, h - 0.056),
      h - 0.028,
      h - 0.008,
      h,
      mix(h, a, 0.166),
      mix(h, a, 0.468),
      mix(h, a, 0.801),
      a - 0.013,
      a - 0.009,
      a - 0.005,
      a - 0.0014,
      a,
    ]
    const endHeight =
      t < 9
        ? mix(
            0.15,
            a - edgeDrop(1),
            profile([0, 0.028, 0.06, 0.125, 0.205, 0.339, 0.547, 0.715, 0.903, 1, 1, 1], t),
          )
        : a - edgeDrop(u)
    const y = mix(profile(curve, t), endHeight, k)
    const displacement = bumper(end, u * width(f), y)[2] - f
    return [s * u * w, y, z + displacement * k]
  }
  // The side, bonnet and both wraparound aprons share every boundary
  // vertex. Fair the two bumper transitions before computing one normal
  // field, so reflections follow the skin across each corner.
  const patches: T.BufferGeometry[] = []
  const patch = (g: T.BufferGeometry, flip: boolean) => {
    const idx = g.index!.array
    if (flip)
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i]
        idx[i] = idx[i + 1]
        idx[i + 1] = a
      }
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    patches.push(g)
  }
  const ringAt = (u: number) => (u < 18 ? u * 0.5 : 9 + (u - 18) / 3)
  for (const s of both) {
    patch(
      surface(208, 57, (u, v) => section(mix(front, rear, u), s, ringAt(57 * v))),
      s > 0,
    )
    for (const end of both) {
      const z = end < 0 ? front : rear
      patch(
        surface(39, 18, (u, v) => {
          const [x, top] = section(z, s, 22 - 13 * u)
          const left = section(z, s, 9 * v)[1],
            yTop = deck(z) - edgeDrop(1)
          return bumper(end, x, mix(0.15, top, (left - 0.15) / (yTop - 0.15)))
        }),
        s !== end,
      )
    }
  }
  const monocoque = mergeVertices(mergeGeometries(patches), 0.00002)
  const skin = monocoque.getAttribute('position')
  const adjacent = Array.from({ length: skin.count }, () => new Set<number>())
  const index = monocoque.index!.array
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index[i + j],
        b = index[i + ((j + 1) % 3)]
      adjacent[a].add(b)
      adjacent[b].add(a)
    }
  }
  const targets = new Map<number, number>()
  for (let i = 0; i < skin.count; i++) {
    const x = abs(skin.getX(i)),
      z = abs(skin.getZ(i)),
      y = skin.getY(i)
    const w = ease((z - 1.61) / 0.17) * (0.196 + 0.804 * ease((x - 0.404) / 0.31)) * ease((y - 0.145) / 0.027)
    if (w > 0) targets.set(i, w)
  }
  const moved = new Float32Array(skin.array)
  for (let pass = 0; pass < 19; pass++) {
    for (const [i, influence] of targets) {
      const neighbours = adjacent[i]
      for (let j = 0; j < 3; j++) {
        let mean = 0
        for (const other of neighbours) mean += skin.array[3 * other + j]
        moved[3 * i + j] = mix(skin.array[i * 3 + j], mean / neighbours.size, influence * 0.62)
      }
    }
    skin.array.set(moved)
  }
  monocoque.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(2 * skin.count), 2))
  monocoque.computeVertexNormals()
  add(silver, monocoque)
  // Project trim onto the faired front and rear skins. A build-time XY
  // grid keeps searches local. This prevents floating bumper sensors.
  const cells = new Map<number, number[]>()
  const bucket = (x: number) => Math.floor(x * 30)
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i],
      b = index[i + 1],
      c = index[i + 2]
    if (abs(skin.getZ(a)) < 1.65) continue
    const x = [skin.getX(a), skin.getX(b), skin.getX(c)],
      y = [skin.getY(a), skin.getY(b), skin.getY(c)]
    for (let j = bucket(min(...x)); j <= bucket(max(...x)); j++)
      for (let k = bucket(min(...y)); k <= bucket(max(...y)); k++) {
        const key = j * 64 + k
        if (!cells.has(key)) cells.set(key, [])
        cells.get(key)!.push(i)
      }
  }
  function onSkin(end: number, x: number, y: number, d: number): P {
    let depth = 0
    for (const i of cells.get(bucket(x) * 64 + bucket(y)) ?? []) {
      const a = index[i],
        b = index[i + 1],
        c = index[i + 2]
      const x0 = skin.getX(a),
        y0 = skin.getY(a),
        bx = skin.getX(b) - x0,
        by = skin.getY(b) - y0,
        cx = skin.getX(c) - x0,
        cy = skin.getY(c) - y0
      const area = bx * cy - by * cx
      if (abs(area) < 1e-10) continue
      const u = ((x - x0) * cy - (y - y0) * cx) / area,
        v = ((y - y0) * bx - (x - x0) * by) / area
      if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001)
        depth = max(depth, end * ((1 - u - v) * skin.getZ(a) + u * skin.getZ(b) + v * skin.getZ(c)))
    }
    return depth ? [x, y, end * (depth + d)] : bumper(end, x, y, d)
  }
  for (const s of both) {
    panel(black, 208, 1, (u, v) => {
      const [x, y, z] = section(mix(front, rear, u), s, 0)
      return [x * (1 - 0.46 * v), y - 0.014 * v, z]
    })
    seam((u) => section(-0.823 + 1.632 * u, s, 1), graphite, 0.018)
    panel(silver, 42, 6, (u, v) => {
      const z = -0.807 + 1.6 * u
      const [x, y] = section(z, s, 3 + 1.7 * v)
      return [x + s * 0.012 * sin(PI * v) * sin(PI * u), y, z]
    })
    for (const axle of both) {
      const z = axle * 1.225
      const r = axle > 0 ? 0.391 : 0.369
      const h = axle > 0 ? 0.357 : 0.335
      seam(
        (u) => {
          const d = z + r * cos(u * PI)
          return [s * width(d) * 0.996, h + r * sin(u * PI), d]
        },
        silver,
        0.007,
        48,
      )
      add(
        black,
        new T.CylinderGeometry(h - 0.014, h - 0.014, 0.16, 40).rotateZ(PI / 2).translate(s * 0.615, h, z),
      )
    }
  }
  block(black, [1.41, 0.16, 3.89], [0, 0.224, 0], 0.036)
  // A single roof arc through windscreen, crown and backlight. The
  // glass opens towards its foot. The C-pillar rolls over into the gutter.
  const crown = (z: number) =>
    1.302 - 0.168 * (z - 0.197) ** 2 - 0.301 * max(0, -z - 0.035) ** 2 - 0.075 * ease((z - 0.65) / 0.88)
  const gutter = (z: number) => 0.487 + 0.132 * ease((-z + 0.03) / 1.02) + 0.06 * ease((z - 0.63) / 0.96)
  const base = (z: number) => 0.744 - 0.081 * ease((z - 0.83) / 0.84)
  const waist = (z: number) => 0.779 + 0.027 * z + 0.041 * ease((z - 0.46) / 0.92)
  const roof = (z: number, k: number): P => {
    const inset = 1 - 0.8 * ease((abs(z) - 0.5) / 1.08)
    const t = abs(k)
    // Slip the corners down the arc to round the upper window corners.
    const arc = z + 0.064 * t ** 10 * (bell(z - 0.667, 0.22) - bell(z + 0.146, 0.256))
    return [
      k * gutter(arc),
      crown(arc) - inset * (0.044 * t * t + 0.035 * t ** 5),
      arc + 0.053 * (1 - k * k) * Math.tanh(z * 3),
    ]
  }
  const pillar = (s: number, z: number, v: number): P => {
    const top = roof(z, 1)
    return [
      s * mix(base(z), top[0], v * (0.221 + 0.779 * v)),
      mix(waist(z), top[1], v * (1.386 - 0.386 * v)),
      mix(z, top[2], v ** 3),
    ]
  }
  panel(black, 38, 3, (u, v) => {
    const [x, y, z] = roof(-0.976, 2 * u - 1)
    return [x, y - 0.045 * v, z + 0.026 * v]
  })
  for (const [a, b, m] of [
    [-0.98, -0.146, glass],
    [-0.146, 0.667, silver],
    [0.667, 1.645, glass],
  ] as const) {
    panel(m, 42, 24, (u, v) => roof(mix(a, b, v), 2 * u - 1))
    for (const s of both) if (m === glass) seam((u) => roof(mix(a, b, u), s), black, 0.007)
    for (const z of [a, b]) seam((u) => roof(z, 2 * u - 1), black, 0.005)
  }
  for (const s of both) {
    // Aperture bounded by a slim A pillar, quarterlight and swept C pillar.
    const fraction = (z: number) =>
      0.045 + 0.831 * ease((z + 0.816) / 0.361) * (1 - ease((z - 0.519) / 0.74)) ** 0.694
    for (const [a, b, m] of [
      [-0.98, -0.816, silver],
      [-0.816, 0.55, glass],
      [0.55, 0.612, black],
      [0.612, 1.259, glass],
      [1.259, 1.645, silver],
    ] as const) {
      const f = (u: number, v: number) => {
        const z = mix(a, b, u)
        return pillar(s, z, mix(0.045, fraction(z), v))
      }
      if (m === silver) panel(m, 21, 13, (u, v) => pillar(s, mix(a, b, u), v))
      else {
        panel(m, 28, 10, f)
        for (const k of [0, 1]) {
          panel(silver, 28, 6, (u, v) => {
            const z = mix(a, b, u)
            return pillar(s, z, mix(k, k ? fraction(z) : 0.045, v))
          })
          seam((u) => f(u, k), black, 0.011)
        }
      }
      panel(silver, 25, 6, (u, v) => {
        const z = mix(a, b, u),
          p = section(z, s, 14)
        return [mix(s * base(z), p[0], v), mix(waist(z), p[1], v) - 0.005 * sin(PI * v), z]
      })
    }
    seam((u) => pillar(s, 0.551 + 0.005 * u, 0.05 + 0.812 * u), black, 0.012)
    for (const z0 of [-0.782, 0.68]) {
      seam(
        (u) => {
          const z = z0 + (z0 > 0 ? 0.024 : 0.046) * sin(PI * u),
            p = section(z, s, 3 + 11 * u)
          return [p[0] + s * 0.001, p[1], p[2]]
        },
        black,
        0.0021,
        28,
      )
    }
    // Flush retractable handle follows the curved door skin.
    for (const [m, r, depth] of [
      [black, 1, 0.002],
      [silver, 0.82, 0.004],
    ] as const) {
      panel(m, 18, 5, (u, v) => {
        const z = 0.472 + 0.177 * r * (u - 0.5)
        return [
          s * (width(z) - 0.004 + depth + 0.003 * sin(PI * v)),
          0.65 + 0.043 * r * (v - 0.5) * sqrt(max(0, 1 - (2 * u - 1) ** 8)) + 0.015 * (u - 0.5),
          z,
        ]
      })
    }
    line(
      graphite,
      [
        [s * 0.79, 0.75, -0.552],
        [s * 0.864, 0.835, -0.577],
        [s * 0.91, 0.86, -0.59],
      ],
      0.024,
    )
    add(black, new T.SphereGeometry(1, 20, 10).scale(0.105, 0.063, 0.091).translate(0.909 * s, 0.872, -0.58))
    add(
      silver,
      new T.SphereGeometry(1, 22, 10, 0, PI * 2, 0, PI * 0.596)
        .scale(0.1075, 0.069, 0.096)
        .translate(0.909 * s, 0.877, -0.582),
    )
    add(
      gunmetal,
      new T.SphereGeometry(1, 20, 8).scale(0.089, 0.042, 0.013).translate(0.907 * s, 0.869, -0.503),
    )
    block(graphite, [0.437, 0.554, 0.157], [0.36 * s, 0.819, 0.328], 0.075, [0.18, 0, 0])
    block(black, [0.247, 0.236, 0.139], [0.36 * s, 1.027, 0.384], 0.066, [0.15, 0, 0])
  }
  block(black, [1.3, 0.119, 1.828], [0, 0.788, 0.174], 0.041)
  add(black, new T.TorusGeometry(0.157, 0.017, 8, 24).rotateX(-0.34).translate(-0.34, 0.884, -0.44))
  block(graphite, [1.26, 0.156, 0.28], [0, 0.802, -0.638], 0.047)
  // Tail. Recessed continuous strip, a second line of stop elements and
  // longitudinal ribs across the rear engine air intake.
  const back = (x: number, y: number, d = 0.01): P => onSkin(1, x, y, d)
  const lamp = (u: number, v: number, d = 0.008): P => {
    const k = 2 * u - 1
    return back(0.807 * k, 0.699 + 0.085 * (v - 0.5) * (1 - 0.58 * k ** 8) - 0.041 * k ** 8, d)
  }
  panel(black, 80, 5, (u, v) => lamp(u, v))
  panel(red, 80, 4, (u, v) => lamp(u, 0.28 + 0.665 * v, 0.01))
  panel(tail, 80, 3, (u, v) => lamp(u, 0.673 + 0.2 * v, 0.013))
  panel(glow, 80, 3, (u, v) => lamp(u, 0.773 + (v - 0.5) * 1.54, 0.018))
  for (const s of both) {
    panel(brakeLens, 24, 2, (u, v) => lamp(0.5 + s * (0.314 + 0.172 * u), 0.366 + 0.22 * v, 0.014))
    panel(reverse, 12, 2, (u, v) => lamp(0.5 + s * (0.334 + 0.072 * u), 0.1 + 0.123 * v, 0.014))
    seam((u) => back(s * (0.55 + 0.221 * u), 0.428 - 0.035 * u, 0.004), red, 0.012)
    seam((u) => back(s * (0.59 + 0.16 * u), 0.431 - 0.035 * u, 0.014), brakeLens, 0.005)
  }
  const label = (
    text: string,
    font: string,
    fill: string,
    w: number,
    h: number,
    y: number,
    layer: number,
  ) => {
    const badge = paintedLabel(1024, 148, (c) => {
      c.font = font
      c.textAlign = 'center'
      c.fillStyle = fill
      c.textBaseline = 'middle'
      if (text === 'PORSCHE') text.split('').forEach((ch, i) => c.fillText(ch, 87 + 142 * i, 82, 124))
      else {
        c.strokeStyle = '#ced3d7'
        c.lineWidth = 6
        c.strokeText(text, 512, 77, 1018)
        c.fillText(text, 512, 77, 1018)
      }
    })
    badge.side = T.DoubleSide
    panel(badge, 26, 2, (u, v) => back(w * (u - 0.5), y + (v - 0.5) * h, layer))
  }
  label('PORSCHE', '900 124px Arial', '#e2e5e3', 0.576, 0.036, 0.687, 0.015)
  label('911 Carrera', 'italic bold 130px Georgia', '#111315', 0.358, 0.056, 0.593, 0.004)
  const vent = (u: number, v: number, h = 0.0): P => {
    const x = (u - 0.5) * (1.064 + 0.046 * v),
      z = 1.545 + 0.446 * v - 0.042 * x * x
    return [x, deck(z) + 0.012 + 0.042 * (1 - v) ** 3 - 0.043 * x * x + h, z]
  }
  panel(black, 26, 10, (u, v) => vent(u, v))
  for (const side of [0, 1])
    panel(silver, 22, 5, (u, v) => {
      const [x, y, z] = vent(side, u, 0.012)
      return [x + (2 * side - 1) * v * 0.071, y - 0.069 * v * v, z]
    })
  // Five raised ribs either side of the central brake light on the 992.2.
  for (const s of both) {
    for (let j = 0; j < 5; j++) {
      const u = 0.5 + s * (0.092 + j * 0.088)
      panel(graphite, 6, 10, (a, b) => vent(u + 0.036 * (a - 0.5), b, 0.004 + 0.021 * sin(PI * a)))
      seam((v) => vent(u - 0.004, v, 0.024), gunmetal, 0.0026, 10)
    }
    panel(brakeLens, 4, 8, (a, b) => vent(0.5 + s * (0.007 + 0.012 * a), b, 0.014 + 0.003 * sin(PI * a)))
    seam((v) => vent(0.5 + s * 0.013, v, 0.018), stop, 0.0024, 8)
  }
  for (let j = 1; j < 23; j++) seam((u) => vent(u, j / 23, 0.002), graphite, 0.002, 8)
  // Spoiler and twin support arms. All parts retract into the sloped deck.
  const wing = new T.Group(),
    spoiler = batch(wing)
  body.add(wing)
  const lip = (u: number, v: number): P => {
    const k = 2 * u - 1
    return [
      (0.597 + 0.02 * sin(PI * v)) * k,
      deck(2.004 + 0.181 * v) + 0.006 - 0.032 * k * k - 0.007 * k ** 6 + 0.007 * sin(PI * v) + 0.004 * v,
      2.004 + 0.181 * v - (0.044 + 0.094 * v) * k ** 4,
    ]
  }
  spoiler.panel(silver, 48, 12, lip)
  for (const v of [0, 1])
    spoiler.line(
      black,
      samples(48, (u) => lip(u, v)),
      0.003,
      48,
    )
  for (const v of [0, 1])
    spoiler.panel(silver, 48, 2, (u, t) => {
      const [x, y, z] = lip(u, v)
      return [x, y - t * 0.025, z]
    })
  for (const u of [0, 1])
    spoiler.panel(silver, 12, 2, (v, t) => {
      const [x, y, z] = lip(u, v)
      return [x, y - t * 0.025, z]
    })
  for (const s of both)
    spoiler.block(black, [0.047, 0.165, 0.093], [s * 0.358, 0.746, 2.077], 0.008, [-0.13, 0, 0])
  spoiler.finish()
  for (const s of both) seam((u) => vent(0.5 + 0.5 * s, u, 0.009), silver, 0.013)
  seam((u) => vent(u, 1, 0.006), black, 0.006)
  panel(graphite, 50, 10, (u, v) => {
    const k = 2 * u - 1
    return back(k * 0.805, 0.151 + v * (0.24 - 0.107 * k ** 8), 0.007)
  })
  for (const s of both) {
    const tip = (a: number, v: number): P =>
      back(
        s * (0.525 + 0.108 * Math.sign(cos(a)) * abs(cos(a)) ** 0.56 * v),
        0.273 + 0.062 * Math.sign(sin(a)) * abs(sin(a)) ** 0.61 * v,
        0.033,
      )
    panel(black, 36, 3, (u, v) => tip(2 * PI * u, v))
    seam((t) => tip(t * PI * 2, 1), chrome, 0.009, 44)
    seam((t) => tip(t * PI * 2, 0.81), gunmetal, 0.004, 44)
    for (let j = 0; j < 4; j++)
      seam((t) => back(s * (0.303 + 0.02 * j + 0.017 * t), 0.162 + 0.145 * t, 0.022), black, 0.008, 5)
  }
  const optic = new T.MeshPhysicalMaterial({
    color: 0xb6d4ea,
    roughness: 0.084,
    metalness: 0.33,
    transparent: true,
    opacity: 0.19,
    clearcoat: 1,
    side: T.DoubleSide,
  })
  // Nose intakes and fluted front splitter.
  const nose = (x: number, y: number, d = 0.009) => onSkin(-1, x, y, d)
  panel(black, 50, 6, (u, v) => nose((u - 0.5) * (0.866 - 0.095 * v), 0.164 + 0.223 * v))
  for (const s of both) {
    const inlet = (u: number, v: number, d = 0.01) =>
      nose(
        s * (0.435 + 0.335 * u + 0.013 * v + 0.016 * (2 * u - 1) * sin(PI * v)),
        0.197 + 0.041 * u ** 4 + 0.22 * v * (1 - 0.222 * u ** 6) + 0.013 * (2 * u - 1) ** 8 * (1 - 2 * v),
        d,
      )
    panel(black, 30, 7, (u, v) => inlet(u, v))
    for (let j = 0; j < 4; j++) seam((u) => inlet(u, 0.14 + j * 0.209, 0.019), graphite, 0.011, 24)
    for (let j = 0; j < 3; j++) seam((t) => inlet(0.28 + j * 0.257, t, 0.014), gunmetal, 0.004, 6)
    seam((u) => inlet(u, 1, 0.015), graphite, 0.006)
    for (const edge of [0, 1]) seam((u) => inlet(edge, u, 0.012), black, 0.006, 14)
    seam((u) => nose(0.794 * s * u, 0.149 + 0.029 * u ** 5, 0.005), graphite, 0.013)
    // Elliptic glass and four quadrant matrix daytime running lights.
    const lens = (x: number, y: number, d: number): P => [
      s * (0.623 + 0.153 * x),
      0.661 + 0.125 * y + 0.618 * d,
      -1.974 + 0.128 * y + 0.059 * x - 0.777 * d,
    ]
    const disk = (m: T.Material, r: number, d: number) => {
      panel(m, 42, 7, (u, v) =>
        lens(r * v * cos(2 * PI * u), r * v * sin(2 * PI * u), d + 0.018 * (1 - v * v)),
      )
    }
    panel(silver, 48, 8, (u, v) => {
      const a = 2 * PI * u
      const [x, y, z] = lens((1 + 0.087 * sin(PI * v)) * cos(a), (1 + 0.08 * sin(PI * v)) * sin(a), 0.007)
      return [x, y - 0.084 * v ** 2, z + 0.404 * v]
    })
    disk(silver, 1.048, -0.003)
    disk(black, 1, 0.009)
    panel(optic, 44, 9, (u, v) => lens(v * cos(PI * 2 * u), v * sin(PI * 2 * u), 0.022 + 0.045 * (1 - v * v)))
    seam((u) => lens(cos(2 * PI * u), sin(2 * PI * u), 0.017), graphite, 0.008, 48)
    seam((u) => lens(0.87 * cos(2 * PI * u), 0.87 * sin(2 * PI * u), 0.019), chrome, 0.0037, 48)
    for (const i of both)
      for (const j of both) {
        panel(gunmetal, 16, 2, (u, v) =>
          lens(i * 0.37 + 0.215 * v * cos(PI * 2 * u), j * 0.35 + 0.176 * v * sin(PI * 2 * u), 0.032),
        )
        seam((u) => lens(i * (0.194 + 0.344 * u), j * (0.483 - 0.071 * u), 0.043), head, 0.009, 7)
      }
    seam((u) => lens(0.23 * cos(2 * PI * u), 0.23 * sin(2 * PI * u), 0.035), chrome, 0.004, 25)
    seam((u) => section(-2.082 + 1.16 * u, s, 18), black, 0.0028)
    for (const j of [0.38, 0.73]) {
      const [x, y, z] = nose(j * s, 0.459, 0.002)
      add(graphite, new T.TorusGeometry(0.011, 0.0019, 5, 18).rotateY(-s * 0.22).translate(x, y, z))
    }
    seam(
      (u) => back(s * (0.315 + 0.452 * u), 0.39 + 0.012 * sin(u * PI) - 0.032 * u ** 4, 0.008),
      graphite,
      0.003,
    )
    seam(
      (u) => back(s * (0.323 + 0.442 * u), 0.398 + 0.012 * sin(u * PI) - 0.032 * u ** 4, 0.011),
      silver,
      0.007,
    )
    seam((u) => back(0.794 * s * u, 0.75 + 0.008 * sin(u * PI) - 0.059 * u ** 5, 0.001), graphite, 0.0025)
    for (const j of [0.358, 0.694]) {
      const [x, y, z] = back(j * s, 0.48, 0.003)
      add(graphite, new T.TorusGeometry(0.011, 0.0019, 5, 18).rotateY(s * 0.22).translate(x, y, z))
    }
  }
  // Enamel bonnet shield and recessed wheel centres.
  const shield = paintedLabel(160, 200, (c) => {
    c.beginPath()
    c.moveTo(6, 14)
    c.quadraticCurveTo(80, -4, 154, 14)
    c.lineTo(147, 109)
    c.quadraticCurveTo(139, 174, 80, 195)
    c.quadraticCurveTo(16, 171, 13, 109)
    c.closePath()
    c.strokeStyle = '#261901'
    c.lineWidth = 8
    c.stroke()
    c.clip()
    c.fillStyle = '#dda83a'
    c.fillRect(0, 0, 160, 200)
    c.fillStyle = '#100b08'
    c.font = 'bold 23px Arial'
    c.textAlign = 'center'
    c.fillText('PORSCHE', 80, 35, 131)
    for (let j = 0; j < 4; j++)
      for (const i of [0, 1]) {
        c.fillStyle = j % 2 ? '#a1180b' : '#0e0804'
        c.fillRect(79 * i, 38 + 19 * j + 72 * (1 - i), 81, 19)
        c.fillStyle = '#130b06'
        c.fillRect(79 * (1 - i), 40 + 19 * j + 72 * (1 - i), 81, 6)
      }
    c.fillStyle = '#e4ac3c'
    c.beginPath()
    c.ellipse(80, 111, 35, 46, 0, 0, PI * 2)
    c.fill()
    c.fillStyle = '#080400'
    c.fill(
      new Path2D(
        'M60 123L67 107L64 90L53 91L64 76L76 79L91 106L102 106L109 90L108 117L99 124L102 144L93 142L86 124L79 126L70 141L64 141L77 116Z',
      ),
    )
  })
  shield.side = T.DoubleSide
  panel(shield, 6, 9, (u, v) => {
    const z = -2.129 + 0.085 * v,
      p = section(z, 1, 22)
    return [(0.5 - u) * 0.071, p[1] + 0.004, p[2]]
  })
  for (const s of both) {
    seam((u) => [s * (0.046 + 0.497 * u), 0.799 + 0.033 * (1 - u * u), -0.911 + 0.05 * u], black, 0.006, 12)
  }
  // Turkish 520 × 110 mm registration, drawn locally for both bumpers.
  const plate = paintedLabel(1040, 220, (ctx) => {
    ctx.fillStyle = '#e2e5df'
    ctx.fillRect(0, 0, 1040, 220)
    ctx.fillStyle = '#0c3b98'
    ctx.fillRect(0, 0, 90, 220)
    ctx.fillStyle = 'white'
    ctx.font = 'bold 45px Arial'
    ctx.fillText('TR', 14, 181)
    ctx.fillStyle = '#121418'
    ctx.font = 'bold 178px Arial'
    ctx.textAlign = 'center'
    ctx.fillText('54 YL 911', 561, 176, 886)
    ctx.strokeStyle = '#121418'
    ctx.lineWidth = 15
    ctx.strokeRect(0, 0, 1040, 220)
    for (const x of [114, 995]) {
      ctx.beginPath()
      ctx.arc(x, 110, 7, 0, 2 * PI)
      ctx.fill()
    }
  })
  for (const end of both) {
    const y = end > 0 ? 0.478 : 0.319,
      z = end > 0 ? 2.301 : -2.241
    block(graphite, [0.541, 0.131, 0.043], [0, y, z - end * 0.023], 0.01)
    add(plate, new T.PlaneGeometry(0.52, 0.11).rotateY(end > 0 ? 0 : PI).translate(0, y, z))
  }
  finish()
  const wheels: T.Group[] = []
  for (const axle of both)
    for (const s of both) {
      const rearWheel = axle > 0,
        r = rearWheel ? 0.357 : 0.335,
        width = rearWheel ? 0.147 : 0.117,
        rim = rearWheel ? 0.254 : 0.241
      const group = new T.Group(),
        w = batch(group)
      const hub = (m: T.Material, r: number, d: number, x: number) =>
        w.add(m, new T.CylinderGeometry(r, r, d, 44).rotateZ(PI / 2).translate(x * s, 0, 0))
      const ring = (m: T.Material, r: number, d: number, x: number) =>
        w.add(m, new T.TorusGeometry(r, d, 5, 48).rotateY(PI / 2).translate(x * s, 0, 0))
      const profile = [
        [-1, rim],
        [-1, r - 0.046],
        [-0.91, r - 0.013],
        [-0.77, r],
        [0.77, r],
        [0.91, r - 0.013],
        [1, r - 0.046],
        [1, rim],
      ]
      w.panel(rubber, 54, 7, (u, v) => {
        const [x, y] = profile[Math.round(v * 7)]
        return [x * s * width, y * cos(PI * 2 * u), y * sin(PI * 2 * u)]
      })
      hub(black, rim, 0.144, width - 0.119)
      hub(gunmetal, 0.167, 0.009, width - 0.035)
      ring(graphite, 0.129, 0.003, width - 0.03)
      for (let j = 0; j < 54; j++) {
        const a = (PI * 2 * j) / 54,
          rad = 0.133 + 0.012 * (j % 3)
        w.add(
          black,
          new T.CircleGeometry(0.0045, 5)
            .rotateY((s * PI) / 2)
            .translate(s * (width - 0.029), rad * cos(a), rad * sin(a)),
        )
      }
      ring(chrome, rim, 0.007, width)
      ring(graphite, rim - 0.013, 0.009, width - 0.008)
      ring(rubber, r - 0.053, 0.002, width)
      for (const f of [-0.58, -0.196, 0.196, 0.58]) ring(black, r - 0.003, 0.003, f * width)
      for (let j = 0; j < 5; j++) {
        const a = j * PI * 0.4
        for (const dir of both) {
          const spoke = (u: number, v: number): P => {
            const y = mix(0.038, rim - 0.006, u)
            const b = a + dir * (0.179 + 0.156 * u ** 2) + ((v - 0.5) * (0.029 - 0.006 * u)) / y
            return [s * (width - 0.024 + 0.032 * sin(PI * u * 0.666) - 0.006 * v), y * cos(b), y * sin(b)]
          }
          w.panel(chrome, 9, 2, spoke)
          for (const i of [0, 1])
            w.panel(graphite, 9, 1, (u, v) => {
              const [x, y, z] = spoke(u, i)
              return [x - s * 0.02 * v, y, z]
            })
        }
        w.add(
          black,
          new T.CylinderGeometry(0.009, 0.009, 0.01, 6)
            .rotateZ(PI / 2)
            .translate(s * (width - 0.006), 0.049 * cos(a), 0.049 * sin(a)),
        )
      }
      hub(gunmetal, 0.065, 0.024, width - 0.017)
      hub(black, 0.034, 0.005, width - 0.003)
      ring(chrome, 0.033, 0.002, width)
      w.add(
        shield,
        new T.PlaneGeometry(0.041, 0.051).rotateY((s * PI) / 2).translate(s * (width + 0.001), 0, 0),
      )
      w.finish()
      group.position.set(s * (rearWheel ? 0.7755 : 0.7915), r, 1.225 * axle)
      wheels.push(group)
      root.add(group)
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
      body.rotation.x = state.longitudinalG * 0.015
      body.rotation.z = state.lateralG * 0.02
      const deploy = ease(((state.speed ?? 0) - 23) / 6)
      wing.position.y += (deploy * 0.114 - wing.position.y) * (1 - Math.exp(-4 * _dt))
      for (const w of wheels) {
        w.rotation.set(-state.travel / w.position.y, w.position.z < 0 ? -state.steering : 0, 0, 'YXZ')
      }
      const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
      tail.color.setHex(braking ? 0xff423c : 0xf31119)
      glow.opacity = braking ? 0.82 : 0.4
      spill.opacity = braking ? 0.35 : 0.055
      brakingLight.value = braking ? 1 : 0
      brakeLens.color.setHex(braking ? 0xff2723 : 0x560408)
      stop.color.setHex(braking ? 0xff9e58 : 0xff4741)
      reverse.color.setHex(state.gear < 0 ? 0xffffff : 0x767678)
    },
  }
}
