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
export function surface(nx: number, ny: number, fn: (u: number, v: number) => P) {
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

// The sill rises behind the tyre, and the corners tuck inward below the
// broadest band of each bumper. Carry trim, light pods and sensors along
// the same cross-sections, including their inverse-transpose normals.
export function rollUnder(g: T.BufferGeometry, axleDistance: number) {
  const pos = g.getAttribute('position'),
    normal = g.getAttribute('normal')
  const n = new T.Vector3()
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i),
      y = pos.getY(i),
      z = pos.getZ(i)
    if (abs(z) <= axleDistance + 0.37 || y >= 0.55) continue
    const l = ramp((abs(z) - (axleDistance + 0.37)) / 0.42),
      h = ramp((0.55 - y) / 0.41)
    const lift = l * l * (3 - 2 * l) * h * h
    const dy = (-2 * h * l * l * (3 - 2 * l)) / 0.41
    const dz = (Math.sign(z) * 6 * l * (1 - l) * h * h) / 0.42
    const taper = z > 0 ? 0.087 : 0.066
    const rise = z > 0 ? 0.067 : 0.033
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

// Cubic cross sections through the sill, belt, shoulder and deck. Tangents
// are scaled by the adjacent chord lengths. In particular a short cut line
// must not inherit the tangent of the wide panel next to it.
export function coachwork(
  station: (z: number) => P[],
  front: number,
  rear: number,
  axle: number,
  cowl: number,
  screen: number,
  width: (z: number) => number,
  lower: (y: number) => number,
  crown: (z: number, k: number) => number,
  face: (end: number, x: number, y: number) => number,
  paint: T.Material,
  inside: T.Material,
  add: (m: T.Material, g: T.BufferGeometry) => void,
) {
  const cache = new Map<number, P[]>()
  function row(z: number) {
    let points = cache.get(z)
    if (!points) {
      points = station(z)
      cache.set(z, points)
    }
    return points
  }
  const distance = (a: P, b: P) => max(0.00001, Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]))
  function shell(z: number, s: number, t: number): P {
    const p = row(z)
    const i = Math.floor(t),
      u = t - i
    const b = p[i]
    if (u === 0) return [s * b[0], b[1], b[2]]
    const a = p[max(0, i - 1)],
      c = p[i + 1],
      d = p[min(22, i + 2)]
    const ab = distance(a, b),
      bc = distance(b, c),
      cd = distance(c, d)
    const w0 = bc / (ab + bc),
      w1 = bc / (bc + cd)
    function at(k: number) {
      const m1 = (c[k] - a[k]) * w0
      const m2 = i === 21 ? (k === 0 ? c[0] - b[0] : 0) : (d[k] - b[k]) * w1
      return mix(b[k], c[k], u * u * (3 - 2 * u)) + u * (1 - u) * (m1 * (1 - u) - m2 * u)
    }
    return [s * at(0), at(1), at(2)]
  }

  // Use the same longitudinal stations on both halves and all adjoining
  // strips. Sample very densely at the vertical tangents of the four arches.
  const Z: number[] = []
  for (const [lo, hi] of [
    [front, -axle - 0.387],
    [-axle + 0.387, axle - 0.387],
    [axle + 0.387, rear],
  ]) {
    if (Z.length) {
      const centre = lo - 0.387
      Z.push(centre - 0.381, centre - 0.375, centre - 0.369)
      for (let j = 0; j <= 35; j++) Z.push(centre - 0.364 * cos((PI * j) / 35))
      Z.push(centre + 0.369, centre + 0.375, centre + 0.381)
    }
    const n = Math.ceil((hi - lo) / 0.051)
    for (let i = 0; i <= n; i++) Z.push(mix(lo, hi, i / n))
  }
  Z.push(cowl, screen, front + 0.013, front + 0.027, rear - 0.013, rear - 0.027)
  Z.sort((a, b) => a - b)
  const start = Z.indexOf(cowl),
    end = Z.indexOf(screen)

  // Coincident points in the upper/lower strips share normals, including
  // the centre of the hood and trunk. Unlike UVs, the reflection is continuous.
  // The face and flanks sample different contours. Interpolate their
  // shared boundary normals in physical coordinates, not mesh indices.
  const contacts: { g: T.BufferGeometry; i: number; z: number; side: number; t: number }[] = []
  const seams = new Map<string, { g: T.BufferGeometry; i: number }[]>()
  const stitch = (g: T.BufferGeometry, i: number) => {
    const p = g.getAttribute('position')
    const key = [p.getX(i), p.getY(i), p.getZ(i)].map((x) => Math.round(1e4 * x)).join(',')
    if (!seams.has(key)) seams.set(key, [])
    seams.get(key)!.push({ g, i })
  }
  const endcaps = new Map<number, T.BufferGeometry>()
  for (const s of [-1, 1]) {
    for (const [a, b, c, d, m] of [
      [0, Z.length - 1, 0, 15, paint],
      [0, start, 15, 22, paint],
      [start, end, 15, 22, inside],
      [end, Z.length - 1, 15, 22, paint],
    ] as const) {
      const nx = b - a,
        ny = (d - c) * 2
      const g = surface(nx, ny, (u, v) => shell(Z[a + Math.round(nx * u)], s, c + (d - c) * v))
      for (let j = 0; j <= ny; j++)
        for (let i = 0; i <= nx; i++) {
          const k = j * (nx + 1) + i
          if (!i || !j || i === nx || j === ny) stitch(g, k)
          if (a + i === 0 || a + i === Z.length - 1)
            contacts.push({ g, i: k, z: Z[a + i], side: s, t: c + j / 2 })
        }
      add(m, g)
    }
    const z = s < 0 ? front : rear
    // Turn the last row of the deck down into the bumper. Closely spaced
    // rows across the last few centimetres resolve the rolled lip.
    const g = surface(88, 54, (u, v) => {
      const k = 2 * u - 1,
        y = mix(0.158, crown(z, k), 1 - (1 - v) ** 1.48)
      const x = k * width(z) * lower(y)
      return [x, y, face(s, x, y)]
    })
    add(paint, g)
    endcaps.set(z, g)
    const n = g.getAttribute('normal')
    for (let i = 0; i <= 88; i++) {
      const t = i / 44 - 1
      const dir = new T.Vector3(0.29 * t + 0.54 * t ** 7, 1 - abs(t) ** 8, s * 0.26).normalize()
      n.setXYZ(54 * 89 + i, dir.x * s, dir.y * s, dir.z * s)
    }
  }
  for (const group of seams.values()) {
    if (group.length < 2) continue
    const n = new T.Vector3(),
      v = new T.Vector3()
    for (const { g, i } of group) {
      v.fromBufferAttribute(g.getAttribute('normal'), i)
      n.addScaledVector(v, n.dot(v) < 0 ? -1 : 1)
    }
    n.normalize()
    for (const { g, i } of group) {
      const attribute = g.getAttribute('normal')
      const sign = v.fromBufferAttribute(attribute, i).dot(n) < 0 ? -1 : 1
      attribute.setXYZ(i, n.x * sign, n.y * sign, n.z * sign)
    }
  }
  const topEdge = Array.from({ length: 89 }, (_, j) => 54 * 89 + j)
  const leftEdge = Array.from({ length: 55 }, (_, j) => j * 89)
  const rightEdge = leftEdge.map((i) => i + 88)
  for (const { g, i, z, side, t } of contacts) {
    const capG = endcaps.get(z)!
    const path = t >= 9 ? topEdge : side > 0 ? rightEdge : leftEdge
    const axis = t < 9 ? 'getY' : 'getX'
    const at = g.getAttribute('position')[axis](i)
    const pos = capG.getAttribute('position')
    const end = path.findIndex((j) => pos[axis](j) >= at)
    const j = end < 0 ? path.length - 1 : max(1, end)
    const lo = path[j - 1],
      hi = path[j]
    const f = ramp((at - pos[axis](lo)) / max(0.00001, pos[axis](hi) - pos[axis](lo)))
    const ns = capG.getAttribute('normal')
    const n = new T.Vector3()
      .fromBufferAttribute(ns, lo)
      .lerp(new T.Vector3().fromBufferAttribute(ns, hi), f)
      .normalize()
    const dst = g.getAttribute('normal')
    if (n.dot(new T.Vector3().fromBufferAttribute(dst, i)) < 0) n.negate()
    dst.setXYZ(i, n.x, n.y, n.z)
  }
  // Intersect the same cross-section as the rendered panel when laying
  // out wheel returns, door cuts, corner lights and bumper sensors.
  function atHeight(s: number, y: number, z: number, off: number): P {
    let a = shell(z, s, 0)
    for (let i = 1; i <= 26; i++) {
      const b = shell(z, s, i / 2)
      if (b[1] >= y || i === 26) {
        const t = ramp((y - a[1]) / max(0.0001, b[1] - a[1]))
        return [mix(a[0], b[0], t) + s * off, y, mix(a[2], b[2], t)]
      }
      a = b
    }
    return a
  }
  function skin(end: number, x: number, y: number, offset = 0.005): P {
    const s = Math.sign(x) || 1,
      d = end > 0 ? rear : front
    const over = abs(x) - width(d) * lower(y)
    if (over <= 0) {
      const t = ramp((abs(x) - 0.513) / 0.306)
      const normal = t * t * (3 - 2 * t)
      return [x + s * normal * offset * 0.78, y, face(end, x, y) + end * offset * (1 - 0.35 * normal)]
    }
    const p = atHeight(s, y, d - end * over * 1.52, offset)
    p[2] += end * offset * 0.58
    return p
  }
  return { shell, atHeight, skin }
}

type EuroSpec = {
  id: string
  name: string
  generation: string
  wheelbase: number
  front: number
  length: number
  height: number
  colors: readonly (readonly string[])[]
}
// Shared mesh builder. The two bodies have different longitudinal sections,
// greenhouse, door shut lines and lamp / bumper tooling. Units are metres.
export function createEuropean(scene: T.Scene, spec: EuroSpec) {
  const hatch = spec.id === 'scirocco'
  const axleDistance = spec.wheelbase / 2
  const front = -spec.front + 0.018,
    rear = spec.length - spec.front
  const sill = axleDistance - 0.389
  const screenBase = hatch ? 1.882 : 1.906
  const cowl = hatch ? -1.064 : -0.959
  const mirror = hatch ? 0.925 : 0.901
  const mirrorZ = hatch ? -0.737 : -0.598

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
      const g = r ? new RoundedBoxGeometry(...size, r > 0.026 ? 2 : 1, r) : new T.BoxGeometry(...size)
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
        if (container === body) rollUnder(geometry, axleDistance)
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
  root.name = spec.name
  body.name = spec.generation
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
    roughness: 0.237,
    metalness: 0.734,
    clearcoat: 1,
    clearcoatRoughness: 0.123,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x21353b,
    metalness: 0.185,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.848,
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
      float film=rearSpray*(.03+.062*smoothstep(.74,.97,dust));
      roughnessFactor+=flake*.019+.31*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.953+flake*.068),vec3(.107,.078,.062),film);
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
        vec2 lens=abs(panelCoord-vec2(.5,.078));
        float bar=(1.-smoothstep(.115,.121,lens.x))*(1.-smoothstep(.011,.022,lens.y));
        float bleed=exp(-lens.y*39.)*(1.-smoothstep(.104,.155,lens.x));
        outgoingLight+=vec3(1.,.011,.005)*(bar*1.95+bleed*.63)*brakingLight;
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
  const tail = new T.MeshBasicMaterial({ color: 0xf92319, toneMapped: false, side: T.DoubleSide })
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
  glow.opacity = 0.226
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
  splash.position.set(0, 0.035, rear + 0.17)
  root.add(splash)
  // Axle centres lie on the longitudinal axis, equally spaced either side of Z=0.
  // The body lines are hand lofted. The signed longitudinal parameter
  // only differs from Z at the rolled corners of each bumper.
  const samples = (n: number, fn: (u: number) => P) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
  const ease = (n: number) => ramp(n) ** 2 * (3 - 2 * ramp(n))
  const fender = (z: number) => Math.exp(-(((abs(z) - axleDistance) / (hatch ? 0.438 : 0.517)) ** 2))
  const width = (z: number) =>
    hatch
      ? 0.862 + (0.04 + (z > 0 ? 0.006 : 0)) * fender(z) - 0.042 * (z / (z < 0 ? front : rear)) ** 14
      : 0.883 + 0.021 * fender(z) - 0.042 * (z / (z < 0 ? front : rear)) ** 15
  // The 3-Series shoulder descends to the headlights. The Scirocco
  // keeps its belt almost level before climbing over the rear wheel.
  const deck = (z: number) =>
    hatch
      ? 0.91 +
        0.011 * z -
        0.18 * max(0, -z - 1.057) ** 2 +
        0.065 * ease((z - 0.289) / 1.145) +
        0.009 * fender(z)
      : 0.956 +
        0.024 * z -
        0.161 * max(0, -z - 1.005) ** 2 -
        0.043 * max(0, z - 1.905) ** 2 +
        0.018 * fender(z) +
        0.009 * Math.exp(-(((z - 2.354) / 0.069) ** 2))
  const crown = (z: number, k: number) =>
    deck(z) +
    0.037 -
    (z < 0 ? (hatch ? 0.028 : 0.046) : hatch ? 0.083 : 0.079) * k ** 4 +
    (z < 0 ? (hatch ? 0.047 : 0.014) * k ** 2 : 0)
  // Leave the wheel-centre sections on-axis. The bumper wraps only
  // beyond the hub, with a continuous slope through the wheel opening.
  const bent = (z: number, x: number) => {
    const lead = axleDistance + 0.296
    const q = ramp((abs(z) - lead) / (abs(z < 0 ? front : rear) - lead))
    return (
      z -
      Math.sign(z) *
        q *
        q *
        (1.49 - 0.49 * q) *
        (hatch ? 0.102 * x * x + 0.139 * x ** 8 : 0.117 * x * x + 0.102 * x ** 8)
    )
  }
  const lower = (y: number) =>
    1 - 0.072 * ramp((0.446 - y) / 0.289) ** 2 - (hatch ? 0.047 : 0.038) * ramp((y - 0.522) / 0.47) ** 2
  function face(s: number, x: number, y: number) {
    const z = s < 0 ? front : rear,
      k = x / (width(z) * lower(y))
    let drop: number
    let press = 0
    if (s < 0) {
      drop =
        (hatch ? 0.041 : 0.028) * ease((y - 0.504) / 0.193) +
        0.035 * ramp((0.321 - y) / 0.179) ** 2 +
        0.012 * ease((0.444 - y) / 0.058) -
        0.01 * ease((0.249 - y) / 0.052)
      const sidePocket = ease((abs(x) - 0.386) / 0.154) * ease((0.821 - abs(x)) / 0.116)
      press =
        (hatch ? 0.016 : 0.026) * sidePocket * ease((0.448 - y) / 0.096) * ease((y - 0.188) / 0.054) +
        0.013 * ease((0.529 - abs(x)) / 0.075) * ease((0.39 - y) / 0.067) * ease((y - 0.181) / 0.067) +
        0.006 *
          ease((abs(x) - 0.405) / 0.126) *
          ease((0.717 - y) / 0.082) *
          ease((y - 0.47) / 0.075) *
          ease((0.777 - abs(x)) / 0.076)
    } else if (hatch) {
      // Scirocco has the plate low in the bumper below the hatch and emblem.
      drop =
        0.068 * ease((y - 0.599) / 0.088) +
        0.071 * ease((y - 0.826) / 0.204) +
        0.044 * ease((0.405 - y) / 0.25) +
        0.017 * ease((0.389 - y) / 0.041)
      press =
        0.066 *
        ease((0.59 - abs(x) - 0.18 * ramp((y - 0.363) / 0.171)) / 0.126) *
        ease((y - 0.347) / 0.05) *
        ease((0.561 - y) / 0.042)
    } else {
      drop =
        0.078 * ease((y - 0.454) / 0.16) +
        0.016 * ease((y - 0.487) / 0.029) +
        0.013 * ease((y - 0.852) / 0.177) +
        0.054 * ease((0.352 - y) / 0.184)
      press = 0.052 * ease((0.393 - abs(x)) / 0.073) * ease((y - 0.572) / 0.081) * ease((0.833 - y) / 0.033)
    }
    const radius = s > 0 ? (hatch ? 0.036 : 0.029) : 0.052
    const roll = radius * ramp(1 - (crown(z, k) - y) / radius) ** 3 * (1 - k ** 8)
    return bent(z, k) - s * (drop * max(0, 1 - k ** 6) + press + roll)
  }
  const arch = (z: number) => {
    const d = abs(abs(z) - axleDistance)
    return d < 0.364 ? 0.33 + sqrt(0.364 ** 2 - d * d) : mix(0.33, 0.158, ramp((d - 0.364) * 50))
  }
  function station(z: number): P[] {
    const h = deck(z),
      low = arch(z),
      f = fender(z),
      w = width(z)
    const crease = hatch ? 0.803 + 0.049 * z + 0.029 * f : 0.796 + 0.049 * z
    const waist = hatch ? 0.012 * f : 0.005
    // Keep a narrow shoulder break through the F30 door handles. The VW
    // door is convex, with a broad concavity just above the rubbing strip.
    const door = 1 - ease((abs(z) - 0.7) / 0.412)
    const mount = 0.294 + 0.012 * z
    const profile = [
      [0.961 - 0.03 * door, low],
      [0.982 - 0.018 * door, low + 0.008],
      [0.993 - 0.006 * door, low + 0.019],
      [0.994 - 0.006 * door, max(low + 0.025, mount - 0.018)],
      [0.997 - 0.006 * door, max(low + 0.034, mount)],
      [0.986 - (hatch ? 0.045 : 0.034) * door, max(low + 0.044, 0.387 + 0.033 * z)],
      [0.993 - (hatch ? 0.026 : 0.016) * door, max(low + 0.052, min(h - 0.188, 0.574 + 0.029 * z))],
      [0.998 - 0.006 * door, max(low + 0.059, min(h - 0.161, crease - (hatch ? 0.053 : 0.046)))],
      [1, max(low + 0.064, min(h - 0.138, crease - (hatch ? 0.025 : 0.011)))],
      [hatch ? 0.993 : 0.999, max(low + 0.074, min(h - 0.112, crease))],
      [hatch ? 0.964 : 0.977, max(low + 0.081, h - 0.088 + waist)],
      [hatch ? 0.931 : 0.959, h - 0.073 + waist],
      [hatch ? 0.917 : 0.929, h - 0.033 + waist * 0.78],
      [0.899, h - 0.011 + 0.004 * f],
      [0.838, h + 0.001 + 0.007 * f],
      [0.753, h + 0.007 + 0.008 * f],
      [0.689, h + 0.008 + 0.005 * f],
      [0.572, h + 0.017],
      [0.47, h + 0.025],
      [0.429, h + 0.034],
      [0.323, h + 0.038],
      [0.148, h + 0.04],
      [0, h + 0.041],
    ]
    const b = z < 0 ? front : rear
    const span = abs(b) - axleDistance
    const end = ease((abs(z) - axleDistance - 0.127) / (span - 0.127))
    const corner = ease((abs(z) - axleDistance - 0.38) / (span - 0.38))
    return profile.map(([k, y], t): P => {
      const X = mix(k, 1, end * ramp((13 - t) / 4))
      const crest = crown(z, X)
      const Y = mix(
        y,
        t < 9
          ? mix(0.158, crown(z, 1), [0, 0.017, 0.032, 0.105, 0.198, 0.29, 0.505, 0.695, 0.874][t])
          : crest,
        mix(corner, end, ease((t - 3) / 7)),
      )
      const x = X * w * mix(1, lower(Y), mix(corner, end, ease((Y - 0.425) / 0.386)))
      const yEnd = t >= 9 ? crown(b, X) : Y
      const Z = bent(z, X) + (face(Math.sign(b), X * width(b) * lower(yEnd), yEnd) - bent(b, X)) * end
      return [x, Y, Z]
    })
  }
  const { shell, atHeight, skin } = coachwork(
    station,
    front,
    rear,
    axleDistance,
    cowl + 0.19,
    screenBase - 0.35,
    width,
    lower,
    crown,
    face,
    paint,
    black,
    add,
  )
  for (const s of both) {
    panel(black, 176, 1, (u, v) => {
      const [x, y, z] = shell(mix(front, rear, u), s, 0)
      return [x * (1 - v * 0.48), y - v * 0.029, z]
    })
    for (const axle of both) {
      const z = axle * axleDistance
      // A continuous dark inner fender hides the chassis through the
      // gap above a tyre and keeps the rolled lip shadowed in side views.
      panel(black, 42, 2, (u, v) => {
        const a = u * PI,
          d = z + 0.364 * cos(a)
        return [s * (width(d) - 0.014 - v * 0.255), 0.33 + 0.364 * sin(a), bent(d, 1)]
      })
      // Round over the arch lip, fading it into each vertical return.
      panel(paint, 56, 5, (u, v) => {
        const t = (u * 56 - 6) / 44
        const a = PI * ramp(t)
        const fall = (abs(t - ramp(t)) * 44) / 6
        const d = z + (0.365 + (hatch ? 0.035 : 0.037) * v + 0.017 * fall * (1 - v)) * cos(a)
        const depth = 0.002 - 0.014 * v ** 1.87 - 0.025 * fall ** 1.6
        return [
          s * (width(d) + depth),
          0.33 + (0.364 + (hatch ? 0.035 : 0.037) * v) * sin(a) - fall * 0.16,
          bent(d, 1),
        ]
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
    // The coupé has one long door on each flank. The saloon has four shorter doors.
    const flank = (y: number, z: number, off: number) => atHeight(s, y, z, off)
    for (const z of hatch ? [-0.787, 0.544] : [-0.768, 0.306]) {
      const back = z > 0
      // The door opening starts above the rocker, not on the undertray.
      line(
        black,
        samples(58, (u) => {
          const d = z + (back ? -0.036 : -0.015) * sin(u * PI) + (back ? -0.027 : 0.021) * (1 - u) ** 8
          return flank(mix(0.295 + 0.012 * z, shell(z, s, 13)[1], u), d, 0.002)
        }),
        0.0024,
        62,
      )
    }
    // Rake the back door over the wheel house on an independent curve.
    // The wheel aperture rises steeply here, so interpolate by height.
    if (!hatch)
      line(
        black,
        samples(62, (u) => {
          const z = axleDistance - 0.464 + 0.396 * u ** 1.32 - 0.025 * (1 - u) ** 5
          const y = mix(0.306, shell(axleDistance - 0.068, s, 13)[1], u)
          return flank(y, z, 0.0024)
        }),
        0.0026,
        70,
        4,
      )
    line(
      graphite,
      samples(18, (u) =>
        flank(
          (hatch ? 0.691 : 0.59) + (hatch ? 0.127 : 0.186) * u ** 1.1,
          axleDistance + (hatch ? 0.183 : 0.256) + (hatch ? 0.335 : 0.617) * u,
          0.0014,
        ),
      ),
      0.0023,
      24,
    )
    if (s > 0)
      line(
        graphite,
        samples(26, (u) =>
          flank(0.845 + 0.072 * sin(u * 2 * PI), axleDistance + 0.167 + 0.081 * cos(u * 2 * PI), 0.0015),
        ),
        0.0026,
        30,
      )
    for (const z of hatch ? [0.381] : [0.14, 1.081]) {
      const h = hatch ? 0.779 : 0.808 + 0.052 * z
      // Sculpted pull pocket, return lips and floating bridge. Use the same
      // curvature as the door rather than a rectangular block on its tangent.
      const pocket = (u: number, v: number): P => {
        const a = u * 2 * PI
        return flank(h + 0.037 * sin(a) * v, z + 0.081 * cos(a) * v, 0.007 + 0.002 * v)
      }
      panel(graphite, 30, 6, pocket)
      panel(paint, 25, 5, (u, v) => {
        const p = pocket(0.52 + 0.46 * u, 0.24 + 0.76 * v)
        p[0] += 0.004 * s
        return p
      })
      const pull = (u: number, v: number): P => {
        const a = 2 * PI * v
        const bulge = 0.012 + 0.009 * sin(PI * u)
        return flank(
          h + 0.008 + bulge * sin(a),
          z + 0.191 * (u - 0.5),
          0.016 + 0.015 * sin(PI * u) + 0.014 * cos(a),
        )
      }
      panel(paint, 20, 10, pull)
      for (const k of [0, 1]) {
        panel(paint, 14, 2, (u, v) => {
          const [x, y, d] = pull(k, u)
          return [mix(x, flank(h, d, 0)[0], v), mix(y, h, v), d]
        })
      }
      line(
        graphite,
        samples(16, (v) => pull(0.861, v)),
        0.0018,
      )
      line(
        gunmetal,
        samples(16, (u) => pull(0.07 + 0.756 * u, 0.119)),
        0.0016,
      )
    }
    const cut = (u: number, v: number): P => {
      const z = mix(-sill + 0.009, sill - 0.023, u)
      const height = hatch ? 0.052 * (1 - 0.38 * u ** 8) : 0.005
      return flank(0.294 + 0.012 * z + height * (v - 0.5), z, 0.002 + 0.012 * sin(v * PI))
    }
    panel(hatch ? graphite : black, 44, 6, cut)
    if (hatch)
      line(
        black,
        samples(32, (u) => cut(u, 0.05)),
        0.003,
      )
    block(black, [0.084, 0.029, 2 * sill], [0.83 * s, 0.155, 0])
  }
  block(black, [1.49, 0.31, spec.length - 0.656], [0, 0.306, (front + rear) / 2], 0.079)

  // The hatch roof runs almost to the rear bumper. F30 C-pillars
  // descend into the horizontal boot shoulder behind the kink.
  const roof = (u: number, k: number): P =>
    hatch
      ? [
          k * (0.576 + 0.076 * sin(PI * u) + 0.021 * u),
          1.406 - 0.049 * (2 * u - 1) ** 2 - 0.038 * k * k - 0.021 * k ** 6 - 0.005 * u,
          -0.33 + 1.879 * u + 0.066 * k * k * (1 - 2 * u),
        ]
      : [
          k * (0.571 + 0.069 * sin(PI * u)),
          1.429 - 0.043 * (2 * u - 1) ** 2 - 0.016 * (2 * u - 1) ** 4 - 0.038 * k * k - 0.019 * k ** 6,
          -0.185 + 1.247 * u + 0.061 * k * k * (1 - 2 * u),
        ]
  panel(paint, 34, 24, (u, v) => roof(v, 2 * u - 1))
  panel(graphite, 20, 9, (u, v) => {
    const [x, y, z] = roof(v, 0.99 * (2 * u - 1))
    return [x, y - 0.015, z]
  })
  const pane = (end: number, t: number, k: number): P => {
    const [x, y, z] = roof(end, k)
    const d = end ? screenBase - (hatch ? 0.109 : 0.112) * k * k : cowl + 0.163 * k * k
    return [
      mix(x, k * (end ? 0.746 : 0.768), t) + k * (end ? 0.033 : 0.037) * sin(t * PI),
      mix(y, deck(d) + 0.039 - 0.046 * k * k, t) + (end ? (hatch ? 0.011 : 0.018) : 0.034) * sin(t * PI),
      mix(z, d, t) + (end ? 0.023 : -0.027) * sin(t * PI) * (1 - k * k),
    ]
  }
  for (const end of [0, 1]) {
    panel(glass, 36, 18, (u, v) => pane(end, v, (2 * u - 1) * (end ? 0.921 : 0.974)))
    for (const v of [0, 1])
      line(
        black,
        samples(21, (u) => pane(end, v, 2 * u - 1)),
        0.008,
        30,
      )
    panel(paint, 32, 3, (u, v) => {
      const k = 2 * u - 1,
        [x, y, z] = pane(end, 1, k)
      return [x, y + 0.001 - 0.032 * v, z + (end ? 1 : -1) * v * 0.05]
    })
    for (const s of both) {
      panel(paint, 7, 15, (u, v) => {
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
      const p = roof(u, s),
        p0 = roof(0, s),
        p1 = roof(1, s)
      // Transfinite blend. Both screens and the roof rail match along
      // their entire shared edges, including the curved header corners.
      const at = (k: number) => mix(a[k], b[k], u) + (p[k] - mix(p0[k], p1[k], u)) * (1 - v)
      const fullness = 0.021 * v + 0.016 * sin(PI * v)
      const z = at(2)
      const sillHeight = deck(z) - 0.007
      const sillOffset = sillHeight - mix(pane(0, 1, s)[1], pane(1, 1, s)[1], u)
      return [at(0) + s * (fullness * sin(u * PI) + off), at(1) + sillOffset * v ** 3, z]
    }
    const left = (v: number) => 0.025 - 0.018 * v + 0.106 * (1 - v) ** 6
    // Project the C-pillar to a longitudinal position. This is independent
    // of the strongly raked windscreen edge, especially at the Hofmeister kink.
    const right = (v: number) => {
      const start = pane(0, v, s)[2],
        finish = pane(1, v, s)[2]
      const z = hatch
        ? 1.139 + 0.059 * sin(v * PI) - 0.215 * v ** 6 - 0.142 * (1 - v) ** 8
        : 0.884 + 0.797 * v - 0.404 * v ** 4 - 0.112 * (1 - v) ** 6
      return ramp((z - start) / (finish - start))
    }
    const glazingDepth = (u: number) => (hatch ? 1 - 0.131 * u ** 3 : 1)
    const window = (u: number, v: number, off = 0) => {
      const t = v * glazingDepth(u)
      return side(mix(left(t), right(t), u), t, off)
    }
    panel(glass, 36, 12, (u, v) => window(u, v))
    for (const s2 of both) panel(paint, 14, 17, (u, v) => side(s2 < 0 ? u * left(v) : mix(right(v), 1, u), v))
    panel(paint, 28, 4, (u, v) => window(u, v * 0.093, 0.003))
    panel(paint, 36, 8, (u, v) => {
      const t = mix(glazingDepth(u) * 0.965, 1, v)
      return side(mix(left(t), right(t), u), t, 0.003)
    })
    for (const d of [0.09, 0.965]) {
      line(
        black,
        samples(25, (u) => window(u, d, 0.003)),
        0.015,
        32,
      )
      line(
        hatch ? graphite : gunmetal,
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
        hatch ? graphite : gunmetal,
        samples(20, (v) => window(u, 0.09 + 0.875 * v, 0.014)),
        0.007,
        24,
      )
    }
    for (const [u, w] of hatch
      ? [[0.528, 0.046]]
      : [
          [0.436, 0.058],
          [0.701, 0.014],
        ]) {
      panel(black, 4, 16, (a, b) =>
        side(
          u + (hatch ? 0 : u > 0.6 ? 0.026 : -0.019) * b + ((2 * a - 1) * w) / (1 + b),
          0.089 + b * (hatch ? 0.845 : 0.877),
          0.009,
        ),
      )
      line(
        graphite,
        samples(9, (v) =>
          side(u + (hatch ? 0 : u > 0.6 ? 0.026 : -0.019) * v, 0.106 + (hatch ? 0.809 : 0.843) * v, 0.012),
        ),
        0.003,
      )
    }
    line(
      paint,
      samples(17, (u) => side(u, 0)),
      0.008,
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
    panel(paint, 52, 3, (u, v) => {
      const [x, y, z] = side(u, 1)
      const [X, Y] = shell(z, s, 13)
      return [mix(x, X, v), mix(y, Y, v) + 0.002 * sin(v * PI), z]
    })
    // Front and rear head restraints, parcel shelf and mirror repeaters.
    for (const z of [0.32, 1.213]) {
      block(graphite, [0.49, 0.48, 0.174], [s * 0.368, 0.801, z], 0.059, [0.174, 0, 0])
      block(black, [0.256, 0.185, 0.152], [s * 0.368, z > 1 ? 1.053 : 1.11, z + 0.066], 0.059)
    }
    const mirrorY = hatch ? 1.015 : 1.046
    block(graphite, [0.136, 0.052, 0.077], [s * (mirror - 0.091), mirrorY - 0.054, mirrorZ - 0.026], 0.025, [
      0,
      -s * 0.336,
      s * 0.449,
    ])
    // Swept, tapered mirror housing, lower shell and integral turn indicator.
    const housing = (u: number, v: number): P => {
      const t = 2 * PI * u
      const f = cos(t),
        g = sin(t)
      const radius = 1 - 0.79 * v ** 2.48
      const y = 0.063 * g * radius
      return [
        s * (mirror + 0.109 * f * radius + 0.008 * g),
        mirrorY + y + 0.011 * f,
        mirrorZ + 0.048 - 0.142 * v + 0.028 * f * radius,
      ]
    }
    panel(paint, 18, 8, (u, v) => housing(0.548 * u, v))
    panel(graphite, 17, 8, (u, v) => housing(0.548 + 0.452 * u, v))
    panel(paint, 28, 2, (u, v) => {
      const [x, y, z] = housing(u, 1)
      return [mix(x, s * mirror, v), mix(y, mirrorY, v), z]
    })
    panel(gunmetal, 32, 5, (u, v) => {
      const [x, y, z] = housing(u, 0)
      return [mix(s * mirror, x, v), mix(mirrorY, y, v), mix(mirrorZ + 0.051, z, v)]
    })
    line(
      black,
      samples(32, (u) => housing(u, 0)),
      0.0055,
      36,
    )
    line(
      chrome,
      samples(21, (u) => housing(0.017, 0.17 + 0.76 * u)),
      0.0045,
      25,
    )
    // Fine front fender shut line and the lower edge of the bonnet.
    line(
      graphite,
      samples(22, (u) => atHeight(s, 0.617 + 0.077 * u, -axleDistance - 0.226 - 0.325 * u, 0.0022)),
      0.0023,
      24,
    )
    line(
      black,
      samples(24, (u) => {
        const [x, y, z] = shell(front, s, mix(hatch ? 17 : 16, 22, u))
        return [x, y + 0.001, z]
      }),
      0.0027,
      26,
    )
    // Radiused bonnet and boot lid seams, tucked into the shoulder.
    for (const end of hatch ? [front] : [front, rear]) {
      line(
        black,
        samples(24, (u) => {
          const [x, y, z] = shell(
            mix(end, end > 0 ? screenBase - 0.09 : cowl + 0.092, u),
            s,
            end > 0 ? 15 : hatch ? 17 - 4.62 * u : 16 - 2.51 * u,
          )
          return [x, y + 0.001, z]
        }),
        0.0027,
        34,
        4,
      )
    }
  }
  block(black, [1.485, 0.182, 2.53], [0, 0.742, 0.344], 0.062)
  block(black, [1.397, 0.149, 0.416], [0, 0.891, 1.499], 0.036)
  add(rubber, new T.TorusGeometry(0.163, 0.016, 7, 30).rotateX(-0.4).translate(-0.375, 0.947, -0.372))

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
  const smoked = mat(0x26080d, 0.24, 0.17),
    clear = mat(0x989ca0, 0.42, 0.155)
  const diffuser = mat(0x1d1d1d, 0.4, 0.51)
  const ruby = new T.MeshPhysicalMaterial({
    color: hatch ? 0x530009 : 0x78000e,
    metalness: 0.38,
    roughness: 0.19,
    clearcoat: 1,
    side: T.DoubleSide,
    emissive: 0x250006,
  })
  const reflector = mat(0xc90008, 0.46, 0.19)
  const rearCover = new T.MeshPhysicalMaterial({
    color: 0x500614,
    metalness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.064,
    roughness: 0.097,
    transparent: true,
    opacity: 0.183,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const grill = mat(0x101215, 0.38, 0.35)
  const headGlass = new T.MeshPhysicalMaterial({
    color: 0x476275,
    clearcoat: 1,
    roughness: 0.085,
    metalness: 0.45,
    transparent: true,
    opacity: 0.128,
    side: T.DoubleSide,
  })
  const roundel = paintedLabel(384, 384, (ctx) => {
    ctx.translate(192, 192)
    const circle = (r: number, fill: string) => {
      ctx.beginPath()
      ctx.arc(0, 0, r, 0, PI * 2)
      ctx.fillStyle = fill
      ctx.fill()
    }
    const chrome = ctx.createLinearGradient(0, -168, 0, 169)
    chrome.addColorStop(0, '#fafbf8')
    chrome.addColorStop(0.52, '#a0a6ab')
    chrome.addColorStop(0.57, '#656f78')
    chrome.addColorStop(1, '#e3e6eb')
    circle(190, '#ebedef')
    circle(176, hatch ? '#0c1117' : '#090d11')
    if (hatch) {
      ctx.strokeStyle = chrome
      ctx.lineWidth = 31
      ctx.lineJoin = 'miter'
      ctx.beginPath()
      ctx.arc(0, 0, 168, 0, 2 * PI)
      ctx.stroke()
      for (const sign of both) {
        ctx.beginPath()
        ctx.moveTo(63 * sign, -148)
        ctx.lineTo(0, -19)
        ctx.lineTo(-63 * sign, -148)
        ctx.stroke()
        ctx.beginPath()
        ctx.moveTo(148 * sign, -79)
        ctx.lineTo(58 * sign, 121)
        ctx.lineTo(7 * sign, 13)
        ctx.lineTo(-7 * sign, 13)
        ctx.lineTo(-58 * sign, 121)
        ctx.lineTo(-148 * sign, -79)
        ctx.stroke()
      }
    } else {
      circle(122, '#f1f3ef')
      for (const angle of [0, PI]) {
        ctx.beginPath()
        ctx.moveTo(0, 0)
        ctx.arc(0, 0, 116, angle, angle + PI / 2)
        ctx.fillStyle = '#1684d0'
        ctx.fill()
      }
      ctx.fillStyle = '#fcfcfc'
      ctx.font = 'bold 51px Arial'
      ctx.textAlign = 'center'
      ;['B', 'M', 'W'].forEach((letter, i) => {
        ctx.save()
        ctx.rotate((i - 1) * 0.7)
        ctx.fillText(letter, 0, -131)
        ctx.restore()
      })
    }
  })
  roundel.alphaTest = 0.12
  roundel.transparent = false
  roundel.depthWrite = true
  const mountEmblem = (x: number, y: number, z: number, r: number, angle: number) => {
    const mount = (g: T.BufferGeometry, d: number) =>
      g
        .rotateZ(angle < -1 ? PI : 0)
        .translate(0, 0, d)
        .rotateX(angle)
        .translate(x, y, z)
    add(black, mount(new T.CylinderGeometry(r, r, 0.012, 36).rotateX(PI / 2), -0.006))
    add(roundel, mount(new T.PlaneGeometry(r * 2, r * 2), 0.001))
    add(chrome, mount(new T.TorusGeometry(r, 0.0025, 5, 38), 0.0015))
  }
  const badgeY = hatch ? 0.858 : 0.909
  mountEmblem(0, badgeY, face(1, 0, badgeY) + 0.01, hatch ? 0.061 : 0.042, hatch ? -0.307 : -0.056)
  function lettering(text: string, x: number, y: number, w: number) {
    const trim = paintedLabel(640, 100, (ctx) => {
      ctx.font = 'bold 87px Arial'
      const g = ctx.createLinearGradient(0, 8, 0, 93)
      g.addColorStop(0, '#f3f6fb')
      g.addColorStop(0.41, '#dbdede')
      g.addColorStop(0.55, '#596571')
      g.addColorStop(0.86, '#ffffff')
      ctx.scale(608 / ctx.measureText(text).width, 1)
      ctx.fillStyle = '#2d2d2d'
      ctx.fillText(text, 4, 91)
      ctx.fillStyle = g
      ctx.fillText(text, 2, 82)
    })
    trim.side = T.DoubleSide
    panel(trim, 15, 3, (u, v) => skin(1, x + w * u, y + 0.028 * v, 0.009))
  }
  if (hatch) {
    lettering('SCIROCCO', -0.376, 0.752, 0.183)
    lettering('TSI', 0.288, 0.752, 0.069)
    // Glass hatch, cantilevered roof spoiler and wiper.
    const blade = (u: number, v: number, dy: number): P => {
      const k = 2 * u - 1
      const [x, y, z] = roof(1, k)
      return [x * 1.026, y + 0.01 - 0.033 * v * v + dy, z + v * (0.175 - 0.036 * k * k) - 0.028]
    }
    for (const dy of [-0.026, 0]) panel(dy === 0 ? paint : black, 26, 4, (u, v) => blade(u, v, dy))
    panel(paint, 26, 2, (u, v) => blade(u, 1, -0.026 * v))
    for (const t of [0, 1]) panel(paint, 5, 2, (u, v) => blade(t, u, -0.026 * v))
    block(black, [0.375, 0.026, 0.024], [0, 1.31, 1.69])
    block(brakeLens, [0.345, 0.013, 0.021], [0, 1.314, 1.704])
    line(
      black,
      samples(19, (u) => {
        const [x, y, z] = pane(1, 0.868 - 0.057 * u, 0.164 - 0.702 * u)
        return [x, y + 0.009, z + 0.022]
      }),
      0.008,
      25,
    )
    line(
      graphite,
      samples(11, (u) => {
        const [x, y, z] = pane(1, 0.873 - 0.039 * u, 0.223 - 0.386 * u)
        return [x, y + 0.018, z + 0.027]
      }),
      0.012,
      17,
    )
    const [xWiper, yWiper, zWiper] = pane(1, 0.873, 0.223)
    add(
      graphite,
      new T.CylinderGeometry(0.015, 0.015, 0.031, 12)
        .rotateX(PI / 2)
        .translate(xWiper, yWiper + 0.012, zWiper + 0.021),
    )
    line(
      black,
      samples(46, (u) => skin(1, (u - 0.5) * 0.93, 0.702 + 0.019 * (2 * u - 1) ** 4, 0.004)),
      0.003,
      48,
    )
    for (const s of both) {
      // A painted return beneath the plate meets a broad black valance.
      panel(paint, 26, 5, (u, v) => {
        const x = s * (0.463 + 0.354 * u)
        return skin(1, x, 0.365 + 0.013 * u + 0.064 * v, 0.001 + 0.006 * sin(PI * u) * sin(PI * v))
      })
      const [xLid, yLid, zLid] = shell(rear, s, 15)
      const seam = samples(26, (u) => skin(1, mix(s * 0.44, xLid, ease(u)), mix(0.714, yLid, u), 0.003))
      seam.push([xLid, yLid + 0.001, zLid])
      for (let i = 1; i <= 8; i++) {
        const [x, y, z] = shell(mix(rear, screenBase - 0.063, i / 8), s, 15)
        seam.push([x, y + 0.001, z])
      }
      line(black, seam, 0.0024, 38)
    }
  } else {
    const trim = paintedLabel(512, 110, (c) => {
      const g = c.createLinearGradient(0, 6, 0, 100)
      g.addColorStop(0, '#fff')
      g.addColorStop(0.48, '#eee')
      g.addColorStop(0.52, '#75818b')
      g.addColorStop(1, '#fff')
      c.font = 'italic bold 119px Arial'
      c.scale(1.52, 1)
      c.fillStyle = '#242a33'
      c.fillText('320i', 14, 102)
      c.fillStyle = g
      c.fillText('320i', 11, 96)
    })
    panel(trim, 13, 2, (u, v) => skin(1, 0.273 + 0.172 * u, 0.871 + 0.039 * v, 0.007))
    block(black, [0.398, 0.037, 0.117], [0, 1.32, 1.061], 0.014)
    block(brakeLens, [0.336, 0.013, 0.012], [0, 1.329, 1.122], 0.004)
    for (const s of both) {
      const [xLid, yLid] = shell(rear, 1, 15)
      const path = new T.CatmullRomCurve3(
        [
          [0, 0.516],
          [0.32, 0.519],
          [0.462, 0.541],
          [0.502, 0.597],
          [0.524, 0.711],
          [0.567, 0.887],
          [xLid, yLid],
        ].map(([x, y]) => point(x, y, 0)),
      )
      line(
        black,
        samples(43, (u) => {
          const p = path.getPoint(u)
          return skin(1, s * p.x, p.y, 0.004)
        }),
        0.003,
        46,
      )
    }
    line(
      chrome,
      samples(37, (u) => skin(1, (u - 0.5) * 1.31, 0.268 + 0.023 * (2 * u - 1) ** 4, 0.012)),
      0.005,
      41,
    )
    line(
      graphite,
      samples(28, (u) => skin(1, (u - 0.5) * 0.777, 0.832 - 0.012 * (2 * u - 1) ** 8, 0.01)),
      0.005,
      36,
    )
  }
  // Shark fin antenna over the rear header.
  const [, antennaY, antennaZ] = roof(hatch ? 0.926 : 0.857, 0)
  panel(hatch ? graphite : paint, 16, 8, (u, v) => [
    0.029 * cos(2 * PI * u) * (1 - v),
    antennaY - 0.019 + v * (hatch ? 0.058 : 0.044),
    antennaZ + 0.099 * sin(2 * PI * u) * (1 - v) + 0.048 * v,
  ])
  for (const s of both) {
    const lens = (u: number, v: number, d: number): P => {
      let x: number, lo: number, hi: number
      if (hatch) {
        x = 0.396 + 0.705 * u + 0.041 * v * (1 - u)
        lo = 0.704 + 0.008 * u + 0.163 * u ** 6 + 0.008 * (1 - u) ** 7
        hi = 0.731 + 0.22 * (1 - (1 - u) ** 4) - 0.066 * u ** 10
      } else {
        // Two separate light housings. Match the deck split and the
        // character line sweeping into the outer corner of the quarter.
        x = 0.371 + 0.709 * u + 0.023 * v + 0.018 * (2 * v - 1) ** 6 * (1 - u) ** 6
        lo = 0.674 + 0.008 * u + 0.147 * u ** 7 + 0.026 * (1 - u) ** 7
        hi = 0.819 + 0.063 * u + 0.064 * ease((u - 0.206) / 0.045) - 0.094 * u ** 6 - 0.015 * (1 - u) ** 9
      }
      return skin(
        1,
        s * x,
        mix(lo, hi, v),
        (d + 0.004 * sin(PI * u) * sin(PI * v)) * (1 - 0.51 * ease((u - 0.467) / 0.302)),
      )
    }
    outline(black, (u, v) => lens(u, v, 0.009), 0.005)
    panel(smoked, 52, 8, (u, v) => lens(u, v, 0.009))
    panel(ruby, 52, 8, (u, v) => lens(0.012 + 0.964 * u, 0.046 + 0.906 * v, 0.013))
    // Use a physical-height path for the light guides. Normalizing each
    // strip to the varying height of the lens produces a step at the lid.
    const guide = (u: number, v: number, d: number, upper: boolean): P => {
      const t = hatch ? 0.055 + 0.629 * u : 0.045 + 0.754 * u
      const [, bottom] = lens(t, 0, 0),
        [, top] = lens(t, 1, 0)
      const y = hatch
        ? upper
          ? 0.754 + 0.113 * sin(0.837 * PI * u) - 0.006 * u
          : 0.756 + 0.006 * u + 0.02 * u ** 6
        : upper
          ? 0.786 + 0.018 * u + 0.058 * ease((u - 0.543) / 0.27)
          : 0.733 + 0.007 * u + 0.053 * ease((u - 0.545) / 0.28)
      const radius = (hatch ? 0.009 : 0.013) * (0.72 + 0.28 * sin(u * PI))
      return lens(t, max(0.046, min(0.949, (y + v * radius - bottom) / (top - bottom))), d)
    }
    for (const upper of [false, true]) {
      const band = (m: T.Material, w: number, d: number) =>
        panel(m, 47, 2, (u, v) => guide(u, (2 * v - 1) * w, d, upper))
      band(smoked, 1.81, 0.017)
      band(tail, 0.9, 0.021)
      band(stop, 0.27, 0.023)
      band(glow, 2.62, 0.026)
      for (let i = 0; i < 22; i++) {
        const u = 0.056 + i * 0.04
        line(reflector, [guide(u, -1.58, 0.019, upper), guide(u, -1.04, 0.019, upper)], 0.0017, 1, 4)
      }
    }
    if (hatch) {
      line(
        tail,
        samples(21, (u) => {
          const a = guide(1, 0, 0.023, false),
            b = guide(1, 0, 0.023, true)
          return [
            mix(a[0], b[0], u) + s * 0.005 * sin(PI * u),
            mix(a[1], b[1], u),
            mix(a[2], b[2], u) - 0.021 * sin(PI * u),
          ]
        }),
        0.0068,
      )
      panel(red, 22, 5, (u, v) => lens(0.734 + 0.188 * u, 0.063 + 0.841 * v, 0.018))
      for (let i = 0; i < 9; i++)
        line(
          reflector,
          samples(9, (u) => lens(0.737 + 0.183 * u, 0.149 + i * 0.076, 0.021)),
          0.00175,
          9,
        )
      panel(clear, 22, 2, (u, v) => lens(0.128 + 0.473 * u, 0.058 + 0.084 * v, 0.018))
    } else {
      panel(smoked, 25, 4, (u, v) => lens(0.261 + 0.413 * u, 0.656 + 0.19 * v + 0.099 * u ** 2, 0.016))
      panel(red, 24, 3, (u, v) => lens(0.292 + 0.348 * u, 0.684 + 0.139 * v + 0.101 * u ** 2, 0.017))
      line(
        black,
        samples(14, (v) => lens(0.21 + 0.021 * v, v, 0.026)),
        0.0035,
      )
      panel(clear, 12, 3, (u, v) => lens(0.038 + 0.135 * u, 0.087 + 0.154 * v, 0.019))
      panel(red, 16, 6, (u, v) => lens(0.805 + 0.166 * u, 0.121 + 0.735 * v, 0.016))
      for (let i = 0; i < 7; i++)
        line(
          reflector,
          samples(9, (u) => lens(0.82 + 0.142 * u, 0.191 + i * 0.091, 0.018)),
          0.0017,
          9,
        )
    }
    for (let j = 0; j < 16; j++) {
      const t = hatch ? 0.134 + 0.029 * j : 0.045 + 0.008 * j
      line(
        j % 2 ? reverse : gunmetal,
        [lens(t, 0.081, 0.021), lens(t, hatch ? 0.141 : 0.197, 0.021)],
        0.00175,
        1,
        4,
      )
    }
    panel(rearCover, 43, 6, (u, v) => lens(0.008 + 0.98 * u, 0.022 + 0.958 * v, 0.025))
    const ref = (u: number, v: number): P =>
      skin(
        1,
        s * ((hatch ? 0.526 : 0.574) + (hatch ? 0.276 : 0.197) * u - 0.014 * v),
        (hatch ? 0.286 : 0.332) + 0.015 * u + (hatch ? 0.041 : 0.026) * v - 0.005 * (2 * u - 1) ** 8,
        0.012,
      )
    panel(red, 16, 2, ref)
    outline(graphite, ref, 0.004)
    line(
      reflector,
      samples(18, (u) => ref(u, 0.46)),
      0.005,
    )
    for (const x of [0.317, 0.682]) {
      const y = hatch ? 0.589 : 0.448
      add(
        graphite,
        new T.TorusGeometry(0.01, 0.0015, 4, 16).rotateY(s * 0.26).translate(...skin(1, x * s, y, 0.003)),
      )
    }
  }
  const valance = (u: number, v: number): P => {
    const x = (u - 0.5) * (hatch ? 1.391 : 1.509),
      a = abs(u * 2 - 1)
    return skin(
      1,
      x,
      0.149 +
        v * (hatch ? 0.182 - 0.146 * ease((a - 0.668) / 0.33) : 0.107 + 0.024 * a * a - 0.092 * a ** 10),
      0.009,
    )
  }
  panel(diffuser, 48, 8, valance)
  line(
    graphite,
    samples(47, (u) => valance(u, 0.821)),
    0.0073,
    52,
  )

  line(
    black,
    samples(32, (u) => valance(u, 1)),
    0.006,
    42,
  )
  // The recessed upper bumper parting line and the shaded underside
  // follow the bumper curvature continuously into the quarter panels.
  line(
    graphite,
    samples(72, (u) => {
      const k = u * 2 - 1
      return skin(1, k * 0.938, hatch ? 0.673 + 0.054 * k ** 6 : 0.502 + 0.212 * k ** 8, 0.003)
    }),
    0.0022,
    78,
  )
  panel(black, 32, 3, (u, v) => {
    const [x, y, z] = valance(u, 0)
    return [x, y - 0.004 * v, z - 0.233 * v]
  })
  // Two adjacent tailpipes on the left; dark bore inside the rolled metal lip.
  panel(black, 24, 6, (u, v) => {
    const a = 2 * u - 1
    return skin(1, (hatch ? -0.384 : -0.533) + 0.119 * a, 0.148 + (0.109 - 0.048 * a ** 6) * v, 0.013)
  })
  for (const x of hatch ? [-0.427, -0.342] : [-0.579, -0.487]) {
    const z = face(1, x, 0.218) + 0.016
    add(
      gunmetal,
      new T.CylinderGeometry(0.041, 0.04, 0.176, 30).rotateX(PI / 2).translate(x, 0.186, z - 0.087),
    )
    add(black, new T.CircleGeometry(0.039, 30).translate(x, 0.186, z + 0.001))
    add(chrome, new T.TorusGeometry(0.039, 0.0035, 6, 30).translate(x, 0.186, z + 0.001))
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
    const y = end > 0 ? (hatch ? 0.45 : 0.718) : hatch ? 0.451 : 0.434
    const z = end > 0 ? face(1, 0, y) + 0.015 : front - 0.018
    block(black, [0.55, 0.138, 0.025], [0, y, z - end * 0.017], 0.009)
    add(plate, new T.PlaneGeometry(0.52, 0.11).rotateY(end > 0 ? 0 : PI).translate(0, y, z))
  }
  // The upper and lower VW grilles have the same six-sided cells.
  // A tile carries the bevel highlight of each cell at game distances.
  const lattice = document.createElement('canvas')
  lattice.width = 128
  lattice.height = 96
  const ctx = lattice.getContext('2d')!
  ctx.fillStyle = '#030506'
  ctx.fillRect(0, 0, 128, 96)
  for (let i = -1; i <= 2; i++)
    for (let j = -1; j <= 2; j++) {
      const x = i * 128 + (j % 2) * 64,
        y = j * 48
      for (const [offset, col, width] of [
        [0, '#333940', 8],
        [-3, '#78828a', 2],
        [3, '#0d1015', 3],
      ] as const) {
        ctx.strokeStyle = col
        ctx.lineWidth = width
        ctx.beginPath()
        ;[
          [-36, 0],
          [36, 0],
          [61, 24],
          [36, 48],
          [-36, 48],
          [-61, 24],
          [-36, 0],
        ].forEach(([a, b]) => ctx.lineTo(a + x, b + y + offset))
        ctx.stroke()
      }
    }
  const weave = new T.CanvasTexture(lattice)
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(hatch ? 12 : 23, hatch ? 2.8 : 5)
  weave.anisotropy = 8
  weave.colorSpace = T.SRGBColorSpace
  grill.map = weave
  grill.color.setHex(0xa0a4a8)
  const clearLamp = mat(0xb9bec4, 0.86, 0.193)
  const amber = mat(0xcc6326, 0.54, 0.211)
  const bulb = mat(0x344258, 0.7, 0.126)
  // Both nose badges sit on the bonnet itself. Obtain the tangential
  // position and pitch directly from the centreline, not the grille.
  const [, hoodY, hoodZ] = shell(front + 0.054, 1, 22)
  mountEmblem(0, hoodY + 0.002, hoodZ, hatch ? 0.054 : 0.043, -PI / 2 - (hatch ? 0.427 : 0.381))
  if (hatch) {
    // Thin, straight upper intake and tapering three-bar lower grille.
    const slot = (u: number, v: number): P => {
      const x = (u - 0.5) * (0.98 - 0.067 * v)
      return skin(-1, x, 0.564 + 0.086 * v - 0.018 * x * x, 0.009)
    }
    panel(grill, 40, 4, slot)
    line(
      graphite,
      samples(26, (u) => slot(u, 0.098)),
      0.006,
      32,
    )
    line(
      black,
      samples(26, (u) => slot(u, 1)),
      0.005,
      32,
    )
  }
  const lowerIntake = (u: number, v: number): P => {
    const k = 2 * u - 1
    return skin(
      -1,
      k * (hatch ? 0.411 + 0.094 * v - 0.014 * (1 - v) ** 5 : 0.401 + 0.029 * v),
      0.207 + 0.009 * k * k + v * (hatch ? 0.186 : 0.151) - 0.016 * v * k ** 8,
      0.006,
    )
  }
  panel(grill, 32, 5, lowerIntake)
  outline(black, lowerIntake, 0.008)
  if (!hatch)
    for (const v of [0.216, 0.479, 0.766])
      line(
        graphite,
        samples(28, (u) => {
          const [x, y, z] = lowerIntake(u, v)
          return [x, y, z - 0.004]
        }),
        0.007,
        29,
      )
  for (const s of both) {
    if (!hatch) {
      // F30 kidney pair: separate rolled bezels and nine tapered vanes.
      const kidney = (u: number, v: number, offset: number): P => {
        const k = 2 * u - 1
        const x = s * (0.019 + 0.33 * u + 0.036 * u * v + 0.019 * (2 * v - 1) ** 6 * (1 - 2 * u))
        const y = 0.516 + 0.032 * k ** 6 + 0.006 * u + v * (0.17 - 0.057 * k ** 6 - 0.009 * u)
        return skin(-1, x, y, offset)
      }
      panel(black, 32, 10, (u, v) => kidney(u, v, 0.007))
      outline(gunmetal, (u, v) => kidney(u, v, 0.008), 0.012)
      outline(chrome, (u, v) => kidney(u, v, 0.012), 0.0085)
      for (let j = 1; j <= 9; j++) {
        const u = j / 10
        panel(black, 5, 9, (a, b) =>
          kidney(u + 0.042 * (a - 0.5) - 0.017 * sin(b * PI), b, 0.008 + 0.007 * sin(PI * a)),
        )
        line(
          gunmetal,
          samples(8, (b) => kidney(u - 0.012 * sin(b * PI), b, 0.014)),
          0.0021,
          9,
          4,
        )
      }
    }
    // The LCI's lamp touches the kidney, continuing the upper edge. The
    // Scirocco's wedge is shorter and swept upwards into the wing.
    const lens = (u: number, v: number, d: number): P => {
      const x = hatch
        ? 0.493 + 0.586 * u - 0.052 * v * (1 - u) - 0.026 * (2 * v - 1) ** 4 * u - 0.012 * u ** 3
        : 0.353 + 0.751 * u + 0.037 * v * (1 - u)
      const lo = hatch
        ? 0.532 + 0.015 * u + 0.137 * u ** 4 + 0.014 * (1 - u) ** 8
        : 0.536 + 0.065 * (1 - ease((u - 0.069) / 0.174)) + 0.153 * u ** 4 + 0.012 * u
      const hi = hatch
        ? 0.65 + 0.081 * u + 0.013 * sin(PI * u) - 0.034 * u ** 8
        : 0.659 + 0.077 * u - 0.019 * u ** 8
      const fade = 1 - 0.704 * ease((u - 0.374) / 0.53)
      return skin(-1, x * s, mix(lo, hi, v), fade * (d + 0.004 * sin(PI * u) * sin(PI * v)))
    }
    panel(black, 36, 8, (u, v) => lens(u, v, 0.009))
    outline(graphite, (u, v) => lens(u, v, 0.012), 0.006)
    panel(clearLamp, 40, 9, (u, v) => lens(0.025 + 0.93 * u, 0.035 + 0.866 * v, 0.012))
    panel(graphite, 37, 8, (u, v) => lens(0.029 + 0.907 * u, 0.106 + 0.67 * v, 0.014))
    panel(black, 16, 3, (u, v) => lens(0.066 + 0.489 * u, 0.215 + 0.491 * v, 0.015))
    // Two metallic bowls inside each housing. Cut off the upper portion
    // of both daytime running lamps below the F30's straight eyelid.
    for (const c of hatch ? [0.164, 0.408] : [0.298, 0.475]) {
      const inner = c < 0.34
      const a = hatch ? (inner ? 0.081 : 0.132) : 0.09
      const h = hatch ? (inner ? 0.261 : 0.364) : 0.371
      const reflectorPoint = (t: number, k: number, d: number): P => {
        const b = PI * 2 * t
        const X = cos(b),
          Y = sin(b)
        return lens(c + a * X * k - 0.017 * Y * k, 0.523 + h * k * Y, d)
      }
      panel(clearLamp, 26, 6, (u, v) => reflectorPoint(u, v, 0.017 + 0.005 * v))
      panel(bulb, 28, 5, (u, v) => reflectorPoint(u, 0.701 * v, 0.021 + 0.004 * (1 - v * v)))
      panel(gunmetal, 22, 4, (u, v) => reflectorPoint(u, 0.444 * v, 0.025 + 0.002 * (1 - v * v)))
      line(
        chrome,
        samples(22, (u) => reflectorPoint(u, 0.674, 0.025)),
        0.002,
        24,
      )
      line(
        clearLamp,
        samples(17, (u) => reflectorPoint(0.518 + 0.483 * u, 0.512, 0.026)),
        0.0035,
        21,
      )
      panel(black, 18, 2, (u, v) => reflectorPoint(u, 0.291 * v, 0.028))
      line(
        chrome,
        samples(8, (u) => reflectorPoint(0.13 + 0.113 * u, 0.245, 0.03)),
        0.0046,
        9,
      )
      for (let j = 0; j < 14; j++) {
        const t = 0.523 + 0.036 * j
        line(gunmetal, [reflectorPoint(t, 0.713, 0.024), reflectorPoint(t, 0.93, 0.022)], 0.0015, 1, 4)
      }
      if (!hatch || !inner) {
        const drl = (u: number, v: number): P => {
          const angle = (0.472 + 0.555 * u) * 2 * PI
          const k = 0.914 + 0.181 * v
          const x = cos(angle),
            y = sin(angle)
          return lens(c + a * k * x - 0.021 * y, 0.531 + h * k * max(hatch ? -0.908 : -0.832, y), 0.031)
        }
        panel(head, 33, 2, drl)
        line(
          head,
          samples(28, (u) => drl(u, 0.5)),
          0.0023,
          30,
        )
      }
    }
    for (let j = 0; j < 15; j++) {
      const u = 0.606 + j * 0.019
      line(j % 3 ? clearLamp : gunmetal, [lens(u, 0.267, 0.021), lens(u + 0.009, 0.701, 0.022)], 0.002, 1, 4)
    }
    panel(amber, 14, 3, (u, v) => lens(0.737 + 0.123 * u, 0.561 + 0.129 * v, 0.024))
    line(
      chrome,
      samples(19, (u) => lens(0.076 + 0.767 * u, 0.817, 0.028)),
      0.0045,
      27,
    )
    if (!hatch) {
      panel(head, 27, 2, (u, v) => lens(0.013 + 0.715 * u, 0.746 + 0.05 * v + 0.086 * u, 0.03))
      line(
        gunmetal,
        samples(23, (u) => lens(0.02 + 0.876 * u, 0.929, 0.02)),
        0.004,
        27,
      )
    }
    panel(headGlass, 42, 10, (u, v) => lens(u, v, 0.034))
    const sideIntake = (u: number, v: number, d: number): P => {
      const k = 2 * ramp(u) - 1
      const x = hatch ? 0.625 + 0.171 * u + 0.041 * v * (1 - u) : 0.373 + 0.415 * u - 0.022 * v * u
      const y = hatch
        ? 0.219 + 0.016 * k ** 6 + v * (0.19 - 0.027 * k ** 6)
        : 0.204 + 0.039 * k ** 6 + v * (0.124 + 0.078 * u - 0.054 * k ** 8)
      return skin(-1, x * s, y, d)
    }
    panel(grill, 22, 6, (u, v) => sideIntake(u, v, 0.007))
    outline(graphite, (u, v) => sideIntake(u, v, 0.01), 0.006)
    if (hatch) {
      for (let i = 0; i < 3; i++) {
        const h = 0.064 + 0.313 * i
        panel(i === 2 ? amber : i === 1 ? clearLamp : gunmetal, 18, 3, (u, v) =>
          sideIntake(0.11 + 0.813 * u, h + 0.224 * v, 0.015),
        )
        for (let j = 0; j < 9; j++) {
          const a = 0.145 + 0.091 * j
          line(
            i === 1 ? clearLamp : graphite,
            [sideIntake(a, h, 0.019), sideIntake(a, h + 0.219, 0.019)],
            0.0028,
            1,
          )
        }
        const blade = (u: number, v: number, d: number) =>
          sideIntake(-0.631 + 1.615 * u, h - 0.085 + 0.107 * v * (1 - (1 - u) ** 5), d)
        panel(graphite, 26, 3, (u, v) => blade(u, v, 0.021))
        line(
          black,
          samples(22, (u) => blade(u, 0.765, 0.023)),
          0.0055,
          23,
        )
      }
    } else {
      line(
        chrome,
        samples(21, (u) => sideIntake(0.028 + 0.631 * u, 0.406, 0.016)),
        0.0072,
        22,
      )
      const fog = (u: number, v: number, d: number): P =>
        sideIntake(0.743 + 0.104 * v * cos(u * 2 * PI), 0.523 + 0.256 * v * sin(u * 2 * PI), d)
      panel(clear, 19, 4, (u, v) => fog(u, v, 0.017))
      line(
        graphite,
        samples(21, (u) => fog(u, 1, 0.021)),
        0.0075,
        21,
      )
      line(
        chrome,
        samples(21, (u) => fog(u, 0.696, 0.022)),
        0.0041,
        21,
      )
      panel(gunmetal, 18, 3, (u, v) => fog(u, 0.614 * v, 0.022))
      panel(clearLamp, 12, 3, (u, v) => fog(0.5 + 0.5 * u, 0.551 * v, 0.025))
      line(
        chrome,
        samples(17, (u) => fog(0.557 + 0.387 * u, 0.473, 0.027)),
        0.0043,
      )
      panel(graphite, 24, 4, (u, v) => sideIntake(0.054 + 0.877 * u, 0.788 + 0.184 * v, 0.016))
      line(
        black,
        samples(26, (u) => sideIntake(0.051 + 0.581 * u, 0.567, 0.014)),
        0.0071,
        27,
      )
    }
    line(
      black,
      samples(28, (u) => skin(-1, s * u * 0.827, 0.182 + 0.017 * u + 0.003 * sin(PI * u), 0.006)),
      0.008,
      32,
    )
    for (const x of [0.338, 0.656]) {
      const y = hatch ? 0.472 : 0.454
      const [a, b, c] = skin(-1, x * s, y, 0.003)
      add(graphite, new T.TorusGeometry(0.009, 0.0013, 4, 14).rotateY(-0.29 * s).translate(a, b, c))
    }
    // Raised bonnet creases diverge towards the windscreen.
    panel(paint, 28, 3, (u, v) => {
      const z = mix(front + 0.057, cowl + 0.09, u)
      const [x1, h1, d1] = shell(z, s, 18),
        [x2, h2, d2] = shell(z, s, 19)
      const k = 0.065 + 0.896 * v
      return [
        mix(x1, x2, k),
        mix(h1, h2, k) + (hatch ? 0.0015 : 0.0036) * sin(v * PI) * sin(u * PI),
        mix(d1, d2, k),
      ]
    })
  }

  finish()
  // 18-inch split spokes. Continuous shoulder and sidewall profile, shallow tread
  // channels and machined split spokes over a recessed steel rotor.
  const wheels: { knuckle: T.Group; rolling: T.Group }[] = []
  const alloy = mat(0xc6c9cf, 0.764, 0.23)
  const rotor = mat(0x575a5e, 0.75, 0.362)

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
    for (const k of [-0.057, 0, 0.057]) ring(black, 0.326, 0.004, k)
    for (const r of [0.292, 0.249]) ring(rubber, r, 0.002, 0.113)
    hub(graphite, 0.234, 0.136, -0.009)

    hub(gunmetal, 0.094, 0.015, 0.076)

    // The caliper turns with steering only. Batch its housing and the
    // radially symmetric brake disc separately from the spinning spokes.
    const upright = new T.Group()
    const fixed = batch(upright)
    fixed.add(
      rotor,
      new T.CylinderGeometry(0.165, 0.165, 0.011, 38).rotateZ(PI / 2).translate(0.066 * s, 0, 0),
    )
    fixed.block(rotor, [0.038, 0.112, 0.05], [0.073 * s, 0.008, 0.15], 0.016)
    fixed.block(rotor, [0.012, 0.08, 0.034], [0.09 * s, 0.009, 0.146], 0.006)
    fixed.finish()
    ring(graphite, 0.123, 0.002, 0.073)
    ring(gunmetal, 0.152, 0.0015, 0.073)
    ring(graphite, 0.221, 0.009, 0.099)
    ring(gunmetal, 0.216, 0.007, 0.071)
    ring(alloy, 0.218, 0.003, 0.104)
    ring(alloy, 0.231, 0.008, 0.108)
    for (let j = 0; j < 5; j++) {
      const angle = (2 * PI * j) / 5
      for (const dir of both) {
        const spoke = (u: number, v: number): P => {
          const r = 0.04 + u * 0.189
          const flare = hatch ? 0.237 - 0.081 * u + 0.012 * sin(PI * u) : 0.212 + 0.039 * sin(PI * u)
          const width = hatch
            ? 0.034 + 0.009 * u - 0.009 * sin(PI * u)
            : 0.034 + 0.014 * u ** 3 - 0.006 * sin(PI * u)
          const a = angle + dir * (flare + (width * (v - 0.5)) / r)
          const depth = 0.095 + 0.018 * sin(u * PI * 0.798) + 0.009 * sin(v * PI) - 0.003 * u
          return [s * depth, r * cos(a), r * sin(a)]
        }
        w.panel(hatch ? graphite : alloy, 7, 4, spoke)
        if (hatch) {
          w.panel(alloy, 8, 2, (u, v) => {
            const [x, y, z] = spoke(u, 0.044 + (0.479 - 0.205 * u) * v)
            return [x + 0.0019 * s, y, z]
          })
        }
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
    hub(alloy, 0.065, 0.031, 0.096)
    hub(graphite, 0.034, 0.007, 0.113)
    ring(chrome, 0.031, 0.002, 0.117)
    w.add(roundel, new T.PlaneGeometry(0.058, 0.058).rotateY((s * PI) / 2).translate(s * 0.121, 0, 0))
    w.finish()
    for (const axle of both) {
      const knuckle = axle === 1 ? upright : upright.clone()
      const rolling = axle === 1 ? wheel : wheel.clone()
      knuckle.add(rolling)
      knuckle.position.set(s * (hatch ? 0.769 : 0.762), 0.328, axle * axleDistance)
      wheels.push({ knuckle, rolling })
      root.add(knuckle)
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
  shade(0, (front + rear) / 2, 3.25, spec.length * 1.37)
  for (const { knuckle } of wheels) shade(knuckle.position.x, knuckle.position.z, 0.65, 0.84)
  return {
    root,
    update(state: Drive, input: Controls, _dt: number) {
      root.position.set(state.x, 0, state.z)
      root.rotation.y = state.yaw
      body.rotation.x = state.longitudinalG * 0.023
      body.rotation.z = state.lateralG * 0.027
      for (const { knuckle, rolling } of wheels) {
        rolling.rotation.x = -state.travel / 0.328
        knuckle.rotation.y = knuckle.position.z < 0 ? -state.steering : 0
      }
      const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
      tail.color.setHex(braking ? 0xff423c : 0xd70c19)
      glow.opacity = braking ? 0.76 : 0.245
      spill.opacity = braking ? 0.35 : 0.055
      brakingLight.value = braking ? 1 : 0
      brakeLens.color.setHex(braking ? 0xff2723 : 0x560408)
      stop.color.setHex(braking ? 0xff9268 : 0xff362c)
      reverse.color.setHex(state.gear < 0 ? 0xffffff : 0x767678)
    },
  }
}
