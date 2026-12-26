import * as T from 'three'
import { bark, leaf, mask, reliefFor } from './materials'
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
  // All three sprays on the Jacaranda atlas have their stem at a different edge.
  // The small central spray fits between the other two and has less lateral reach.
  const sprays = [
    [0.165, 0.986, 0.752, 0.226, 0.271],
    [0.994, 0.242, 0.202, 0.193, 0.259],
    [0.004, 0.421, 0.488, 0.212, 0.362],
  ]
  // Follow the clear gaps in the atlas. Rectangular UVs also pick up the tips
  // of the neighbouring spray, which look like loose leaves suspended in air.
  const outline = [
    [
      [0.72, 0.91],
      [0.517, 0.984],
      [0.518, 0.982],
    ],
    [
      [0.04, 0.404],
      [0.006, 0.417],
      [0.058, 0.291],
    ],
    [
      [0.291, 0.695],
      [0.292, 0.692],
      [0.386, 0.602],
    ],
  ]
  const limb = (a: T.Vector3, b: T.Vector3, r: number, s: number, sides: number) => {
    const tangent = b.clone().sub(a).normalize()
    const across = new T.Vector3()
      .crossVectors(tangent, Math.abs(tangent.y) > 0.96 ? new T.Vector3(1, 0, 0) : axis)
      .normalize()
    const up = tangent.clone().cross(across)
    // Intersect the open rings across bends and changes in side count.
    a = a.clone().addScaledVector(tangent, -r * 0.38)
    b = b.clone().addScaledVector(tangent, s * 0.38)
    // Bark follows the branch length, including near-horizontal forks.
    const start = wood.position.length / 3
    const v = a.y * 0.63
    const dv = a.distanceTo(b) * 0.63
    for (let i = 0; i <= sides; i++) {
      const angle = (tau * i) / sides
      const n = across.clone().multiplyScalar(Math.cos(angle)).addScaledVector(up, Math.sin(angle))
      wood.push(a.clone().addScaledVector(n, r), n, i / sides, v, a.y < 0.17 ? 0.54 : 1.02)
      wood.push(b.clone().addScaledVector(n, s), n, i / sides, v + dv, b.y < 0.17 ? 0.61 : 1.18)
      const t = start + i * 2
      if (i) wood.connect(t - 2, t, t - 1, t + 1)
    }
  }
  const point = (theta: number, r: number, h: number) =>
    new T.Vector3(r * Math.cos(theta), h, r * Math.sin(theta))
  const reach = [1.04, 0.92, 1.18][form],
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
        const spread = 0.35 + 0.054 * Math.cos(a * 3.7)
        limb(point(a, 0.082, 0.34), point(a + 0.12, spread, -0.023), 0.113, 0.045, 5)
      }
    limb(knuckle, fork, 0.129, 0.102, lod === 2 ? 8 : 4)
    limb(fork, top, 0.106, 0.025, lod === 2 ? 6 : 4)
  }
  const ranges: number[] = [],
    flex: number[] = []
  const crown = shrub ? new T.Vector3(0, 0.62, 0) : new T.Vector3(0, 5.76, 0)
  const clusters = shrub ? 11 : [19, 17, 21][form]
  for (let i = 0; i < clusters; i++) {
    const theta = i * 2.39996 + 0.53 * rnd(),
      fraction = i / clusters
    // Round the crown below its apex instead of tapering from the first fork.
    const profile = shrub ? (1 - fraction) ** 0.39 : Math.sqrt(1 - ((fraction - 0.39) * 1.53) ** 2)
    const radius = (shrub ? 0.81 : 2.24 * reach) * profile * (0.6 + 0.52 * rnd())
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
      // Coarse cards keep the same span and tip at every LOD. Extra cards
      // thin out individually before a whole tile switches to its proxy.
      const tier = j < (shrub ? 2 : 3) ? 0 : j < (shrub ? 5 : 7) ? 1 : 2
      const pattern = (i * 7 + j * 3 + form) % 11
      const spray = pattern < 5 ? 0 : pattern < 9 || tier === 0 ? 1 : 2
      const [u0, u1, v, halfV, halfWidth] = sprays[spray]
      const size =
        (shrub ? 0.72 : 1.69) * [1.28, 1.09, 0.93][tier] * (spray === 2 ? 0.74 : 1) * (0.83 + 0.34 * rnd())
      const reach = (tier === 2 ? 73 : tier === 1 ? 203 : 438) - ((i * 19 + j * 7) % 16)
      const tilt = -0.71 + 1.83 * rnd()
      const dir = point(phase, Math.cos(tilt), Math.sin(tilt))
      const origin = tip.clone().addScaledVector(dir, -size * 0.23)
      const side = point(phase + Math.PI / 2, 1, 0).applyAxisAngle(dir, rnd() * Math.PI)
      const tint = (0.78 + 0.67 * rnd()) * (0.74 + 0.49 * fraction)
      const twist = Math.sin(phase * 3.1 + i) * 0.43
      if (!shrub && lod === 2 && j % 5 === 0)
        limb(tip, tip.clone().addScaledVector(dir, size * 0.44), 0.018, 0.005, 3)
      const index = foliage.position.length / 3,
        segments = tier === 0 || lod === 2 || spray === 2 ? 2 : 1
      for (let section = 0; section <= segments; section++) {
        const t = section / segments
        const p = origin.clone().addScaledVector(dir, t * size)
        p.y -= size * (shrub ? 0.14 : 0.22) * t * t
        const rib = side.clone().applyAxisAngle(dir, twist * (t - 0.5))
        for (const sign of [-1, 1]) {
          const edge = outline[spray][t * 2][sign === -1 ? 0 : 1]
          const q = p.clone().addScaledVector(rib, ((edge - v) / halfV) * size * halfWidth)
          const n = q.clone().sub(crown).normalize()
          n.lerp(q.clone().sub(origin).normalize(), 0.32)
          n.y += 0.34
          ranges.push(reach)
          foliage.push(q, n.normalize(), u0 + (u1 - u0) * t, edge, tint * (0.51 + 0.76 * t))
          // Clockwise and reverse UVs share the same wind flex at the stem.
          flex.push(t)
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
  const leaves = foliage.finish()
  leaves.setAttribute('leafFlex', new T.Float32BufferAttribute(flex, 1))
  leaves.setAttribute('leafRange', new T.Float32BufferAttribute(ranges, 1))
  return [shrub ? null : wood.finish(), leaves] as const
}

// Small fans of beach grass share the shrub's ground-light contact shadow.
// Root darkness is baked into the blade colours, so no extra shadow pass.
function duneGrass() {
  const fan = new Surface()
  let seed = 34129
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 19; i++) {
    const a = i * 2.39996 + rand() * 0.58
    const dx = Math.cos(a),
      dz = Math.sin(a)
    const radius = rand() * 0.085
    const h = 0.19 + 0.24 * rand() - radius
    const bend = 0.035 + 0.11 * rand()
    const width = 0.009 + 0.011 * rand()
    const tint = 0.63 + rand() * 0.65
    const base = fan.position.length / 3
    const n = new T.Vector3(dx, 1.4, dz).normalize()
    for (const t of [0, 0.56, 1]) {
      const r = radius + bend * t * t
      const half = width * (1 - t * t)
      for (const side of t === 1 ? [0] : [-1, 1]) {
        const point = new T.Vector3(dx * r - dz * half * side, h * t, dz * r + dx * half * side)
        fan.push(point, n, 0, t, tint * (0.14 + 1.14 * t))
      }
    }
    fan.connect(base, base + 1, base + 2, base + 3)
    fan.idx.push(base + 2, base + 3, base + 4)
  }
  return fan.finish()
}

export function vegetation(clock: { value: number }) {
  const forms = [0, 1, 2].map((form) => [0, 1, 2].map((lod) => specimen(false, lod, form)))
  const bushes = [0, 1, 2].map((lod) => specimen(true, lod, 0))
  const grass = duneGrass(),
    straw = new T.Color(0xc2a45b)
  const blades = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })
  blades.onBeforeCompile = (shader) => {
    shader.uniforms.breeze = clock
    shader.vertexShader =
      'uniform float breeze;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 anchor=instanceMatrix[3].xz;
      float wind=sin(dot(anchor,vec2(.16,.31))+breeze*1.33);
      float flutter=sin(breeze*3.55+anchor.x*1.3+position.z*11.);
      float bend=uv.y*uv.y*(.039*wind+.014*flutter);
      transformed += transpose(mat3(instanceMatrix))*vec3(bend,0.,bend*.31);
      transformed*=1.-smoothstep(34.,66.,distance(anchor,cameraPosition.xz));
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_begin>',
      '#include <normal_fragment_begin>\nnormal *= faceDirection;',
    )
  }
  const barkProfile = reliefFor(bark)
  const trunk = new T.MeshStandardMaterial({ map: bark, vertexColors: true, roughness: 0.94 })
  trunk.color.setRGB(1.36, 1.31, 1.23)
  if (barkProfile) {
    trunk.normalMap = barkProfile.relief
    trunk.normalScale.setScalar(barkProfile.strength)
  }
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
      'uniform float breeze; attribute float leafRange,leafFlex; varying float leafWeight;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec3 root=instanceMatrix[3].xyz;
      leafWeight=1.-smoothstep(leafRange*.71,leafRange,distance(cameraPosition.xz,root.xz));
      float bend=leafFlex*leafFlex*smoothstep(0.,3.,position.y);
      float gust=sin(dot(root.xz,vec2(.16,.31))+breeze*1.33);
      float flutter=sin(breeze*3.14+position.z*2.7+position.x+root.x);
      transformed.x+=bend*(.075*gust+.017*flutter);
      transformed.y+=.019*bend*flutter;
      transformed.z+=.045*bend*sin(breeze*.91+root.x*.17+root.z*.09);
    `,
      )
    s.fragmentShader =
      'varying float leafWeight;\n' +
      s.fragmentShader
        .replace(
          '#include <alphatest_fragment>',
          `
          // At distant mips black padding mixes with leaf colour and alpha.
          // Restore partial coverage before MSAA to preserve the fine outer sprays.
          float farLeaf=smoothstep(9.,76.,vViewPosition.z);
          float density=clamp(diffuseColor.a,0.,1.);
          diffuseColor.rgb*=1.+(1.-density)*(.44+.49*farLeaf);
          diffuseColor.a=min(1.,density*(1.14+.49*farLeaf))*leafWeight;
          #include <alphatest_fragment>
          `,
        )
        .replace(
          '#include <normal_fragment_begin>',
          '#include <normal_fragment_begin>\nnormal *= faceDirection;',
        )
        .replace(
          '#include <opaque_fragment>',
          `
          // Thin foliage transmits directional light. Avoid a constant glow at night.
          #if NUM_DIR_LIGHTS > 0
            vec3 sunDir=directionalLights[0].direction;
            float back=pow(max(dot(-normalize(vViewPosition),sunDir),0.),4.);
            float wrap=1.-max(0.,dot(normal,sunDir));
            outgoingLight+=directionalLights[0].color*diffuseColor.rgb*vec3(.96,1.,.58)
              *(.043+.061*wrap+.129*back*wrap);
          #endif
          #include <opaque_fragment>
          `,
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
      if (shrub && lod === 2) {
        const fans = new T.InstancedMesh(grass, blades, plants.length * 11)
        fans.name = 'Kıyı otları'
        fans.receiveShadow = true
        let count = 0
        for (const { x, z } of plants) {
          let seed = Math.floor(x * 15731 + z * 789221)
          const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
          const n = 6 + Math.floor(6 * rand())
          const azimuth = tau * rand()
          for (let j = 0; j < n; j++) {
            const angle = azimuth + j * 2.39996 + rand() * 0.62
            // Keep even wind-bent tips inside the 1.35 m shrub clearance.
            const r = 0.67 + 0.36 * rand()
            pos.set(x + Math.cos(angle) * r, -0.046, z + Math.sin(angle) * r)
            q.setFromAxisAngle(axis, tau * rand())
            scale.set(0.9, 0.64 + 0.53 * rand(), 0.9)
            fans.setMatrixAt(count, m.compose(pos, q, scale))
            fans.setColorAt(count++, tint.setHex(0x71813e).lerp(straw, rand() ** 2))
          }
        }
        fans.count = count
        parent.add(fans)
      }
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
              tint.setRGB((shrub ? 0.73 : 0.58) + 0.44 * c, 0.83 + 0.33 * a, 0.66 + 0.39 * b),
            )
        })
        parent.add(batch)
      })
    }
  }
}
