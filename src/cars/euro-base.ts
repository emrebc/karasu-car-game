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
export function rollUnder(g: T.BufferGeometry, axleDistance: number, lip?: [number, number]) {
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
    const falloff = lip ? h * h * (3 - 2 * h) : h * h
    const lift = l * l * (3 - 2 * l) * falloff
    const dy = (-2 * h * l * l * (3 - 2 * l) * (lip ? 3 * (1 - h) : 1)) / 0.41
    const dz = (Math.sign(z) * 6 * l * (1 - l) * falloff) / 0.42
    const taper = lip ? (z > 0 ? 0.024 : 0.029) : z > 0 ? 0.087 : 0.066
    const rise = lip ? lip[z > 0 ? 1 : 0] : z > 0 ? 0.067 : 0.033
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
  flankWidth?: (z: number, y: number) => number,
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
    if (u === 0) return [s * (flankWidth && t < 9 ? flankWidth(z, b[1]) : b[0]), b[1], b[2]]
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
    const y = at(1)
    return [s * (flankWidth && t < 9 ? flankWidth(z, y) : at(0)), y, at(2)]
  }

  // Use the same longitudinal stations on both halves and all adjoining
  // strips. Sample very densely at the vertical tangents of the four arches.
  const Z: number[] = []
  for (const [lo, hi] of [
    [front, -axle - 0.387],
    [-axle + 0.387, axle - 0.387],
    [axle + 0.387, rear],
  ]) {
    if (flankWidth) {
      if (Z.length) Z.push(lo + 0.007, lo + 0.018, lo + 0.031)
      if (hi !== rear) Z.push(hi - 0.007, hi - 0.018, hi - 0.031)
    }
    if (lo !== front) {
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
      if (flankWidth && c === 0) {
        // Near the arch the topology traverses almost vertical strips.
        // Recover the surface normal from the width field to avoid a
        // false vertical reflection at the tangent of the opening.
        const pos = g.getAttribute('position'),
          norm = g.getAttribute('normal')
        const n = new T.Vector3(),
          prior = new T.Vector3()
        for (let j = 0; j <= 17; j++)
          for (let i = 0; i <= nx; i++) {
            const k = j * (nx + 1) + i,
              z = Z[i],
              y = pos.getY(k)
            const dist = abs(z) - axle
            if (dist >= 0.511) continue
            const e = 0.001
            const dxdy = (flankWidth(z, y + e) - flankWidth(z, y - e)) / (2 * e)
            const dxdz = (flankWidth(z + e, y) - flankWidth(z - e, y)) / (2 * e)
            const sign = norm.getX(k) * s < 0 ? -1 : 1
            n.set(s, -dxdy, -dxdz).normalize().multiplyScalar(sign)
            const weight = ramp((dist - 0.409) / 0.102)
            n.lerp(prior.fromBufferAttribute(norm, k), weight).normalize()
            norm.setXYZ(k, n.x, n.y, n.z)
          }
      }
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
  const screenBase = hatch ? 1.866 : 1.973
  const cowl = hatch ? -1.087 : -0.832
  const mirror = hatch ? 0.9337 : 0.9092
  const mirrorZ = hatch ? -0.618 : -0.422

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
        if (container === body) rollUnder(geometry, axleDistance, hatch ? [0.041, 0.093] : [0.054, 0.102])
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
    opacity: 0.903,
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
      ? 0.865 + (0.038 + (z > 0 ? 0.002 : 0)) * fender(z) - 0.056 * (z / (z < 0 ? front : rear)) ** 14
      : 0.868 + 0.037 * fender(z) - 0.053 * (z / (z < 0 ? front : rear)) ** 15
  // The 3-Series shoulder descends to the headlights. The Scirocco
  // keeps its belt almost level before climbing over the rear wheel.
  // Heights interpolated along the side elevation, relative to the
  // midpoint of the axles. Dy/dz at a knot is shared by both spans.
  const rail = (knots: number[][]) => (z: number) => {
    if (z >= knots[knots.length - 1][0]) return knots[knots.length - 1][1]
    const i = max(0, knots.findIndex(([x]) => x >= z) - 1)
    const [x, y, a] = knots[i],
      [x1, y1, b] = knots[i + 1]
    const t = ramp((z - x) / (x1 - x))
    return mix(y, y1, ease(t)) + (x1 - x) * t * (1 - t) * (a * (1 - t) - b * t)
  }
  const deck = rail(
    hatch
      ? [
          [front, 0.649, 0.579],
          [-1.91, 0.78, 0.297],
          [-1.38, 0.899, 0.156],
          [-1.02, 0.937, 0.027],
          [-0.72, 0.918, -0.012],
          [0.37, 0.959, 0.069],
          [1.21, 1.017, 0.035],
          [1.619, 1.014, -0.044],
          [1.865, 0.975, -0.238],
          [rear, 0.915, -0.533],
        ]
      : [
          [front, 0.667, 0.677],
          [-1.983, 0.767, 0.396],
          [-1.586, 0.873, 0.163],
          [-1.1, 0.932, 0.079],
          [-0.72, 0.946, 0.028],
          [0.27, 0.977, 0.029],
          [1.414, 1.011, 0.016],
          [1.963, 1.041, -0.047],
          [2.295, 1.001, -0.056],
          [2.402, 0.996, 0],
          [rear, 0.986, -0.397],
        ],
  )
  const crown = (z: number, k: number) =>
    deck(z) +
    0.037 -
    (z < 0 ? 0.044 : hatch ? 0.04 : 0.051) * k ** 8 +
    (z < 0 ? (hatch ? 0.095 : 0.069) * k * k : 0)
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
        (1.61 - 0.61 * q) *
        (hatch ? 0.115 * x * x + 0.117 * x ** 8 : 0.113 * x * x + 0.106 * x ** 8)
    )
  }
  const lower = (y: number) =>
    1 - 0.042 * ramp((0.446 - y) / 0.289) ** 2 - (hatch ? 0.047 : 0.038) * ramp((y - 0.522) / 0.47) ** 2
  function face(s: number, x: number, y: number) {
    const z = s < 0 ? front : rear,
      k = x / (width(z) * lower(y))
    let drop: number
    let press = 0
    if (s < 0) {
      drop =
        (hatch ? 0.024 : 0.009) * ease((y - 0.504) / 0.193) +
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
        0.064 * ease((y - 0.643) / 0.106) +
        0.077 * ease((y - 0.814) / 0.161) +
        0.046 * ease((0.415 - y) / 0.253) +
        0.011 * ease((0.411 - y) / 0.038)
      press =
        0.058 *
        ease((0.491 - abs(x) - 0.112 * ramp((y - 0.444) / 0.191)) / 0.072) *
        ease((y - 0.438) / 0.041) *
        ease((0.665 - y) / 0.038)
    } else {
      drop =
        0.073 * ease((y - 0.542) / 0.161) +
        0.011 * ease((y - 0.608) / 0.029) +
        0.012 * ease((y - 0.859) / 0.163) +
        0.062 * ease((0.427 - y) / 0.239)
      press = 0.054 * ease((0.365 - abs(x)) / 0.068) * ease((y - 0.623) / 0.062) * ease((0.891 - y) / 0.03)
    }
    const radius = s > 0 ? (hatch ? 0.036 : 0.029) : 0.052
    const roll = radius * ramp(1 - (crown(z, k) - y) / radius) ** 3 * (1 - k ** 8)
    return bent(z, k) - s * (drop * max(0, 1 - k ** 6) + press + roll)
  }
  const arch = (z: number) => {
    const d = abs(abs(z) - axleDistance)
    return d < 0.364 ? 0.33 + sqrt(0.364 ** 2 - d * d) : mix(0.33, 0.158, ramp((d - 0.364) * 50))
  }
  const character = (z: number) =>
    hatch ? 0.792 + 0.047 * z + 0.031 * fender(z) : 0.81 + 0.058 * z + 0.012 * fender(z) * ease(-z)
  const flankWidth = (z: number, y: number) => {
    const hub = abs(z) - axleDistance
    const end = ease((hub - 0.145) / (abs(z < 0 ? front : rear) - axleDistance - 0.145))
    const belt = character(z)
    // Distance to the actual arch (semi-circle and slightly swept legs).
    // The lip is pressed into the metal, not a separate intersecting hoop.
    const dy = max(0, y - 0.33)
    const d = Math.hypot(hub, dy) - 0.364 - 0.02 * ramp((0.33 - y) / 0.172)
    const edge = 0.008 * (1 - ease(d / 0.013))
    const flare = 0.011 * (1 - ease((d - 0.018) / 0.064)) * (1 - ease((y - belt + 0.109) / 0.095))
    const shoulder = (hatch ? 0.033 : 0.025) * Math.exp(-(((y - 0.406 - 0.03 * z) / 0.213) ** 2))
    const skirt = 0.012 * Math.exp(-(((y - 0.268 - 0.018 * z) / 0.048) ** 2))
    const taper = 0.041 * (1 - ease((y - 0.15) / 0.065))
    const cut = 1 - ease((y - belt + 0.198) / 0.196)
    const depth = (shoulder - skirt + taper + 0.009 * ease((y - 0.47) / 0.234)) * cut
    const base =
      1 -
      depth +
      flare -
      edge -
      (hatch ? 0 : 0.008) * Math.exp(-(((z - 1.113) / 0.159) ** 2)) * ease((y - 0.566) / 0.239)
    return width(z) * mix(base, lower(y), end)
  }
  function station(z: number): P[] {
    const h = deck(z),
      low = arch(z),
      f = fender(z),
      w = width(z)
    // A full section from the rolled sill up to the window. Distribute
    // heights monotonically even above a wheel where only 15 cm remain.
    const waist = hatch ? 0.003 * f : 0.001
    const crease = max(low + 0.043, min(h - 0.075, character(z)))
    const profile = [
      ...[0, 0.025, 0.071, 0.152, 0.256, 0.396, 0.58, 0.766, 0.958].map((t) => {
        const compressed = mix(low, crease, t)
        const fixed = mix(0.158, crease, t)
        const cap = ease((fixed - low) / 0.273)
        return [1, mix(compressed, fixed, cap * 0.176)]
      }),
      [1, crease],
      [hatch ? 0.975 : 0.977, mix(crease, h, 0.311) + waist],
      [hatch ? 0.941 : 0.958, mix(crease, h, 0.549) + waist],
      [hatch ? 0.915 : 0.931, mix(crease, h, 0.771) + waist],
      [0.899, h - 0.011 + 0.004 * f],
      [0.838, h + 0.001 + 0.007 * f],
      [0.753, h + 0.007 + 0.008 * f],
      [0.689, h + 0.008 + 0.005 * f],
      [0.572, h + 0.017],
      [0.47, h + 0.025],
      [0.431, h + 0.034],
      [0.323, h + 0.038],
      [0.148, h + 0.04],
      [0, h + 0.041],
    ]
    const b = z < 0 ? front : rear
    const span = abs(b) - axleDistance
    const end = ease((abs(z) - axleDistance - 0.145) / (span - 0.145))
    const corner = ease((abs(z) - axleDistance - 0.387) / (span - 0.387))
    return profile.map(([k, y], t): P => {
      const X = mix(k, 1, end * ramp((13 - t) / 4))
      // Sweep the end profile into the deck by arc distance. Low
      // sections must only begin converging *past* the wheel opening.
      const endHeight =
        t < 9
          ? mix(0.158, crown(b, 1), [0, 0.023, 0.066, 0.135, 0.231, 0.347, 0.531, 0.73, 0.919][t])
          : crown(b, X)
      const blend = corner * (1 - ease((t - 10) / 9))
      const Y =
        mix(y, endHeight, blend) +
        (hatch && z < 0 ? 0.064 : 0) * corner * (1 - corner) * ease((t - 5) / 4) * (1 - ease((t - 12) / 7)) +
        (crown(z, X) - y) * end * ease((t - 10) / 9)
      const x = t <= 9 ? flankWidth(z, Y) : X * w * mix(1, lower(Y), end)
      const yEnd = t >= 9 ? crown(b, X) : Y
      const Z = bent(z, X) + (face(Math.sign(b), X * width(b) * lower(yEnd), yEnd) - bent(b, X)) * end
      return [x, Y, Z]
    })
  }
  const {
    shell,
    atHeight,
    skin: mounting,
  } = coachwork(
    station,
    front,
    rear,
    axleDistance,
    cowl + 0.212,
    screenBase - 0.152,
    width,
    lower,
    crown,
    face,
    paint,
    black,
    add,
    flankWidth,
  )
  // The lamp trim follows the bumper along its normal. Keep the
  // numerous reflector layers within the thickness of the cover.
  const skin = (end: number, x: number, y: number, offset = 0.005): P => {
    const d = end > 0 ? rear : front
    const side = abs(x) - width(d) * lower(y)
    const depth = offset * 0.768
    if (side <= 0) return mounting(end, x, y, depth)
    const t = (end < 0 ? 1.61 : 1.43) * side
    const p = atHeight(Math.sign(x), y, d - end * t, depth * 0.817)
    p[2] += end * depth * (0.669 - 0.603 * ease(side / 0.107))
    return p
  }
  for (const s of both) {
    // Use the *same* stations as the body for both lips and the
    // recessed vertical well liners. No overlapping trim strip.
    for (const axle of both) {
      const hub = axle * axleDistance
      const edge = [
        -0.387,
        -0.381,
        -0.375,
        -0.369,
        ...Array.from({ length: 36 }, (_, i) => -0.364 * cos((PI * i) / 35)),
        0.369,
        0.375,
        0.381,
        0.387,
      ]
      const rim = (i: number) => shell(hub + edge[Math.round(i * (edge.length - 1))], s, 0)
      panel(black, edge.length - 1, 2, (u, v) => {
        const [x, y, z] = rim(u)
        return [mix(x, s * 0.58, v), y + 0.004 * v, z]
      })
      panel(black, edge.length - 1, 1, (u, v) => {
        const [, y, z] = rim(u)
        return [s * 0.58, mix(y, 0.184, v), z]
      })
    }
    for (const [start, end] of [
      [front, -axleDistance - 0.387],
      [-sill, sill],
      [axleDistance + 0.387, rear],
    ]) {
      panel(black, 42, 1, (u, v) => {
        const [x, y, z] = shell(mix(start, end, u), s, 0)
        return [x * (1 - v), y + 0.017 * v, z]
      })
    }
    // The coupé has one long door on each flank. The saloon has four shorter doors.
    const flank = (y: number, z: number, off: number) => atHeight(s, y, z, off)
    for (const z of hatch ? [-0.831, 0.448] : [-0.721, 0.313]) {
      const back = z > 0
      // The door opening starts above the rocker, not on the undertray.
      line(
        black,
        samples(58, (u) => {
          const d =
            z +
            (back ? (hatch ? 0.049 : -0.033) : -0.048) * sin(u * PI) +
            (back ? -0.027 : 0.021) * (1 - u) ** 8
          return flank(mix(0.286 + 0.017 * z, shell(z, s, 13)[1] - 0.001, u), d, 0.002)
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
          const z = axleDistance - 0.469 + 0.422 * u ** 1.29 - 0.023 * (1 - u) ** 5
          const y = mix(0.301, shell(axleDistance - 0.068, s, 13)[1], u)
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
          (hatch ? 0.655 : 0.632) + (hatch ? 0.141 : 0.157) * u ** 1.1,
          axleDistance + (hatch ? 0.161 : 0.212) + (hatch ? 0.335 : 0.617) * u,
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
    for (const z of hatch ? [0.352] : [0.152, 1.113]) {
      const h = hatch ? 0.791 : 0.804 + 0.052 * z
      // Sculpted pull pocket, return lips and floating bridge. Use the same
      // curvature as the door and tuck both ends below the painted skin.
      const pocket = (u: number, v: number): P => {
        const a = u * 2 * PI
        return flank(h + 0.032 * sin(a) * v, z + 0.081 * cos(a) * v, 0.002 + 0.001 * v)
      }
      panel(graphite, 30, 6, pocket)
      panel(paint, 25, 5, (u, v) => {
        const p = pocket(0.52 + 0.46 * u, 0.24 + 0.76 * v)
        p[0] += 0.002 * s
        return p
      })
      const pull = (u: number, v: number): P => {
        const a = 2 * PI * v
        const bulge = 0.012 + 0.007 * sin(PI * u)
        return flank(
          h + 0.008 + bulge * sin(a),
          z + (hatch ? 0.227 : 0.239) * (u - 0.5),
          0.003 + 0.006 * sin(PI * u) + 0.005 * cos(a),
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
        samples(16, (v) => pull(0.861, 0.779 + 0.442 * v)),
        0.0013,
      )
      line(
        gunmetal,
        samples(16, (u) => pull(0.07 + 0.756 * u, 0.126)),
        0.0016,
      )
    }
    const cut = (u: number, v: number): P => {
      const z = mix(-sill + 0.009, sill - 0.023, u)
      const height = hatch ? 0.039 * (1 - 0.38 * u ** 8) : 0.005
      return flank(0.285 + 0.017 * z + height * (v - 0.5), z, 0.002 + 0.003 * sin(v * PI))
    }
    panel(hatch ? graphite : black, 44, 6, cut)
    if (hatch)
      line(
        black,
        samples(32, (u) => cut(u, 0.05)),
        0.003,
      )
  }
  block(black, [1.18, 0.295, spec.length - 0.888], [0, 0.322, (front + rear) / 2], 0.079)

  // The hatch roof runs almost to the rear bumper. F30 C-pillars
  // descend into the horizontal boot shoulder behind the kink.
  const roofLine = rail(
    hatch
      ? [
          [-0.374, 1.342, 0.368],
          [-0.181, 1.388, 0.101],
          [0.258, 1.406, 0],
          [0.883, 1.384, -0.077],
          [1.51, 1.315, -0.134],
        ]
      : [
          [-0.209, 1.342, 0.422],
          [0.087, 1.409, 0.087],
          [0.588, 1.429, 0],
          [0.981, 1.414, -0.077],
          [1.236, 1.364, -0.308],
        ],
  )
  const roof = (u: number, k: number): P => {
    const z = hatch ? mix(-0.374, 1.51, u) : mix(-0.209, 1.236, u)
    const w = hatch ? 0.565 + 0.029 * sin(PI * u) + 0.014 * u : 0.553 + 0.036 * sin(PI * u) + 0.011 * u
    return [
      k * w,
      roofLine(z) - 0.021 * k * k - 0.014 * k ** 6 - 0.015 * k ** 14,
      z + (hatch ? 0.059 : 0.046) * k * k * (1 - 2 * u),
    ]
  }
  panel(paint, 34, 24, (u, v) => roof(v, 2 * u - 1))
  panel(graphite, 20, 9, (u, v) => {
    const [x, y, z] = roof(v, 0.99 * (2 * u - 1))
    return [x, y - 0.015, z]
  })
  // Use the painted shoulder for the glass lower seal. This short
  // inversion is done only once per transverse sample of the window.
  const seals = new Map<number, P>()
  const lowerSeal = (end: number, k: number): P => {
    const key = 3 * end + k
    const known = seals.get(key)
    if (known) return known
    const d = end ? screenBase - (hatch ? 0.079 : 0.131) * k * k : cowl + (hatch ? 0.214 : 0.141) * k * k
    const target = abs(k) * (end ? (hatch ? 0.718 : 0.737) : 0.758)
    let lo = 13,
      hi = 22
    for (let i = 0; i < 13; i++) {
      const t = (lo + hi) / 2
      if (shell(d, 1, t)[0] > target) lo = t
      else hi = t
    }
    const result = shell(d, Math.sign(k), (lo + hi) / 2)
    result[1] += 0.001
    seals.set(key, result)
    return result
  }
  const pane = (end: number, t: number, k: number): P => {
    const [x, y, z] = roof(end, k)
    const [baseX, baseY, d] = lowerSeal(end, k)
    return [
      mix(x, baseX, t) + k * (end ? 0.028 : 0.022) * sin(t * PI),
      mix(y, baseY, t) + (end ? (hatch ? 0.014 : 0.012) : hatch ? 0.011 : 0.001) * sin(t * PI),
      mix(z, d, t) + (end ? 0.023 : hatch ? -0.027 : -0.012) * sin(t * PI) * (1 - k * k),
    ]
  }
  for (const end of [0, 1]) {
    panel(glass, 36, 18, (u, v) => pane(end, v, (2 * u - 1) * (end ? 0.921 : 0.974)))
    for (const v of [0, 1])
      line(
        black,
        samples(32, (u) => pane(end, v, 2 * u - 1)),
        v === 1 ? 0.005 : 0.007,
        30,
      )
    panel(black, 40, 2, (u, v) => {
      const k = 2 * u - 1,
        [x, y, z] = pane(end, 1, k)
      return [x, y - 0.001 - 0.031 * v, z + (end ? 1 : -1) * v * 0.011]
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
      const fullness = 0.039 * v + 0.017 * sin(PI * v)
      const z = at(2)
      const sillHeight = deck(z) - 0.005
      const sillOffset =
        (sillHeight - mix(pane(0, 1, s)[1], pane(1, 1, s)[1], u)) * ease(u / 0.08) * ease((1 - u) / 0.091)
      return [at(0) + s * (fullness * sin(u * PI) + off), at(1) + sillOffset * v ** 3, z]
    }
    const left = (v: number) => 0.048 - 0.025 * v + 0.115 * (1 - v) ** 5
    // Project the C-pillar to a longitudinal position. This is independent
    // of the strongly raked windscreen edge, especially at the Hofmeister kink.
    const right = (v: number) => {
      const start = pane(0, v, s)[2],
        finish = pane(1, v, s)[2]
      const z = hatch
        ? 1.084 + 0.147 * sin(v * PI * 0.79) - 0.123 * v ** 8 - 0.121 * (1 - v) ** 9
        : 1.019 + 0.783 * v - 0.428 * v ** 4 - 0.098 * (1 - v) ** 6
      return ramp((z - start) / (finish - start))
    }
    const glazingDepth = (u: number) => (hatch ? 0.985 - 0.121 * u ** 3 : 1)
    const window = (u: number, v: number, off = 0) => {
      const top = (hatch ? 0.095 : 0.07) * u ** 4
      const t = mix(top, glazingDepth(u), v)
      return side(mix(left(t), right(t), u), t, off)
    }
    panel(glass, 40, 16, (u, v) => window(u, 0.084 + 0.889 * v, -0.002))
    // A single aperture in one continuous side panel. The header, sill
    // and both pillars meet on shared edges with one set of normals.
    const nu = 64,
      nv = 24
    const surround = surface(nu, nv, (a, b) => {
      const i = a * nu,
        j = b * nv
      const u = ramp((i - 10) / 40)
      const top = mix((hatch ? 0.095 : 0.07) * u ** 4, glazingDepth(u), 0.09)
      const foot = mix((hatch ? 0.095 : 0.07) * u ** 4, glazingDepth(u), 0.965)
      const t = j < 4 ? (top * j) / 4 : j <= 20 ? mix(top, foot, (j - 4) / 16) : mix(foot, 1, (j - 20) / 4)
      const x =
        i < 10 ? (left(t) * i) / 10 : i > 50 ? mix(right(t), 1, (i - 50) / 14) : mix(left(t), right(t), u)
      return side(x, t)
    })
    const perimeter: number[] = []
    const indices = surround.getIndex()!
    for (let j = 0; j < nv; j++)
      for (let i = 0; i < nu; i++) {
        if (i >= 10 && i < 50 && j >= 4 && j < 20) continue
        for (let k = 0; k < 6; k++) perimeter.push(indices.getX((j * nu + i) * 6 + k))
      }
    surround.setIndex(perimeter)
    surround.computeVertexNormals()
    add(paint, surround)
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
    // Place stiles at their surveyed longitudinal coordinates instead
    // of taking a fraction of the trapezoid, which inclines the rear post.
    for (const [top, foot, radius] of hatch
      ? [[0.524, 0.441, 0.054]]
      : [
          [0.42, 0.309, 0.065],
          [1.08, 1.016, 0.011],
        ]) {
      const stile = (a: number, b: number, off: number) => {
        const v = (hatch ? 0.099 : top > 1 ? 0.132 : 0.093) + b * (hatch ? 0.837 : top > 1 ? 0.825 : 0.87)
        const z = mix(top, foot, b) + a * radius
        const start = pane(0, v, s)[2],
          end = pane(1, v, s)[2]
        return side((z - start) / (end - start), v, off)
      }
      panel(black, 4, 18, (u, v) => stile(2 * u - 1, v, 0.008))
      line(
        graphite,
        samples(16, (v) => stile(0, v, 0.011)),
        0.0016,
      )
    }
    line(
      paint,
      [
        pane(0, 0.051, s),
        pane(0, 0.021, s),
        ...samples(29, (u) => side(u, 0)),
        pane(1, 0.023, s),
        pane(1, 0.057, s),
      ],
      0.0038,
      42,
      6,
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
    // Close the door cut along the quarter and across the upper rail.
    const bPillar = hatch ? 0.444 : 0.31
    const footAt = (z: number) => side((z - pane(0, 1, s)[2]) / (pane(1, 1, s)[2] - pane(0, 1, s)[2]), 1)
    const corners = hatch ? [-0.831, bPillar] : [-0.721, bPillar, 1.358]
    for (const z of corners) {
      const [x, y, d] = footAt(z)
      const out = shell(z, s, 13)
      line(black, [out, [mix(out[0], x, 0.48), mix(out[1], y, 0.48) + 0.003, z], [x, y, d]], 0.0021, 5)
    }
    if (!hatch) {
      line(
        graphite,
        samples(28, (u) => side(mix(right(0.134 + 0.864 * u), 1, 0.098), 0.134 + 0.864 * u, 0.003)),
        0.002,
        34,
      )
    }
    // Front and rear head restraints, parcel shelf and mirror repeaters.
    for (const z of [0.32, 1.213]) {
      block(graphite, [0.49, 0.48, 0.174], [s * 0.368, 0.801, z], 0.059, [0.174, 0, 0])
      block(black, [0.256, 0.185, 0.152], [s * 0.368, z > 1 ? 1.053 : 1.11, z + 0.066], 0.059)
    }
    const mirrorY = hatch ? 0.989 : 1.017
    block(graphite, [0.169, 0.043, 0.085], [s * (mirror - 0.112), mirrorY - 0.054, mirrorZ - 0.026], 0.025, [
      0,
      -s * 0.336,
      s * 0.449,
    ])
    // Swept, tapered mirror housing, lower shell and integral turn indicator.
    const housing = (u: number, v: number): P => {
      const t = 2 * PI * u
      const f = Math.sign(cos(t)) * abs(cos(t)) ** 0.694,
        g = Math.sign(sin(t)) * abs(sin(t)) ** 0.722
      const radius = 1 - 0.79 * v ** 2.48
      const y = 0.058 * g * radius * (1 - 0.149 * f)
      return [
        s * (mirror + 0.099 * f * radius - 0.011 * g),
        mirrorY + y + 0.006 * f,
        mirrorZ + 0.071 - 0.151 * v + 0.013 * f * radius,
      ]
    }
    panel(paint, 18, 8, (u, v) => housing(0.548 * u, v))
    panel(graphite, 17, 8, (u, v) => housing(0.548 + 0.452 * u, v))
    panel(paint, 28, 2, (u, v) => {
      const [x, y, z] = housing(u, 1)
      return [mix(x, s * mirror, v), mix(y, mirrorY, v), z]
    })
    panel(chrome, 32, 5, (u, v) => {
      const [x, y, z] = housing(u, 0)
      return [mix(s * mirror, x, v), mix(mirrorY, y, v), mix(mirrorZ + 0.074, z, v)]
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
    // Triangular mirror foot bridges the glass, outer door and arm.
    panel(black, 9, 4, (u, v) => {
      const k = 0.026 + 0.061 * u
      return side(k, 1 - 0.131 * v * (1 - u), 0.002 + 0.007 * sin(PI * v))
    })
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
  function rebate(m: T.Material, fn: (u: number, v: number, d: number) => P, depth: number) {
    for (const i of [0, 1]) {
      panel(m, 46, 2, (u, v) => fn(u, i, mix(-0.004, depth, v)))
      panel(m, 9, 2, (u, v) => fn(i, u, mix(-0.004, depth, v)))
    }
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
    depthWrite: false,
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
  // Centre each badge on the sheet metal's tangent plane. The backing
  // follows the panel under the rim, even at the curve of the hatch.
  const mountEmblem = (anchor: P, r: number, angle: number, frontLogo = false) => {
    const [x, y, z] = anchor
    const mount = (g: T.BufferGeometry, d: number) =>
      g
        .rotateZ(frontLogo ? PI : 0)
        .translate(0, 0, d)
        .rotateX(angle)
        .translate(x, y, z)
    add(black, mount(new T.CylinderGeometry(r, r, 0.022, 36).rotateX(PI / 2), -0.011))
    add(roundel, mount(new T.PlaneGeometry(2 * r, 2 * r), 0.001))
    add(chrome, mount(new T.TorusGeometry(r, 0.002, 6, 40), 0.0015))
  }
  const badgeY = hatch ? 0.85 : 0.943
  const pitch = Math.atan2(face(1, 0, badgeY + 0.035) - face(1, 0, badgeY - 0.035), 0.07)
  mountEmblem([0, badgeY, face(1, 0, badgeY) + 0.005], hatch ? 0.052 : 0.041, pitch)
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
    lettering('SCIROCCO', -0.376, 0.781, 0.183)
    lettering('TSI', 0.288, 0.781, 0.069)
    // Glass hatch, cantilevered roof spoiler and wiper.
    const blade = (u: number, v: number, dy: number): P => {
      const k = 2 * u - 1
      const [x, y, z] = roof(1, k)
      return [x * 1.026, y + 0.01 - 0.033 * v * v + dy, z + v * (0.181 - 0.036 * k * k) - 0.028]
    }
    for (const dy of [-0.026, 0]) panel(dy === 0 ? paint : black, 26, 4, (u, v) => blade(u, v, dy))
    panel(paint, 26, 2, (u, v) => blade(u, 1, -0.026 * v))
    for (const t of [0, 1]) panel(paint, 5, 2, (u, v) => blade(t, u, -0.026 * v))
    block(black, [0.375, 0.026, 0.024], [0, 1.279, 1.655])
    block(brakeLens, [0.345, 0.013, 0.021], [0, 1.281, 1.67])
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
      new T.CylinderGeometry(0.015, 0.015, 0.047, 12)
        .rotateX(PI / 2)
        .translate(xWiper, yWiper + 0.012, zWiper + 0.013),
    )
    line(
      black,
      samples(46, (u) => skin(1, (u - 0.5) * 0.93, 0.748 + 0.017 * (2 * u - 1) ** 4, 0.004)),
      0.003,
      48,
    )
    for (const s of both) {
      // A painted return beneath the plate meets a broad black valance.
      panel(paint, 26, 5, (u, v) => {
        const x = s * (0.463 + 0.354 * u)
        return skin(1, x, 0.407 + 0.013 * u + 0.054 * v, 0.001 + 0.006 * sin(PI * u) * sin(PI * v))
      })
      const [xLid, yLid, zLid] = shell(rear, s, 15)
      const seam = samples(26, (u) => skin(1, mix(s * 0.44, xLid, ease(u)), mix(0.757, yLid, u), 0.003))
      seam.push([xLid, yLid + 0.001, zLid])
      for (let i = 1; i <= 8; i++) {
        const [x, y, z] = shell(mix(rear, screenBase - 0.061, i / 8), s, 15)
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
    panel(trim, 13, 2, (u, v) => skin(1, 0.273 + 0.172 * u, 0.913 + 0.039 * v, 0.007))
    block(black, [0.398, 0.037, 0.117], [0, 1.317, 1.221], 0.014)
    block(brakeLens, [0.336, 0.013, 0.012], [0, 1.326, 1.282], 0.004)
    for (const s of both) {
      const [xLid, yLid] = shell(rear, 1, 15)
      const path = new T.CatmullRomCurve3(
        [
          [0, 0.619],
          [0.352, 0.622],
          [0.492, 0.636],
          [0.535, 0.694],
          [0.566, 0.793],
          [0.596, 0.91],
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
      samples(37, (u) => skin(1, (u - 0.5) * 1.31, 0.321 + 0.019 * (2 * u - 1) ** 4, 0.012)),
      0.005,
      41,
    )
    line(
      graphite,
      samples(28, (u) => skin(1, (u - 0.5) * 0.706, 0.891 - 0.012 * (2 * u - 1) ** 8, 0.01)),
      0.005,
      36,
    )
  }
  // Shark fin antenna over the rear header.
  const [, antennaY, antennaZ] = roof(hatch ? 0.926 : 0.916, 0)
  panel(hatch ? graphite : paint, 22, 9, (u, v) => {
    const k = 2 * PI * u
    const shrink = 1 - v ** 1.412
    const z = antennaZ + 0.102 * sin(k) * shrink + 0.037 * v
    return [
      0.032 * cos(k) * shrink * (1 - 0.24 * sin(k)),
      mix(roofLine(z) - 0.009, antennaY + (hatch ? 0.036 : 0.026), v),
      z,
    ]
  })
  for (const s of both) {
    const lens = (u: number, v: number, d: number): P => {
      let x: number, lo: number, hi: number
      if (hatch) {
        x = 0.456 + 0.647 * u + 0.044 * v * (1 - u)
        lo = 0.735 + 0.012 * u + 0.087 * u ** 7 + 0.024 * (1 - u) ** 7
        hi = 0.773 + 0.144 * (1 - (1 - u) ** 4) - 0.071 * u ** 7
      } else {
        x = 0.347 + 0.69 * u + 0.008 * v + 0.016 * (2 * v - 1) ** 6 * (1 - u) ** 6
        lo = 0.749 + 0.007 * u + 0.076 * u ** 8 + 0.02 * (1 - u) ** 8
        hi = 0.868 + 0.049 * u + 0.037 * ease((u - 0.269) / 0.071) - 0.102 * u ** 6 - 0.008 * (1 - u) ** 7
      }
      return skin(
        1,
        s * x,
        mix(lo, hi, v),
        (d + 0.004 * sin(PI * u) * sin(PI * v)) * (1 - 0.51 * ease((u - 0.467) / 0.302)),
      )
    }
    rebate(smoked, lens, 0.012)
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
          ? 0.791 + 0.069 * sin(0.894 * PI * u) + 0.013 * u
          : 0.789 + 0.005 * u + 0.008 * u ** 6
        : upper
          ? 0.842 + 0.009 * u + 0.035 * ease((u - 0.549) / 0.26)
          : 0.799 + 0.005 * u + 0.032 * ease((u - 0.536) / 0.31)
      const radius = (hatch ? 0.008 : 0.0105) * (0.72 + 0.28 * sin(u * PI))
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
        samples(14, (v) => lens(0.309 + 0.032 * v, v, 0.026)),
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
        s * ((hatch ? 0.572 : 0.509) + (hatch ? 0.218 : 0.218) * u - 0.014 * v),
        (hatch ? 0.331 : 0.409) + 0.006 * u + (hatch ? 0.034 : 0.029) * v - 0.005 * (2 * u - 1) ** 8,
        0.012,
      )
    panel(red, 16, 2, ref)
    outline(graphite, ref, 0.004)
    line(
      reflector,
      samples(18, (u) => ref(u, 0.46)),
      0.005,
    )
    for (const x of hatch ? [0.499, 0.682] : [0.317, 0.682]) {
      const y = hatch ? 0.592 : 0.523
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
      0.157 +
        v * (hatch ? 0.159 - 0.134 * ease((a - 0.634) / 0.33) : 0.151 + 0.018 * a * a - 0.123 * a ** 10),
      0.007,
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
      return skin(1, k * 0.938, hatch ? 0.717 + 0.04 * k ** 6 : 0.603 + 0.169 * k ** 8, 0.003)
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
    return skin(1, (hatch ? -0.384 : -0.533) + 0.119 * a, 0.15 + (0.136 - 0.048 * a ** 6) * v, 0.013)
  })
  for (const x of hatch ? [-0.427, -0.342] : [-0.579, -0.487]) {
    const z = face(1, x, 0.219) + 0.046
    add(
      gunmetal,
      new T.CylinderGeometry(0.041, 0.04, 0.176, 30).rotateX(PI / 2).translate(x, 0.197, z - 0.087),
    )
    add(black, new T.CircleGeometry(0.039, 30).translate(x, 0.197, z + 0.003))
    add(chrome, new T.TorusGeometry(0.039, 0.0035, 6, 30).translate(x, 0.197, z + 0.001))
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
    ctx.fillText('54 FB 054', 561, 176, 886)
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
    const y = end > 0 ? (hatch ? 0.548 : 0.766) : hatch ? 0.46 : 0.436
    const z = end > 0 ? face(1, 0, y) + 0.009 : front - 0.018
    block(black, [0.544, 0.131, 0.049], [0, y, z - end * 0.025], 0.009)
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
  const hoodCentre = front + (hatch ? 0.092 : 0.057)
  const [, hoodY, hoodZ] = shell(hoodCentre, 1, 22)
  const [, yA, zA] = shell(hoodCentre - 0.043, 1, 22)
  const [, yB, zB] = shell(hoodCentre + 0.043, 1, 22)
  mountEmblem([0, hoodY + 0.005, hoodZ], hatch ? 0.054 : 0.041, -PI / 2 - Math.atan2(yB - yA, zB - zA), true)
  if (hatch) {
    // Thin, straight upper intake and tapering three-bar lower grille.
    const slot = (u: number, v: number): P => {
      const x = (u - 0.5) * (0.954 - 0.079 * v)
      return skin(-1, x, 0.596 + 0.058 * v - 0.018 * x * x, 0.009)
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
      k * (hatch ? 0.379 + 0.078 * v - 0.048 * (1 - v) ** 5 : 0.314 + 0.048 * v),
      (hatch ? 0.239 : 0.218) + 0.009 * k * k + v * (hatch ? 0.192 : 0.133) - 0.016 * v * k ** 8,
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
        const x = s * (0.016 + 0.341 * u + 0.029 * u * v + 0.019 * (2 * v - 1) ** 6 * (1 - 2 * u))
        const y = 0.519 + 0.033 * k ** 6 + 0.006 * u + v * (0.155 - 0.055 * k ** 6 - 0.009 * u)
        return skin(-1, x, y, offset)
      }
      rebate(black, kidney, 0.009)
      panel(black, 32, 10, (u, v) => kidney(u, v, 0.007))
      outline(gunmetal, (u, v) => kidney(u, v, 0.004), 0.011)
      outline(chrome, (u, v) => kidney(u, v, 0.013), 0.0075)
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
        ? 0.492 + 0.555 * u - 0.052 * v * (1 - u) - 0.026 * (2 * v - 1) ** 4 * u - 0.012 * u ** 3
        : 0.361 + 0.669 * u + 0.033 * v * (1 - u)
      const lo = hatch
        ? 0.538 + 0.019 * u + 0.132 * u ** 4 + 0.008 * (1 - u) ** 8
        : 0.552 + 0.053 * (1 - ease((u - 0.065) / 0.147)) + 0.122 * u ** 4 + 0.012 * u
      const hi = hatch
        ? 0.651 + 0.086 * u + 0.004 * sin(PI * u) - 0.02 * u ** 8
        : 0.658 + 0.083 * u - 0.041 * u ** 8
      const fade = 1 - 0.704 * ease((u - 0.374) / 0.53)
      return skin(-1, x * s, mix(lo, hi, v), fade * (d + 0.004 * sin(PI * u) * sin(PI * v)))
    }
    rebate(graphite, lens, 0.013)
    panel(black, 36, 8, (u, v) => lens(u, v, 0.009))
    outline(graphite, (u, v) => lens(u, v, 0.012), 0.006)
    if (hatch) {
      // Facelift Scirocco bi-xenon. A single large projector is recessed
      // within the outboard mask. The inboard reflector has its own bowl.
      panel(graphite, 42, 9, (u, v) => lens(0.017 + 0.938 * u, 0.043 + 0.893 * v, 0.0115))
      panel(black, 38, 8, (u, v) => lens(0.061 + 0.836 * u, 0.084 + 0.819 * v, 0.014))
      const optic = (angle: number, r: number, depth: number): P => {
        const a = angle * 2 * PI
        const x = cos(a) * r,
          y = sin(a) * r
        // Cancel shear from the sloping upper edge of the housing.
        return lens(0.466 + 0.073 * x + 0.013 * y, 0.563 + 0.298 * y - 0.041 * x, depth)
      }
      panel(gunmetal, 36, 4, (u, v) => optic(u, 1.156 * v, 0.0155 + 0.003 * v))
      panel(chrome, 36, 4, (u, v) => optic(u, 0.91 + 0.17 * v, 0.019 + 0.003 * sin(PI * v)))
      panel(black, 36, 2, (u, v) => optic(u, 0.932 * v, 0.02))
      panel(bulb, 36, 8, (u, v) => optic(u, 0.832 * v, 0.024 + 0.006 * (1 - v * v)))
      // Narrow glints from the optical glass and polished retaining rim.
      line(
        clearLamp,
        samples(25, (u) => optic(0.594 + 0.293 * u, 0.848, 0.025)),
        0.0017,
        25,
      )
      panel(clearLamp, 12, 3, (u, v) => optic(0.124 + 0.165 * u, 0.332 + 0.189 * v, 0.03))
      panel(gunmetal, 18, 4, (u, v) => optic(0.579 + 0.286 * u, 0.6 + 0.129 * v * sin(PI * u), 0.029))
      line(
        chrome,
        samples(8, (u) => optic(0.17 + 0.059 * u, 0.308, 0.031)),
        0.0014,
        10,
      )
      // Scalloped metal inboard reflector with a horizontal bulb shield.
      // Clipping the flutes to the upper visor gives a flat-topped opening.
      const reflector = (u: number, v: number, d: number): P => {
        const a = 2 * PI * u
        const x = cos(a) * v,
          y = min(0.728, sin(a) * v)
        return lens(0.204 + 0.068 * x + 0.014 * y, 0.586 + 0.245 * y - 0.034 * x, d)
      }
      panel(gunmetal, 40, 6, (u, v) => reflector(u, v, 0.016 + 0.005 * v * v))
      for (let j = 0; j < 18; j++) {
        const start = j / 18
        panel(j % 4 === 1 ? clearLamp : gunmetal, 3, 3, (u, v) =>
          reflector(start + 0.045 * u, 0.289 + 0.681 * v, 0.019 + 0.004 * v + 0.002 * sin(PI * u)),
        )
      }
      line(
        chrome,
        samples(32, (u) => reflector(u, 1, 0.023)),
        0.0021,
        37,
      )
      panel(gunmetal, 14, 4, (u, v) => lens(0.169 + 0.067 * u, 0.536 + 0.08 * v + 0.025 * sin(PI * u), 0.026))
      line(
        clearLamp,
        samples(9, (u) => lens(0.174 + 0.054 * u, 0.56 + 0.011 * sin(u * PI), 0.027)),
        0.0016,
        10,
      )
      // Separate angular eyebrows, a divider and two offset chrome shelves.
      // Only the swept lower blade beneath the projector is a running light.
      const blade = (u: number, v: number, d: number): P => {
        const t = 0.293 + 0.485 * u
        const y = 0.127 + 0.083 * (1 - ease(u / 0.249)) + 0.231 * ease((u - 0.51) / 0.49)
        return lens(t + 0.041 * v * (1 - u) ** 2, y + v * (0.101 - 0.042 * u), d)
      }
      panel(gunmetal, 38, 5, (u, v) => blade(u, v, 0.022))
      panel(head, 36, 2, (u, v) => blade(0.014 + 0.968 * u, 0.052 + 0.73 * v, 0.027))
      line(
        chrome,
        samples(31, (u) => blade(u, 1, 0.027)),
        0.0016,
        34,
      )
      panel(clearLamp, 28, 5, (u, v) => {
        const x = 0.064 + 0.313 * u + 0.034 * v * (1 - u)
        const y = 0.239 + 0.122 * (1 - u) ** 4 + 0.204 * u ** 2
        return lens(x, y + 0.089 * v, 0.022 + 0.002 * sin(PI * v))
      })
      line(
        chrome,
        samples(23, (u) => lens(0.081 + 0.31 * u, 0.238 + 0.094 * (1 - u) ** 4 + 0.229 * u * u, 0.025)),
        0.0018,
        24,
      )
      for (const [left, right] of [
        [0.091, 0.31],
        [0.395, 0.817],
      ]) {
        panel(clearLamp, 24, 4, (u, v) => {
          const t = mix(left, right, u)
          const y = 0.747 + 0.077 * Math.abs(2 * u - 1) - 0.231 * u ** 6
          return lens(t, y + 0.112 * v, 0.028 + 0.002 * sin(PI * v))
        })
      }
    } else {
      panel(clearLamp, 40, 9, (u, v) => lens(0.025 + 0.93 * u, 0.035 + 0.866 * v, 0.012))
      panel(graphite, 37, 8, (u, v) => lens(0.029 + 0.907 * u, 0.106 + 0.67 * v, 0.014))
      panel(black, 16, 3, (u, v) => lens(0.066 + 0.489 * u, 0.215 + 0.491 * v, 0.015))
      // Two metallic bowls inside each housing. Cut off the upper portion
      // of both daytime running lamps below the F30's straight eyelid.
      for (const c of [0.298, 0.496]) {
        const a = 0.082
        const h = 0.371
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

        const drl = (u: number, v: number): P => {
          const angle = (0.472 + 0.555 * u) * 2 * PI
          const k = 0.914 + 0.181 * v
          const x = cos(angle),
            y = sin(angle)
          return lens(c + a * k * x - 0.021 * y, 0.531 + h * k * max(-0.832, y), 0.031)
        }
        panel(head, 33, 2, drl)
        line(
          head,
          samples(28, (u) => drl(u, 0.5)),
          0.0023,
          30,
        )
      }
      for (let j = 0; j < 15; j++) {
        const u = 0.621 + j * 0.018
        line(
          j % 3 ? clearLamp : gunmetal,
          [lens(u, 0.267, 0.021), lens(u + 0.009, 0.701, 0.022)],
          0.002,
          1,
          4,
        )
      }
      panel(amber, 14, 3, (u, v) => lens(0.737 + 0.123 * u, 0.561 + 0.129 * v, 0.024))
      line(
        chrome,
        samples(19, (u) => lens(0.076 + 0.767 * u, 0.817, 0.028)),
        0.0045,
        27,
      )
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
      const x = hatch ? 0.525 + 0.282 * u + 0.067 * v * (1 - u) : 0.328 + 0.467 * u - 0.022 * v * u
      const y = hatch
        ? 0.246 + 0.016 * k ** 6 + v * (0.192 - 0.027 * k ** 6)
        : 0.224 + 0.039 * k ** 6 + v * (0.12 + 0.072 * u - 0.054 * k ** 8)
      return skin(-1, x * s, y, d)
    }
    rebate(graphite, sideIntake, 0.009)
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
          sideIntake(-0.129 + 1.12 * u, h - 0.085 + 0.107 * v * (1 - (1 - u) ** 5), d)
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
        sideIntake(0.792 + 0.122 * v * cos(u * 2 * PI), 0.523 + 0.313 * v * sin(u * 2 * PI), d)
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
    const chin = (u: number, v: number): P => {
      const x = 0.814 * u
      const y = 0.16 + 0.011 * u + 0.023 * v + 0.011 * ease((u - 0.752) / 0.218)
      return skin(-1, s * x, y, 0.002 + 0.021 * sin(PI * v) * sin(PI * u))
    }
    panel(paint, 36, 5, chin)
    line(
      graphite,
      samples(41, (u) => chin(u, 0.03)),
      0.004,
      46,
      6,
    )
    for (const x of [0.338, 0.656]) {
      const y = hatch ? 0.463 : 0.454
      const [a, b, c] = skin(-1, x * s, y, 0.003)
      add(graphite, new T.TorusGeometry(0.009, 0.0013, 4, 14).rotateY(-0.29 * s).translate(a, b, c))
    }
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
      knuckle.position.set(
        s * (hatch ? (axle < 0 ? 0.7845 : 0.7875) : axle < 0 ? 0.769 : 0.787),
        0.328,
        axle * axleDistance,
      )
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
