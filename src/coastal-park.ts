import * as T from 'three'
import type { Building, MapFeature } from './world'
import { inside } from './navigation'

type Point = [number, number]
type XYZ = [number, number, number]
type Placement = [number, number, number]
const { sin, cos, PI } = Math
const steel = 0x2d4145,
  teak = 0x985835,
  cedar = 0xbf8051,
  ivory = 0xf0e3c3
const sea = 0x107d87,
  chalk = 0xe4d7bd,
  ochre = 0xf9b53b,
  coral = 0xd95736,
  navy = 0x244655
const up = new T.Vector3(0, 1, 0)
const cube = new T.BoxGeometry()
const tube = new T.CylinderGeometry(1, 1, 1, 8)
const point = ([x, z, yaw]: Placement, u: number, v: number): Point => [
  x + cos(yaw) * u + sin(yaw) * v,
  z - sin(yaw) * u + cos(yaw) * v,
]

// Local metres. Assemble one indexed mesh per furnishing type. Bake the
// stationary, warm fixture contribution once, independent of the sun.
class Kit {
  p: number[] = []
  n: number[] = []
  rgb: number[] = []
  light: number[] = []
  indices: number[] = []
  fixtures: Point[] = []
  walls: Building[] = []
  contacts: number[][] = []
  add(
    g: T.BufferGeometry,
    color: number,
    x: number,
    y: number,
    z: number,
    w = 1,
    h = 1,
    d = 1,
    rotation = new T.Quaternion(),
    glow = 0,
  ) {
    const start = this.p.length / 3
    const { position, normal } = g.attributes
    const tint = new T.Color(color)
    const v = new T.Vector3()
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i)
        .set(v.x * w, v.y * h, v.z * d)
        .applyQuaternion(rotation)
      this.p.push(v.x + x, v.y + y, v.z + z)
      const ao = 0.62 + 0.38 * T.MathUtils.smoothstep(v.y + y, 0, 0.48)
      this.rgb.push(tint.r * ao, tint.g * ao, tint.b * ao)
      v.fromBufferAttribute(normal, i).applyQuaternion(rotation)
      this.n.push(v.x, v.y, v.z)
      this.light.push(glow)
    }
    for (let i = 0; i < g.index!.count; i++) this.indices.push(start + g.index!.getX(i))
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    yaw = 0,
    pitch = 0,
    glow = 0,
  ) {
    this.add(
      cube,
      color,
      x,
      y,
      z,
      w,
      h,
      d,
      new T.Quaternion().setFromEuler(new T.Euler(pitch, yaw, 0, 'YXZ')),
      glow,
    )
  }
  bar(a: XYZ, b: XYZ, r: number, color = steel) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a))
    this.add(
      tube,
      color,
      (a[0] + b[0]) / 2,
      (a[1] + b[1]) / 2,
      (a[2] + b[2]) / 2,
      r,
      dir.length(),
      r,
      new T.Quaternion().setFromUnitVectors(up, dir.normalize()),
    )
  }
  disk(x: number, y: number, z: number, r: number, h: number, color: number, top = r, sides = 24, glow = 0) {
    this.add(new T.CylinderGeometry(top, r, h, sides), color, x, y, z, 1, 1, 1, undefined, glow)
  }
  wall(x: number, z: number, w: number, d: number, height: number, yaw = 0) {
    const points = ([-1, 1] as const).flatMap((s) => [
      point([x, z, yaw], (s * w) / 2, (s * d) / 2),
      point([x, z, yaw], (-s * w) / 2, (s * d) / 2),
    ])
    this.walls.push({ points, height, kind: 'prop' })
  }
  lamp(x: number, z: number) {
    this.fixtures.push([x, z])
    this.disk(x, 0.09, z, 0.235, 0.18, steel, 0.21, 10)
    this.disk(x, 0.46, z, 0.13, 0.8, steel, 0.094, 10)
    this.disk(x, 2.39, z, 0.088, 3.34, steel, 0.056, 10)
    this.disk(x, 3.87, z, 0.13, 0.06, cedar, 0.13, 10)
    this.disk(x, 4.15, z, 0.16, 0.24, ivory, 0.39, 18, 4.2)
    this.disk(x, 4.315, z, 0.46, 0.095, steel, 0.44, 18)
    this.disk(x, 4.43, z, 0.44, 0.15, steel, 0.09, 18)
    this.wall(x, z, 0.36, 0.36, 4.5)
    this.contacts.push([x, z, 1, 1])
  }
  private cached?: T.BufferGeometry
  geometry() {
    if (this.cached) return this.cached
    const g = new T.BufferGeometry()
    for (let i = 0; i < this.p.length; i += 3) {
      const x = this.p[i],
        y = this.p[i + 1],
        z = this.p[i + 2]
      let flux = 0
      for (const [a, b] of this.fixtures) {
        const dx = a - x,
          dy = 4.14 - y,
          dz = b - z,
          dist = dx * dx + dy * dy + dz * dz
        const incidence = Math.max(
          0,
          (dx * this.n[i] + dy * this.n[i + 1] + dz * this.n[i + 2]) / Math.sqrt(dist + 0.001),
        )
        flux += ((0.19 + 0.81 * incidence) * 17) / (dist + 2.8)
      }
      // Negative values designate the emitting lens itself.
      this.light[i / 3] = this.light[i / 3] ? -this.light[i / 3] : flux
    }
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('normal', new T.Float32BufferAttribute(this.n, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    g.setAttribute('lampFlux', new T.Float32BufferAttribute(this.light, 1))
    g.setIndex(this.indices)
    this.cached = g
    this.p = []
    this.n = []
    this.rgb = []
    this.light = []
    this.indices = []
    return g
  }
}

function promenade() {
  const k = new Kit()
  k.lamp(0, 0)
  for (const x of [-2.1, 2.1]) {
    for (const side of [-0.78, 0.78]) {
      const u = x + side
      for (const z of [-0.18, 0.18]) {
        k.box(u, 0.212, z, 0.067, 0.42, 0.067, steel)
        k.box(u, 0.024, z, 0.119, 0.048, 0.119, steel)
      }
      k.box(u, 0.399, 0, 0.073, 0.068, 0.56, steel)
      k.bar([u, 0.39, 0.18], [u, 0.91, 0.31], 0.036)
      k.bar([u, 0.41, -0.18], [u, 0.642, -0.18], 0.028)
      k.box(u, 0.651, 0.018, 0.065, 0.05, 0.46, steel)
    }
    for (let i = 0; i < 5; i++) k.box(x, 0.458, -0.208 + 0.104 * i, 2.04, 0.054, 0.094, i % 2 ? teak : cedar)
    for (let i = 0; i < 3; i++)
      k.box(x, 0.581 + 0.128 * i, 0.188 + 0.032 * i, 2.04, 0.116, 0.053, i === 1 ? cedar : teak, 0, 0.24)
    k.wall(x, 0.025, 2.04, 0.57, 0.93)
    k.contacts.push([x, 0.04, 3.7, 1.6])
  }
  return k
}

let sharedPlayground: Kit | undefined
function playground() {
  if (sharedPlayground) return sharedPlayground
  const k = new Kit()
  // Poured rubber, a coloured running loop and flush inset circles.
  k.box(0, 0.023, 0, 14, 0.046, 10, navy)
  k.box(0, 0.048, 0, 13.72, 0.012, 9.72, 0x3e9396)
  for (const [x, z, r, c] of [
    [-2.8, -0.4, 3.52, 0x387887],
    [3.91, 1.17, 2.55, 0xdc884a],
    [-4.86, 3.54, 0.79, ochre],
    [1.17, -3.04, 1.46, 0x5faea3],
  ]) {
    k.disk(x, 0.056, z, r, 0.008, c, r, 40)
  }
  for (let i = 0; i < 8; i++)
    k.disk(-1.9 + i * 0.55, 0.064, 3.96 - 0.39 * sin(i * 0.7), 0.18, 0.008, i % 2 ? ivory : ochre, 0.18, 14)
  // Two watch towers and a suspended timber bridge.
  for (const x of [-4.2, -0.64]) {
    for (const side of [-0.75, 0.75])
      for (const z of [-1.85, -0.35]) {
        k.bar([x + side, 0.06, z], [x + side, 3.13, z], 0.078, navy)
        k.disk(x + side, 0.18, z, 0.112, 0.24, ochre, 0.112, 8)
      }
    k.box(x, 1.36, -1.1, 1.67, 0.18, 1.67, sea)
    k.box(x, 1.26, -1.1, 1.6, 0.09, 1.6, navy)
    for (const side of [-1, 1]) {
      k.box(x + side * 0.56, 1.91, -0.35, 0.29, 0.87, 0.09, ochre)
      k.box(x + side * 0.49, 1.89, -1.85, 0.45, 0.82, 0.09, ochre)
    }
    k.box(x, 3.06, -1.1, 1.98, 0.115, 1.98, ivory)
    const roof = new T.ConeGeometry(1.46, 0.91, 4).rotateY(PI / 4)
    k.add(roof, x < -1 ? coral : sea, x, 3.57, -1.1)
    k.disk(x, 4.05, -1.1, 0.095, 0.13, ochre, 0.055, 10)
    const outside = x < -1 ? -0.75 : 0.75
    for (let i = -3; i <= 3; i++)
      k.bar([x + outside, 1.41, -1.1 + i * 0.185], [x + outside, 2.34, -1.1 + i * 0.185], 0.024, ivory)
    k.bar([x + outside, 2.34, -1.85], [x + outside, 2.34, -0.35], 0.048, coral)
    k.contacts.push([x, -1.1, 3, 3])
  }
  for (let i = 0; i < 11; i++) {
    const x = -3.36 + i * 0.188
    k.box(x, 1.398 - 0.139 * sin((i * PI) / 10), -1.1, 0.176, 0.085, 1.22, i % 2 ? cedar : teak)
    for (const z of [-1.68, -0.52]) k.bar([x, 1.26, z], [x, 2.32, z], 0.018, navy)
  }
  for (const z of [-1.68, -0.52]) k.bar([-3.5, 2.32, z], [-1.35, 2.32, z], 0.055, ochre)
  k.wall(-2.42, -1.1, 5.2, 1.68, 3.2)
  // Wavy slide, raised lips, ladder and handrails.
  const slide: number[][] = [
    [-0.41, 1.42],
    [0.19, 1.4],
    [0.67, 1.23],
    [1.86, 0.48],
    [2.28, 0.323],
    [2.96, 0.28],
  ]
  for (let i = 1; i < slide.length; i++) {
    const [a, b] = slide[i - 1],
      [u, v] = slide[i]
    const l = Math.hypot(u - a, v - b),
      pitch = Math.atan2(b - v, u - a)
    k.box(-0.64, (b + v) / 2, (a + u) / 2, 0.88, 0.085, l + 0.045, ochre, 0, pitch)
    for (const x of [-1.08, -0.2]) k.bar([x, b + 0.11, a], [x, v + 0.11, u], 0.093, coral)
  }
  for (const x of [-0.97, -0.31]) k.bar([x, 0.05, 2.55], [x, 0.28, 2.55], 0.05)
  for (const x of [-4.56, -3.84]) {
    k.bar([x, 0.06, 0.69], [x, 1.45, -0.35], 0.052, navy)
    k.bar([x, 0.77, 0.67], [x, 2.19, -0.35], 0.04, sea)
    k.bar([x, 0.06, 0.67], [x, 0.77, 0.67], 0.04, sea)
  }
  for (let j = 0; j < 6; j++) k.box(-4.2, 0.25 + 0.213 * j, 0.52 - 0.16 * j, 0.73, 0.069, 0.235, ochre)
  k.wall(-0.64, 1.31, 1.09, 3.37, 1.47)
  k.wall(-4.2, 0.19, 0.85, 1.11, 1.45)
  k.contacts.push([-0.64, 1.72, 1.92, 4.5])
  // Double swing with two splayed A-frames and rubber seats.
  for (const x of [1.94, 5.96]) {
    for (const z of [0.03, 2.42]) k.bar([x, 0.054, z], [x, 2.67, 1.22], 0.081, sea)
    k.bar([x, 1.18, 0.56], [x, 1.18, 1.89], 0.045, ochre)
    k.wall(x, 1.22, 0.17, 2.5, 2.76)
  }
  k.bar([1.77, 2.67, 1.22], [6.13, 2.67, 1.22], 0.1, coral)
  for (const x of [3.02, 4.88]) {
    for (const u of [x - 0.31, x + 0.31]) {
      k.bar([u, 0.57, 1.22], [u, 2.64, 1.22], 0.016, steel)
      k.disk(u, 2.55, 1.22, 0.061, 0.144, ochre)
    }
    k.box(x, 0.54, 1.22, 0.74, 0.105, 0.33, navy)
    k.wall(x, 1.22, 0.76, 0.37, 2.6)
    k.contacts.push([x, 1.22, 1.47, 0.82])
  }
  k.lamp(-6.44, 3.87)
  k.lamp(5.93, -4.06)
  sharedPlayground = k
  return k
}

function theatre() {
  const k = new Kit()
  // Five terraced rows with two banks of 8, 9, 10, 11 and 12 seats.
  // The audience faces the water. A centre aisle splits each riser in two.
  k.disk(0, 0.155, 0, 3.84, 0.31, 0xa4937e, 3.84, 56)
  k.disk(0, 0.326, 0, 3.77, 0.04, teak, 3.77, 56)
  // Decking runs across the stage. Shorten every plank to the inner rim.
  for (let i = -19; i <= 19; i++) {
    const z = i * 0.18
    const length = 2 * Math.sqrt(3.61 ** 2 - (Math.abs(z) + 0.09) ** 2)
    k.box(0, 0.351, z, length, 0.016, 0.174, [cedar, 0xb5764b, 0xbc794b, 0xc08153][(19 + i) % 4])
  }
  k.walls.push({
    points: Array.from(
      { length: 24 },
      (_, i) => [3.84 * sin((i * PI) / 12), 3.84 * cos((i * PI) / 12)] as Point,
    ),
    height: 0.36,
    kind: 'prop',
  })
  for (let row = 0; row < 5; row++) {
    const r = 6 + row * 1.05,
      h = 0.32 * (row + 1),
      count = 8 + row
    for (const side of [-1, 1]) {
      const start = 0.73 / r,
        step = (1.015 - start) / count
      for (let i = 0; i < count; i++) {
        const a = side * (start + step * (i + 0.5))
        const x = r * sin(a),
          z = r * cos(a)
        const width = (r + 0.55) * 2 * Math.tan(step / 2)
        k.box(x, h / 2, z, width, h, 1.055, 0xb0a796, a)
        k.box(x, h - 0.026, z, width, 0.052, 1.08, chalk, a)
        k.box(x, h + 0.192, z, 0.395, 0.367, 0.32, steel, a)
        const color = (row + i) % 6 === 0 ? 0x459799 : 0x246575
        k.box(x, h + 0.41, z, 0.555, 0.098, 0.463, color, a)
        k.box(x + 0.233 * sin(a), h + 0.63, z + 0.233 * cos(a), 0.547, 0.44, 0.089, color, a, 0.15)
        k.box(x + 0.264 * sin(a), h + 0.849, z + 0.264 * cos(a), 0.54, 0.032, 0.07, 0x7caaa6, a)
        if (row === 4) {
          k.bar(
            [(r + 0.5) * sin(a - step * 0.51), h + 1.01, (r + 0.5) * cos(a - step * 0.51)],
            [(r + 0.5) * sin(a + step * 0.51), h + 1.01, (r + 0.5) * cos(a + step * 0.51)],
            0.036,
          )
          if (i % 2 === 0)
            k.bar(
              [(r + 0.5) * sin(a), h, (r + 0.5) * cos(a)],
              [(r + 0.5) * sin(a), h + 1.01, (r + 0.5) * cos(a)],
              0.033,
            )
        }
      }
      const a = side * 1.015
      k.bar([r * sin(a), h, r * cos(a)], [r * sin(a), h + 1.02, r * cos(a)], 0.04)
      k.bar(
        [(r - 0.53) * sin(a), h + 0.86, (r - 0.53) * cos(a)],
        [(r + 0.53) * sin(a), h + 1.18, (r + 0.53) * cos(a)],
        0.04,
      )
    }
    for (const offset of [-1, 1]) {
      const y = h + (offset - 1) * 0.08
      k.box(0, y / 2, r + offset * 0.263, 1.62, y, 0.528, 0xab9e8c)
      k.box(0, y - 0.028, r + offset * 0.263 - 0.266, 1.35, 0.035, 0.015, ivory, 0, 0, 0.92)
    }
  }
  // Segment the curved solid, leaving the open apron and flanks accessible.
  for (let i = -5; i <= 5; i++) {
    const angle = i * 0.185
    k.wall(8.1 * sin(angle), 8.1 * cos(angle), 2.03, 5.33, 2.6, angle)
  }
  for (const s of [-1, 1]) {
    k.lamp(s * 4.47, -0.38)
    k.lamp(s * 9.83, 6.46)
    k.lamp(s * 4.24, 11.84)
    for (const z of [-2.45, -1.89]) {
      k.bar([s * 3.66, 0, z], [s * 3.66, 4.54, z], 0.068)
      if (s === 1) k.bar([-3.66, 4.54, z], [3.66, 4.54, z], 0.06)
    }
    k.wall(3.66 * s, -2.17, 0.21, 0.73, 4.6)
    for (let i = 0; i < 8; i++) k.bar([s * 3.66, i * 0.56, -2.45], [s * 3.66, i * 0.56 + 0.56, -1.89], 0.021)
  }
  for (let i = 0; i <= 12; i++) {
    const x = -3.66 + 0.61 * i
    k.bar([x, 4.54, -2.45], [x, 4.54, -1.89], 0.024)
    if (i < 12) k.bar([x, 4.54, -2.45], [x + 0.61, 4.54, -1.89], 0.019)
  }
  for (let i = -3; i <= 3; i++) {
    k.box(i, 4.31, -1.88, 0.36, 0.4, 0.41, steel, 0, 0.56)
    k.box(i, 4.19, -1.692, 0.3, 0.245, 0.02, ivory, 0, 0.56, 4)
  }
  k.contacts.push([0, 0, 11, 11])
  return k
}

const projectionPlane = new T.PlaneGeometry().rotateX(-PI / 2)

function build(scene: T.Scene, title: string, k: Kit, spots: Placement[], ground: number) {
  const night = { value: 0 }
  const group = new T.Group()
  group.name = title
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.59, metalness: 0.084 })
  material.onBeforeCompile = (shader) => {
    shader.uniforms.parkNight = night
    shader.vertexShader =
      'attribute float lampFlux; varying float parkFlux;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nparkFlux=lampFlux;')
    shader.fragmentShader =
      'uniform float parkNight; varying float parkFlux;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=parkNight*vec3(1.,.689,.398)*(parkFlux<0.?vec3(-parkFlux):diffuseColor.rgb*parkFlux);
    `,
      )
  }
  const solid = new T.InstancedMesh(k.geometry(), material, spots.length)
  solid.name = title
  solid.receiveShadow = solid.castShadow = true
  const obstacles: Building[] = []
  spots.forEach((pose, i) => {
    const [x, z, yaw] = pose
    solid.setMatrixAt(i, new T.Matrix4().makeRotationY(yaw).setPosition(x, ground, z))
    for (const w of k.walls) obstacles.push({ ...w, points: w.points.map(([u, v]) => point(pose, u, v)) })
  })
  group.add(solid)
  // Compact radial attenuation. Flat ground projections leave the scene's
  // alpha channel intact, including the temporal history coverage masks.
  function pools(list: number[][], lit: boolean) {
    const m = new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      color: lit ? 0xffc78d : 0x15140f,
      opacity: lit ? 0.185 : 0.66,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: lit ? T.OneFactor : T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
    m.onBeforeCompile = (s) => {
      s.vertexShader =
        'varying vec2 poolUV;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npoolUV=uv*2.-1.;')
      s.fragmentShader =
        'varying vec2 poolUV;\n' +
        s.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        float r2=dot(poolUV,poolUV);
        diffuseColor.a*=pow(1.+r2*3.,-1.5)*(1.-smoothstep(.36,1.,r2));`,
        )
    }
    const mesh = new T.InstancedMesh(projectionPlane, m, list.length * spots.length)
    let index = 0
    for (const pose of spots)
      for (const [u, v, w, d] of list) {
        const [x, z] = point(pose, u, v)
        mesh.setMatrixAt(
          index++,
          new T.Matrix4()
            .makeRotationY(pose[2])
            .scale(new T.Vector3(w, 1, d))
            .setPosition(x, ground + (!lit && k === sharedPlayground ? 0.073 : 0.008), z),
        )
      }
    mesh.renderOrder = lit ? 1 : 2
    group.add(mesh)
    return mesh
  }
  const light = pools(
    k.fixtures.map(([x, z]) => [x, z, 16, 16]),
    true,
  )
  pools(k.contacts, false)
  scene.add(group)
  function update(x: number, z: number, weather: number) {
    group.visible = spots.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 295 ** 2)
    night.value = Number(weather === 3)
    light.visible = weather === 3
  }
  return { update, obstacles }
}

export function createPlayground(scene: T.Scene, x: number, z: number, yaw = 0, groundY = 0.016) {
  return build(scene, 'Oyun alanı • çift kule', playground(), [[x, z, yaw]], groundY)
}

// This is a proposed furnishing scheme, not surveyed park inventory.
// Follow the mapped promenade's southern edge and reserve the existing
// pavilion footprints and the strip used by municipal roadside planting.
export function createCoastalPark(scene: T.Scene, world: { features: MapFeature[]; buildings: Building[] }) {
  const park = world.features.find((f) => f.id === 391941024)?.points
  const parts: ReturnType<typeof build>[] = []
  const planting: Placement[] = []
  if (park?.length === 6) {
    const [x, z] = park[5],
      [u, v] = park[4]
    const yaw = -Math.atan2(v - z, u - x)
    const pose = (a: number, b: number): Placement => [...point([x, z, yaw], a, b), yaw]
    const buildings = world.buildings.filter((h) => h.points.some(([a, b]) => inside(a, b, park)))
    const clear = ([a, b]: Placement, r: number) =>
      inside(a, b, park) &&
      buildings.every((h) => {
        const xs = h.points.map((p) => p[0]),
          zs = h.points.map((p) => p[1])
        return (
          Math.hypot(
            Math.max(0, Math.min(...xs) - a, a - Math.max(...xs)),
            Math.max(0, Math.min(...zs) - b, b - Math.max(...zs)),
          ) > r
        )
      })
    const stage = pose(156, -32),
      play = pose(91, -28)
    if (clear(stage, 14)) parts.push(build(scene, 'Sahil Park • 100 kişilik amfi', theatre(), [stage], 0.016))
    if (clear(play, 10)) parts.push(createPlayground(scene, ...play))
    const benches: Placement[] = []
    for (const row of [-43, -17]) {
      for (let a = row === -43 ? 14 : 24; a < 513; a += 21) {
        const seat = pose(a, row)
        if (!clear(seat, 5) || Math.hypot(a - 156, row + 28) < 17 || Math.hypot(a - 91, row + 28) < 11)
          continue
        benches.push(seat)
        // Planters back the benches, leaving a continuous aisle in front.
        const island = pose(a, row + 2.35)
        if (clear(island, 5) && Math.hypot(a - 156, row + 34) > 18 && Math.hypot(a - 91, row + 30) > 13)
          planting.push(island)
      }
    }
    if (benches.length) parts.push(build(scene, 'Sahil Park • seyir bankları', promenade(), benches, 0.016))
  }
  return {
    planting,
    obstacles: parts.flatMap((p) => p.obstacles),
    update(x: number, z: number, weather: number) {
      for (const p of parts) p.update(x, z, weather)
    },
  }
}
