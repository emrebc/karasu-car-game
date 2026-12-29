import * as T from 'three'
import { Details, local, tau, type XYZ } from '../pilot184/decor-mesh.ts'
import { hash } from './identity.ts'
import type { Resident } from './routines.ts'

const { sin, cos, PI } = Math
const dark = 0x222833,
  rubber = 0x171a1f,
  chrome = 0xbdc3c4,
  alloy = 0x677581,
  white = 0xffffff,
  amber = 0xf69425
const base = local([0, 0], [1, 0])
const rear = -0.286,
  front = 0.756,
  r = 0.345
const colors = [0x1a7989, 0x9c3930, 0xe1a126, 0x3f6697, 0xdbddd9, 0x3f7364].map((n) => new T.Color(n))
function wheel(g: Details) {
  const point = (x: number, radius: number, a: number): XYZ => [x, cos(a) * radius, sin(a) * radius]
  // Closed tyre with a separate rim and narrow reflective strip.
  const profile = [
    [-0.011, 0.305, dark],
    [-0.012, 0.321, alloy],
    [-0.021, 0.326, rubber],
    [-0.019, 0.33, 0xc7b998],
    [-0.018, 0.333, rubber],
    [-0.013, 0.341, rubber],
    [0, r, rubber],
    [0.013, 0.341, rubber],
    [0.018, 0.333, 0xc7b998],
    [0.019, 0.33, rubber],
    [0.021, 0.326, rubber],
    [0.012, 0.321, alloy],
    [0.011, 0.305, dark],
  ]
  for (let j = 0; j < 44; j++)
    for (let i = 0; i < profile.length; i++) {
      const [x, d, k] = profile[i],
        [u, v] = profile[(i + 1) % profile.length]
      const a = (j * tau) / 44,
        b = ((j + 1) * tau) / 44
      g.quad(point(x, d, a), point(x, d, b), point(u, v, b), point(u, v, a), k)
    }
  for (let k = 0; k < 24; k++) {
    const a = (k * tau) / 24
    g.pipe(
      point(k % 2 ? 0.026 : -0.026, 0.017, a + (k % 4 < 2 ? 1 : -1) * 0.62),
      point(0, 0.305, a),
      0.0016,
      alloy,
      4,
    )
    if (k % 12 === 1) g.pipe(point(0, 0.218, a), point(0, 0.218, a + 0.225), 0.009, amber, 6, 0.009, true)
  }
  g.pipe([-0.066, 0, 0], [0.066, 0, 0], 0.019, chrome, 10, 0.019, true)
  g.pipe([0.038, 0, 0], [0.041, 0, 0], 0.073, alloy, 20, 0.073, true)
  g.pipe([0.041, 0, 0], [0.044, 0, 0], 0.052, dark, 18, 0.052, true)
}
function frame(g: Details, tint: Details) {
  const axle: XYZ = [0, 0.31, 0.18],
    post: XYZ = [0, 0.74, 0.034]
  const head: XYZ = [0, 0.778, 0.575],
    crown: XYZ = [0, 0.644, 0.615]
  tint.pipe(axle, post, 0.024, white, 12, 0.019)
  tint.pipe(axle, crown, 0.029, white, 12, 0.025)
  tint.pipe(post, head, 0.019, white, 12, 0.022)
  tint.pipe([0, 0.62, 0.624], [0, 0.829, 0.557], 0.027, white, 12, 0.026, true)
  g.pipe(post, [0, 0.865, 0], 0.014, chrome)
  for (let i = 0; i < 12; i++) {
    const a = -0.103 + i * 0.017
    const w = 0.024 + 0.054 * Math.exp(-(((a + 0.056) / 0.047) ** 2))
    g.pipe([-w, 0.885, a], [w, 0.885, a], 0.018, rubber, 9, 0.018, true)
  }
  for (const side of [-1, 1]) {
    const a: XYZ = [0.053 * side, r, rear]
    tint.pipe(a, axle, 0.012, white, 8, 0.015)
    tint.pipe(a, post, 0.011, white, 8, 0.009)
    const b: XYZ = [side * 0.042, 0.573, 0.64]
    g.pipe([side * 0.052, r, front], b, 0.012, alloy, 8, 0.017)
    tint.pipe(b, crown, 0.018, white)
    g.pipe([0, 1.118, 0.56], [side * 0.35, 1.118, 0.56], 0.014, chrome, 9)
    g.pipe([side * 0.224, 1.118, 0.56], [side * 0.36, 1.118, 0.56], 0.02, rubber, 10, 0.02, true)
    g.pipe([side * 0.213, 1.118, 0.566], [side * 0.31, 1.088, 0.617], 0.007, alloy, 6)
    const cable = [side * 0.221, 1.113, 0.583] as XYZ
    let last = cable
    for (let k = 1; k <= 10; k++) {
      const t = k / 10
      const next: XYZ = [side * (0.221 - 0.19 * t), 1.113 - 0.415 * t, 0.583 + 0.136 * sin(t * PI)]
      g.pipe(last, next, 0.0038, dark, 5)
      last = next
    }
  }
  g.pipe([0, 0.825, 0.558], [0, 1.052, 0.5], 0.016, alloy, 9)
  g.pipe([0, 1.052, 0.5], [0, 1.12, 0.56], 0.022, dark)
  g.pipe([0, 1.036, 0.524], [0, 1.035, 0.609], 0.031, dark, 10, 0.035, true)
  g.pipe([0, 1.035, 0.609], [0, 1.035, 0.615], 0.03, 0xfff7dc, 10, 0.03, true)
  g.pipe([0, 0.793, 0.005], [0, 0.794, -0.047], 0.026, 0xb41c1b, 10, 0.023, true)
  g.pipe([-0.091, 0.31, 0.18], [0.091, 0.31, 0.18], 0.026, alloy, 10, 0.026, true)
  g.pipe([-0.098, 0.31, 0.18], [-0.089, 0.31, 0.18], 0.099, dark, 28, 0.099, true)
  g.pipe([-0.069, 0.345, rear], [-0.058, 0.345, rear], 0.051, alloy, 18, 0.051, true)
  for (const k of [-1, 1])
    g.pipe([-0.066, r + k * 0.05, rear], [-0.095, 0.31 + k * 0.098, 0.18], 0.004, rubber, 6)
  for (const [y, z, d] of [
    [0.408, 0.198, 0.035],
    [0.523, 0.16, 0.034],
    [0.556, 0.148, 0.027],
  ]) {
    g.pipe([0, y, z], [0, y + 0.038, z - 0.012], d, 0xe0d4ba, 10, d, true)
  }
  g.pipe([0, 0.44, 0.188], [0, 0.53, 0.158], 0.035, 0x607688, 10)
}
function crank(g: Details) {
  for (const s of [-1, 1]) {
    g.pipe([s * 0.104, 0, 0], [s * 0.116, s * 0.17, 0], 0.016, alloy, 8, 0.012, true)
    g.pipe([s * 0.108, s * 0.17, 0], [s * 0.19, s * 0.17, 0], 0.009, chrome, 7, 0.009, true)
  }
}
function helmet(g: Details) {
  const pt = (u: number, v: number, d = 1): XYZ => [
    d * 0.116 * cos(u) * sin(v),
    d * 0.102 * cos(v),
    d * 0.152 * sin(u) * sin(v),
  ]
  for (let i = 0; i < 32; i++) {
    const a = (i * tau) / 32,
      b = ((i + 1) * tau) / 32
    for (let j = 0; j < 10; j++) {
      const m = j * 0.174,
        n = m + 0.174
      const vent = j > 1 && j < 7 && (i % 4 === 0 || i % 4 === 1) && i % 8 < 6
      g.quad(pt(a, m), pt(b, m), pt(b, n), pt(a, n), vent || j === 9 ? dark : j === 8 ? 0x8f9b9f : 0xf6efe2)
    }
  }
  for (const s of [-1, 1]) {
    g.pipe([s * 0.108, -0.003, 0.041], [s * 0.076, -0.142, 0.056], 0.005, dark, 5)
    g.pipe([s * 0.092, -0.002, -0.07], [s * 0.076, -0.142, 0.056], 0.005, dark, 5)
  }
}
export function cycles(parent: T.Group) {
  const group = new T.Group()
  parent.add(group)
  group.name = 'Yalı · bisikletliler'
  function part(g: Details, name: string, max: number) {
    const prototype = new T.Group()
    g.finish(prototype, name, 0.53, 0.24)
    const source = prototype.children[0] as T.Mesh
    const mesh = new T.InstancedMesh(source.geometry, source.material, max)
    mesh.name = name
    mesh.castShadow = mesh.receiveShadow = true
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.frustumCulled = false
    mesh.count = 0
    group.add(mesh)
    return mesh
  }
  const body = new Details(),
    paint = new Details(),
    pedals = new Details(),
    tyre = new Details(),
    arms = new Details(),
    cover = new Details()
  wheel(tyre)
  frame(body, paint)
  crank(arms)
  helmet(cover)
  pedals.box(base, -0.049, -0.009, -0.047, 0.098, 0.018, 0.094, dark)
  pedals.box(base, -0.032, -0.006, 0.047, 0.064, 0.012, 0.002, amber)
  const wheels = part(tyre, 'Jantlar ve reflektörler', 64),
    frames = part(body, 'Şehir bisikleti', 32)
  const colour = part(paint, 'Kadro', 32),
    drives = part(arms, 'Aynakol', 32),
    pads = part(pedals, 'Pedallar', 64),
    hats = part(cover, 'Kasklar', 32)
  const pivot = new T.Matrix4(),
    piece = new T.Matrix4(),
    world = new T.Matrix4(),
    tmp = new T.Vector3()
  function mount(mesh: T.InstancedMesh, x: number, y: number, z: number, spin = 0) {
    piece.makeRotationX(spin).setPosition(x, y, z)
    mesh.setMatrixAt(mesh.count++, world.multiplyMatrices(pivot, piece))
  }
  return (people: Resident[]) => {
    const meshes = [frames, colour, wheels, drives, pads, hats]
    for (const mesh of meshes) mesh.count = 0
    for (const p of people) {
      if (!p.ride || frames.count >= 32) continue
      const a = p.phase * tau
      pivot.makeRotationY(p.yaw).setPosition(p.x, p.y, p.z)
      frames.setMatrixAt(frames.count++, pivot)
      colour.setColorAt(colour.count, colors[hash(p.seed) % colors.length])
      colour.setMatrixAt(colour.count++, pivot)
      mount(wheels, 0, r, rear, p.wheel)
      mount(wheels, 0, r, front, p.wheel)
      mount(drives, 0, 0.31, 0.18, a)
      for (const side of [-1, 1])
        mount(pads, side * 0.15, 0.31 + side * 0.17 * cos(a), 0.18 + side * 0.17 * sin(a))
      if (p.head) {
        const yaw = p.yaw + 0.72 * p.look
        pivot
          .makeRotationY(yaw)
          .scale(tmp.setScalar(p.stature))
          .setPosition(...p.head)
        mount(hats, 0, 0.165, 0.053, 0.06)
      }
    }
    for (const m of meshes) {
      m.visible = m.count > 0
      m.instanceMatrix.needsUpdate = true
      if (m.instanceColor) m.instanceColor.needsUpdate = true
    }
  }
}
