import * as T from 'three'
import { bark, leaf, mask } from './materials'
import type { CityPlant } from './city'

const tau = 2 * Math.PI
const axis = new T.Vector3(0, 1, 0)
class Surface {
  position: number[] = []
  colors: number[] = []
  normal: number[] = []
  uv: number[] = []
  idx: number[] = []
  push(p: T.Vector3, n: T.Vector3, u: number, v: number, tint: number) {
    this.position.push(p.x, p.y, p.z)
    this.normal.push(n.x, n.y, n.z)
    this.uv.push(u, v)
    this.colors.push(tint, tint, tint)
  }
  connect(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, c, b, d)
  }
  finish() {
    const g = new T.BufferGeometry()
    for (const [name, values, size] of [
      ['position', this.position, 3],
      ['color', this.colors, 3],
      ['normal', this.normal, 3],
      ['uv', this.uv, 2],
    ] as const)
      g.setAttribute(name, new T.Float32BufferAttribute(values, size))
    g.setIndex(this.idx)
    g.computeBoundingSphere()
    return g
  }
}
// One mature crown per prototype. The same forks and centre lines survive all three LODs.
function specimen(shrub: boolean, lod: number) {
  let seed = shrub ? 7777 : 9891
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const wood = new Surface(),
    foliage = new Surface()
  const limb = (a: T.Vector3, b: T.Vector3, r: number, s: number, sides: number) => {
    const tangent = b.clone().sub(a).normalize()
    const across = new T.Vector3()
      .crossVectors(tangent, Math.abs(tangent.y) > 0.96 ? new T.Vector3(1, 0, 0) : axis)
      .normalize()
    const up = tangent.clone().cross(across)
    const start = wood.position.length / 3
    for (let i = 0; i <= sides; i++) {
      const angle = (tau * i) / sides
      const n = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle))
      wood.push(a.clone().addScaledVector(n, r), n, i / sides, a.y * 0.63, 0.78)
      wood.push(b.clone().addScaledVector(n, s), n, i / sides, b.y * 0.63, 1)
      const t = start + i * 2
      if (i) wood.connect(t - 2, t, t - 1, t + 1)
    }
  }
  const point = (theta: number, r: number, h: number) =>
    new T.Vector3(r * Math.cos(theta), h, r * Math.sin(theta))
  const base = point(0, 0, -0.14),
    knuckle = point(1.1, 0.076, 1.72),
    fork = point(2.65, 0.115, 2.87),
    top = point(-0.8, 0.34, 6.55)
  if (!shrub) {
    limb(base, knuckle, 0.204, 0.144, lod === 2 ? 9 : 5)
    limb(knuckle, fork, 0.146, 0.115, lod === 2 ? 8 : 4)
    limb(fork, top, 0.122, 0.025, lod === 2 ? 6 : 4)
  }
  const crown = shrub ? new T.Vector3(0, 0.62, 0) : new T.Vector3(0, 5.76, 0)
  const clusters = shrub ? 10 : 17
  for (let i = 0; i < clusters; i++) {
    const theta = i * 2.39996 + 0.53 * rnd(),
      fraction = i / clusters
    const radius = (shrub ? 0.81 : 2.17) * Math.pow(1 - fraction, 0.39) * (0.73 + 0.44 * rnd())
    const height = shrub ? 0.14 + fraction * 0.83 : 3.94 + fraction * 3.6 + 0.52 * rnd()
    const tip = point(theta, radius, height)
    const bend = point(theta + 0.3, radius * 0.59, height - (shrub ? 0.32 : 1.22))
    const start = shrub ? base : fork.clone().lerp(top, fraction * 0.68)
    if (!shrub && (lod === 2 || i % 2 === 0)) {
      limb(start, bend, 0.077, 0.045, lod === 2 ? 5 : 3)
      limb(bend, tip, 0.046, 0.013, lod === 2 ? 4 : 3)
    }
    const count = shrub ? [2, 4, 7][lod] : [3, 6, 14][lod]
    for (let j = 0; j < count; j++) {
      const phase = theta + j * 2.39996
      const size = (shrub ? 0.76 : 1.85) * [1.36, 1.18, 0.94][lod] * (0.81 + 0.38 * rnd())
      const tilt = -0.55 + 1.58 * rnd()
      const dir = point(phase, Math.cos(tilt), Math.sin(tilt))
      const origin = tip.clone().addScaledVector(dir, -size * 0.23)
      const side = point(phase + Math.PI / 2, 1, 0).applyAxisAngle(dir, rnd() * Math.PI)
      const tint = (0.77 + 0.85 * rnd()) * (0.71 + 0.55 * fraction)
      if (!shrub && lod === 2 && j % 5 === 0)
        limb(tip, tip.clone().addScaledVector(dir, size * 0.44), 0.018, 0.005, 3)
      const index = foliage.position.length / 3,
        segments = lod === 2 ? 2 : 1
      for (let section = 0; section <= segments; section++) {
        const t = section / segments
        const p = origin.clone().addScaledVector(dir, t * size)
        p.y -= size * 0.18 * t * t
        for (const sign of [-1, 1]) {
          const q = p.clone().addScaledVector(side, sign * size * 0.245)
          const n = q.clone().sub(crown).normalize()
          n.y += 0.55
          foliage.push(q, n.normalize(), 0.149 + 0.847 * t, 0.738 + sign * 0.253, tint * (0.64 + 0.61 * t))
        }
        if (section) {
          const k = index + section * 2
          foliage.connect(k - 2, k - 1, k, k + 1)
        }
      }
    }
    // Keep the random stream aligned so switching LOD cannot move a branch.
    const max = shrub ? 7 : 14
    for (let j = count; j < max; j++) {
      rnd()
      rnd()
      rnd()
      rnd()
    }
  }
  return [shrub ? null : wood.finish(), foliage.finish()] as const
}

export function vegetation() {
  const forms = [false, true].map((shrub) => [0, 1, 2].map((lod) => specimen(shrub, lod)))
  const trunk = new T.MeshStandardMaterial({ map: bark, vertexColors: true, roughness: 0.94 })
  const canopy = new T.MeshLambertMaterial({
    map: leaf,
    alphaMap: mask,
    alphaTest: 0.32,
    vertexColors: true,
    side: T.DoubleSide,
  })
  // Both sides of a leaf transmit skylight. Keep smooth crown normals facing outward.
  canopy.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <normal_fragment_begin>',
        '#include <normal_fragment_begin>\nnormal *= faceDirection;',
      )
      .replace(
        '#include <opaque_fragment>',
        'outgoingLight += diffuseColor.rgb * .23;\n#include <opaque_fragment>',
      )
  }
  const m = new T.Matrix4(),
    q = new T.Quaternion(),
    pos = new T.Vector3(),
    scale = new T.Vector3(),
    tint = new T.Color()
  return (parent: T.Group, props: readonly CityPlant[], lod: number) => {
    for (const shrub of [false, true]) {
      const plants = props.filter((p) => shrub === (p.kind === 'bush'))
      if (!plants.length) continue
      const form = forms[+shrub][lod]
      form.forEach((geometry, index) => {
        if (!geometry) return
        const batch = new T.InstancedMesh(geometry, index ? canopy : trunk, plants.length)
        batch.name = shrub ? 'Kıyı çalısı' : index ? 'Ağaç • yaprak' : 'Ağaç • dal'
        batch.castShadow = lod === 2
        batch.receiveShadow = true
        plants.forEach(({ x, z }, i) => {
          const r = Math.abs(Math.sin(x * 7.182 + z * 83.32) * 14332)
          const a = r % 1,
            b = (r * 114) % 1,
            c = (r * 947) % 1
          const w = (shrub ? 0.72 : 0.83) + 0.45 * a,
            h = (shrub ? 0.49 : 0.84) + b * (shrub ? 0.57 : 0.42)
          pos.set(x, shrub ? -0.055 : 0, z)
          q.setFromAxisAngle(axis, tau * c)
          scale.set(w, h, w * (0.74 + 0.36 * b))
          batch.setMatrixAt(i, m.compose(pos, q, scale))
          if (index) batch.setColorAt(i, tint.setRGB(0.8 + 0.78 * c, 1.0 + 0.32 * a, 0.79 + 0.33 * b))
        })
        parent.add(batch)
      })
    }
  }
}
