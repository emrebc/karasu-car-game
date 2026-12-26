import * as T from 'three'
import { asphalt, normal } from './materials'
import type { Building, createWorld } from './world'

// Karasu: the local origin is the corner between the two western quays of
// OSM way 279612594. Local +x runs along the apron, +z points inland.
// The 17 filtered terminal footprints come from the same imported district.
// Equipment types, terminal use and crane reach:
// https://www.karasuport.com.tr/TR/icerik/ekipmanlarimiz-13
// https://www.liebherr.com/tr-tr/n/ic-i%CC%87%C3%A7ta%C5%9F-karasu-liman%C4%B1-lhm-420-mobil-liman-vincini-teslim-ald%C4%B1-99733-4400723
// https://www.turklim.org/pdf/Turklim-2024-Sekt%C3%B6r-Raporu-4-Haziran.pdf#page=219
// Berth occupancy, parked units, gate, lights and dimensions are illustrative.
type Point = [number, number]
type V = [number, number, number]
const c = Math.sqrt(0.75),
  s = 0.5
const steel = 0x55636c,
  white = 0xe7e7de,
  glass = 0x243d49,
  ink = 0x233441,
  amber = 0xf4ac28,
  rubber = 0x282a2d
const cargo = [0x9c442e, 0x335a71, 0x8a4030, 0xb7b5a7, 0x366459, 0x804838, 0x334666, 0xd48a3c]

// One material atlas for concrete, steelwork, corrugated walls and the gate.
function atlas() {
  const a = document.createElement('canvas')
  a.width = 1024
  a.height = 512
  const g = a.getContext('2d')!
  g.fillStyle = 'white'
  g.fillRect(0, 0, 1024, 512)
  for (let i = 0; i < 48; i++) {
    const x = 8 + i * 21
    for (const [j, w, v] of [
      [0, 5, '#d3d2cf'],
      [5, 3, '#9d9b97'],
      [8, 7, '#cac8c1'],
      [15, 2, '#faf8f6'],
    ] as const) {
      g.fillStyle = v
      g.fillRect(x + j, 0, w, 250)
    }
  }
  for (const y of [7, 234]) {
    g.fillStyle = '#888a87'
    g.fillRect(0, y, 1024, 7)
    g.fillStyle = '#ece9e0'
    g.fillRect(0, y, 1024, 3)
  }
  g.fillStyle = '#d6d5c3'
  g.fillRect(867, 28, 103, 34)
  g.fillStyle = '#303030'
  for (let j = 0; j < 5; j++) g.fillRect(874, 32 + j * 6, 36 + j * 7, 3)
  g.fillStyle = '#133350'
  g.fillRect(0, 300, 1024, 212)
  g.fillStyle = '#f2b321'
  g.fillRect(0, 492, 1024, 10)
  g.fillStyle = '#fff'
  g.textBaseline = 'middle'
  g.textAlign = 'center'
  g.font = 'bold 109px Arial'
  g.fillText('IC KARASU PORT', 512, 404, 958)
  const tex = new T.CanvasTexture(a)
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}
class Batch {
  p: number[] = []
  uv: number[] = []
  rgb: number[] = []
  idx: number[] = []
  quad(a: V, b: V, d: V, e: V, tint: number, tex = 0) {
    const n = this.p.length / 3
    this.p.push(...a, ...b, ...d, ...e)
    const color = new T.Color(tint)
    for (let i = 0; i < 4; i++) this.rgb.push(color.r, color.g, color.b)
    const [x, y, w, h] =
      tex === 1
        ? [0.006, 0.519, 0.988, 0.47]
        : tex === 2
          ? [0.004, 0.005, 0.992, 0.406]
          : [0.47, 0.451, 0.06, 0.042]
    this.uv.push(x, y, x + w, y, x + w, y + h, x, y + h)
    this.idx.push(n, n + 1, n + 2, n, n + 2, n + 3)
  }
  mesh(group: T.Group, m: T.Material, cast = true) {
    if (!this.idx.length) return
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    geo.setIndex(this.idx)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, m)
    mesh.castShadow = cast
    mesh.receiveShadow = cast
    group.add(mesh)
  }
}
export function harbour(scene: T.Scene, world: ReturnType<typeof createWorld>) {
  const obstacles: Building[] = []
  const root = new T.Group()
  root.name = 'Karasu • liman'
  const area = world.features.find((q) => q.id === 279612594)
  if (!area) return { obstacles, update: (_x: number, _z: number, _w: number) => {} }
  const [x0, z0] = area.points[6]
  root.position.set(x0, 0, z0)
  root.rotation.y = -Math.PI / 6
  scene.add(root)
  const material = new T.MeshStandardMaterial({
    map: atlas(),
    vertexColors: true,
    side: T.DoubleSide,
    roughness: 0.67,
    metalness: 0.12,
  })
  const lampPower = { value: 0 }
  material.onBeforeCompile = (s) => {
    s.uniforms.portNight = lampPower
    s.fragmentShader =
      'uniform float portNight;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(portNight>.5){
         float signPanel=1.-step(.415,vMapUv.y);
         outgoingLight+=diffuseColor.rgb*(.059+signPanel*1.57);
      }
      #include <opaque_fragment>`,
      )
  }
  const lights = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
  const toWorld = (x: number, z: number): Point => [x0 + c * x - s * z, z0 + s * x + c * z]
  const local = ([x, z]: Point): Point => [c * (x - x0) + s * (z - z0), -s * (x - x0) + c * (z - z0)]
  let solid = new Batch(),
    lit = new Batch()
  const finish = () => {
    solid.mesh(root, material)
    lit.mesh(root, lights, false)
    solid = new Batch()
    lit = new Batch()
  }
  function block(x: number, z: number, w: number, d: number, height: number) {
    obstacles.push({
      kind: 'prop',
      height,
      points: [
        toWorld(x - w / 2, z - d / 2),
        toWorld(x - w / 2, z + d / 2),
        toWorld(x + w / 2, z + d / 2),
        toWorld(x + w / 2, z - d / 2),
      ],
    })
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    tint: number,
    tex = 0,
    target = solid,
  ) {
    const a = x - w / 2,
      b = x + w / 2,
      u = z - d / 2,
      v = z + d / 2,
      t = y + h
    target.quad([a, y, v], [b, y, v], [b, t, v], [a, t, v], tint, tex)
    target.quad([b, y, u], [a, y, u], [a, t, u], [b, t, u], tint, tex === 1 ? 1 : 0)
    target.quad([a, y, u], [a, y, v], [a, t, v], [a, t, u], tint)
    target.quad([b, y, v], [b, y, u], [b, t, u], [b, t, v], tint)
    target.quad([a, t, v], [b, t, v], [b, t, u], [a, t, u], tint)
    target.quad([a, y, u], [b, y, u], [b, y, v], [a, y, v], tint)
  }
  function beam(a: V, b: V, w: number, color: number) {
    const dir = new T.Vector3(...b).sub(new T.Vector3(...a)).normalize()
    const u = dir
      .clone()
      .cross(Math.abs(dir.y) > 0.97 ? new T.Vector3(0, 0, 1) : new T.Vector3(0, 1, 0))
      .normalize()
      .multiplyScalar(w / 2)
    const v = dir.clone().cross(u)
    const p = (a: V, i: number): V =>
      new T.Vector3(...a)
        .addScaledVector(u, i % 4 < 2 ? 1 : -1)
        .addScaledVector(v, i % 4 === 1 || i % 4 === 2 ? 1 : -1)
        .toArray()
    for (let k = 0; k < 4; k++) solid.quad(p(a, k), p(a, k + 1), p(b, k + 1), p(b, k), color)
  }
  const lamp = (x: number, y: number, z: number, w: number, h: number, d: number, col = 0xffe6b0) =>
    box(x, y, z, w, h, d, col, 0, lit)
  let seed = 51
  const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const paint = () => cargo[Math.floor(rand() * cargo.length)]
  function container(x: number, y: number, z: number, doors = false) {
    box(x, y, z, 12.19, 2.59, 2.44, paint(), 1)
    if (!doors) return
    for (const dir of [-1, 1]) {
      for (const q of [-0.81, -0.29, 0.29, 0.81])
        box(x + dir * 6.117, y + 0.094, z + q, 0.06, 2.39, 0.046, 0xbcbab0)
      box(x + dir * 6.112, y, z, 0.052, 2.59, 0.048, steel)
      for (const q of [-0.47, 0.47]) box(x + dir * 6.14, y + 0.85, z + q, 0.074, 0.058, 0.76, steel)
    }
  }
  // The two long straight berths meet at the origin. Follow each source
  // segment separately, including the dogleg and the Ro-Ro ramp recess.
  const shore = world.coast.map(local)
  const start = shore.findIndex(([x, z]) => Math.hypot(x, z) < 0.2)
  // The legacy promenade excludes the terminal structures. Render their
  // recorded footprints here; do not duplicate any restored by the city.
  const filtered = world.harbourBuildings
  for (const b of filtered) {
    if (world.buildings.some((h) => h.id === b.id)) continue
    const points = b.points.map(local),
      height = b.height
    const offices = b.id === 997646798 || b.id === 843025533
    const roof = offices ? 0x49535b : 0x747e84
    const poly = points.map(([x, z]) => new T.Vector2(x, z))
    for (const [a, k, m] of T.ShapeUtils.triangulateShape(poly, [])) {
      const at = (i: number): V => [points[i][0], height, points[i][1]]
      solid.quad(at(a), at(m), at(k), at(k), roof)
    }
    for (let j = 0; j < points.length; j++) {
      const [x, z] = points[j],
        [u, v] = points[(j + 1) % points.length]
      const len = Math.hypot(u - x, v - z)
      if (len < 0.001) continue
      const tx = (u - x) / len,
        tz = (v - z) / len
      const side = T.ShapeUtils.isClockWise(poly) ? 1 : -1
      const at = (a: number, y: number, d: number): V => [
        x + a * tx - tz * d * side,
        y,
        z + a * tz + tx * d * side,
      ]
      const wall = (
        a: number,
        y: number,
        len: number,
        h: number,
        d: number,
        col: number,
        tex = 0,
        target = solid,
      ) => target.quad(at(a, y, d), at(a + len, y, d), at(a + len, y + h, d), at(a, y + h, d), col, tex)
      const n = Math.max(1, Math.round(len / (offices ? 4.25 : 7))),
        bay = len / n
      wall(0, -0.035, len, height + 0.035, 0, offices ? 0xe6dcc9 : 0xb6bdbc)
      wall(0, height - 0.53, len, 0.54, 0.034, offices ? 0x345770 : 0x713c32)
      wall(0, 0, len, 0.71, 0.039, steel)
      for (let k = 0; k < n; k++) {
        const a = k * bay
        if (bay < 2.9) continue
        if (offices) {
          for (let f = 0; f < Math.floor(height / 3); f++) {
            const y = f * 3 + 0.97
            wall(a + 0.3, y, bay - 0.6, 1.48, 0.055, glass)
            if (rand() < 0.37) wall(a + 0.37, y + 0.05, bay - 0.74, 1.36, 0.063, 0x776548, 0, lit)
            for (const t of [0.33, 0.66]) wall(a + bay * t, y, 0.083, 1.5, 0.088, white)
            wall(a + 0.19, y - 0.086, bay - 0.38, 0.115, 0.088, steel)
          }
          if (k === 0) wall(a + 0.55, 0.05, 1.96, 2.63, 0.124, ink)
        } else {
          if (bay > 4.46 && height > 5) {
            wall(a + 0.48, 0.081, bay - 0.96, 4.05, 0.063, ink)
            wall(a + 0.65, 0.14, bay - 1.3, 3.79, 0.081, 0x798287, 1)
            if (height > 7) wall(a + 0.22, height - 2.64, bay - 0.44, 1.29, 0.053, glass)
          } else wall(a + 0.37, 0.05, 2.21, Math.min(2.71, height - 0.35), 0.075, steel)
          beam(at(a, 0, 0.025), at(a, height, 0.025), 0.18, 0x6e7779)
        }
      }
      beam(at(0, height, 0.035), at(len, height, 0.035), 0.247, roof)
    }
    obstacles.push(b)
  }
  finish()
  // Continuous hardstand under the machinery, running up to the quay.
  // The service loop at z=240 and the avenue remain on their original mesh.
  if (start >= 33) {
    const outline = shore.slice(start - 33, start + 27)
    outline.push([545, 219], [2, 235], [-110, 235], [-122, -57])
    const points = outline.map(([x, z]) => new T.Vector2(x, z))
    const geo = new T.BufferGeometry()
    geo.setAttribute(
      'position',
      new T.Float32BufferAttribute(
        outline.flatMap(([x, z]) => [x, 0.002, z]),
        3,
      ),
    )
    geo.setAttribute(
      'uv',
      new T.Float32BufferAttribute(
        outline.flatMap(([x, z]) => [x / 8, z / 8]),
        2,
      ),
    )
    geo.setIndex(T.ShapeUtils.triangulateShape(points, []).flatMap(([a, b, c]) => [a, c, b]))
    geo.computeVertexNormals()
    const mat = new T.MeshStandardMaterial({
      map: Object.assign(asphalt.clone(), { name: 'Karasu • liman betonu' }),
      normalMap: normal,
      normalScale: new T.Vector2(0.18, 0.18),
      side: T.DoubleSide,
      roughness: 0.83,
    })
    mat.color.setRGB(1.62, 1.68, 1.74)
    const apron = new T.Mesh(geo, mat)
    apron.receiveShadow = true
    root.add(apron)
  }
  function stripe(x: number, z: number, w: number, d: number, color = 0xead49e) {
    solid.quad([x, 0.011, z + d], [x + w, 0.011, z + d], [x + w, 0.011, z], [x, 0.011, z], color)
  }
  for (const x of [2.8, 16.1, 164.5, 176.7, 452, 464]) {
    for (let z = 45; z < 229; z += 8) stripe(x, z, 0.175, 4.8)
  }
  for (const z of [20, 31, 92, 104]) for (let x = 5; x < 179; x += 8) stripe(x, z, 4.8, 0.165)
  for (let x = 194; x < 450; x += 8) stripe(x, 63, 4.8, 0.184)

  if (start > 0)
    for (let i = start - 1; i < start + 10; i++) {
      const [x, z] = shore[i],
        [r, t] = shore[i + 1],
        d = Math.hypot(r - x, t - z)
      const at = (q: number, y: number, o: number): V => [
        x + q * (r - x) - ((t - z) * o) / d,
        y,
        z + q * (t - z) + ((r - x) * o) / d,
      ]
      solid.quad(at(0, -0.28, 0), at(1, -0.28, 0), at(1, 0.29, 0), at(0, 0.29, 0), steel)
      const n = Math.ceil(d / 3.2)
      for (let j = 0; j < n; j++) {
        const a = j / n,
          b = (j + 1) / n
        solid.quad(at(a, 0.29, 0), at(b, 0.29, 0), at(b, 0.29, 0.64), at(a, 0.29, 0.64), j % 2 ? amber : ink)
        solid.quad(at(a, 0, 0.64), at(b, 0, 0.64), at(b, 0.29, 0.64), at(a, 0.29, 0.64), j % 2 ? amber : ink)
        if (j % 6 === 3) {
          const [u, , v] = at(a, 0.1, 1.1)
          box(u, 0, v, 0.55, 0.71, 0.55, ink)
          box(u, 0.67, v, 0.87, 0.18, 0.72, amber)
          block(u, v, 0.68, 0.68, 0.85)
          const [f, , g] = at(a, 0, -0.33)
          box(f, -0.35, g, 1.06, 1.24, 1.06, rubber)
        }
      }
    }
  finish()
  // Lattice boom, reeving, luffing tackle and spreader of a mobile crane.
  function crane(x: number, z: number, k: number, lean: number) {
    const tint = k === 1 ? 0xe6b537 : 0x74a749
    const p = (a: number, y: number, b: number): V => [x + (a + lean * b) * k, y * k, z + b * k]
    const rod = (a: V, b: V, w: number, col: number) => beam(p(...a), p(...b), w * k, col)
    const unit = (a: number, y: number, b: number, w: number, h: number, d: number, col: number) =>
      box(x + a * k, y * k, z + b * k, w * k, h * k, d * k, col)
    block(x, z, 14 * k, 12 * k, 10 * k)
    unit(0, 1, 0, 13, 1.85, 8, steel)
    unit(0, 2.85, 0, 8.4, 4.6, 7.2, tint)
    for (const side of [-1, 1]) {
      for (let i = -5; i <= 5; i += 1.45) unit(i, 0, 3.71 * side, 1.28, 1.42, 1.07, rubber)
      for (const a of [-6, 6]) {
        unit(a, 0, side * 5.2, 1.37, 2.12, 1.6, ink)
        unit(a, 1.7, side * 4, 1.42, 0.64, 3.2, tint)
      }
    }
    unit(0, 7.4, 1, 10, 2.7, 11, white)
    unit(0, 8, 6, 9, 3.7, 3, tint)
    unit(3.5, 10, -3.3, 2.6, 3, 3, glass)
    unit(3.5, 13, -3.3, 2.9, 0.3, 3.3, white)
    for (const side of [-1, 1]) {
      rod([side * 3, 10, 4], [side * 1.76, 31, 2], 0.83, tint)
      rod([side * 3, 10, -3], [side * 1.76, 31, 2], 0.79, tint)
      rod([side * 1.76, 31, 2], [side * 0.82, 45, -33], 0.102, ink)
      rod([side * 0.9, 45, -33], [side * 2, 16, -33], 0.098, ink)
    }
    rod([-2, 31, 2], [2, 31, 2], 0.96, tint)
    const boom = (j: number, a: number, b: number): V => [
      a * (1.65 - j * 0.056),
      10 + j * 3.5 + b,
      -3 - j * 3 + b,
    ]
    for (let i = 0; i < 10; i++)
      for (const a of [-1, 1]) {
        for (const b of [-1, 1]) rod(boom(i, a, b), boom(i + 1, a, b), 0.255, tint)
        const t = i % 2 ? 1 : -1
        rod(boom(i, a, t), boom(i + 1, a, -t), 0.164, tint)
        rod(boom(i, t, a), boom(i + 1, -t, a), 0.132, tint)
      }
    const [u, y, v] = p(0, 16, -33)
    box(u, y - 0.68 * k, v, 6 * k, 0.7 * k, 2 * k, tint)
    const [a, b, d] = p(0, 46, -33)
    lamp(a, b, d, 0.42, 0.36, 0.42, 0xff3925)
  }
  crane(115, 12, 1, 0.19)
  crane(333, 49, 0.71, -0.42)
  finish()
  // Two transient vessels. Cross-sections taper from flat transom to bulb
  // and sheer line. Hull sides run below the animated sea surface.
  function ship(x: number, z: number, roro: boolean) {
    const hull = roro ? 0x24446b : 0x215f72
    const sections = [
      [-85, 9],
      [-77, 12.45],
      [48, 12.45],
      [63, 11.6],
      [76, 8.3],
      [87, 0.14],
    ]
    for (let i = 0; i < sections.length - 1; i++) {
      const station = (j: number, y: number, side: number): V => {
        const [q, r] = sections[j]
        const sheer = Math.max(0, q - 48) / 39
        return [
          x + q - sheer * Math.max(0, 7 - y) * 0.89,
          y + sheer * Math.max(0, y - 3) * 0.43,
          z + r * side * (0.87 + Math.min(7, y) * 0.0185),
        ]
      }
      for (const k of [-1, 1]) {
        for (const [lo, hi, tint] of [
          [-0.53, 1.82, 0x942f23],
          [1.82, 6.8, hull],
          [6.8, 7.2, white],
          [7.2, 8.1, hull],
        ]) {
          solid.quad(station(i, lo, k), station(i + 1, lo, k), station(i + 1, hi, k), station(i, hi, k), tint)
        }
        beam(station(i, 8.8, k), station(i + 1, 8.8, k), 0.106, white)
      }
      solid.quad(
        station(i, 7.5, 1),
        station(i + 1, 7.5, 1),
        station(i + 1, 7.5, -1),
        station(i, 7.5, -1),
        steel,
      )
      if (!i)
        solid.quad(station(0, -0.5, -1), station(0, -0.5, 1), station(0, 8.1, 1), station(0, 8.1, -1), hull)
    }
    const bx = x + (roro ? 38 : -58),
      base = roro ? 16 : 7.45
    if (roro) {
      box(x - 16, 7.3, z, 135, 8.93, 23.9, white)
      for (const side of [-1, 1]) {
        for (let i = 0; i < 20; i++) box(x - 78 + i * 6.3, 12.85, z + side * 11.96, 4.65, 1.39, 0.12, glass)
        box(x - 15, 10.9, z + side * 11.96, 133, 0.29, 0.18, 0xe3a63c)
      }
      for (let i = 0; i < 6; i++)
        box(x - 76 + i * 16, 16.18, z - 5, 11.5, 2.83, 2.67, i % 2 ? white : 0xc9d3db)
      for (const a of [-62, -54]) {
        box(x + a, 16.19, z + 5.5, 5.1, 8, 4.5, hull)
        box(x + a, 23.3, z + 5.5, 5.2, 1.2, 4.7, ink)
      }
    } else {
      for (let i = 0; i < 7; i++) {
        const a = x - 36 + 13 * i
        box(a, 7.46, z, 12.66, 0.72, 19.8, steel)
        for (let j = -3; j <= 3; j++)
          for (let h = 0; h < (i === 3 ? 2 : 1 + ((i + j + 4) % 3)); h++)
            container(a, 8.18 + h * 2.59, z + j * 2.49)
      }
      box(x - 69, 7.48, z, 6.4, 18.8, 6.9, 0xb63a2b)
      box(x - 69, 26.2, z, 6.55, 1.8, 7, ink)
    }
    const floors = roro ? 2 : 4
    box(bx, base, z, 15, floors * 2.75, 17.4, white)
    for (let i = 0; i < floors; i++) {
      const h = base + i * 2.75
      box(bx, h + 2.52, z, 16, 0.23, 18, 0xb6bbc0)
      for (const side of [-1, 1])
        for (let j = 0; j < 5; j++) {
          const a = bx - 6 + 3 * j,
            b = z + side * 8.74
          box(a, h + 1, b, 1.28, 1.05, 0.12, glass)
          if (rand() < 0.48) lamp(a, h + 1.06, b + side * 0.08, 1.1, 0.91, 0.06)
        }
    }
    const bridge = base + floors * 2.75
    box(bx + 2, bridge, z, 11, 3, 24.6, white)
    box(bx + 2, bridge + 1.1, z, 11.2, 1.52, 24.8, glass)
    box(bx + 2, bridge + 3, z, 11.7, 0.41, 25.3, white)
    for (let j = -4; j <= 4; j++) box(bx + 7.65, bridge + 1.05, z + j * 2.55, 0.18, 1.65, 0.15, white)
    for (const q of [-1, 1]) {
      box(bx - 2, bridge + 3, z + q * 5, 0.27, 4, 0.28, white)
      box(bx - 2, bridge + 7, z + q * 5, 2.2, 0.36, 0.55, white)
      box(bx - 5, base + 1, z + q * 9.85, 7, 2.45, 2.9, 0xee6b24)
      lamp(bx + 6, bridge + 3.42, z + q * 11.6, 0.44, 0.42, 0.42, q === 1 ? 0x44fa98 : 0xff3925)
    }
    box(bx, bridge + 3, z, 0.54, 9, 0.54, steel)
    box(bx, bridge + 9, z, 0.37, 0.4, 6.3, white)
    lamp(bx, bridge + 12, z, 0.37, 0.4, 0.37)
    box(x + 65, 8, z, 0.27, 7.1, 0.25, white)
    beam([x + 65, 15, z], [x + 51, 8.32, z], 0.064, ink)
    for (const q of [-64, 64])
      beam([x + q, 8.35, z + 11.35], [x + q * 1.29, 0.67, roro ? 35 : 2.7], 0.103, 0xbeb19a)
    finish()
  }
  ship(104, -15, false)
  ship(335, 15, true)
  // Leave circulation aisles between stacks and a clear standing area in
  // front of the service loop and around the imported warehouses.
  function stack(x: number, z: number, n: number, rows: number) {
    const length = 12.8 * n - 0.48,
      depth = rows * 2.68 - 0.18
    block(x, z, length, depth, 7.77)
    box(x, -0.012, z, length + 0.88, 0.018, depth + 0.72, 0x686862)
    for (const side of [-1, 1])
      box(x, 0.004, z + side * (depth / 2 + 0.42), length + 1, 0.011, 0.127, 0xf3d2a0)
    for (let i = 0; i < n; i++)
      for (let j = 0; j < rows; j++) {
        const count = 1 + Math.floor(rand() * 3)
        for (let k = 0; k < count; k++)
          container(
            x + (i - (n - 1) / 2) * 12.8,
            k * 2.59,
            z + (j - (rows - 1) / 2) * 2.68,
            i === 0 || i === n - 1,
          )
      }
  }
  for (const z of [-156, -111, -72, -32]) stack(-52, z, 5, 3)
  for (const z of [39, 60, 81]) stack(86, z, 11, 3)
  for (const z of [83, 106]) stack(353, z, 12, 3)
  for (const z of [53, 76, 99]) stack(498, z, 5, 2)
  for (const z of [183, 205, 227]) stack(101, z, 9, 2)
  stack(413, 181, 8, 2)
  stack(486, 214, 6, 2)
  finish()
  // Parked curtain-side trailers, a few coupled to tractor units.
  function trailers(x: number, z: number, n: number) {
    block(x, z, 4.12 * n - 0.91, 13.72, 4.12)
    for (let i = 0; i < n; i++) {
      const a = x + (i - (n - 1) * 0.5) * 4.12
      const colour = rand() < 0.66 ? 0xe1dfd7 : paint()
      box(a, 0.91, z, 2.49, 3.06, 13.64, colour)
      box(a, 0.69, z, 2.5, 0.24, 13.64, steel)
      box(a, 0.73, z + 6.85, 2.38, 0.15, 0.12, amber)
      for (const q of [-1, 1]) {
        box(a + q * 0.66, 1, z + 6.86, 0.062, 2.91, 0.072, steel)
        box(a + q * 0.99, -0.021, z - 4, 0.14, 0.78, 0.13, steel)
        for (let k = 0; k < 3; k++) box(a + q * 1.07, -0.02, z + 2.4 + 1.07 * k, 0.396, 0.968, 0.947, rubber)
        box(a + q * 1.249, 2.74, z, 0.035, 0.23, 13.6, i % 2 ? 0x53758a : 0x974834)
      }
      if (i % 4 === 0) {
        const b = z - 8.47
        block(a, b, 2.55, 3.14, 3.72)
        box(a, 0.49, b, 2.53, 2.11, 2.93, paint())
        box(a, 2.32, b, 2.54, 1.21, 2.97, glass)
        box(a, 3.48, b, 2.58, 0.45, 3, white)
        box(a, 0.79, b - 1.51, 1.92, 1.23, 0.12, rubber)
        for (const q of [-1, 1]) box(a + q * 1.11, -0.01, b, 0.41, 1.05, 1.08, rubber)
      }
    }
  }
  trailers(89, 121, 23)
  trailers(93, 150, 26)
  trailers(417, 144, 32)
  trailers(273, 226, 27)
  trailers(365, 224, 12)
  finish()
  // Permanent frontage outside the two service lanes. The sign spans
  // them with a 6.6 m clearance and does not generate an overhead collider.
  function post(x: number, z: number, w: number, height: number) {
    block(x, z, w, w, height)
    box(x, -0.025, z, w, 1.04, w, 0xada798)
    box(x, 1, z, w * 0.66, height - 1, w * 0.66, steel)
  }
  for (const x of [-31, 1]) {
    post(x, 281, 1.66, 9)
    box(x, 0.93, 281, 1.21, 0.23, 1.21, amber)
    box(x, 6.3, 281, 1.63, 0.3, 1.63, amber)
  }
  box(-15, 6.6, 281, 34, 2.66, 2, ink)
  box(-15, 6.74, 282.13, 20, 2.37, 0.28, white, 2)
  box(-15, 9.23, 281, 34.32, 0.27, 2.28, 0x9bafba)
  for (const x of [-27, -21, -9, -3]) lamp(x, 6.51, 281, 2.8, 0.12, 1.05)
  // Narrow control booth on the island in the middle of the service loop.
  block(-15, 280, 3.14, 8, 3.45)
  box(-15, -0.01, 280, 3.14, 0.31, 8, 0xbdb9a7)
  box(-15, 0.3, 280, 2.72, 1.07, 6.4, white)
  box(-15, 1.37, 280, 2.75, 1.46, 6.46, glass)
  box(-15, 2.83, 280, 2.73, 0.58, 6.4, white)
  box(-15, 3.4, 280, 3.7, 0.25, 7.8, ink)
  for (const side of [-1, 1]) {
    const a = -15 + side * 1.35
    for (const k of [-3.17, -1, 1, 3.17]) box(a, 1.34, 280 + k, 0.092, 1.55, 0.132, white)
    lamp(a, 2.89, 283.28, 0.29, 0.34, 0.15, 0x39ffc4)
  }
  function fence(start: number, end: number) {
    const n = Math.ceil((end - start) / 4.45)
    const edge = (x: number, h: number): V => [x, h, 297 - x * 0.071]
    for (let i = 0; i < n; i++) {
      const a = start + ((end - start) * i) / n,
        b = start + ((end - start) * (i + 1)) / n
      box(a, -0.018, 297 - a * 0.071, 0.17, 2.75, 0.17, steel)
      for (const y of [0.19, 1.06, 2.24])
        beam(edge(a, y), edge(b, y), y < 1 ? 0.36 : 0.093, y < 1 ? 0x9e9d92 : steel)
      for (let j = 1; j < 9; j++) {
        const x = a + ((b - a) * j) / 9
        box(x, 0.31, 297 - x * 0.071, 0.04, 2.1, 0.04, steel)
      }
    }
    for (let a = start; a < end; a += 24) {
      const b = Math.min(end, a + 24)
      obstacles.push({
        height: 2.61,
        kind: 'prop',
        points: [
          toWorld(a, 296.77 - a * 0.071),
          toWorld(a, 297.23 - a * 0.071),
          toWorld(b, 297.23 - b * 0.071),
          toWorld(b, 296.77 - b * 0.071),
        ],
      })
    }
  }
  fence(-101, -34)
  fence(4, 157)
  fence(175, 360)
  fence(375, 540)
  // Customs perimeter light masts and their pools, batched without
  // allocating individual dynamic shadow maps or per-pixel point lights.
  const pools = new Batch()
  function flood(x: number, z: number, h = 22) {
    post(x, z, 1.04, h)
    box(x, h, z, 4.33, 0.41, 2.57, steel)
    for (const i of [-1, 0, 1])
      for (const j of [-1, 1]) {
        box(x + i * 1.46, h + 0.4, z + 1.01 * j, 1.23, 0.84, 0.54, ink)
        lamp(x + i * 1.46, h + 0.43, z + 1.31 * j, 1.1, 0.67, 0.081, 0xffebcf)
      }
    const r = h * 0.94
    pools.quad(
      [x - r, 0.016, z + r],
      [x + r, 0.016, z + r],
      [x + r, 0.016, z - r],
      [x - r, 0.016, z - r],
      0xffc283,
      1,
    )
  }
  for (const [a, b] of [
    [-56, 280],
    [12, 262],
    [157, 256],
    [352, 250],
    [504, 239],
    [18, 111],
    [184, 147],
    [372, 119],
    [472, 46],
    [-38, -96],
    [214, 52],
    [-40, 70],
    [510, -146],
  ])
    flood(a, b)
  finish()
  for (const a of [-22, -9]) {
    pools.quad(
      [a - 8, 0.017, 294],
      [a + 8, 0.017, 294],
      [a + 8, 0.017, 268],
      [a - 8, 0.017, 268],
      0xffcf91,
      1,
    )
  }
  // The east pier and north breakwater use the same shore vertices as
  // the water mesh. Keep their central maintenance corridors clear.
  if (start >= 33) {
    for (const [from, to] of [
      [start - 33, start - 16],
      [start + 10, start + 27],
    ]) {
      for (let i = from; i < to; i++) {
        const [x, z] = shore[i],
          [a, b] = shore[i + 1]
        const len = Math.hypot(a - x, b - z),
          count = Math.ceil(len / 3.55)
        const edge = (q: number, h: number, width: number): V => [
          x + (a - x) * q - ((b - z) * width) / len,
          h,
          z + (b - z) * q + ((a - x) * width) / len,
        ]
        solid.quad(edge(0, -0.46, 0), edge(1, -0.46, 0), edge(1, 1.48, 1.2), edge(0, 1.48, 1.2), 0x888679)
        solid.quad(edge(0, 1.48, 1.2), edge(1, 1.48, 1.2), edge(1, 1.48, 3), edge(0, 1.48, 3), 0xb1ab9c)
        solid.quad(edge(0, 1.48, 3), edge(1, 1.48, 3), edge(1, -0.07, 3), edge(0, -0.07, 3), 0x89877b)
        const point = (q: number, w: number): Point => {
          const [a, , b] = edge(q, 0, w)
          return toWorld(a, b)
        }
        obstacles.push({
          kind: 'prop',
          height: 1.48,
          points: [point(0, 0), point(0, 3), point(1, 3), point(1, 0)],
        })
        for (let j = 0; j < count; j++) {
          const [u, , v] = edge((j + 0.5) / count, -0.3, -rand() * 1.08)
          beam(
            [u, -0.55, v],
            [u + rand() * 1.65 - 1, rand() * 1.61 + 0.49, v + 0.42],
            1.89 + rand() * 1.25,
            rand() < 0.5 ? 0x777970 : 0x9c9587,
          )
        }
      }
    }
    for (const [x, z, col] of [
      [719, -803, 0xe64031],
      [528, -462, 0x3c985b],
    ]) {
      post(x, z, 4, 13)
      box(x, 1, z, 3.6, 9, 3.6, white)
      for (const y of [2, 6, 10]) box(x, y, z, 3.69, 2, 3.69, col)
      box(x, 12, z, 4.71, 0.49, 4.71, steel)
      lamp(x, 12.55, z, 2.09, 2, 2.09, col)
      box(x, 14.58, z, 2.84, 0.38, 2.84, steel)
    }
  }
  finish()
  const poolMat = new T.MeshBasicMaterial({
    transparent: true,
    depthWrite: false,
    vertexColors: true,
    blending: T.AdditiveBlending,
  })
  poolMat.onBeforeCompile = (s) => {
    s.vertexShader =
      'varying vec2 poolUv;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\npoolUv=(uv-vec2(.5,.754))*vec2(2.025,4.256);',
      )
    s.fragmentShader =
      'varying vec2 poolUv;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `float r=dot(poolUv,poolUv);
 outgoingLight*=.14*exp(-3.5*r)*(1.-smoothstep(.54,1.,r));
 #include <opaque_fragment>`,
      )
  }
  pools.mesh(root, poolMat, false)
  root.visible = false
  return {
    obstacles,
    update(x: number, z: number, weather: number) {
      const [u, v] = local([x, z])
      root.visible = u > -1020 && u < 1610 && v < 1150
      const night = weather === 3
      lights.color.setScalar(night ? 3.25 : 0.59)
      lampPower.value = Number(night)
      poolMat.visible = night
    },
  }
}
