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
    rear = spec.length - spec.front - (hatch ? 0 : 0.00283)
  const sill = axleDistance - 0.389
  const screenBase = hatch ? 1.872 : 1.808
  const cowl = hatch ? -1.213 : -1.036
  const mirror = hatch ? 0.9297 : 0.9057
  const mirrorZ = hatch ? -0.831 : -0.674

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
    roughness: 0.21,
    metalness: 0.68,
    clearcoat: 1,
    clearcoatRoughness: 0.095,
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
      float film=rearSpray*(.08+.14*smoothstep(.74,.97,dust));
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
      ? 0.841 + (0.057 + (z > 0 ? 0.011 : 0)) * fender(z) - 0.05 * (z / (z < 0 ? front : rear)) ** 9
      : 0.862 + 0.043 * fender(z) - 0.069 * (z / (z < 0 ? front : rear)) ** 10
  const deck = (z: number) =>
    hatch
      ? 0.88 +
        0.053 * z -
        0.066 * max(0, -z - 1.152) ** 2 +
        0.018 * ease((z - 0.43) / 1.025) +
        0.029 * fender(z)
      : 0.922 +
        0.041 * z -
        0.082 * max(0, -z - 1.08) ** 2 -
        0.147 * max(0, z - 1.853) ** 2 +
        0.018 * fender(z) +
        0.014 * Math.exp(-(((z - 2.35) / 0.095) ** 2))
  const crown = (z: number, k: number) => deck(z) + 0.038 - (z < 0 ? 0.086 : hatch ? 0.109 : 0.096) * k ** 4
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
        (hatch ? 0.129 * x * x + 0.119 * x ** 8 : 0.127 * x * x + 0.115 * x ** 8)
    )
  }
  const lower = (y: number) =>
    1 - 0.093 * ramp((0.446 - y) / 0.289) ** 2 - (hatch ? 0.058 : 0.043) * ramp((y - 0.522) / 0.47) ** 2
  function face(s: number, x: number, y: number) {
    const z = s < 0 ? front : rear,
      k = x / (width(z) * lower(y))
    let drop: number
    let press = 0
    if (s < 0) {
      drop = (hatch ? 0.068 : 0.047) * ease((y - 0.546) / 0.19) + 0.044 * ramp((0.377 - y) / 0.231) ** 2
    } else if (hatch) {
      // Scirocco has the plate low in the bumper below the hatch and emblem.
      drop =
        0.064 * ease((y - 0.534) / 0.145) +
        0.064 * ease((y - 0.861) / 0.192) +
        0.036 * ease((0.35 - y) / 0.198)
      press =
        0.066 *
        ease((0.586 - abs(x) - 0.177 * ramp((y - 0.292) / 0.183)) / 0.126) *
        ease((y - 0.254) / 0.075) *
        ease((0.515 - y) / 0.068)
    } else {
      drop =
        0.075 * ease((y - 0.466) / 0.143) +
        0.022 * ease((y - 0.859) / 0.151) +
        0.054 * ease((0.352 - y) / 0.184)
      press = 0.052 * ease((0.392 - abs(x)) / 0.084) * ease((y - 0.568) / 0.072) * ease((0.827 - y) / 0.036)
    }
    const radius = s > 0 ? (hatch ? 0.047 : 0.044) : 0.052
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
    const crease = hatch ? h - 0.149 : 0.785 + 0.037 * z
    const waist = hatch ? 0.014 * f : 0.008
    const profile = [
      [0.946, low],
      [0.983, low + 0.009],
      [0.997, low + 0.017],
      [1, max(low + 0.024, 0.217)],
      [0.994, max(low + 0.031, 0.273 + 0.034 * z)],
      [hatch ? 0.961 : 0.973, max(low + 0.038, 0.37 + 0.027 * z)],
      [0.984, max(low + 0.045, min(h - 0.17, 0.524 + 0.02 * z))],
      [0.998, max(low + 0.052, min(h - 0.143, crease - 0.061))],
      [1, max(low + 0.059, min(h - 0.124, crease - 0.013))],
      [0.996, max(low + 0.066, min(h - 0.098, crease))],
      [0.979, max(low + 0.074, h - 0.091 + waist)],
      [0.95, h - 0.054 + waist],
      [0.924, h - 0.025 + waist * 0.78],
      [0.892, h - 0.012 + 0.007 * f],
      [0.842, h + 0.001 + 0.007 * f],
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
      // Round over the arch lip, fading it into each vertical return.
      panel(paint, 56, 5, (u, v) => {
        const t = (u * 56 - 6) / 44
        const a = PI * ramp(t)
        const fall = (abs(t - ramp(t)) * 44) / 6
        const d = z + (0.365 + 0.04 * v + 0.017 * fall * (1 - v)) * cos(a)
        const depth = 0.005 - 0.013 * v * v - 0.025 * fall ** 1.6
        return [s * (width(d) + depth), 0.33 + (0.364 + 0.04 * v) * sin(a) - fall * 0.16, bent(d, 1)]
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
    const seam = (points: number[][]) => {
      const p = points
        .flatMap(([t, z], i) => {
          const a = points[max(0, i - 1)]
          return Array.from({ length: i ? 4 : 1 }, (_, j) => [
            mix(a[0], t, (j + 1) / 4),
            mix(a[1], z, (j + 1) / 4),
          ])
        })
        .map(([t, z]) => {
          const [x, y, d] = shell(z, s, t)
          return [x + 0.0019 * s, y, d] as P
        })
      line(black, p, 0.0026, p.length + 14, 4)
    }
    for (const z of hatch ? [-0.858, 0.512] : [-0.889, 0.226]) {
      seam(
        Array.from({ length: 14 }, (_, i) => [i, z - 0.038 * sin((PI * i) / 13) + 0.052 * ramp(1 - i / 4)]),
      )
    }
    const flank = (y: number, z: number, off: number) => atHeight(s, y, z, off)
    // Rake the back door over the wheel house on an independent curve.
    // The wheel aperture rises steeply here, so interpolate by height.
    if (!hatch)
      line(
        black,
        samples(62, (u) => {
          const z = axleDistance - 0.416 + 0.37 * u ** 2.6 + 0.011 * (1 - u) ** 6
          const y = mix(0.171, shell(axleDistance - 0.046, s, 13)[1], u)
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
          0.536 + (hatch ? 0.229 : 0.172) * u ** 4,
          axleDistance + 0.322 + (hatch ? 0.246 : 0.465) * u,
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
    for (const z of hatch ? [0.309] : [0.047, 1.007]) {
      const [x, y] = shell(z, s, hatch ? 10 : 9)
      block(graphite, [0.022, 0.045, 0.161], [x, y + 0.007, z], 0.013)
      block(paint, [0.041, 0.036, 0.194], [x + 0.017 * s, y + 0.011, z], 0.015)
      block(hatch ? paint : graphite, [0.018, 0.012, 0.168], [x + 0.036 * s, y + 0.018, z], 0.006)
    }
    line(
      hatch ? graphite : paint,
      samples(13, (u) => {
        const [x, y, z] = shell(mix(-sill, sill, u), s, 3)
        return [x, y + 0.023, z]
      }),
      0.008,
    )
    block(black, [0.084, 0.029, 2 * sill], [0.83 * s, 0.155, 0])
  }
  block(black, [1.49, 0.31, spec.length - 0.656], [0, 0.306, (front + rear) / 2], 0.079)

  // The hatch roof runs almost to the rear bumper. F30 C-pillars
  // descend into the horizontal boot shoulder behind the kink.
  const roof = (u: number, k: number): P =>
    hatch
      ? [
          k * (0.59 + 0.062 * sin(PI * u) + 0.019 * u),
          1.406 - 0.072 * (2 * u - 1) ** 2 - 0.043 * k * k - 0.022 * k ** 6 - 0.011 * u,
          -0.456 + 1.918 * u + 0.075 * k * k * (1 - 2 * u),
        ]
      : [
          k * (0.564 + 0.068 * sin(PI * u)),
          1.429 - 0.084 * (2 * u - 1) ** 2 - 0.045 * k * k - 0.023 * k ** 6,
          -0.293 + 1.376 * u + 0.071 * k * k * (1 - 2 * u),
        ]
  panel(paint, 34, 24, (u, v) => roof(v, 2 * u - 1))
  const pane = (end: number, t: number, k: number): P => {
    const [x, y, z] = roof(end, k)
    const d = end ? screenBase - (hatch ? 0.166 : 0.103) * k * k : cowl + 0.163 * k * k
    return [
      mix(x, k * (end ? 0.746 : 0.768), t) + k * (end ? 0.033 : 0.037) * sin(t * PI),
      mix(y, deck(d) + 0.039 - 0.046 * k * k, t) + (end ? (hatch ? 0.024 : 0.036) : 0.053) * sin(t * PI),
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
      const fullness = 0.042 * v + 0.015 * sin(PI * v)
      const z = at(2)
      const sillHeight = deck(z) - 0.007
      const sillOffset = sillHeight - mix(pane(0, 1, s)[1], pane(1, 1, s)[1], u)
      return [at(0) + s * (fullness * sin(u * PI) + off), at(1) + sillOffset * v ** 3, z]
    }
    const left = (v: number) => 0.035 - 0.012 * v + 0.061 * (1 - v) ** 5
    const right = (v: number) =>
      hatch
        ? 0.798 - 0.051 * v + 0.059 * sin(PI * v) - 0.065 * v ** 8 - 0.032 * (1 - v) ** 8
        : 0.819 + 0.064 * sin(PI * v) - 0.089 * (1 - v) ** 5 - 0.056 * v ** 10
    const glazingDepth = (u: number) => (hatch ? 1 - 0.159 * u ** 3 : 1)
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
        hatch ? graphite : chrome,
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
        hatch ? graphite : chrome,
        samples(20, (v) => window(u, 0.09 + 0.875 * v, 0.014)),
        0.007,
        24,
      )
    }
    for (const [u, w] of hatch
      ? [[0.548, 0.043]]
      : [
          [0.412, 0.058],
          [0.73, 0.012],
        ]) {
      panel(black, 4, 16, (a, b) =>
        side(u + ((2 * a - 1) * w) / (1 + b), 0.089 + b * (hatch ? 0.845 : 0.877), 0.009),
      )
      line(
        graphite,
        samples(9, (v) => side(u, 0.106 + (hatch ? 0.809 : 0.843) * v, 0.012)),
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
      block(black, [0.23, 0.173, 0.147], [s * 0.368, z > 1 ? 1.053 : 1.11, z + 0.066], 0.059)
    }
    block(black, [0.192, 0.042, 0.077], [0.823 * s, 0.946, mirrorZ - 0.05], 0.016, [0, -s * 0.34, s * 0.33])
    block(graphite, [0.204, 0.097, 0.129], [mirror * s, 0.989, mirrorZ], 0.046, [0, -s * 0.28, 0])
    block(paint, [0.209, 0.077, 0.137], [mirror * s, 1.016, mirrorZ - 0.001], 0.038, [0, -s * 0.28, 0])
    add(
      gunmetal,
      new T.SphereGeometry(1, 16, 8)
        .scale(0.088, 0.044, 0.008)
        .rotateY(-s * 0.28)
        .translate((mirror - 0.011) * s, 0.997, mirrorZ + 0.067),
    )
    line(
      graphite,
      samples(24, (u) => [
        (mirror - 0.011) * s + 0.089 * cos(2 * PI * u),
        0.997 + 0.045 * sin(2 * PI * u),
        mirrorZ + 0.067 + 0.026 * s * cos(2 * PI * u),
      ]),
      0.004,
      26,
    )
    block(chrome, [0.164, 0.012, 0.018], [(mirror + 0.014) * s, 0.992, mirrorZ - 0.06], 0.005, [
      0,
      -s * 0.28,
      0,
    ])
    // Radiused bonnet and boot lid seams, tucked into the shoulder.
    for (const end of hatch ? [front] : [front, rear]) {
      line(
        black,
        samples(24, (u) => {
          const [x, y, z] = shell(
            mix(end, end > 0 ? screenBase - 0.09 : cowl + 0.092, u),
            s,
            end > 0 ? 15 : 16,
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
    color: hatch ? 0x6c000d : 0x7d0011,
    metalness: 0.38,
    roughness: 0.19,
    clearcoat: 1,
    side: T.DoubleSide,
    emissive: 0x250006,
  })
  const reflector = mat(0xc90008, 0.46, 0.19)
  const rearCover = new T.MeshPhysicalMaterial({
    color: 0x680918,
    metalness: 0.16,
    clearcoat: 1,
    clearcoatRoughness: 0.064,
    roughness: 0.097,
    transparent: true,
    opacity: 0.137,
    depthWrite: false,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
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
  const badgeY = hatch ? 0.855 : 0.89
  mountEmblem(0, badgeY, face(1, 0, badgeY) + 0.01, hatch ? 0.06 : 0.043, hatch ? -0.13 : -0.095)
  if (hatch) {
    // Glass hatch, cantilevered roof spoiler and wiper.
    const blade = (u: number, v: number, dy: number): P => {
      const k = 2 * u - 1
      const [x, y, z] = roof(1, k)
      return [x * 1.026, y + 0.01 - 0.033 * v * v + dy, z + v * (0.175 - 0.036 * k * k) - 0.028]
    }
    for (const dy of [-0.026, 0]) panel(dy === 0 ? paint : black, 26, 4, (u, v) => blade(u, v, dy))
    panel(paint, 26, 2, (u, v) => blade(u, 1, -0.026 * v))
    for (const t of [0, 1]) panel(paint, 5, 2, (u, v) => blade(t, u, -0.026 * v))
    block(black, [0.375, 0.026, 0.024], [0, 1.292, 1.61])
    block(brakeLens, [0.345, 0.013, 0.021], [0, 1.296, 1.624])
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
      const edge = (u: number, v: number): P =>
        skin(1, s * (0.709 + 0.048 * u), 0.299 + 0.169 * v + 0.014 * (2 * u - 1) ** 4, 0.006)
      panel(black, 7, 14, edge)
      outline(graphite, edge, 0.004)
      line(
        paint,
        samples(18, (u) => skin(1, s * (0.492 + 0.259 * u), 0.46 + 0.021 * u, 0.003)),
        0.003,
        24,
      )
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
    panel(trim, 13, 2, (u, v) => skin(1, 0.365 + 0.166 * u, 0.901 + 0.039 * v, 0.007))
    block(black, [0.398, 0.037, 0.117], [0, 1.32, 1.061], 0.014)
    block(brakeLens, [0.336, 0.013, 0.012], [0, 1.323, 1.122], 0.004)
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
      samples(37, (u) => skin(1, (u - 0.5) * 1.31, 0.252 + 0.019 * (2 * u - 1) ** 4, 0.012)),
      0.005,
      41,
    )
    line(
      graphite,
      samples(28, (u) => skin(1, (u - 0.5) * 0.777, 0.819 - 0.013 * (2 * u - 1) ** 8, 0.01)),
      0.005,
      36,
    )
  }
  // Shark fin antenna over the rear header.
  const [, antennaY, antennaZ] = roof(hatch ? 0.926 : 0.857, 0)
  panel(hatch ? graphite : paint, 16, 8, (u, v) => [
    0.029 * cos(2 * PI * u) * (1 - v),
    antennaY - 0.019 + v * (hatch ? 0.081 : 0.049),
    antennaZ + 0.099 * sin(2 * PI * u) * (1 - v) + 0.048 * v,
  ])
  for (const s of both) {
    const lens = (u: number, v: number, d: number): P => {
      let x: number, lo: number, hi: number
      if (hatch) {
        x = 0.393 + 0.689 * u + 0.035 * v * (1 - u)
        lo = 0.705 + 0.013 * u + 0.095 * u ** 5 + 0.028 * (1 - u) ** 13
        hi = 0.744 + 0.19 * (1 - (1 - u) ** 4) - 0.104 * u ** 10
      } else {
        // F30 LCI: two-piece L-shaped rear light with a raised outer shoulder.
        x = 0.389 + 0.691 * u + 0.012 * v + 0.025 * (2 * v - 1) ** 6 * (1 - u) ** 6
        lo = 0.659 + 0.01 * u + 0.1 * u ** 8 + 0.032 * (1 - u) ** 12
        hi =
          0.8 +
          0.057 * u +
          0.071 * ease((u - 0.21) / 0.036) -
          0.139 * u ** 7 -
          0.038 * ease((u - 0.456) / 0.236) * (1 - u ** 10)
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
    const strip = (u: number, t: number, d: number): P => {
      const h = hatch
        ? 0.225 + 0.062 * sin(PI * u) + 0.366 * u ** 7
        : 0.275 + 0.08 * sin(PI * u) + 0.189 * ease((u - 0.461) / 0.21) + 0.025 * u
      return lens(mix(0.049, hatch ? 0.799 : 0.886, u), h + t, d)
    }
    panel(red, 48, 3, (u, v) => strip(u, (v - 0.5) * 0.248, 0.017))
    panel(tail, 48, 3, (u, v) => strip(u, (v - 0.5) * 0.131, 0.02))
    panel(stop, 48, 1, (u, v) => strip(u, (v - 0.5) * 0.034, 0.021))
    panel(glow, 48, 3, (u, v) => strip(u, (v - 0.5) * 0.449, 0.024))
    const pipe = (u: number): P =>
      hatch
        ? lens(0.164 + 0.621 * u, 0.55 + 0.08 * u - 0.058 * u ** 6, 0.02)
        : lens(
            0.024 + 0.852 * u,
            0.541 - 0.13 * ease((u - 0.217) / 0.044) + 0.191 * ease((u - 0.432) / 0.226),
            0.02,
          )
    line(tail, samples(42, pipe), hatch ? 0.0045 : 0.007, 54)
    for (let k = 0; k < 21; k++) {
      const t = 0.189 + k * 0.024
      line(reflector, [strip(t, -0.111, 0.018), strip(t, -0.075, 0.018)], 0.0018, 1, 4)
    }
    if (hatch) {
      for (let i = 0; i < 3; i++)
        line(
          reflector,
          samples(13, (u) => lens(0.276 + 0.327 * u, 0.651 + 0.081 * i, 0.017)),
          0.0043,
        )
      line(
        tail,
        samples(18, (u) => lens(0.768 + 0.048 * sin(PI * u), 0.568 - 0.235 * u, 0.023)),
        0.005,
      )
      panel(clear, 20, 2, (u, v) => lens(0.173 + 0.386 * u, 0.095 + 0.056 * v, 0.019))
    } else {
      line(
        black,
        samples(12, (v) => lens(0.226 - 0.028 * (1 - v), v, 0.024)),
        0.0042,
      )
      panel(red, 28, 4, (u, v) => lens(0.252 + 0.51 * u, 0.702 + 0.17 * v, 0.017))
      panel(clear, 24, 3, (u, v) => lens(0.272 + 0.348 * u, 0.742 + 0.062 * v, 0.018))
      line(
        tail,
        samples(14, (u) => lens(0.798 + 0.091 * u, 0.47 + 0.323 * u, 0.021)),
        0.008,
      )
    }
    for (let j = 0; j < 13; j++) {
      const u = (hatch ? 0.18 : 0.279) + j * 0.027
      const t = hatch ? 0.093 : 0.746
      line(
        j < 8 ? reverse : gunmetal,
        [lens(u, t, 0.021), lens(u, t + (hatch ? 0.058 : 0.068), 0.021)],
        0.0031,
        1,
        4,
      )
    }
    panel(rearCover, 43, 6, (u, v) => lens(0.008 + 0.98 * u, 0.022 + 0.958 * v, 0.025))
    const ref = (u: number, v: number): P =>
      skin(
        1,
        s * ((hatch ? 0.458 : 0.565) + 0.18 * u),
        (hatch ? 0.218 : 0.323) + 0.012 * u + 0.022 * v - 0.008 * (2 * u - 1) ** 8,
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
      const y = hatch ? 0.539 : 0.43
      add(
        graphite,
        new T.TorusGeometry(0.01, 0.0015, 4, 16).rotateY(s * 0.26).translate(...skin(1, x * s, y, 0.003)),
      )
    }
  }
  const valance = (u: number, v: number): P => {
    const x = (u - 0.5) * (hatch ? 1.367 : 1.46),
      a = abs(u * 2 - 1)
    return skin(
      1,
      x,
      0.159 + v * (hatch ? 0.059 - 0.037 * a ** 6 : 0.076 + 0.034 * a * a - 0.075 * a ** 12),
      0.009,
    )
  }
  panel(diffuser, 44, 4, valance)
  line(
    black,
    samples(32, (u) => valance(u, 1)),
    0.006,
    42,
  )
  // Two adjacent tailpipes on the left; dark bore inside the rolled metal lip.
  panel(black, 24, 6, (u, v) => {
    const a = 2 * u - 1
    return skin(1, -0.539 + 0.113 * a, 0.148 + (0.087 - 0.038 * a ** 6) * v, 0.013)
  })
  for (const x of [-0.588, -0.494]) {
    const z = face(1, x, 0.218) + 0.026
    add(
      gunmetal,
      new T.CylinderGeometry(0.045, 0.045, 0.176, 30).rotateX(PI / 2).translate(x, 0.186, z - 0.087),
    )
    add(black, new T.CircleGeometry(0.042, 30).translate(x, 0.186, z + 0.001))
    add(chrome, new T.TorusGeometry(0.043, 0.004, 6, 30).translate(x, 0.186, z + 0.001))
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
    const y = end > 0 ? (hatch ? 0.389 : 0.71) : hatch ? 0.448 : 0.421
    const z = end > 0 ? face(1, 0, y) + 0.015 : front - 0.018
    block(black, [0.55, 0.138, 0.025], [0, y, z - end * 0.017], 0.009)
    add(plate, new T.PlaneGeometry(0.52, 0.11).rotateY(end > 0 ? 0 : PI).translate(0, y, z))
  }
  // Diamond weave behind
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
  // Both nose badges sit on the bonnet itself. Obtain the tangential
  // position and pitch directly from the centreline, not the grille.
  const [, hoodY, hoodZ] = shell(front + 0.066, 1, 22)
  mountEmblem(0, hoodY + 0.002, hoodZ, hatch ? 0.054 : 0.043, -PI / 2 - (hatch ? 0.181 : 0.172))
  if (hatch) {
    // Thin, straight upper intake and tapering three-bar lower grille.
    const slot = (u: number, v: number): P => {
      const x = (u - 0.5) * (0.944 - 0.045 * v)
      return skin(-1, x, 0.545 + 0.069 * v - 0.022 * x * x, 0.007)
    }
    panel(black, 40, 4, slot)
    line(
      graphite,
      samples(26, (u) => slot(u, 0.48)),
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
      k * (hatch ? 0.403 + 0.092 * v : 0.432 + 0.052 * v),
      0.214 + 0.009 * k * k + v * (hatch ? 0.159 : 0.137) - 0.012 * v * k ** 8,
      0.006,
    )
  }
  panel(grill, 32, 5, lowerIntake)
  outline(black, lowerIntake, 0.008)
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
        const x = s * (0.019 + 0.339 * u + 0.054 * u * v + 0.013 * (2 * v - 1) ** 6 * (1 - 2 * u))
        const y = 0.503 + 0.022 * k ** 4 + 0.002 * u + v * (0.165 - 0.05 * k ** 6 - 0.011 * u)
        return skin(-1, x, y, offset)
      }
      panel(black, 32, 10, (u, v) => kidney(u, v, 0.007))
      outline(chrome, (u, v) => kidney(u, v, 0.012), 0.01)
      for (let j = 1; j <= 9; j++) {
        const u = j / 10
        panel(graphite, 5, 9, (a, b) =>
          kidney(u + 0.031 * (a - 0.5) - 0.012 * sin(b * PI), b, 0.011 + 0.004 * sin(PI * a)),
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
      const x = hatch ? 0.455 + 0.574 * u - 0.062 * v * (1 - u) : 0.372 + 0.681 * u + 0.042 * v * (1 - u)
      const lo = hatch
        ? 0.512 + 0.043 * u + 0.116 * u ** 5
        : 0.515 + 0.064 * (1 - ease((u - 0.068) / 0.194)) + 0.158 * u ** 4
      const hi = hatch ? 0.62 + 0.072 * u - 0.011 * u ** 5 : 0.638 + 0.043 * u + 0.02 * sin(PI * u)
      return skin(-1, x * s, mix(lo, hi, v), d + 0.003 * sin(PI * u) * sin(PI * v))
    }
    panel(black, 36, 8, (u, v) => lens(u, v, 0.009))
    outline(graphite, (u, v) => lens(u, v, 0.012), 0.006)
    panel(gunmetal, 34, 7, (u, v) => lens(0.027 + 0.942 * u, 0.062 + 0.837 * v, 0.013))
    panel(black, 32, 6, (u, v) => lens(0.034 + 0.907 * u, 0.089 + 0.711 * v, 0.015))
    for (const c of hatch ? [0.189, 0.431] : [0.306, 0.508]) {
      const a = hatch ? (c < 0.3 ? 0.082 : 0.123) : 0.092
      const h = hatch ? (c < 0.3 ? 0.221 : 0.373) : 0.352
      const projector = (t: number, k: number, d: number): P => {
        const b = PI * t * 2
        const X = cos(b),
          Y = sin(b)
        return lens(c + a * X * k, 0.468 + h * k * (hatch ? Y : min(0.81, max(-0.862, Y))), d)
      }
      panel(clear, 24, 3, (u, v) => projector(u, v, 0.018))
      panel(graphite, 24, 3, (u, v) => projector(u, 0.874 * v, 0.021))
      panel(gunmetal, 20, 3, (u, v) => projector(u, 0.636 * v, 0.023))
      line(
        chrome,
        samples(22, (u) => projector(u, 0.759, 0.024)),
        0.0028,
        24,
      )
      panel(head, 20, 3, (u, v) => projector(u, 0.48 * v, 0.025))
      if (!hatch || c > 0.3)
        line(
          head,
          samples(23, (u) => projector((hatch ? 0.48 : 0.475) + (hatch ? 0.538 : 0.56) * u, 1, 0.025)),
          hatch ? 0.0055 : 0.0068,
          29,
        )
      for (let j = 0; j < 6; j++) {
        const t = 0.616 + 0.045 * j
        line(clear, [projector(t, 0.74, 0.024), projector(t, 0.96, 0.024)], 0.0015, 1, 4)
      }
    }
    const tip = hatch ? 0.582 : 0.63
    for (let j = 0; j < 8; j++) {
      const u = tip + 0.031 * j
      line(gunmetal, [lens(u, 0.25, 0.018), lens(u + 0.045, 0.712, 0.019)], 0.0032, 1, 4)
    }
    if (!hatch) {
      line(
        head,
        samples(23, (u) => lens(0.004 + 0.72 * u, 0.569 + 0.274 * ease((u - 0.183) / 0.218), 0.024)),
        0.006,
        32,
      )
      line(
        paint,
        samples(24, (u) => lens(0.016 + 0.906 * u, 0.943, 0.013)),
        0.007,
        27,
      )
    }
    panel(headGlass, 31, 7, (u, v) => lens(u, v, 0.029))
    const sideIntake = (u: number, v: number, d: number): P => {
      const k = 2 * ramp(u) - 1
      const x = hatch ? 0.603 + 0.19 * u + 0.026 * v : 0.393 + 0.356 * u + 0.024 * v
      const y = hatch
        ? 0.232 + 0.009 * k ** 6 + v * (0.154 - 0.024 * k ** 6)
        : 0.208 + 0.036 * k ** 6 + v * (0.126 + 0.044 * u - 0.067 * k ** 8)
      return skin(-1, x * s, y, d)
    }
    panel(grill, 22, 6, (u, v) => sideIntake(u, v, 0.007))
    outline(graphite, (u, v) => sideIntake(u, v, 0.01), 0.006)
    if (hatch) {
      panel(clear, 18, 2, (u, v) => sideIntake(0.239 + 0.667 * u, 0.721 + 0.169 * v, 0.013))
      for (let i = 0; i < 3; i++)
        line(
          black,
          samples(18, (u) => sideIntake(-0.398 + 1.395 * u, 0.202 + 0.243 * i, 0.013)),
          0.0095,
        )
    } else {
      line(
        chrome,
        samples(21, (u) => sideIntake(0.028 + 0.631 * u, 0.406, 0.016)),
        0.0072,
        22,
      )
      const fog = (u: number, v: number, d: number): P =>
        sideIntake(0.796 + 0.112 * v * cos(u * 2 * PI), 0.513 + 0.306 * v * sin(u * 2 * PI), d)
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
    }
    line(
      black,
      samples(28, (u) => skin(-1, s * u * 0.787, 0.172 + 0.017 * u + 0.003 * sin(PI * u), 0.006)),
      0.008,
      32,
    )
    for (const x of [0.338, 0.656]) {
      const y = hatch ? 0.465 : 0.432
      const [a, b, c] = skin(-1, x * s, y, 0.003)
      add(graphite, new T.TorusGeometry(0.009, 0.0013, 4, 14).rotateY(-0.29 * s).translate(a, b, c))
    }
    // Raised bonnet creases diverge towards the windscreen.
    panel(paint, 28, 3, (u, v) => {
      const z = mix(front + 0.057, cowl + 0.09, u)
      const [x1, h1, d1] = shell(z, s, 18),
        [x2, h2, d2] = shell(z, s, 19)
      const k = 0.065 + 0.896 * v
      return [mix(x1, x2, k), mix(h1, h2, k) + 0.003 * sin(v * PI), mix(d1, d2, k)]
    })
  }

  finish()
  // 18-inch split spokes. Continuous shoulder and sidewall profile, shallow tread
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
    for (const r of [0.296, 0.279, 0.249]) ring(rubber, r, 0.002, 0.113)
    hub(black, 0.234, 0.144, 0.013)
    hub(gunmetal, 0.165, 0.009, 0.089)
    ring(graphite, 0.123, 0.003, 0.094)
    ring(gunmetal, 0.152, 0.002, 0.094)
    ring(graphite, 0.221, 0.011, 0.099)
    ring(alloy, 0.231, 0.008, 0.108)
    for (let j = 0; j < 5; j++) {
      const angle = (2 * PI * j) / 5
      for (const dir of both) {
        const spoke = (u: number, v: number): P => {
          const r = 0.038 + u * 0.189
          const a =
            angle +
            dir * (hatch ? 0.312 - 0.168 * u : 0.156 + 0.031 * sin(PI * u)) +
            ((hatch ? 0.026 + 0.019 * u : 0.029 + 0.004 * u) * (v - 0.5)) / r
          return [s * (0.112 + 0.009 * sin(PI * u) - 0.006 * v), r * cos(a), r * sin(a)]
        }
        w.panel(hatch ? graphite : alloy, 7, 2, spoke)
        if (hatch)
          w.panel(alloy, 7, 2, (u, v) => {
            const [x, y, z] = spoke(u, 0.32 * v)
            return [x + 0.001 * s, y, z]
          })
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
    w.add(roundel, new T.PlaneGeometry(0.058, 0.058).rotateY((s * PI) / 2).translate(s * 0.121, 0, 0))
    w.finish()
    for (const axle of both) {
      const node = axle === 1 ? wheel : wheel.clone()
      node.position.set(s * (axle > 0 ? 0.775 : 0.783), 0.328, axle * axleDistance)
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
  shade(0, (front + rear) / 2, 3.25, spec.length * 1.37)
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
