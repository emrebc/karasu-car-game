import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drive, Controls } from './drive.ts'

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

  // Batch static parts locally. Only the wheels, lights and sprung body move.
  function batch(container: T.Group) {
    const parts = new Map<T.Material, T.BufferGeometry[]>()
    function add(m: T.Material, g: T.BufferGeometry) {
      if (!parts.has(m)) parts.set(m, [])
      parts.get(m)!.push(g.index ? g.toNonIndexed() : g)
    }
    function block(m: T.Material, size: P, center: P, r = 0.008, rot: P = [0, 0, 0]) {
      const g = r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size)
      g.rotateX(rot[0])
        .rotateY(rot[1])
        .rotateZ(rot[2])
        .translate(...center)
      add(m, g)
    }
    function line(m: T.Material, p: P[], r: number, n = 18, sides = 6) {
      const path = new T.CatmullRomCurve3(p.map((a) => point(...a)))
      add(m, new T.TubeGeometry(path, n, r, sides))
    }
    function panel(m: T.Material, nx: number, ny: number, fn: (u: number, v: number) => P) {
      add(m, surface(nx, ny, fn))
    }
    function finish() {
      for (const [m, g] of parts) {
        const mesh = new T.Mesh(mergeGeometries(g), m)
        mesh.castShadow = !m.transparent
        mesh.receiveShadow = true
        container.add(mesh)
      }
      parts.clear()
    }
    return { block, add, line, panel, finish }
  }
  const { block, add, line, panel, finish } = batch(body)
  const mat = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const silver = new T.MeshPhysicalMaterial({
    color: 0x9facb3,
    roughness: 0.185,
    metalness: 0.74,
    clearcoat: 1,
    clearcoatRoughness: 0.095,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x112128,
    metalness: 0.42,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.77,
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
      float film=rearSpray*(.12+.55*smoothstep(.74,.97,dust));
      roughnessFactor+=flake*.035+.31*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.947+flake*.085),vec3(.107,.078,.062),film);
    `,
      )
  }
  // The broad rear screen has thin resistive heating wires, a ceramic
  // perimeter and a soft centre highlight visible from the chase camera.
  glass.onBeforeCompile = (shader) => {
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(carP.z>.775){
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
  const chrome = mat(0xe7e9ea, 0.92, 0.19)
  const black = mat(0x080a0e, 0.24, 0.55)
  const red = mat(0x710414, 0.38, 0.2)
  const tail = new T.MeshBasicMaterial({ color: 0xff0b18, toneMapped: false, side: T.DoubleSide })
  const stop = new T.MeshBasicMaterial({ color: 0xff6350, toneMapped: false })
  const head = new T.MeshBasicMaterial({ color: 0xeaffff, toneMapped: false })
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
  spill.opacity = 0.12
  const splash = new T.Mesh(new T.PlaneGeometry(2.7, 2).rotateX(-PI / 2), spill)
  splash.position.set(0, 0.035, 2.66)
  root.add(splash)
  const fender = (z: number) => Math.exp(-((abs(z) - 1.38) ** 2) / 0.37)
  const width = (z: number) => 0.934 + 0.06 * fender(z) - 0.102 * (z / 2.3) ** 12
  const deck = (z: number) => 0.83 + 0.056 * z - 0.042 * max(0, -z - 1.45) ** 2 + 0.032 * fender(z)
  const bend = (z: number, x: number) => z - 0.135 * (z / 2.3) ** 13 * x * x
  const arch = (z: number) => {
    const d = abs(abs(z) - 1.38)
    return d < 0.405 ? 0.36 + sqrt(0.405 ** 2 - d * d) : mix(0.36, 0.165, ramp((d - 0.405) * 35))
  }
  // The cross section transitions from a rolled sill into two swollen
  // fenders. The outer arch cut-out follows the actual wheel radii.
  function shell(z: number, s: number, t: number): P {
    const low = arch(z)
    const [x, h] = [
      [0.945, low],
      [0.989, low + 0.014],
      [1, max(low + 0.032, 0.255)],
      [0.982, max(low + 0.042, deck(z) * 0.59)],
      [1, max(low + 0.049, deck(z) * 0.77)],
      [1.003, max(low + 0.052, deck(z) * 0.85)],
      [1, max(low + 0.054, deck(z) * 0.9)],
      [0.99, max(low + 0.058, deck(z) * 0.95)],
      [0.95, deck(z) + 0.014 + 0.055 * fender(z)],
      [0.916, deck(z) + 0.032 + 0.056 * fender(z)],
      [0.87, deck(z) + 0.036 + 0.054 * fender(z)],
      [0.816, deck(z) + 0.032 + 0.041 * fender(z)],
      [0.73, deck(z) + 0.018 + 0.021 * fender(z)],
      [0.68, deck(z) + 0.013],
      [0.54, deck(z) + 0.024],
      [0.22, deck(z) + 0.031],
      [0, deck(z) + 0.032],
    ][t]
    return [s * width(z) * x, h, bend(z, x)]
  }
  for (const s of both) {
    panel(silver, 126, 16, (u, t) => shell(4.6 * u - 2.3, s, Math.round(t * 16)))
    panel(black, 126, 1, (u, t) => {
      const [x, y, z] = shell(4.6 * u - 2.3, s, 0)
      return [x * (1 - 0.4 * t), y - 0.06 * t, z]
    })
    block(graphite, [0.15, 0.083, 1.91], [s * 0.902, 0.16, 0], 0.024)
    block(black, [0.105, 0.027, 1.94], [s * 0.955, 0.12, 0], 0.012)
    block(silver, [0.1, 0.032, 1.8], [s * 0.94, 0.22, 0], 0.015)
    for (const axle of both) {
      const z = axle * 1.38
      const p: P[] = []
      for (let i = 0; i <= 26; i++) {
        const angle = (PI * i) / 26,
          d = z + 0.405 * cos(angle)
        p.push([s * width(d) * 0.993, 0.373 + 0.404 * sin(angle), bend(d, 1)])
      }
      line(graphite, p, 0.011, 38)
    }
    // Flush handles, door reveals and side gills
    const seam: P[] = []
    for (const [t, z] of [
      [11, -0.9],
      [9, -0.9],
      [7, -0.9],
      [6, -0.9],
      [5, -0.9],
      [4, -0.9],
      [3, -0.9],
      [2, -0.87],
      [2, -0.68],
      [2, -0.27],
      [2, 0.1],
      [2, 0.47],
      [3, 0.62],
      [4, 0.752],
      [5, 0.77],
      [6, 0.764],
      [7, 0.76],
      [9, 0.76],
      [10, 0.76],
    ]) {
      const [x, y, d] = shell(z, s, t)
      seam.push([x + s * 0.001, y, d])
    }
    line(graphite, seam, 0.0035, 84)
    block(graphite, [0.038, 0.032, 0.163], [s * 0.938, 0.784, 0.536], 0.014)
    block(chrome, [0.022, 0.014, 0.134], [s * 0.956, 0.79, 0.54], 0.005)
    block(black, [0.043, 0.105, 0.27], [s * 0.944, 0.639, -0.813], 0.021, [0.12, 0, 0])
    block(gunmetal, [0.05, 0.021, 0.26], [s * 0.947, 0.643, -0.813], 0.009, [0.12, 0, 0])
  }
  block(black, [1.54, 0.33, 3.85], [0, 0.34, 0], 0.07)
  // Full width front and rear closures rounded towards the wheel arches.
  for (const s of both) {
    panel(silver, 48, 12, (u, v) => {
      const x = (u * 2 - 1) * 0.839
      const y = mix(0.175, deck(2.3 * s) + 0.032, v)
      const envelope = 1 - (x / 0.839) ** 8
      const shoulder = 0.017 * sin(v * PI) - 0.058 * (1 - v) ** 7
      const sculpt = 0.018 * sin(v * 2 * PI) * (0.35 + (abs(x) / 0.839) ** 3)
      return [x, y, bend(2.3 * s, x / 0.833) + s * (shoulder + sculpt) * envelope]
    })
    block(graphite, [1.7, 0.087, 0.24], [0, 0.159, s * 2.12], 0.036)
    // Blend side panel edges into the bumper profile at the corners.
    for (const sign of both) {
      panel(silver, 8, 16, (u, v) => {
        const [x, y, z] = shell(2.3 * s, sign, Math.round(v * 16))
        const end = sign * 0.813
        return [mix(x, end, u), y, mix(z, bend(2.3 * s, end / 0.833), u) + s * sin(u * PI) * 0.004]
      })
    }
  }

  // Canopy loft. The glass is inset in a dark frit frame below the thin
  // aluminium roof. Cross-sections share all window and pillar boundaries.
  const belt = (z: number) => deck(z) + 0.008
  const breadth = (z: number) => 0.838 - (0.044 * z * z) / 3
  const roofZ = (t: number) => 0.07 + 0.727 * t
  const roofY = (t: number) => 1.348 - 0.041 * (2 * t - 1) ** 2
  const roofW = (t: number) => 0.648 + 0.018 * sin(PI * t)
  function roof(t: number, s: number): P {
    return [s * roofW(t), roofY(t) - 0.038 * s * s, roofZ(t)]
  }
  panel(silver, 18, 10, (u, v) => roof(1 - v, 2 * u - 1))
  function pane(end: number, t: number, k: number): P {
    const [x, y, z] = roof(end, k)
    const base = end ? 1.773 - abs(k) ** 3 * 0.18 : -1.049 + 0.126 * k * k
    return [mix(x, k * breadth(base), t), mix(y, belt(base), t) + 0.024 * sin(PI * t), mix(z, base, t)]
  }
  for (const end of [0, 1]) {
    panel(glass, 24, 8, (u, v) => pane(end, v, 2 * u - 1))
    for (const t of [0, 1])
      line(
        black,
        Array.from({ length: 13 }, (_, j) => pane(end, t, j / 6 - 1)),
        0.019,
      )
    for (const s of both) {
      const edge = Array.from({ length: 13 }, (_, j) => pane(end, j / 12, s))
      line(black, edge, 0.037)
      line(
        silver,
        edge.map(([x, y, z]) => [x + 0.015 * s, y + 0.015, z]),
        0.031,
      )
    }
  }
  for (const s of both) {
    const side = (u: number, v: number): P => {
      const left = pane(0, v, s),
        right = pane(1, v, s)
      const x = mix(left[0], right[0], u) + s * sin(PI * u) * 0.021
      return [x, mix(left[1], right[1], u) + sin(PI * u) * 0.042 * (1 - v), mix(left[2], right[2], u)]
    }
    panel(glass, 28, 10, side)
    panel(silver, 12, 10, (u, v) => {
      const [x, y, z] = side(0.8 + 0.2 * u, v)
      return [x + 0.008 * s, y, z]
    })
    for (const u of [0.56, 0.8])
      line(
        black,
        Array.from({ length: 9 }, (_, i) => side(u, i / 8)),
        u === 0.56 ? 0.034 : 0.017,
      )
    for (const v of [0, 1]) {
      const p = Array.from({ length: 17 }, (_, i) => side(i / 16, v))
      line(black, p, 0.026)
      if (v === 0)
        line(
          silver,
          p.map(([x, y, z]) => [x + 0.006 * s, y + 0.015, z]),
          0.024,
        )
    }
    // Bucket seats, headrests and door mirrors
    block(graphite, [0.47, 0.59, 0.17], [s * 0.375, 0.832, 0.48], 0.07, [0.18, 0, 0])
    block(black, [0.254, 0.206, 0.151], [s * 0.375, 1.133, 0.518], 0.06)
    block(black, [0.238, 0.047, 0.062], [s * 0.928, 0.882, -0.57], 0.017, [0, -0.37 * s, 0.32 * s])
    block(graphite, [0.252, 0.112, 0.147], [s * 1.04, 0.923, -0.508], 0.053, [0, -0.25 * s, 0])
    block(silver, [0.254, 0.079, 0.148], [s * 1.04, 0.954, -0.508], 0.039, [0, -0.25 * s, 0])
    block(chrome, [0.213, 0.077, 0.012], [s * 1.041, 0.93, -0.439], 0.034, [0, -0.25 * s, 0])
  }
  block(black, [1.57, 0.182, 2.57], [0, 0.746, 0.347], 0.062)
  block(black, [1.402, 0.162, 0.473], [0, 0.865, 1.345], 0.033)
  add(rubber, new T.TorusGeometry(0.158, 0.019, 7, 30).rotateX(-0.4).translate(-0.37, 0.938, -0.323))

  // Rear valance. All trim follows the same lateral curvature as the shell.
  const back = (x: number) => 2.328 - 0.135 * (x / 0.833) ** 2
  const ledY = (x: number) => 0.817 + 0.065 * x * x
  function rearBand(
    m: T.Material,
    rx: number,
    low: (x: number) => number,
    high: (x: number) => number,
    d: number,
  ) {
    panel(m, 52, 2, (u, v) => {
      const x = (u * 2 - 1) * rx
      return [x, mix(low(x), high(x), v), back(x) + d]
    })
  }
  rearBand(
    graphite,
    0.838,
    (x) => 0.663 + 0.097 * x * x,
    (x) => 0.91 + 0.043 * x * x,
    0,
  )
  rearBand(
    black,
    0.838,
    (x) => ledY(x) - 0.063 - 0.057 * x * x,
    (x) => ledY(x) + 0.051,
    0.003,
  )
  rearBand(
    red,
    0.839,
    (x) => ledY(x) - 0.022,
    (x) => ledY(x) + 0.036,
    0.006,
  )
  rearBand(
    tail,
    0.838,
    (x) => ledY(x) - 0.006,
    (x) => ledY(x) + 0.014,
    0.008,
  )
  rearBand(
    stop,
    0.84,
    (x) => ledY(x),
    (x) => ledY(x) + 0.006,
    0.011,
  )
  rearBand(
    glow,
    0.843,
    (x) => ledY(x) - 0.116,
    (x) => ledY(x) + 0.121,
    0.02,
  )
  // Gloss recess above the registration, lip under it and body creases.
  panel(silver, 48, 8, (u, v) => {
    const x = (u - 0.5) * 1.31
    const shoulder = 0.039 * Math.exp(-((abs(x) - 0.34) ** 2) / 0.009)
    const depth = (0.009 + shoulder) * sin(PI * v)
    return [x, 0.355 + v * 0.31 + 0.08 * x * x, back(x) - 0.004 + depth]
  })
  rearBand(
    graphite,
    0.311,
    (x) => 0.596 + 0.018 * x * x,
    (x) => 0.61 + 0.017 * x * x,
    0.015,
  )
  rearBand(
    chrome,
    0.266,
    () => 0.592,
    () => 0.598,
    0.018,
  )
  for (const s of both) {
    // Segmented outer DRLs and wraparound corner lenses.
    for (let j = 0; j < 12; j++) {
      const x = s * (0.506 + j * 0.027)
      block(tail, [0.017, 0.048, 0.011], [x, ledY(x) - 0.038, back(x) + 0.009], 0, [0, 0.38 * x, -0.38 * s])
    }
    const corner: P[] = [
      [0.824 * s, 0.861, back(0.824)],
      [0.869 * s, 0.863, 2.161],
      [0.91 * s, 0.857, 2.067],
      [0.929 * s, 0.853, 1.977],
    ]
    line(red, corner, 0.036, 15)
    line(
      tail,
      corner.map(([x, y, z]) => [x + s * 0.018, y + 0.022, z + 0.014]),
      0.011,
    )
    const x = 0.44 * s
    block(reverse, [0.09, 0.016, 0.012], [x, 0.791, back(x) + 0.012], 0.004, [0, 0.38 * x, 0])
    // Lower side vents
    const angle = s * 0.255
    block(black, [0.183, 0.194, 0.053], [s * 0.728, 0.477, back(0.728)], 0.022, [0, angle, 0])
    for (let j = 0; j < 5; j++)
      block(graphite, [0.161, 0.012, 0.038], [s * 0.728, 0.394 + 0.036 * j, back(0.728) + 0.019], 0.004, [
        0.1,
        angle,
        0,
      ])
    block(red, [0.174, 0.022, 0.025], [s * 0.726, 0.589, back(0.726) + 0.022], 0.007, [0, angle, 0])
  }
  rearBand(
    graphite,
    0.836,
    (x) => 0.131 + 0.037 * x * x,
    (x) => 0.319 + 0.095 * x * x,
    0.006,
  )
  rearBand(
    black,
    0.771,
    (x) => 0.148 + 0.033 * x * x,
    (x) => 0.266 + 0.049 * x * x,
    0.014,
  )
  for (const x of [-0.42, -0.248, -0.094, 0.094, 0.248, 0.42]) {
    block(graphite, [0.023, 0.12, 0.211], [x, 0.182, back(x) - 0.045], 0.005, [0.24, 0, 0])
  }
  for (const x of [-0.67, -0.533, 0.533, 0.67]) {
    const z = back(x) + 0.004
    add(black, new T.CylinderGeometry(0.083, 0.081, 0.049, 24).rotateX(PI / 2).translate(x, 0.258, z + 0.012))
    for (const [m, r, offset] of [
      [chrome, 0.067, 0],
      [black, 0.059, 0.004],
    ] as const)
      add(m, new T.CylinderGeometry(r, r, 0.092, 24).rotateX(PI / 2).translate(x, 0.258, z + offset))
    add(gunmetal, new T.TorusGeometry(0.05, 0.006, 5, 22).translate(x, 0.258, z + 0.052))
  }
  // Narrow panel gaps and the recessed grille under the integrated spoiler.
  rearBand(
    black,
    0.684,
    (x) => 0.931 + 0.025 * x * x,
    (x) => 0.949 + 0.027 * x * x,
    -0.007,
  )
  for (let k = -28; k <= 28; k++) {
    const x = k * 0.023
    block(gunmetal, [0.005, 0.018, 0.009], [x, 0.941 + 0.025 * x * x, back(x) - 0.006], 0, [0, 0.3 * x, 0])
  }
  // Integrated ducktail with satin edge
  panel(silver, 36, 9, (u, v) => {
    const x = (2 * u - 1) * 0.811
    return [x, 1.003 + 0.075 * v - 0.019 * x * x, back(x) - 0.227 + 0.212 * v]
  })
  line(
    graphite,
    Array.from({ length: 17 }, (_, i) => {
      const x = (i - 8) * 0.102
      return [x, 1.071 - 0.017 * x * x, back(x) - 0.019]
    }),
    0.011,
  )
  panel(silver, 44, 8, (u, v) => {
    const x = (2 * u - 1) * 0.807
    return [x, mix(0.947, 1.071 - 0.017 * x * x, v), back(x) - 0.013 + 0.008 * sin(v * PI)]
  })
  block(graphite, [0.552, 0.027, 0.024], [0, 0.993, 2.321], 0.011)
  block(tail, [0.491, 0.013, 0.014], [0, 0.993, 2.333], 0.005)
  // Locally drawn registration and chrome badge.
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
  block(graphite, [0.552, 0.139, 0.045], [0, 0.508, 2.324], 0.01)
  block(black, [0.566, 0.017, 0.026], [0, 0.442, 2.339], 0.006)
  add(plate, new T.PlaneGeometry(0.522, 0.111).translate(0, 0.51, 2.348))
  const badge = paintedLabel(768, 92, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 92)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.52, '#ddd')
    g.addColorStop(0.56, '#848c91')
    g.addColorStop(0.98, '#fafafa')
    ctx.fillStyle = g
    ctx.font = 'bold 97px Arial'
    ctx.textAlign = 'center'
    ;[...'KARA'].forEach((l, i) => ctx.fillText(l, 122 + i * 174, 81))
  })
  add(badge, new T.PlaneGeometry(0.41, 0.049).translate(0, 0.727, 2.343))
  const trim = paintedLabel(256, 108, (ctx) => {
    ctx.fillStyle = '#252e36'
    ctx.font = 'italic bold 100px Arial'
    ctx.fillText('54', 20, 88)
    ctx.fillStyle = '#b21420'
    ctx.fillText('S', 144, 88)
  })
  add(trim, new T.PlaneGeometry(0.115, 0.049).rotateY(0.181).translate(0.467, 0.622, back(0.467) + 0.019))

  // Nose, lamps, splitter and bonnet shut lines.
  block(black, [1.664, 0.175, 0.06], [0, 0.32, -2.235], 0.028)
  block(graphite, [1.735, 0.06, 0.22], [0, 0.164, -2.204], 0.017)
  for (const s of both) {
    block(black, [0.423, 0.137, 0.093], [s * 0.627, 0.553, -2.24], 0.035, [0, -s * 0.23, 0.1 * s])
    block(black, [0.357, 0.19, 0.063], [s * 0.649, 0.329, -2.244], 0.028, [0, -s * 0.23, 0])
    for (let i = 0; i < 4; i++)
      block(graphite, [0.293, 0.017, 0.026], [s * 0.657, 0.268 + i * 0.04, -2.277], 0.007, [0, -s * 0.23, 0])
    for (let j = 0; j < 2; j++)
      block(head, [0.336, 0.015, 0.018], [s * 0.628, 0.534 + 0.041 * j, -2.293], 0.006, [
        0,
        -s * 0.23,
        0.1 * s,
      ])
    const p: P[] = []
    for (let k = 0; k <= 12; k++) {
      const z = -2.26 + k * 0.095
      p.push([s * width(z) * 0.68, deck(z) + 0.017, bend(z, 0.68)])
    }
    line(gunmetal, p, 0.005)
  }
  block(black, [0.879, 0.245, 0.115], [0, 0.333, -2.308], 0.045)
  for (let j = 0; j < 6; j++) block(graphite, [0.842, 0.01, 0.032], [0, 0.236 + j * 0.037, -2.36], 0.004)
  add(plate, new T.PlaneGeometry(0.522, 0.111).rotateY(PI).translate(0, 0.346, -2.39))
  block(graphite, [0.423, 0.053, 0.044], [0, 0.57, -2.325], 0.018)
  add(badge, new T.PlaneGeometry(0.325, 0.039).rotateY(PI).translate(0, 0.57, -2.351))
  finish()

  const wheels: T.Group[] = []
  for (const s of both) {
    const wheel = new T.Group()
    const w = batch(wheel)
    function hub(m: T.Material, r: number, l: number, x: number) {
      w.add(m, new T.CylinderGeometry(r, r, l, 32).rotateZ(PI * 0.5).translate(s * x, 0, 0))
    }
    function ring(m: T.Material, r: number, d: number, x: number) {
      w.add(m, new T.TorusGeometry(r, d, 6, 36).rotateY(PI * 0.5).translate(s * x, 0, 0))
    }
    hub(rubber, 0.351, 0.216, 0)
    for (const x of [-0.101, 0.101]) ring(rubber, 0.311, 0.043, x)
    for (let i = -1; i <= 1; i++) ring(black, 0.349, 0.0039, i * 0.055)
    hub(black, 0.274, 0.019, 0.141)
    hub(gunmetal, 0.215, 0.009, 0.153)
    ring(chrome, 0.262, 0.009, 0.157)
    ring(graphite, 0.248, 0.012, 0.155)
    for (let j = 0; j < 10; j++) {
      const a = (PI * j) / 5
      w.block(graphite, [0.03, 0.215, 0.037], [s * 0.158, 0.15 * cos(a), 0.15 * sin(a)], 0.006, [
        a + 0.115,
        0,
        0,
      ])
      w.block(chrome, [0.009, 0.2, 0.008], [s * 0.174, 0.15 * cos(a), 0.15 * sin(a)], 0, [a + 0.115, 0, 0])
    }
    hub(graphite, 0.064, 0.047, 0.159)
    hub(chrome, 0.025, 0.008, 0.185)
    w.finish()
    for (const axle of both) {
      const node = axle === 1 ? wheel : wheel.clone()
      node.position.set(s * 0.827, 0.354, axle * 1.38)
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
  shade(0, 0, 3.65, 6.98)
  for (const w of wheels) shade(w.position.x, w.position.z, 0.84, 1.04)
  return {
    root,
    update(state: Drive, input: Controls, _dt: number) {
      root.position.set(state.x, 0, state.z)
      root.rotation.y = state.yaw
      body.rotation.x = state.longitudinalG * 0.023
      body.rotation.z = state.lateralG * 0.027
      for (const w of wheels) {
        w.rotation.set(-state.travel / 0.354, w.position.z < 0 ? -state.steering : 0, 0, 'YXZ')
      }
      const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
      tail.color.setHex(braking ? 0xff5965 : 0xfc1219)
      glow.opacity = braking ? 0.82 : 0.4
      spill.opacity = braking ? 0.45 : 0.12
      stop.color.setHex(braking ? 0xffd4aa : 0xff6864)
      reverse.color.setHex(state.gear < 0 ? 0xffffff : 0x767678)
    },
  }
}
