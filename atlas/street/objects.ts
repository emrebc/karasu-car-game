import * as T from 'three'
import { Details, local, type XYZ } from '../../pilot184/decor-mesh.ts'

const black = 0x303439,
  steel = 0x78807e,
  wood = 0x985931,
  rubber = 0x202426
const base = local([0, 0], [1, 0])
const tau = Math.PI * 2

function cycle(g: Details) {
  // Upright steel town bike, both wheels on the pavers. A separate
  // Sheffield stand and a loop lock are visible through the spokes.
  const blue = 0x346776
  for (const x of [-0.34, 0.34]) {
    g.pipe([x, 0, -0.229], [x, 0.709, -0.229], 0.026, steel)
    g.pipe([x, 0, -0.229], [x, 0.019, -0.229], 0.082, black, 9, 0.082, true)
    for (let j = 0; j < 5; j++) {
      const corner = (i: number): XYZ => [
        x - Math.sign(x) * 0.092 * (1 - Math.cos((i * Math.PI) / 10)),
        0.709 + 0.092 * Math.sin((i * Math.PI) / 10),
        -0.229,
      ]
      g.pipe(corner(j), corner(j + 1), 0.026, steel)
    }
  }
  g.pipe([-0.248, 0.801, -0.229], [0.248, 0.801, -0.229], 0.026, steel)
  const rear: XYZ = [-0.535, 0.347, 0],
    front: XYZ = [0.535, 0.347, 0],
    crank: XYZ = [-0.115, 0.298, 0]
  const seat: XYZ = [-0.254, 0.824, 0],
    stem: XYZ = [0.385, 0.833, 0]
  for (const mid of [rear, front]) {
    const point = (i: number, r: number, z = 0): XYZ => [
      mid[0] + Math.sin((i * tau) / 32) * r,
      mid[1] + Math.cos((i * tau) / 32) * r,
      z,
    ]
    for (let i = 0; i < 32; i++) {
      g.pipe(point(i, 0.321), point(i + 1, 0.321), 0.026, rubber, 7)
      g.pipe(point(i, 0.294), point(i + 1, 0.294), 0.011, steel, 5)
      if (i % 2 === 0) g.pipe(point(i, 0.289), point(i + 2, 0.018, i % 4 ? 0.04 : -0.04), 0.0025, steel, 3)
      if (i < 6 || i >= 25) g.pipe(point(i, 0.363), point(i + 1, 0.363), 0.013, blue, 5)
    }
    g.pipe([mid[0], mid[1], -0.068], [mid[0], mid[1], 0.068], 0.023, steel, 7, 0.023, true)
  }
  for (const s of [-1, 1]) {
    const z = 0.055 * s
    g.pipe([rear[0], rear[1], z], seat, 0.011, blue)
    g.pipe([rear[0], rear[1], z], crank, 0.012, blue)
    g.pipe([front[0], front[1], z], [0.428, 0.714, 0], 0.017, blue)
    g.pipe([-0.115, 0.298, z], [-0.115 + s * 0.135, 0.298, z], 0.013, steel)
    g.box(base, -0.159 + s * 0.135, 0.281, z + s * 0.041 - 0.046, 0.088, 0.026, 0.092, black)
    g.pipe([0.34, 0.997, s * 0.168], [0.314, 1.03, s * 0.249], 0.013, steel)
    g.pipe([0.314, 1.03, s * 0.249], [0.241, 1.018, s * 0.301], 0.021, black)
  }
  g.pipe(crank, seat, 0.023, blue)
  g.pipe(seat, stem, 0.021, blue)
  g.pipe(crank, [0.428, 0.714, 0], 0.027, blue)
  g.pipe([0.428, 0.714, 0], [0.34, 0.997, 0], 0.019, steel)
  g.pipe([0.34, 0.997, -0.17], [0.34, 0.997, 0.17], 0.014, steel)
  g.pipe(seat, [-0.284, 0.952, 0], 0.018, steel)
  g.pipe([-0.28, 0.951, 0], [-0.281, 0.989, 0], 0.077, 0x553c2e, 10, 0.084, true)
  g.box(base, -0.31, 0.957, -0.041, 0.174, 0.031, 0.082, 0x553c2e)
  g.pipe([-0.115, 0.298, 0.031], [-0.115, 0.298, 0.045], 0.088, steel, 12, 0.088, true)
  for (const s of [-1, 1])
    g.pipe([-0.535, 0.347 + s * 0.038, 0.049], [-0.115, 0.298 + s * 0.085, 0.049], 0.008, black, 4)
  g.pipe([0.404, 0.831, 0], [0.452, 0.831, 0], 0.042, black, 8, 0.041, true)
  g.pipe([0.442, 0.831, 0], [0.455, 0.831, 0], 0.038, 0xffe6b0, 8, 0.038, true)
  const cable = (j: number): XYZ => [
    -0.29 + Math.cos((j * tau) / 16) * 0.121,
    0.8 + Math.sin((j * tau) / 16) * 0.126,
    -0.115 + Math.cos((j * tau) / 16) * 0.176,
  ]
  for (let j = 0; j < 16; j++) g.pipe(cable(j), cable(j + 1), 0.013, black, 5)
}

function seat(g: Details) {
  const tones = [0xac7048, 0x965334, 0xb37542, 0xab6336, 0xbd7742]
  for (const x of [-0.61, 0.61]) {
    g.box(base, x - 0.059, 0, -0.236, 0.118, 0.042, 0.469, black)
    g.pipe([x, 0.034, -0.172], [x, 0.41, -0.2], 0.032, black)
    g.pipe([x, 0.034, 0.17], [x, 0.41, 0.198], 0.032, black)
    g.box(base, x - 0.046, 0.376, -0.232, 0.092, 0.052, 0.462, black)
    g.pipe([x, 0.402, -0.211], [x, 0.903, -0.317], 0.024, black)
    g.pipe([x, 0.448, 0.161], [x, 0.641, 0.161], 0.018, steel)
    g.pipe([x, 0.641, 0.165], [x, 0.641, -0.256], 0.022, steel)
    g.box(base, x - 0.033, 0.639, -0.202, 0.066, 0.028, 0.386, wood)
  }
  for (let i = 0; i < 5; i++) {
    const z = -0.216 + i * 0.09
    g.box(base, -0.849, 0.418, z, 1.698, 0.046, 0.081, tones[i])
    for (const x of [-0.6, 0.6])
      g.pipe([x, 0.463, z + 0.04], [x, 0.467, z + 0.04], 0.009, steel, 6, 0.009, true)
  }
  for (let i = 0; i < 4; i++) {
    const y = 0.533 + i * 0.096,
      z = -0.207 - i * 0.022
    g.box(base, -0.85, y, z, 1.7, 0.087, 0.044, tones[4 - i])
    for (const x of [-0.6, 0.6])
      g.pipe([x, y + 0.04, z + 0.04], [x, y + 0.04, z + 0.047], 0.009, steel, 6, 0.009, true)
  }
}

function basket(g: Details) {
  g.pipe([0, 0, 0], [0, 0.083, 0], 0.217, black, 14, 0.19, true)
  g.pipe([0, 0.072, 0], [0, 0.797, 0], 0.19, 0x414945, 16, 0.237, true)
  for (let j = 0; j < 18; j++) {
    const a = (j * tau) / 18
    const f = local([0, 0], [Math.cos(a), Math.sin(a)])
    g.box(f, -0.028, 0.141, 0.214, 0.056, 0.601, 0.03, j % 3 ? 0x955a39 : 0xc28452)
  }
  for (const y of [0.1, 0.736]) g.pipe([0, y, 0], [0, y + 0.051, 0], 0.251, black, 18, 0.251, true)
  g.pipe([0, 0.79, 0], [0, 0.821, 0], 0.247, steel, 18, 0.245, true)
  g.pipe([0, 0.819, 0], [0, 0.824, 0], 0.194, 0x171c1d, 18, 0.194, true)
  for (const x of [-0.216, 0.216]) g.pipe([x, 0.792, 0], [x, 1.003, 0], 0.017, black)
  g.pipe([0, 0.976, 0], [0, 1.05, 0], 0.268, 0x414945, 18, 0.167, true)
}

function umbrella(g: Details) {
  const pole: XYZ = [0.212, 1.196, 0.234]
  g.pipe([0.235, 1.117, 0.239], pole, 0.017, 0x533726)
  g.pipe(pole, [0.167, 1.98, 0.107], 0.008, 0x9a9a9a)
  g.pipe([0.167, 1.98, 0.107], [0.022, 2.258, 0.015], 0.009, steel)
  g.pipe([0.022, 2.251, 0.015], [0.022, 2.296, 0.015], 0.012, black)
  const at = (i: number, t: number): XYZ => [
    0.022 + 0.521 * Math.cos((tau * i) / 36) * t,
    2.254 - 0.232 * t * t + 0.016 * Math.abs(Math.sin((i * Math.PI) / 4)) * t * t,
    0.015 + 0.521 * Math.sin((tau * i) / 36) * t,
  ]
  for (let i = 0; i < 36; i++) {
    const c = Math.floor(i / 4) % 2 ? 0xf0ede5 : 0xe0ded8
    g.triangle(at(i, 0), at(i, 0.25), at(i + 1, 0.25), c)
    for (let j = 1; j < 4; j++) {
      g.quad(at(i, j / 4), at(i, (j + 1) / 4), at(i + 1, (j + 1) / 4), at(i + 1, j / 4), c)
      if (i % 4 === 0) g.pipe(at(i, j / 4), at(i, (j + 1) / 4), 0.004, steel, 4)
    }
  }
}

function cap(g: Details) {
  const ring = (i: number, t: number): XYZ => [
    0.104 * Math.sin((tau * i) / 20) * Math.cos(t * 1.56),
    1.842 + 0.109 * Math.sin(t * 1.56),
    -0.008 + 0.147 * Math.cos((tau * i) / 20) * Math.cos(t * 1.56),
  ]
  for (let i = 0; i < 20; i++)
    for (let j = 0; j < 5; j++) {
      g.quad(
        ring(i, j / 5),
        ring(i + 1, j / 5),
        ring(i + 1, (j + 1) / 5),
        ring(i, (j + 1) / 5),
        i % 5 === 0 ? 0xe0ded7 : 0xfbf8f3,
      )
    }
  g.pipe([0, 1.95, -0.008], [0, 1.958, -0.008], 0.012, 0xe5e1da)
  for (let i = -4; i < 4; i++) {
    const lip = (j: number): XYZ => [j * 0.023, 1.829 - j * j * 0.00062, 0.219 - j * j * 0.007]
    g.quad(ring(i, 0), lip(i), lip(i + 1), ring(i + 1, 0), 0xfdfcf5)
  }
}
export function streetMesh(kind: number, capacity: number) {
  const group = new T.Group(),
    g = new Details()
  ;[umbrella, cycle, seat, basket, cap][kind](g)
  const name = [
    'Yağmur · şemsiyeler',
    'Sokak · bisiklet ve kilit demiri',
    'Cep parkı · ahşap oturma bankı',
    'Kaldırım · kapaklı atık sepeti',
    'Güneş · şapkalar',
  ][kind]
  g.finish(group, name, kind === 0 ? 0.89 : 0.63, kind === 1 ? 0.36 : 0.06)
  const proto = group.children[0] as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const mesh = new T.InstancedMesh(proto.geometry, proto.material, capacity)
  mesh.name = name
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count = 0
  return mesh
}
