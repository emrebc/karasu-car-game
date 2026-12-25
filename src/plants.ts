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
// Separate upright, spreading and windswept forms. The same forks and centre lines survive all three LODs.
function specimen(shrub: boolean, lod: number, form: number) {
  let seed = (shrub ? 7777 : 9891) + form * 931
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
      wood.push(a.clone().addScaledVector(n, r), n, i / sides, a.y * 0.63, a.y < 0.4 ? 0.34 : 0.76)
      wood.push(b.clone().addScaledVector(n, s), n, i / sides, b.y * 0.63, b.y < 0.4 ? 0.48 : 0.94)
      const t = start + i * 2
      if (i) wood.connect(t - 2, t, t - 1, t + 1)
    }
  }
  const point = (theta: number, r: number, h: number) =>
    new T.Vector3(r * Math.cos(theta), h, r * Math.sin(theta))
  const reach = [1.0, 0.81, 1.21][form],
    lean = [0.24, -0.4, 0.59][form]
  const base = point(0, 0, -0.14),
    knuckle = point(0.76, lean * 0.37, 1.31 + form * 0.13),
    fork = point(1.64, lean * 0.72, 2.3 + form * 0.16),
    top = point(1.38, lean * 1.2, 6.34)
  if (!shrub) {
    const toe = point(0.7, 0.018, 0.28)
    limb(base, toe, 0.249, 0.161, lod === 2 ? 10 : 6)
    limb(toe, knuckle, 0.164, 0.128, lod === 2 ? 9 : 5)
    if (lod === 2)
      for (let j = 0; j < 5; j++) {
        const a = (j * tau) / 5 + form
        limb(point(a, 0.076, 0.16), point(a, 0.31, -0.084), 0.097, 0.041, 5)
      }
    limb(knuckle, fork, 0.129, 0.102, lod === 2 ? 8 : 4)
    limb(fork, top, 0.106, 0.025, lod === 2 ? 6 : 4)
  }
  const crown = shrub ? new T.Vector3(0, 0.62, 0) : new T.Vector3(0, 5.76, 0)
  const clusters = shrub ? 11 : [19, 17, 21][form]
  for (let i = 0; i < clusters; i++) {
    const theta = i * 2.39996 + 0.53 * rnd(),
      fraction = i / clusters
    const radius = (shrub ? 0.81 : 2.26 * reach) * Math.pow(1 - fraction, 0.39) * (0.61 + 0.58 * rnd())
    const height = shrub ? 0.14 + fraction * 0.83 : 3.23 + fraction * (form === 1 ? 4.8 : 3.67) + 0.98 * rnd()
    const tip = point(theta, radius, height)
    if (!shrub) tip.z += lean * (0.62 + fraction)
    const bend = point(theta + 0.36 * Math.sin(i * 7), radius * 0.51, height - (shrub ? 0.32 : 0.82))
    // Alternate attachment points along the actual curved stem, not a floating canopy.
    const join = 0.022 + 0.68 * fraction + 0.097 * Math.sin(4.1 * i + form)
    const start = shrub
      ? base
      : join < 0
        ? fork.clone().lerp(knuckle, -join * 2.8)
        : fork.clone().lerp(top, join)
    if (!shrub) {
      bend.z += lean * (0.41 + fraction)
      bend.y = Math.max(start.y + 0.24, Math.min(height - 0.17, bend.y + 0.29 * Math.sin(theta * 2.1)))
    }
    if (!shrub && (lod > 0 || i % 2 === 0)) {
      const thickness = 0.066 - 0.033 * fraction
      limb(start, bend, thickness, thickness * 0.55, lod === 2 ? 5 : 3)
      limb(bend, tip, thickness * 0.6, 0.012, lod === 2 ? 4 : 3)
      if (lod === 2) {
        const twig = bend
          .clone()
          .lerp(tip, 0.63)
          .add(point(theta + 1.4, 0.54, 0.07))
        limb(bend, twig, 0.026, 0.008, 3)
        limb(
          twig,
          tip
            .clone()
            .lerp(twig, 0.42)
            .add(point(theta, 0.14, 0.23)),
          0.01,
          0.004,
          3,
        )
      }
    }
    const count = shrub ? [2, 5, 9][lod] : [3, 7, 15][lod]
    for (let j = 0; j < count; j++) {
      const phase = theta + j * 2.39996
      const size = (shrub ? 0.69 : 1.69) * [1.36, 1.18, 0.94][lod] * (0.81 + 0.38 * rnd())
      const tilt = -0.71 + 1.83 * rnd()
      const dir = point(phase, Math.cos(tilt), Math.sin(tilt))
      const origin = tip.clone().addScaledVector(dir, -size * 0.23)
      const side = point(phase + Math.PI / 2, 1, 0).applyAxisAngle(dir, rnd() * Math.PI)
      const tint = (0.73 + 0.92 * rnd()) * (0.71 + 0.55 * fraction)
      if (!shrub && lod === 2 && j % 5 === 0)
        limb(tip, tip.clone().addScaledVector(dir, size * 0.44), 0.018, 0.005, 3)
      const index = foliage.position.length / 3,
        segments = lod === 2 ? 2 : 1
      for (let section = 0; section <= segments; section++) {
        const t = section / segments
        const p = origin.clone().addScaledVector(dir, t * size)
        p.y -= size * (shrub ? 0.14 : 0.24) * t * t
        for (const sign of [-1, 1]) {
          const q = p.clone().addScaledVector(side, sign * size * 0.245)
          const n = q.clone().sub(crown).normalize()
          n.y += 0.39
          foliage.push(q, n.normalize(), 0.149 + 0.847 * t, 0.738 + sign * 0.253, tint * (0.52 + 0.81 * t))
        }
        if (section) {
          const k = index + section * 2
          foliage.connect(k - 2, k - 1, k, k + 1)
        }
      }
    }
    // Keep the random stream aligned so switching LOD cannot move a branch.
    const max = shrub ? 9 : 15
    for (let j = count; j < max; j++) {
      rnd()
      rnd()
      rnd()
      rnd()
    }
  }
  return [shrub ? null : wood.finish(), foliage.finish()] as const
}

export function vegetation(clock: { value: number }) {
  const forms = [0, 1, 2].map((form) => [0, 1, 2].map((lod) => specimen(false, lod, form)))
  const bushes = [0, 1, 2].map((lod) => specimen(true, lod, 0))
  const trunk = new T.MeshStandardMaterial({ map: bark, vertexColors: true, roughness: 0.94 })
  const canopy = new T.MeshLambertMaterial({
    map: leaf,
    alphaMap: mask,
    alphaTest: 0.37,
    alphaToCoverage: true,
    vertexColors: true,
    side: T.DoubleSide,
  })
  // Both sides of a leaf transmit skylight. Keep smooth crown normals facing outward.
  canopy.onBeforeCompile = (s) => {
    s.uniforms.breeze = clock
    s.vertexShader =
      'uniform float breeze;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      float bend=clamp(uv.x-.155,0.,1.)*smoothstep(0.,3.,position.y);
      float gust=sin(dot(root.xz,vec2(.16,.31))+breeze*1.33);
      float flutter=sin(breeze*3.14+position.z*2.7+position.x+root.x);
      transformed.x+=bend*(.065*gust+.026*flutter);
      transformed.y+=.027*bend*flutter;
    `,
      )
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
    for (const variant of [-1, 0, 1, 2]) {
      const shrub = variant === -1
      const plants = props.filter(
        ({ kind, x, z }) => variant === (kind === 'bush' ? -1 : Math.floor(Math.abs(x * 17 + z * 73)) % 3),
      )
      if (!plants.length) continue
      const form = shrub ? bushes[lod] : forms[variant][lod]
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
          const w = (shrub ? 0.72 : 0.85) + 0.45 * a,
            h = (shrub ? 0.49 : 0.84) + b * (shrub ? 0.57 : 0.42)
          pos.set(x, shrub ? -0.055 : 0, z)
          q.setFromAxisAngle(axis, tau * c)
          scale.set(w, h, w * (0.74 + 0.36 * b))
          batch.setMatrixAt(i, m.compose(pos, q, scale))
          if (index)
            batch.setColorAt(
              i,
              tint.setRGB((shrub ? 0.84 : 0.69) + 0.56 * c, 0.89 + 0.41 * a, 0.82 + 0.39 * b),
            )
        })
        parent.add(batch)
      })
    }
  }
}
