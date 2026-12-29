import * as T from 'three'
import { gardenPoint } from '../src/site66'
import { Details, random, tau, type XYZ } from './decor-mesh.ts'

// A landscape study only. These lamps and plants are not GIS observations.
export const gardenLights: [number, number, number, number, number][] = []
for (const side of [-1, 1]) {
  for (const d of [-3.9, -19.9, -32.1]) {
    const { x, z } = gardenPoint(side * 6.68, d)
    gardenLights.push([x, 2.32, z, 0.9088, 0.41724])
  }
}
export function addGarden(parent: T.Group) {
  const rng = random(660011)
  const bases = new Details(),
    diffusers = new Details()
  for (const [x, h, z] of gardenLights) {
    const pipe = (lo: number, hi: number, r: number, t = r, color = 0x383935) =>
      bases.pipe([x, lo, z], [x, hi, z], r, color, 12, t, true)
    pipe(-0.04, 0.11, 0.18, 0.165, 0x988e7c)
    pipe(0.11, 0.52, 0.085, 0.063)
    pipe(0.52, h - 0.17, 0.043, 0.035)
    pipe(0.54, 0.56, 0.07, 0.07, 0x9b6f3c)
    pipe(h - 0.23, h - 0.14, 0.058, 0.153)
    pipe(h - 0.14, h - 0.12, 0.16)
    diffusers.pipe([x, h - 0.12, z], [x, h + 0.104, z], 0.107, 0xffefcf, 12, 0.143)
    for (let i = 0; i < 4; i++) {
      const at = (a: number, r: number): XYZ => [
        x + Math.cos(i * 1.57) * r,
        h + a,
        z + Math.sin(i * 1.57) * r,
      ]
      bases.pipe(at(-0.12, 0.114), at(0.105, 0.15), 0.012, 0x292c29, 5)
    }
    pipe(h + 0.1, h + 0.132, 0.193)
    pipe(h + 0.132, h + 0.235, 0.193, 0.037)
    pipe(h + 0.235, h + 0.28, 0.03, 0.013, 0x906737)
  }
  bases.finish(parent, '66 Evler • bahçe aydınlatması', 0.56, 0.34)
  diffusers.finish(parent, '66 Evler • aplik camı', 0.45, 0.03)
  const diffuser = parent.children.at(-1) as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  diffuser.material.emissive.setHex(0xffbc6e)
  diffuser.material.emissiveIntensity = 0

  // One draw for the lawn. Keep the core of the existing garden open, clear
  // both paths, and group the tallest blades near the planting beds.
  const verts: number[] = [],
    colors: number[] = [],
    normals: number[] = []
  function vertex(x: number, y: number, z: number, t: T.Color, s: number, nx: number, nz: number) {
    verts.push(x, y, z)
    colors.push(t.r * s, t.g * s, t.b * s)
    normals.push(nx, 0.95, nz)
  }
  const green = [0x728237, 0x607a32, 0x687a38, 0x869346, 0x838047].map((c) => new T.Color(c))
  for (let j = 0; j < 15400; j++) {
    const u = (rng() - 0.5) * 22.5,
      d = -2 - rng() * 32.68
    if (Math.abs(d + 17.6) < 0.91) continue
    const { x, z } = gardenPoint(u, d)
    const edge = Math.abs(u) > 9 || Math.abs(d + 17.6) < 1.6 || d > -2.9
    const light = 0.8 + 0.19 * Math.sin(x * 1.28 + z * 0.8) + 0.14 * Math.sin(z * 5.1 - x)
    const t = green[Math.floor(rng() * green.length)]
    const rise = (edge ? 0.18 : 0.093) * (0.61 + 0.58 * rng())
    for (let i = 0; i < 7; i++) {
      const a = tau * rng(),
        c = Math.cos(a),
        s = Math.sin(a)
      const w = 0.006 + 0.009 * rng(),
        r = rng() * 0.118,
        k = r + rise * (0.21 + rng() * 0.56)
      vertex(x + c * r - s * w, -0.039, z + s * r + c * w, t, 0.3 * light, c * 0.31, s * 0.31)
      vertex(x + c * r + s * w, -0.039, z + s * r - c * w, t, 0.3 * light, c * 0.31, s * 0.31)
      vertex(
        x + c * k + 0.025,
        -0.024 + rise * (0.57 + 0.62 * rng()),
        z + s * k,
        t,
        1.39 * light,
        c * 0.31,
        s * 0.31,
      )
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3))
  const grass = new T.MeshLambertMaterial({ side: T.DoubleSide, vertexColors: true })
  grass.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal*=faceDirection;',
    )
  }
  const lawn = new T.Mesh(geo, grass)
  lawn.name = '66 Evler • çim'
  lawn.receiveShadow = true
  parent.add(lawn)

  // Tilted, overlapping leaves with clustered florets, in varied stages of bloom.
  const beds = new Details()
  function plant(u: number, d: number, r: number, base: number, bloom: number) {
    const { x, z } = gardenPoint(u, d)
    const leaf = [0x41602e, 0x466a35, 0x698043, 0x365537, 0x7a914c, 0x617c38]
    for (let i = 0; i < 96; i++) {
      const a = i * 2.4,
        c = Math.cos(a),
        s = Math.sin(a)
      const y = rng(),
        k = r * Math.sqrt(1 - y * y) * (0.57 + 0.37 * rng())
      const h = base + r * (0.56 + 0.97 * y),
        w = 0.08 * r + 0.075 * r * rng()
      const v = (m: number, f: number, l: number): XYZ => [
        x + c * (k + m * r) - s * l,
        h + r * f,
        z + s * (k + m * r) + c * l,
      ]
      beds.quad(
        v(-0.53, -0.42, 0),
        v(-0.11, -0.11, w),
        v(0.16, 0.06, 0),
        v(-0.11, -0.1, -w),
        leaf[i % 6],
        0.54 + 0.5 * y,
      )
    }
    for (let j = 0; j < 5; j++) {
      const a = j * 2.4 + u,
        k = r * (0.15 + 0.59 * rng())
      const cx = x + Math.cos(a) * k,
        cz = z + Math.sin(a) * k,
        cy = base + r * 1.55 - k * 0.28
      for (let i = 0; i < 20; i++) {
        const a = i * 2.4,
          c = Math.cos(a),
          s = Math.sin(a),
          y = rng(),
          rr = r * 0.209 * Math.sqrt(1 - y * y)
        const p = cx + c * rr,
          q = cz + s * rr,
          b = cy + r * 0.18 * y,
          w = r * (0.05 + 0.049 * rng())
        beds.quad(
          [p - w, b - 0.028, q],
          [p, b + 0.008, q + w],
          [p + w, b + 0.022, q],
          [p, b + 0.009, q - w],
          bloom,
          0.6 + y * 0.51,
        )
      }
    }
  }
  const flowers = [0xc73e69, 0xe699ac, 0xffedd4, 0xb7b5db, 0xcb5779]
  for (const side of [-1, 1]) {
    for (let j = 0; j < 15; j++)
      plant(side * (2.59 + j * 0.8), 1.56, 0.41 + 0.18 * rng(), -0.05, flowers[Math.floor(j / 3) % 5])
    for (let j = 0; j < 8; j++) {
      const v = -3.3 - j * 3.88
      for (let i = 0; i < 3; i++)
        plant(side * (10.42 + 0.05 * rng()), v - 0.71 + i * 0.77, 0.36 + 0.159 * rng(), 0.206, flowers[j % 5])
    }
    for (const d of [-4.46, -20.4]) {
      for (let j = 0; j < 6; j++)
        plant(side * (3.8 + 0.47 * j), d - 0.08 * rng(), 0.26 + 0.17 * rng(), -0.05, flowers[side + 1])
      for (let j = 0; j < 5; j++)
        plant(side * (6.86 + 0.5 * j), d + 0.08 * rng(), 0.33 + 0.2 * rng(), -0.05, flowers[side + 2])
    }
  }
  beds.finish(parent, '66 Evler • çiçekler', 0.9, 0.01)
  return (night: boolean) => {
    diffuser.material.emissiveIntensity = night ? 3.2 : 0
  }
}
