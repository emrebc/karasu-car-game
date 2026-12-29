import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from '../../src/asset.ts'

// Reuse the licensed local character at load time only. No animation or
// texture downloads occur during driving. Credits are in STREET.md.
const source =
  typeof window === 'undefined' ? undefined : (await new GLTFLoader().loadAsync(asset('driver.glb'))).scene
const frames = 10
export const limit = 15
const shirts = [0xca7156, 0xd8c49b, 0x535951, 0x5e8095, 0xb8bfc2, 0x477c77, 0x2f4357, 0xca9c53]
const rainCoats = [0x37525f, 0x973f36, 0xe2a53b, 0x4f5976, 0x777e65]

// Pose in world metres with +Z forward. Two linked segments meet at the
// knee, changing swing height while the supporting foot rolls off its toe.
export function bakeGait(model: T.Group) {
  model.updateMatrixWorld(true)
  const bones = new Map<string, T.Bone>()
  let actor!: T.SkinnedMesh<T.BufferGeometry, T.MeshStandardMaterial>
  model.traverse((m) => {
    if (m instanceof T.Bone) bones.set(m.name.replace(/_0\d*$/, ''), m)
    if (m instanceof T.SkinnedMesh) actor = m
  })
  const vertex = new T.Vector3()
  const pos = (key: string) => bones.get(key)!.getWorldPosition(new T.Vector3())
  function joint(start: string, end: string) {
    const b = bones.get(start)!,
      child = bones.get(end)!
    const rest = b.quaternion.clone(),
      direction = child.position.clone().normalize().applyQuaternion(rest)
    const q = new T.Quaternion()
    return (x: number, y: number, z: number) => {
      vertex.set(x, y, z).applyQuaternion(b.parent!.getWorldQuaternion(q).invert()).normalize()
      b.quaternion.copy(q.setFromUnitVectors(direction, vertex)).multiply(rest)
      b.updateMatrixWorld(true)
    }
  }
  const limbs = [-1, 1].map((side) => {
    const s = side > 0 ? 'L' : 'R'
    const leg = joint('Upper_Leg_' + s, 'Lower_Leg_' + s),
      shin = joint('Lower_Leg_' + s, 'Foot_' + s)
    const ankle = joint('Foot_' + s, 'Toes_' + s)
    const arm = joint('Upper_Arm_' + s, 'Lower_Arm_' + s),
      elbow = joint('Lower_Arm_' + s, 'hand_' + s)
    const hand = joint('hand_' + s, 'Middle_' + s)
    const a = pos('Upper_Leg_' + s).distanceTo(pos('Lower_Leg_' + s))
    const b = pos('Foot_' + s).distanceTo(pos('Lower_Leg_' + s))
    return (phase: number, rain: boolean, idle: boolean) => {
      const step = idle ? 0 : Math.cos(phase) * side,
        lift = idle ? 0 : Math.max(0, -Math.sin(phase) * side)
      const reach = step * 0.295 - 0.05,
        down = 0.849 - 0.041 * step * step - 0.118 * lift * lift
      const diagonal = Math.min(a + b - 0.001, Math.hypot(reach, down))
      const tilt =
        Math.atan2(reach, down) + Math.acos((a * a + diagonal * diagonal - b * b) / (2 * a * diagonal))
      leg(-side * 0.013, -a * Math.cos(tilt), a * Math.sin(tilt))
      shin(-side * 0.01, -down + a * Math.cos(tilt), reach - a * Math.sin(tilt))
      ankle(side * 0.064, -0.67 - 0.61 * lift, 1)
      if (rain && side > 0) {
        arm(0.041, -0.275, -0.055)
        elbow(-0.017, -0.035, 0.281)
        hand(-0.05, 0.075, 0.094)
      } else {
        arm(side * 0.129, -1, -0.34 * step - 0.144)
        elbow(-side * 0.035, -1, 0.19 - 0.46 * step)
        hand(-side * 0.093, -1, 0.216 - 0.37 * step)
      }
    }
  })
  const base = actor.geometry
  const g = new T.BufferGeometry()
  g.setIndex(base.getIndex())
  g.setAttribute('uv', base.getAttribute('uv'))
  g.morphAttributes.position = []
  g.morphAttributes.normal = []
  const apparel = new Float32Array(base.attributes.position.count)
  for (let i = 0; i < apparel.length; i++) {
    actor.getVertexPosition(i, vertex).applyMatrix4(actor.matrixWorld)
    if (vertex.y > 1.013 && vertex.y < 1.625 && Math.abs(vertex.x) < 0.36) apparel[i] = 1
    else if (vertex.y > 0.116 && vertex.y < 1.003) apparel[i] = -1
  }
  g.setAttribute('apparel', new T.BufferAttribute(apparel, 1))
  const elevations: number[] = []
  for (let f = 0; f < frames * 2 + 2; f++) {
    const phase = (f * Math.PI * 2) / frames
    for (const pose of limbs)
      pose(phase, (f >= frames && f < frames * 2) || f === frames * 2 + 1, f >= frames * 2)
    const p = new T.Float32BufferAttribute(new Float32Array(apparel.length * 3), 3)
    let low = Infinity
    for (let i = 0; i < p.count; i++) {
      actor.getVertexPosition(i, vertex).applyMatrix4(actor.matrixWorld)
      p.setXYZ(i, vertex.x, vertex.y, vertex.z)
      low = Math.min(low, vertex.y)
    }
    for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) - low)
    elevations.push(-low)
    g.setAttribute('position', p)
    g.deleteAttribute('normal')
    g.computeVertexNormals()
    g.morphAttributes.position.push(p)
    g.morphAttributes.normal.push(g.getAttribute('normal'))
  }
  g.setAttribute('position', g.morphAttributes.position[0])
  g.setAttribute('normal', g.morphAttributes.normal[0])
  const tint = new T.InstancedBufferAttribute(new Float32Array(limit * 3), 3)
  g.setAttribute('coat', tint)
  const material = new T.MeshStandardMaterial({ map: actor.material.map, roughness: 0.87, metalness: 0 })
  material.name = 'Yalı · yaya kıyafetleri'
  material.customProgramCacheKey = () => 'atlas-pedestrian-1'
  material.onBeforeCompile = (shader) => {
    shader.vertexShader =
      'attribute float apparel; attribute vec3 coat; varying float garment; varying vec3 dyed;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n garment=apparel;dyed=coat;',
      )
    shader.fragmentShader =
      'varying float garment; varying vec3 dyed;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      float fabricGain=clamp(dot(diffuseColor.rgb,vec3(5.,8.,4.))+.108,.078,1.42);
      diffuseColor.rgb=mix(diffuseColor.rgb,dyed*fabricGain,smoothstep(.32,.92,garment));
      diffuseColor.rgb*=1.+smoothstep(.28,.9,-garment)*(.51+dyed.b*2.4);`,
      )
  }
  const mesh = new T.InstancedMesh(g, material, limit)
  mesh.name = 'Kaldırım · yürüyen yayalar'
  mesh.frustumCulled = false
  mesh.castShadow = mesh.receiveShadow = true
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  const controller = new T.Mesh(g, material)
  const weights = controller.morphTargetInfluences!
  const color = new T.Color()
  // Allocate the full morph table before reducing instance count.
  mesh.setMorphAt(0, controller)
  mesh.count = 0
  function place(i: number, mat: T.Matrix4, phase: number, rain: boolean, seed: number, effort: number) {
    const v = (((phase % 1) + 1) % 1) * frames
    const f = Math.floor(v),
      a = rain ? frames : 0
    weights.fill(0)
    const neutral = frames * 2 + Number(rain)
    const next = ((f + 1) % frames) + a
    weights[neutral] = 1 - effort
    weights[f + a] = effort * (1 - (v - f))
    weights[next] = effort * (v - f)
    mesh.setMorphAt(i, controller)
    const choices = rain ? rainCoats : shirts
    color.setHex(choices[seed % choices.length])
    tint.setXYZ(i, color.r, color.g, color.b)
    mesh.setMatrixAt(i, mat)
    return (
      weights[f + a] * elevations[f + a] +
      weights[next] * elevations[next] +
      weights[neutral] * elevations[neutral]
    )
  }
  function flush(n: number) {
    mesh.count = n
    mesh.visible = n > 0
    if (!n) return
    tint.needsUpdate = mesh.instanceMatrix.needsUpdate = mesh.morphTexture!.needsUpdate = true
  }
  return { mesh, place, flush }
}
export function crowd() {
  return source ? bakeGait(source) : undefined
}
