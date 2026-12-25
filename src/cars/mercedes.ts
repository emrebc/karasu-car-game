import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drive, Controls } from '../drive.ts'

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

  // The sill rises behind the tyre, and the corners tuck inward below the
  // broadest band of each bumper. Carry trim, light pods and sensors along
  // the same cross-sections, including their inverse-transpose normals.
  function rollUnder(g: T.BufferGeometry) {
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    const n = new T.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      if (abs(z) <= 1.79 || y >= 0.55) continue
      const l = ramp((abs(z) - 1.79) / 0.42),
        h = ramp((0.55 - y) / 0.41)
      const lift = l * l * (3 - 2 * l) * h * h
      const dy = (-2 * h * l * l * (3 - 2 * l)) / 0.41
      const dz = (Math.sign(z) * 6 * l * (1 - l) * h * h) / 0.42
      const taper = z > 0 ? 0.057 : 0.054
      const rise = z > 0 ? 0.036 : 0.029
      const a = 1 - taper * lift,
        b = -taper * x * dy,
        c = -taper * x * dz,
        d = 1 + rise * dy,
        e = rise * dz
      pos.setXYZ(i, x * a, y + rise * lift, z)
      n.set(normal.getX(i) / a, normal.getY(i), normal.getZ(i))
      n.y = (n.y - n.x * b) / d
      n.z -= n.x * c + n.y * e
      n.normalize()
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
        if (container === body) rollUnder(geometry)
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
  root.name = 'Mercedes-Benz C 200 • W205'
  body.name = 'W205 • Selenite Grey'
  const mat = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const silver = new T.MeshPhysicalMaterial({
    name: 'bodyPaint',
    color: 0x858a91,
    roughness: 0.204,
    metalness: 0.68,
    clearcoat: 1,
    clearcoatRoughness: 0.075,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x112128,
    metalness: 0.42,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.89,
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
      float film=rearSpray*(.06+.13*smoothstep(.74,.97,dust));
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
      if(carP.z>.956 && abs(carP.x)<.7){
        vec2 edge=min(panelCoord,1.-panelCoord);
        float border=smoothstep(.005,.04,min(edge.x,edge.y));
        float defrost=abs(fract(panelCoord.y*11.5)-.5);
        float width=max(.019,fwidth(panelCoord.y)*5.75);
        float wire=(1.-smoothstep(0.,width,defrost))*.014/width;
        outgoingLight=mix(outgoingLight,vec3(.14,.084,.06),wire*border);
        outgoingLight=mix(vec3(.006,.008,.01),outgoingLight,border);
        diffuseColor.a=mix(1.,diffuseColor.a,border);
        // The high-level stop light is behind tinted glass. Reintroduce its
        // projected luminance here, after the environment reflections.
        vec2 lens=abs(panelCoord-vec2(.5,.884));
        float bar=(1.-smoothstep(.115,.121,lens.x))*(1.-smoothstep(.011,.022,lens.y));
        float bleed=exp(-lens.y*39.)*(1.-smoothstep(.104,.155,lens.x));
        outgoingLight+=vec3(1.,.011,.005)*(bar*2.4+bleed*.67)*brakingLight;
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
  splash.position.set(0, 0.035, 2.66)
  root.add(splash)
  // W205 saloon. Metres, origin at midpoint of 2840 mm wheelbase.
  // The body lines are hand lofted. The signed longitudinal parameter
  // only differs from Z at the rolled corners of each bumper.
  const samples = (n: number, fn: (u: number) => P) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
  // Leave room for the front star, bumper sensors and brightwork.
  const front = -2.171,
    rear = 2.476
  const fender = (z: number) => Math.exp(-(((abs(z) - 1.42) / 0.46) ** 2))
  const ease = (n: number) => ramp(n) ** 2 * (3 - 2 * ramp(n))
  // Plan view pinches behind the rear axle and between the wheel housings.
  const width = (z: number) =>
    0.867 + 0.035 * fender(z) - (z < 0 ? 0.067 : 0.051) * (z / (z < 0 ? front : rear)) ** 8
  const deck = (z: number) =>
    0.906 +
    0.05 * z -
    0.048 * max(0, -z - 1.31) ** 2 -
    0.132 * max(0, z - 1.9) ** 2 +
    0.017 * Math.exp(-(((z - 2.391) / 0.084) ** 2))
  const bent = (z: number, x: number) =>
    z - Math.sign(z) * (z / (z < 0 ? front : rear)) ** 6 * (0.11 * x * x + 0.164 * x ** 10)
  function face(s: number, x: number, y: number) {
    const z = s < 0 ? front : rear,
      k = x / (width(z) * lower(y))
    const drop =
      s > 0
        ? 0.062 * ease((y - 0.465) / 0.161) +
          0.084 * ramp((0.427 - y) / 0.269) ** 1.65 +
          0.024 * ease((y - 0.827) / 0.16)
        : 0.074 * ease((y - 0.574) / 0.196) + 0.057 * ramp((0.363 - y) / 0.21) ** 1.6
    const recess =
      s > 0
        ? 0.051 *
          ease((0.526 - abs(x) - 0.123 * ramp((0.805 - y) / 0.24)) / 0.119) *
          ease((y - 0.562) / 0.067) *
          ease((0.832 - y) / 0.04)
        : 0
    return bent(z, k) - s * (drop * max(0, 1 - k ** 8) + recess)
  }
  const lower = (y: number) => 1 - 0.082 * ramp((0.48 - y) / 0.32) ** 2 - 0.054 * ramp((y - 0.52) / 0.44) ** 2
  const arch = (z: number) => {
    const d = abs(abs(z) - 1.42)
    return d < 0.364 ? 0.33 + sqrt(0.364 ** 2 - d * d) : mix(0.33, 0.158, ramp((d - 0.364) * 50))
  }
  function shell(z: number, s: number, t: number): P {
    const h = deck(z),
      low = arch(z),
      f = fender(z),
      w = width(z)
    // Two overlapping sweeps, one descending from the front wheel arch
    // and a lower swage rising from the sill into the rear haunch.
    const mid = 1 - ease((abs(z) - 0.61) / 0.63)
    const crease = 0.736 - 0.051 * z - 0.012 * z * z
    const [k, y] = [
      [0.958 - 0.051 * mid, low],
      [0.989 - 0.041 * mid, low + 0.007],
      [0.999 - 0.035 * mid, low + 0.016],
      [1 - 0.029 * mid, max(low + 0.023, 0.218)],
      [0.993 - 0.001 * mid, max(low + 0.03, 0.296 + 0.063 * z)],
      [0.978 - 0.005 * mid, max(low + 0.038, 0.389 + 0.066 * z)],
      [0.985 - 0.008 * mid, max(low + 0.046, crease - 0.126)],
      [0.996, max(low + 0.052, min(h - 0.11, crease - 0.023))],
      [1, max(low + 0.059, min(h - 0.098, crease))],
      [0.996 - 0.004 * mid, max(low + 0.067, min(h - 0.08, crease + 0.022))],
      [0.981, max(low + 0.073, h - 0.102 - 0.026 * min(0, z))],
      [0.958, h - 0.055 + 0.012 * f],
      [0.923, h - 0.026],
      [0.889, h - 0.012],
      [0.832, h - 0.009],
      [0.758, h - 0.015],
      [0.665, h - 0.013],
      [0.555, h - 0.005],
      [0.441, h + 0.005],
      [0.411, h + 0.011],
      [0.32, h + 0.013],
      [0.126, h + 0.017],
      [0, h + 0.018],
    ][t]
    const b = z < 0 ? front : rear
    const end = (z / b) ** 11
    const X = mix(k, 1, end * ramp((13 - t) / 4))
    const crest = h + 0.018 - (z < 0 ? 0.068 : 0.111) * X ** 6
    const Y =
      mix(
        y,
        t < 9
          ? mix(0.158, h - (z < 0 ? 0.05 : 0.093), [0, 0.01, 0.02, 0.084, 0.16, 0.24, 0.51, 0.68, 0.86][t])
          : crest,
        end,
      ) +
      0.008 * f * sin(PI * ramp((t - 11) / 11))
    // Carry the lower bumper radius around onto the quarter panel before
    // the corner. A late transition here creates a dent below the tail lamp.
    const bumper = ease((abs(z) - 1.77) / (abs(b) - 1.77))
    const x = X * w * mix(1, lower(Y), bumper)
    const Z = bent(z, X) + (face(Math.sign(b), X * width(b) * lower(Y), Y) - bent(b, X)) * end
    return [s * x, Y, Z]
  }
  for (const s of both) {
    panel(silver, 176, 13, (u, v) => shell(mix(front, rear, u), s, Math.round(13 * v)))
    for (const [a, b, m] of [
      [front, -0.971, silver],
      [-0.971, 1.674, black],
      [1.674, rear, silver],
    ] as const)
      panel(m, m === black ? 10 : 37, 9, (u, v) => shell(mix(a, b, u), s, 13 + Math.round(9 * v)))
    panel(black, 176, 1, (u, v) => {
      const [x, y, z] = shell(mix(front, rear, u), s, 0)
      return [x * (1 - v * 0.48), y - v * 0.029, z]
    })
    for (const axle of both) {
      const z = axle * 1.42
      panel(silver, 40, 3, (u, v) => {
        const a = PI * u,
          d = z + (0.365 + 0.033 * v) * cos(a)
        return [s * (width(d) + 0.002 - 0.014 * v * v), 0.33 + (0.364 + 0.033 * v) * sin(a), bent(d, 1)]
      })
      line(
        black,
        samples(28, (u) => {
          const d = z + 0.364 * cos(u * PI)
          return [s * (width(d) - 0.012), 0.329 + 0.363 * sin(u * PI), bent(d, 1)]
        }),
        0.006,
        34,
      )
    }
    // Four door skins with independent contours and recessed pulls.
    const seam = (points: number[][]) => {
      const p = points.map(([t, z]) => {
        const [x, y, d] = shell(z, s, t)
        return [x + 0.0019 * s, y, d] as P
      })
      line(
        black,
        p.flatMap((a, i) =>
          i ? [...samples(4, (j) => a.map((x, k) => mix(p[i - 1][k], x, j)) as P).slice(1)] : [a],
        ),
        0.00255,
        p.length * 5,
        4,
      )
    }
    for (const z of [-0.867, 0.237]) {
      seam(
        Array.from({ length: 14 }, (_, i) => [i, z - 0.038 * sin((PI * i) / 13) + 0.052 * ramp(1 - i / 4)]),
      )
    }
    seam([
      [1, 1.035],
      [3, 1.037],
      [4, 1.039],
      [5, 1.039],
      [6, 1.052],
      [7, 1.116],
      [8, 1.176],
      [9, 1.192],
      [10, 1.28],
      [11, 1.335],
      [12, 1.37],
      [13, 1.38],
    ])
    const flank = (y: number, z: number, off: number): P => {
      let a = shell(z, s, 0)
      for (let i = 1; i <= 13; i++) {
        const b = shell(z, s, i)
        if (b[1] >= y) {
          const t = ramp((y - a[1]) / max(0.0001, b[1] - a[1]))
          return [mix(a[0], b[0], t) + s * off, y, mix(a[2], b[2], t)]
        }
        a = b
      }
      return a
    }
    line(
      graphite,
      samples(18, (u) => flank(0.536 + 0.172 * u ** 4, 1.74 + 0.403 * u, 0.0014)),
      0.0023,
      24,
    )
    if (s > 0)
      line(
        graphite,
        samples(26, (u) => flank(0.812 + 0.072 * sin(u * 2 * PI), 1.641 + 0.074 * cos(u * 2 * PI), 0.0015)),
        0.0026,
        30,
      )
    for (const z of [0.046, 1.026]) {
      const [x, y] = shell(z, s, 10)
      block(graphite, [0.025, 0.046, 0.153], [x, y + 0.007, z], 0.013)
      block(silver, [0.043, 0.034, 0.184], [x + 0.017 * s, y + 0.011, z], 0.015)
      block(chrome, [0.018, 0.011, 0.16], [x + 0.036 * s, y + 0.018, z], 0.006)
    }
    line(
      chrome,
      samples(13, (u) => {
        const [x, y, z] = shell(mix(-1, 1, u), s, 3)
        return [x + s * 0.008, y + 0.008, z]
      }),
      0.008,
    )
    block(black, [0.084, 0.029, 2.06], [0.775 * s, 0.155, 0])
    // The closures share the shoulder section at each outer corner.
    const z = s < 0 ? front : rear
    panel(silver, 96, 64, (u, v) => {
      const k = 2 * u - 1,
        y = mix(0.158, deck(z) + 0.018 - (z < 0 ? 0.068 : 0.111) * k ** 6, v)
      const x = k * width(z) * lower(y)
      return [x, y, face(s, x, y)]
    })
  }
  block(black, [1.503, 0.31, 4.09], [0, 0.306, 0.152], 0.079)

  // Long cabin with a low leading edge and a rounded C-pillar. The side
  // glazing and the screens meet along the very same sampled edges.
  const roof = (u: number, k: number): P => [
    k * (0.557 + 0.074 * sin(PI * u)),
    1.442 - 0.081 * (2 * u - 1) ** 2 - 0.056 * k * k - 0.009 * k ** 6,
    -0.289 + 1.31 * u,
  ]
  panel(silver, 36, 28, (u, v) => roof(v, 2 * u - 1))
  const pane = (end: number, t: number, k: number): P => {
    const [x, y, z] = roof(end, k)
    const d = end ? 1.829 - 0.043 * k * k : -1.061 + 0.17 * k * k
    return [
      mix(x, k * (end ? 0.747 : 0.767), t) + k * (end ? 0.038 : 0.031) * sin(t * PI),
      mix(y, deck(d) + 0.003 - 0.018 * k * k, t) + (end ? 0.043 : 0.069) * sin(PI * t),
      mix(z, d, t),
    ]
  }
  for (const end of [0, 1]) {
    panel(glass, 34, 15, (u, v) => pane(end, v, (2 * u - 1) * (end ? 0.921 : 0.974)))
    for (const v of [0, 1])
      line(
        black,
        samples(21, (u) => pane(end, v, 2 * u - 1)),
        0.008,
        30,
      )
    panel(silver, 32, 3, (u, v) => {
      const k = 2 * u - 1,
        [x, y, z] = pane(end, 1, k)
      return [x, y + 0.001 - 0.032 * v, z + (end ? 1 : -1) * v * 0.05]
    })
    for (const s of both) {
      panel(silver, 7, 15, (u, v) => {
        const [x, y, z] = pane(end, v, s * mix(end ? 0.917 : 0.969, 1, u))
        return [x, y + 0.008 * sin(u * PI), z]
      })
      line(
        black,
        samples(12, (v) => pane(end, v, s * (end ? 0.922 : 0.974))),
        0.006,
      )
    }
  }
  for (const s of both) {
    const side = (u: number, v: number, off = 0): P => {
      const a = pane(0, v, s),
        b = pane(1, v, s)
      return [
        mix(a[0], b[0], u) + s * ((0.074 - 0.04 * v) * sin(PI * u) + off),
        mix(a[1], b[1], u) + 0.081 * (1 - v) * 4 * u * (1 - u),
        mix(a[2], b[2], u),
      ]
    }
    const left = (v: number) => 0.039 - 0.016 * v + 0.045 * (1 - v) ** 6
    const right = (v: number) => 0.804 + 0.103 * sin(PI * v) - 0.094 * (1 - v) ** 5
    const window = (u: number, v: number, off = 0) => side(mix(left(v), right(v), u), v, off)
    panel(glass, 28, 10, (u, v) => window(u, v))
    for (const s2 of both)
      panel(silver, 10, 14, (u, v) => side(s2 < 0 ? u * left(v) : mix(right(v), 1, u), v))
    panel(silver, 28, 4, (u, v) => window(u, v * 0.093, 0.003))
    panel(silver, 28, 4, (u, v) => window(u, 0.967 + v * 0.033, 0.003))
    for (const d of [0.09, 0.965]) {
      line(
        black,
        samples(25, (u) => window(u, d, 0.003)),
        0.015,
        32,
      )
      line(
        chrome,
        samples(25, (u) => window(u, d, 0.014)),
        0.007,
        32,
      )
    }
    for (const u of [0, 1]) {
      line(
        black,
        samples(20, (v) => window(u, 0.09 + 0.875 * v, 0.003)),
        0.015,
        24,
      )
      line(
        chrome,
        samples(20, (v) => window(u, 0.09 + 0.875 * v, 0.014)),
        0.007,
        24,
      )
    }
    for (const [u, w] of [
      [0.401, 0.053],
      [0.729, 0.012],
    ]) {
      panel(black, 4, 16, (a, b) => side(u + ((2 * a - 1) * w) / (1 + b), 0.089 + b * 0.877, 0.009))
      line(
        graphite,
        samples(9, (v) => side(u, 0.106 + 0.843 * v, 0.012)),
        0.003,
      )
    }
    line(
      silver,
      samples(17, (u) => side(u, 0)),
      0.011,
    )
    line(
      graphite,
      samples(24, (u) => roof(u, s * 0.919)),
      0.003,
      26,
    )
    line(
      black,
      samples(14, (u) => side(u, 0.998)),
      0.004,
    )
    panel(silver, 18, 2, (u, v) => {
      const [x, y, z] = side(0.78 + 0.22 * u, 1)
      return [x + s * 0.06 * v, y + 0.001 - 0.02 * v, z]
    })
    // Front and rear head restraints, parcel shelf and mirror repeaters.
    for (const z of [0.32, 1.213]) {
      block(graphite, [0.49, 0.48, 0.174], [s * 0.368, 0.801, z], 0.059, [0.174, 0, 0])
      block(black, [0.23, 0.173, 0.147], [s * 0.368, z > 1 ? 1.053 : 1.11, z + 0.066], 0.059)
    }
    block(black, [0.192, 0.042, 0.077], [0.823 * s, 0.92, -0.69], 0.016, [0, -s * 0.34, s * 0.33])
    block(graphite, [0.204, 0.097, 0.129], [0.901 * s, 0.97, -0.64], 0.046, [0, -s * 0.28, 0])
    block(silver, [0.209, 0.077, 0.137], [0.901 * s, 0.997, -0.641], 0.038, [0, -s * 0.28, 0])
    add(
      gunmetal,
      new T.SphereGeometry(1, 16, 8)
        .scale(0.088, 0.044, 0.008)
        .rotateY(-s * 0.28)
        .translate(0.89 * s, 0.978, -0.573),
    )
    line(
      graphite,
      samples(24, (u) => [
        0.89 * s + 0.089 * cos(2 * PI * u),
        0.978 + 0.045 * sin(2 * PI * u),
        -0.573 + 0.026 * s * cos(2 * PI * u),
      ]),
      0.004,
      26,
    )
    block(chrome, [0.164, 0.012, 0.018], [0.915 * s, 0.973, -0.7], 0.005, [0, -s * 0.28, 0])
    // Radiused bonnet and boot lid seams, tucked into the shoulder.
    for (const end of [front, rear]) {
      line(
        black,
        samples(24, (u) => {
          const [x, y, z] = shell(mix(end, end > 0 ? 1.749 : -0.905, u), s, end > 0 ? 15 : 16)
          return [x, y + 0.001, z]
        }),
        0.0027,
        34,
        4,
      )
    }
  }
  block(black, [1.485, 0.182, 2.53], [0, 0.742, 0.344], 0.062)
  block(black, [1.397, 0.185, 0.462], [0, 0.891, 1.543], 0.036)
  add(rubber, new T.TorusGeometry(0.163, 0.016, 7, 30).rotateX(-0.4).translate(-0.375, 0.947, -0.372))
  block(black, [0.368, 0.043, 0.12], [0, 1.013, 1.703], 0.02)
  block(brakeLens, [0.336, 0.013, 0.014], [0, 1.024, 1.766], 0.005)
  // A point on the front/rear skin extending around the corner onto
  // the flank, used by the wraparound light clusters.
  function skin(end: number, x: number, y: number, offset = 0.005): P {
    const s = Math.sign(x) || 1,
      d = end > 0 ? rear : front,
      w = width(d) * lower(y),
      over = abs(x) - w
    const normal = ramp((abs(x) - 0.59) / 0.277)
    if (over <= 0)
      return [x + s * normal * offset * 0.78, y, face(end, x, y) + end * offset * (1 - 0.35 * normal)]
    const k = d - end * over * 1.33
    let a = shell(k, s, 0)
    for (let i = 1; i <= 13; i++) {
      const b = shell(k, s, i)
      if (b[1] >= y || i === 13) {
        const t = ramp((y - a[1]) / max(0.0001, b[1] - a[1]))
        return [mix(a[0], b[0], t) + s * offset, y, mix(a[2], b[2], t) + end * offset * 0.58]
      }
      a = b
    }
    throw new Error('Outside body section')
  }
  function outline(m: T.Material, fn: (u: number, v: number) => P, r: number) {
    line(
      m,
      [
        ...samples(26, (u) => fn(u, 0)),
        ...samples(9, (v) => fn(1, v)).slice(1),
        ...samples(26, (u) => fn(1 - u, 1)).slice(1),
        ...samples(9, (v) => fn(0, 1 - v)).slice(1),
      ],
      r,
      72,
    )
  }
  function star(r: number, y: number, z: number, end: number) {
    const plane = (g: T.BufferGeometry) => g.rotateY(end > 0 ? 0 : PI).translate(0, y, z)
    add(black, plane(new T.TorusGeometry(r, 0.066 * r, 5, 38).translate(0, 0, -0.002)))
    add(chrome, plane(new T.TorusGeometry(r, 0.072 * r, 7, 46)))
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3
      for (const dir of both) {
        const pointOnStar = (u: number, v: number): P => {
          const x = 0.148 * dir * (1 - u) * v
          const h = u * 0.994 - (1 - u) * v * 0.08
          return [
            r * (x * cos(a) + h * sin(a)),
            y + r * (h * cos(a) - x * sin(a)),
            z + end * r * (0.107 - 0.091 * v) * (1 - u),
          ]
        }
        panel(chrome, 1, 1, pointOnStar)
        panel(graphite, 1, 1, (u, v) => {
          const [x, y, d] = pointOnStar(u, 1)
          return [x, y, d - end * 0.056 * r * v]
        })
      }
    }
  }
  const smoked = mat(0x26080d, 0.24, 0.17),
    clear = mat(0x989ca0, 0.42, 0.155)
  const diffuser = mat(0x1d1d1d, 0.4, 0.51)
  const ruby = new T.MeshPhysicalMaterial({
    color: 0xae0013,
    metalness: 0.38,
    roughness: 0.19,
    clearcoat: 1,
    side: T.DoubleSide,
    emissive: 0x370006,
  })
  const reflector = mat(0xc90008, 0.46, 0.19)
  const grill = mat(0x101215, 0.38, 0.35)
  const headGlass = new T.MeshPhysicalMaterial({
    color: 0x455363,
    clearcoat: 1,
    roughness: 0.085,
    metalness: 0.45,
    transparent: true,
    opacity: 0.2,
    side: T.DoubleSide,
  })
  // Boot shut line, pressed licence recess and chrome brow.
  for (const s of both) {
    const [lidX, lidY] = shell(rear, s, 15)
    const shut = [
      [0, 0.535],
      [0.269, 0.539],
      [0.393, 0.556],
      [0.462, 0.589],
      [0.488, 0.648],
      [0.574, 0.809],
      [0.589, 0.883],
      [abs(lidX), lidY],
    ]
    const path = new T.CatmullRomCurve3(shut.map(([x, y]) => point(x, y, 0)))
    line(
      black,
      samples(55, (u) => {
        const p = path.getPoint(u)
        return skin(1, s * p.x, p.y, 0.004)
      }),
      0.0035,
      55,
    )
    // Bordeaux housings with swept LED light pipes and reversing prisms.
    const lens = (u: number, v: number, depth = 0): P => {
      const x = 0.512 + 0.579 * u + 0.086 * v * (1 - u) + 0.009 * (2 * v - 1) ** 6 * (1 - u) ** 8
      const taper = (1 - u ** 4) ** 0.52
      const base = 0.614 + 0.069 * u + 0.121 * u ** 3 + 0.018 * (1 - u) ** 9
      const y = base + taper * (0.237 + 0.047 * sin(PI * u) - 0.105 * u - 0.053 * (1 - u) ** 8) * v
      return skin(1, s * x, y, depth + 0.011 * sin(PI * u) * sin(PI * v))
    }
    panel(smoked, 32, 7, (u, v) => lens(u, v, 0.008))
    outline(black, (u, v) => lens(u, v, 0.009), 0.0045)
    panel(ruby, 32, 7, (u, v) => lens(0.017 + 0.964 * u, 0.034 + 0.929 * v, 0.012))
    panel(red, 32, 4, (u, v) => lens(0.032 + 0.781 * u, 0.134 + 0.152 * v, 0.015))
    panel(clear, 34, 4, (u, v) => lens(0.04 + 0.744 * u, 0.162 + 0.08 * v, 0.018))
    for (let j = 1; j < 22; j++) {
      const u = 0.051 + j * 0.026
      line(j < 8 ? reverse : gunmetal, [lens(u, 0.167, 0.019), lens(u, 0.245, 0.019)], 0.0021, 1, 4)
    }
    for (const row of [0, 1]) {
      const v = row ? 0.791 : 0.501
      const lo = row ? 0.082 : 0.12,
        hi = row ? 0.874 : 0.768
      const channel = (u: number, t: number, depth: number) =>
        lens(mix(lo, hi, u), v + 0.049 * sin(PI * u) + t, depth)
      panel(red, 34, 3, (u, t) => channel(u, 0.17 * (t - 0.5), 0.016))
      const ribbon = (u: number, t: number, depth: number) =>
        channel(u, (t - 0.5) * (0.061 + 0.031 * sin(PI * u)) - 0.123 * (1 - u) ** 10 - 0.061 * u ** 8, depth)
      panel(tail, 38, 3, (u, t) => ribbon(u, t, 0.02))
      panel(stop, 38, 1, (u, t) => ribbon(u, 0.47 + 0.26 * t, 0.021))
      panel(glow, 29, 2, (u, t) => channel(u, (t - 0.5) * 0.438, 0.025))
      line(
        tail,
        samples(12, (t) => channel(1 - t * 0.268, -0.084 - 0.041 * sin(PI * t) - 0.061 * t, 0.021)),
        0.0045,
      )
      for (let j = 0; j < 9; j++) {
        const u = 0.123 + 0.049 * j
        line(reflector, [channel(u, -0.1, 0.017), channel(u, -0.062, 0.017)], 0.0021, 1, 4)
      }
    }
    for (const x of [0.273, 0.651, 0.775]) {
      const y = 0.434 + 0.019 * x
      const p = skin(1, x * s, y, 0.002)
      add(graphite, new T.TorusGeometry(0.011, 0.0016, 4, 14).rotateY(s * x ** 3).translate(...p))
    }
  }
  const garnish = (u: number, v: number): P => {
    const x = (2 * u - 1) * 0.649
    return skin(1, x, 0.81 + 0.043 * x * x + (0.031 - 0.012 * (x / 0.65) ** 4) * v, 0.013)
  }
  panel(chrome, 50, 4, garnish)
  line(
    black,
    samples(26, (u) => garnish(u, 0)),
    0.004,
    36,
  )
  line(
    chrome,
    samples(26, (u) => garnish(u, 1)),
    0.004,
    36,
  )
  star(0.048, 0.911, face(1, 0, 0.911) + 0.007, 1)
  const badge = paintedLabel(600, 112, (ctx) => {
    const g = ctx.createLinearGradient(0, 8, 0, 94)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.48, '#c5cbce')
    g.addColorStop(0.54, '#5c6669')
    g.addColorStop(1, '#e4e7ea')
    ctx.font = 'bold 117px Arial'
    ctx.scale(1.4, 1)
    ctx.fillStyle = '#131517'
    ctx.fillText('C 200', 5, 104)
    ctx.strokeStyle = '#e7e8e9'
    ctx.lineWidth = 2
    ctx.strokeText('C 200', 3, 95)
    ctx.fillStyle = g
    ctx.fillText('C 200', 3, 95)
  })
  badge.side = T.DoubleSide
  panel(badge, 20, 3, (u, v) => skin(1, -0.615 + 0.196 * u, 0.863 + 0.038 * v, 0.008))
  // Lower valance and the rolled trapezoidal outlets.
  const apron = (u: number, v: number): P => {
    const a = 2 * u - 1,
      x = a * (0.739 + 0.013 * v)
    return skin(1, x, 0.158 + v * (0.162 + 0.015 * a * a - 0.059 * a ** 12), 0.006)
  }
  panel(diffuser, 52, 6, apron)
  line(
    black,
    samples(46, (u) => apron(u, 1)),
    0.007,
    48,
  )
  line(
    chrome,
    samples(25, (u) =>
      skin(
        1,
        (u - 0.5) * 0.892,
        0.222 + 0.009 * cos(((2 * u - 1) * PI) / 2) - 0.012 * (2 * u - 1) ** 8,
        0.014,
      ),
    ),
    0.006,
    33,
  )
  for (const s of both) {
    const tip = (u: number, v: number): P => {
      const a = 2 * u - 1,
        x = 0.574 + 0.117 * a + 0.024 * (v - 0.5)
      const y = 0.245 + 0.008 * a + (v - 0.5) * 0.088 * (1 - 0.66 * a ** 8)
      return skin(1, x * s, y, 0.024)
    }
    panel(black, 26, 5, tip)
    outline(chrome, tip, 0.0095)
    outline(gunmetal, (u, v) => tip(0.058 + 0.884 * u, 0.15 + 0.7 * v), 0.0035)
    line(
      graphite,
      samples(12, (u) => skin(1, s * (0.48 + 0.19 * u), 0.245 + 0.008 * (2 * u - 1), 0.025)),
      0.002,
    )
  }
  // Rear bumper lip and the shadow above the diffuser.
  for (const s of both) {
    const lip = (u: number, v: number): P =>
      skin(1, s * (0.4 + 0.388 * u), 0.344 + 0.042 * u * u + v * 0.024 * Math.sin(PI * u), 0.008)
    panel(silver, 32, 4, lip)
    line(
      gunmetal,
      samples(32, (u) => lip(u, 0)),
      0.0032,
      36,
    )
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
    ctx.fillText('54 YL 054', 561, 176, 886)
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
    const y = end > 0 ? 0.713 : 0.372,
      z = end > 0 ? face(1, 0, y) + 0.018 : -2.187
    block(black, [0.55, 0.138, 0.025], [0, y, z - end * 0.017], 0.009)
    add(plate, new T.PlaneGeometry(0.52, 0.11).rotateY(end > 0 ? 0 : PI).translate(0, y, z))
  }
  // Twin louvres in a rounded chrome surround. Diamond weave behind
  // the grille is generated as a tiling texture instead of small meshes.
  const lattice = document.createElement('canvas')
  lattice.width = lattice.height = 64
  const ctx = lattice.getContext('2d')!
  ctx.fillStyle = '#040506'
  ctx.fillRect(0, 0, 64, 64)
  ctx.beginPath()
  ctx.moveTo(32, 0)
  ctx.lineTo(64, 32)
  ctx.lineTo(32, 64)
  ctx.lineTo(0, 32)
  ctx.closePath()
  ctx.strokeStyle = '#34383b'
  ctx.lineWidth = 8
  ctx.stroke()
  const weave = new T.CanvasTexture(lattice)
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(28, 8)
  weave.colorSpace = T.SRGBColorSpace
  grill.map = weave
  grill.color.setHex(0x88898b)
  function intake(u: number, v: number): P {
    const k = 2 * u - 1
    const x = k * (0.394 + 0.094 * v + 0.024 * sin(v * PI))
    return skin(-1, x, 0.443 + 0.066 * k ** 4 + v * (0.257 - 0.018 * k * k - 0.09 * k ** 8), 0.009)
  }
  panel(grill, 46, 9, intake)
  outline(chrome, intake, 0.011)
  for (const j of [0.35, 0.706]) {
    const blade = (u: number, v: number): P => {
      const [x, y, z] = intake(u, j + 0.126 * (v - 0.5))
      return [x, y, z - 0.008 - 0.009 * sin(v * PI) + 0.009 * ramp((0.163 - abs(x)) / 0.087)]
    }
    panel(chrome, 32, 5, blade)
    line(
      graphite,
      samples(24, (u) => blade(u, 0)),
      0.004,
      32,
    )
  }
  add(black, new T.CylinderGeometry(0.102, 0.102, 0.022, 48).rotateX(PI / 2).translate(0, 0.578, -2.1859))
  star(0.103, 0.578, -2.199, -1)
  const center = (u: number, v: number): P => {
    const k = 2 * u - 1
    return skin(-1, k * (0.408 - 0.11 * v), 0.187 + 0.018 * k * k + (0.146 - 0.043 * k * k) * v, 0.005)
  }
  panel(grill, 28, 4, center)
  outline(graphite, center, 0.006)
  for (const s of both) {
    const sideInlet = (u: number, v: number): P => {
      const a = u * 2 - 1
      return skin(
        -1,
        s * (0.568 + 0.151 * a + 0.024 * (1 - v)),
        0.206 + 0.026 * a ** 6 + v * (0.151 + 0.021 * a - 0.083 * a ** 6),
        0.007,
      )
    }
    panel(grill, 24, 5, sideInlet)
    panel(silver, 24, 3, (u, v) => {
      const [x, y, z] = sideInlet(u, 1)
      const d = 0.038 * v * sin(u * PI)
      return [x, y + d, z - d * 0.32 * (1 - v)]
    })
    outline(graphite, sideInlet, 0.008)
    line(
      chrome,
      samples(25, (u) => skin(-1, s * u * 0.811, 0.173 + 0.015 * u + 0.009 * cos(3 * PI * u), 0.008)),
      0.006,
    )
    // Swept daytime lights enclosing two faceted projectors.
    const lamp = (u: number, v: number, k: number): P => {
      const x = 0.439 + 0.606 * u + 0.071 * v * (1 - u)
      const h = (0.167 + 0.073 * sin(PI * u) - 0.091 * (1 - u) ** 7) * (1 - u ** 3) ** 0.66
      const y = 0.448 + 0.049 * u + 0.201 * u ** 4 + h * v
      return skin(-1, s * x, y, k * 0.671)
    }
    panel(black, 28, 6, (u, v) => lamp(u, v, 0.01))
    outline(graphite, (u, v) => lamp(u, v, 0.012), 0.006)
    panel(gunmetal, 32, 6, (u, v) => lamp(0.037 + 0.904 * u, 0.048 + 0.843 * v, 0.014))
    panel(black, 32, 6, (u, v) => lamp(0.045 + 0.883 * u, 0.079 + 0.744 * v, 0.016))
    const profile = (k: number) => Math.sign(k) * abs(k) ** 0.64
    for (const c of [0.222, 0.429]) {
      const lens = (u: number, v: number): P =>
        lamp(
          c + 0.094 * v * profile(cos(PI * 2 * u)),
          0.39 + 0.244 * v * profile(sin(PI * 2 * u)),
          0.023 + 0.005 * (1 - v),
        )
      panel(clear, 24, 5, lens)
      line(
        chrome,
        samples(22, (u) => lens(u, 1)),
        0.0045,
        25,
      )
      panel(gunmetal, 20, 3, (u, v) => {
        const [x, y, z] = lens(u, v * 0.765)
        return [x, y, z - 0.0015]
      })
      panel(head, 20, 3, (u, v) => {
        const [x, y, z] = lens(u, v * (c > 0.4 ? 0.697 : 0.558))
        return [x, y, z - 0.003]
      })
      for (let j = 0; j < 9; j++)
        line(chrome, [lens(j / 20 + 0.5, 0.77), lens(j / 20 + 0.5, 0.976)], 0.0016, 1, 4)
    }
    line(
      head,
      samples(28, (u) => lamp(0.049 + 0.841 * u, 0.731 - 0.569 * (1 - u) ** 8 + 0.093 * sin(u * PI), 0.03)),
      0.0075,
      39,
    )
    line(
      chrome,
      samples(24, (u) => lamp(0.062 + 0.763 * u, 0.119 + 0.053 * sin(u * PI), 0.025)),
      0.004,
      28,
    )
    for (let i = 0; i < 11; i++) {
      const u = 0.524 + 0.025 * i
      line(gunmetal, [lamp(u, 0.28, 0.022), lamp(u + 0.051, 0.664, 0.022)], 0.0039, 3, 4)
    }
    line(
      chrome,
      samples(19, (u) => lamp(0.455 + 0.359 * u, 0.276 + 0.34 * u, 0.025)),
      0.003,
      23,
    )
    panel(headGlass, 26, 5, (u, v) => lamp(u, v, 0.034))
  }
  const [, bonnet, nose] = shell(-2.042, 1, 22)
  line(
    graphite,
    samples(43, (u) => {
      const k = 2 * u - 1
      const [x, h] = shell(front, k, 16)
      return skin(-1, x, mix(0.755, h, k ** 6), 0.003)
    }),
    0.0026,
    46,
  )
  add(
    graphite,
    new T.CylinderGeometry(0.031, 0.031, 0.006, 30).rotateX(-0.18).translate(0, bonnet + 0.001, nose),
  )
  add(
    chrome,
    new T.TorusGeometry(0.029, 0.003, 5, 26).rotateX(-PI / 2 - 0.18).translate(0, bonnet + 0.004, nose),
  )
  for (let i = 0; i < 3; i++)
    line(
      chrome,
      [
        [0, bonnet + 0.005, nose],
        [
          0.027 * sin((i * 2 * PI) / 3),
          bonnet + 0.005 + 0.004 * cos((i * 2 * PI) / 3),
          nose + 0.027 * cos((i * 2 * PI) / 3),
        ],
      ],
      0.002,
      1,
      4,
    )
  finish()
  // 225/50 R17. Continuous shoulder and sidewall profile, shallow tread
  // channels and machined split spokes over a recessed steel rotor.
  const wheels: T.Group[] = []
  const alloy = mat(0xc7cacf, 0.72, 0.254)
  for (const s of both) {
    const wheel = new T.Group(),
      w = batch(wheel)
    const hub = (m: T.Material, r: number, depth: number, x: number) =>
      w.add(m, new T.CylinderGeometry(r, r, depth, 44).rotateZ(PI * 0.5).translate(x * s, 0, 0))
    const ring = (m: T.Material, r: number, d: number, x: number) =>
      w.add(m, new T.TorusGeometry(r, d, 4, d < 0.005 ? 27 : 36).rotateY(PI * 0.5).translate(x * s, 0, 0))
    const profile = [
      [-0.102, 0.21],
      [-0.113, 0.252],
      [-0.113, 0.284],
      [-0.104, 0.307],
      [-0.09, 0.325],
      [-0.07, 0.328],
      [0.07, 0.328],
      [0.09, 0.325],
      [0.104, 0.307],
      [0.113, 0.284],
      [0.113, 0.252],
      [0.104, 0.21],
    ]
    w.panel(rubber, 42, profile.length - 1, (u, v) => {
      const [x, r] = profile[Math.round(v * (profile.length - 1))]
      return [x * s, r * cos(2 * PI * u), r * sin(2 * PI * u)]
    })
    for (const k of [-0.066, -0.022, 0.022, 0.066]) ring(black, 0.326, 0.004, k)
    for (const r of [0.296, 0.279, 0.236]) ring(rubber, r, 0.002, 0.113)
    hub(black, 0.224, 0.144, 0.013)
    hub(gunmetal, 0.165, 0.009, 0.089)
    ring(graphite, 0.123, 0.003, 0.094)
    ring(gunmetal, 0.152, 0.002, 0.094)
    ring(graphite, 0.207, 0.011, 0.099)
    ring(alloy, 0.218, 0.008, 0.108)
    for (let j = 0; j < 5; j++) {
      const angle = (2 * PI * j) / 5
      for (const dir of both) {
        const spoke = (u: number, v: number): P => {
          const r = 0.038 + u * 0.176
          const a =
            angle + dir * (0.211 + 0.11 * u * u) + ((0.023 + 0.016 * u - 0.014 * u ** 5) * (v - 0.5)) / r
          return [s * (0.112 + 0.009 * sin(PI * u) - 0.006 * v), r * cos(a), r * sin(a)]
        }
        w.panel(alloy, 7, 2, spoke)
        for (const k of [0, 1])
          w.panel(gunmetal, 7, 1, (u, v) => {
            const [x, y, z] = spoke(u, k)
            return [x - s * 0.019 * v, y, z]
          })
      }
      const a = angle + 0.628
      w.add(
        graphite,
        new T.CylinderGeometry(0.009, 0.009, 0.008, 6)
          .rotateZ(PI / 2)
          .translate(s * 0.113, 0.049 * cos(a), 0.049 * sin(a)),
      )
    }
    hub(alloy, 0.063, 0.029, 0.097)
    hub(graphite, 0.034, 0.007, 0.113)
    ring(chrome, 0.031, 0.002, 0.117)
    for (let i = 0; i < 3; i++)
      w.line(
        chrome,
        [
          [s * 0.118, 0, 0],
          [s * 0.118, 0.031 * cos((i * 2 * PI) / 3), 0.031 * sin((i * 2 * PI) / 3)],
        ],
        0.0026,
        1,
        4,
      )
    w.finish()
    for (const axle of both) {
      const node = axle === 1 ? wheel : wheel.clone()
      node.position.set(s * (axle > 0 ? 0.775 : 0.783), 0.328, axle * 1.42)
      wheels.push(node)
      root.add(node)
    }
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
      body.rotation.x = state.longitudinalG * 0.023
      body.rotation.z = state.lateralG * 0.027
      for (const w of wheels) {
        w.rotation.set(-state.travel / 0.328, w.position.z < 0 ? -state.steering : 0, 0, 'YXZ')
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

export const spec = {
  id: 'mercedes',
  name: 'Mercedes-Benz C 200',
  generation: 'W205 · 2016',
  length: 4.686,
  width: 1.81,
  height: 1.442,
  wheelbase: 2.84,
  front: 2.21,
  colors: [
    ['Selenite Grey', '992', '#858a91'],
    ['Iridium Silver', '775', '#bdc1c7'],
    ['Diamond Silver', '988', '#a4b8c4'],
    ['Polar White', '149', '#f4f5ec'],
    ['designo Diamond White', '799', '#eceddf'],
    ['Black', '040', '#141518'],
    ['Obsidian Black', '197', '#252733'],
    ['Cavansite Blue', '890', '#1c3048'],
    ['Brilliant Blue', '896', '#18539b'],
    ['designo Hyacinth Red', '996', '#ad1231'],
  ],
  sources: [
    'https://xr793.com/wp-content/uploads/2023/10/2016-Mercedes-Benz-C-Class-Sedan-Estate-AUS.pdf#page=9',
    'https://static.oneweb.mercedes-benz.com/css-oom-assets/en-du/pdf/mercedes-c-class-saloon-2018-september-w205-comand-owners-manual-1.pdf#page=488',
  ],
}
