import * as T from 'three'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from '../asset.ts'

const template =
  typeof window === 'undefined' ? undefined : (await new GLTFLoader().loadAsync(asset('driver.glb'))).scene

// Steering hub xyz, rake, radius, hip height, seat fore/aft, stature.
// Measured in metres on sagittal sections of the interiors.
const cabins: Record<string, number[]> = {
  juniper: [-0.385, 1.065, -0.395, 0.31, 0.171, 0.647, 0.128, 0.455],
  mercedes: [-0.36, 0.865, -0.277, 0.305, 0.178, 0.532, 0.15, 0.427],
  bmw: [0.37, 0.883, -0.298, 0.38, 0.166, 0.538, 0.11, 0.44],
  scirocco: [-0.36, 0.868, -0.46, 0.46, 0.158, 0.538, -0.026, 0.436],
  ferrari: [-0.324, 0.72, -0.525, 0.34, 0.141, 0.34, -0.106, 0.382],
  aventador: [-0.378, 0.714, -0.485, 0.32, 0.154, 0.354, -0.078, 0.39],
  porsche: [-0.38, 0.795, -0.462, 0.52, 0.17, 0.405, -0.059, 0.427],
}

// The exports batch steering wheels with the dashboard. Isolate the original
// rim, hub and spokes without moving nearby stalks or the rest of the cabin.
function column(body: T.Group, hub: T.Vector3, rake: number, radius: number) {
  const mount = new T.Group(),
    wheel = new T.Group()
  mount.position.copy(hub)
  mount.rotation.x = -rake
  mount.add(wheel)
  wheel.name = 'Steering'
  // Newer Blender exports supply the complete rotating assembly separately.
  const assembly = body.getObjectByName('Rim')
  if (assembly) {
    body.add(mount)
    wheel.attach(assembly)
    return wheel
  }
  const up = new T.Vector3(1, 0, 0),
    p = new T.Vector3()
  body.updateMatrixWorld(true)
  body.traverse((m) => {
    if (
      !(m instanceof T.Mesh) ||
      m.material.transparent ||
      m.material.name === 'bodyPaint' ||
      m.userData.plate
    )
      return
    const g = m.geometry as T.BufferGeometry,
      index = g.index
    if (!index) return
    const pos = g.attributes.position
    const belongs = new Uint8Array(pos.count)
    for (let i = 0; i < pos.count; i++) {
      p.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).sub(hub).applyAxisAngle(up, rake)
      if (p.z > -0.076 && p.z < 0.054 && p.x * p.x + p.y * p.y < (radius + 0.024) ** 2) belongs[i] = 1
    }
    const rim: number[] = [],
      dash: number[] = []
    for (let i = 0; i < index.count; i += 3) {
      const a = index.getX(i),
        b = index.getX(i + 1),
        c = index.getX(i + 2)
      ;(belongs[a] && belongs[b] && belongs[c] ? rim : dash).push(a, b, c)
    }
    if (!rim.length) return
    const part = new T.BufferGeometry()
    for (const [key, attr] of Object.entries(g.attributes)) part.setAttribute(key, attr)
    part.setIndex(rim)
    g.setIndex(dash)
    const section = new T.Mesh(part, m.material)
    section.applyMatrix4(m.matrixWorld)
    section.position.sub(hub)
    section.applyMatrix4(new T.Matrix4().makeRotationX(rake))
    section.receiveShadow = true
    // Follow the original steering wheel as it turns. A narrow double
    // seam sits just inside the grip; filter stitches at oblique angles.
    if (m.material instanceof T.MeshStandardMaterial && m.userData.finishKey !== 'badge') {
      const material = (section.material = m.material.clone())
      section.updateMatrix()
      material.customProgramCacheKey = () => 'wheelGrip'
      material.onBeforeCompile = (s) => {
        s.uniforms.rimLocal = { value: section.matrix }
        s.uniforms.gripRadius = { value: radius }
        s.vertexShader =
          'uniform mat4 rimLocal; varying vec3 grip;\n' +
          s.vertexShader.replace(
            '#include <begin_vertex>',
            '#include <begin_vertex>\ngrip=(rimLocal*vec4(position,1.)).xyz;',
          )
        s.fragmentShader =
          'varying vec3 grip; uniform float gripRadius;\n' +
          s.fragmentShader
            .replace(
              '#include <roughnessmap_fragment>',
              `
         #include <roughnessmap_fragment>
         float radial=length(grip.xy);
         float thread=abs(abs(radial-gripRadius+.025)-.0017);
         float px=max(.00025,fwidth(radial));
         float arc=atan(grip.y,grip.x)*133.;
         float seam=(1.-smoothstep(.0004,.0009+px*.6,thread))*
                   (.46+.4*sin(arc))*(1.-smoothstep(.0015,.003,px))*smoothstep(.0,.009,grip.z);
         diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.33,.21,.15),seam);
         roughnessFactor=mix(roughnessFactor,.57,smoothstep(gripRadius-.04,gripRadius-.02,radial));
        `,
            )
            .replace(
              '#include <opaque_fragment>',
              `
          outgoingLight+=diffuseColor.rgb*.085*(1.-smoothstep(.6,1.6,length(vViewPosition)));
          #include <opaque_fragment>
        `,
            )
      }
    }
    wheel.add(section)
  })
  body.add(mount)
  return wheel
}
export function seatDriver(body: T.Group, id: string) {
  if (!template) throw Error('Sürücü modeli bulunamadı')
  const [x, y, z, rake, radius, seatY, seatZ, stature] = cabins[id]
  const scale = stature * 1.78
  const hub = new T.Vector3(x, y, z)
  const wheel = column(body, hub, rake, radius)
  const driver = clone(template)
  driver.name = 'Sürücü'
  driver.scale.setScalar(scale)
  driver.rotation.y = Math.PI
  driver.position.set(x, seatY - 0.907 * scale, seatZ - 0.025 * scale)
  const bones = new Map<string, T.Bone>()
  driver.traverse((m) => {
    if (m instanceof T.Bone && !m.name.endsWith('_0')) bones.set(m.name.replace(/_0\d*$/, ''), m)
    if (m instanceof T.SkinnedMesh) {
      m.frustumCulled = false
      m.geometry = m.geometry.clone()
      const mat = (m.material = m.material.clone())
      if (mat.map) mat.map = mat.map.clone()
      mat.metalness = 0
      mat.roughness = 0.84
      mat.envMapIntensity = 0.36
      mat.name = 'driver'
      m.receiveShadow = true
    }
  })
  body.add(driver)
  body.updateMatrixWorld(true)
  const position = (n: string) => bones.get(n)!.getWorldPosition(new T.Vector3())
  const axis = new T.Vector3(1, 0, 0)
  function joint(a: string, b: string) {
    const bone = bones.get(a)!,
      end = bones.get(b)!
    const rest = bone.quaternion.clone()
    const direction = end.position.clone().normalize().applyQuaternion(rest)
    const inverse = new T.Matrix4(),
      goal = new T.Vector3(),
      delta = new T.Quaternion()
    return (target: T.Vector3) => {
      inverse.copy(bone.parent!.matrixWorld).invert()
      goal.copy(target).applyMatrix4(body.matrixWorld).applyMatrix4(inverse).sub(bone.position).normalize()
      bone.quaternion.copy(delta.setFromUnitVectors(direction, goal)).multiply(rest)
      bone.updateMatrixWorld(true)
    }
  }
  const arms = [-1, 1].map((side) => {
    const s = side === -1 ? 'L' : 'R'
    joint('Upper_Leg_' + s, 'Lower_Leg_' + s)(new T.Vector3(x + side * 0.132, seatY + 0.105, seatZ - 0.34))
    joint('Lower_Leg_' + s, 'Foot_' + s)(new T.Vector3(x + side * 0.106, 0.17, seatZ - 0.55))
    const shoulder = position('Upper_Arm_' + s),
      elbow = position('Lower_Arm_' + s),
      wrist = position('hand_' + s)
    const a = shoulder.distanceTo(elbow),
      b = elbow.distanceTo(wrist)
    const upper = joint('Upper_Arm_' + s, 'Lower_Arm_' + s),
      fore = joint('Lower_Arm_' + s, 'hand_' + s)
    const palm = joint('hand_' + s, 'Middle_' + s)
    const foreBone = bones.get('Lower_Arm_' + s)!,
      handBone = bones.get('hand_' + s)!
    const elbowRest = foreBone.position.clone()
    const restScale = foreBone.scale.clone(),
      handScale = handBone.scale.clone()
    const arc = new T.Vector3()
    const handRest = handBone.position.clone()
    const curl = ['Index', 'Middle', 'Ring', 'Pinky'].map((f) => joint(f + '_' + s, f + '_1_' + s))
    // Match the palm plane as well as the wrist direction. Otherwise the
    // forearm roll moves the thumb through the spoke as the wheel rotates.
    const juniper = id === 'juniper'
    const basis = (forward: T.Vector3, across: T.Vector3) => {
      forward.normalize()
      const normal = forward.clone().cross(across).normalize()
      return new T.Quaternion().setFromRotationMatrix(
        new T.Matrix4().makeBasis(forward, normal.clone().cross(forward), normal),
      )
    }
    const palmFrame = juniper
      ? basis(
          bones.get('Middle_' + s)!.position.clone(),
          bones
            .get('Index_' + s)!
            .position.clone()
            .sub(bones.get('Pinky_' + s)!.position),
        ).invert()
      : null
    const fingers = juniper
      ? ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].map((f) => joint(f + '_1_' + s, f + '_2_' + s))
      : []
    const thumb = juniper ? joint('Thumb_' + s, 'Thumb_1_' + s) : null
    const rotation = new T.Quaternion()
    const local = new T.Vector3()
    const t = new T.Vector3(),
      v = new T.Vector3(),
      pole = new T.Vector3(),
      grip = new T.Vector3()
    return (angle: number) => {
      const u = side * (radius + (id === 'scirocco' ? 0.023 : id === 'bmw' || id === 'porsche' ? 0.013 : 0))
      grip
        .set(Math.cos(angle) * u, Math.sin(angle) * u, 0)
        .applyAxisAngle(axis, -rake)
        .add(hub)
      // Coordinates in the tilted steering plane. The palm rests outside
      // the leather, the fingers curl behind, and the thumb stays in front.
      const toBody = (out: T.Vector3, r: number, height: number, depth: number) =>
        out
          .set(
            side * r * Math.cos(angle) - height * Math.sin(angle),
            side * r * Math.sin(angle) + height * Math.cos(angle),
            depth,
          )
          .applyAxisAngle(axis, -rake)
          .add(hub)
      if (juniper) {
        toBody(grip, 0.195, 0.024, -0.003)
        toBody(t, 0.202, -0.02, 0.086)
      } else {
        t.copy(grip)
        t.z += 0.092
        t.y -= 0.039
      }
      v.subVectors(t, shoulder)
      const d = T.MathUtils.clamp(v.length(), 0.04, a + b - 0.001)
      v.normalize()
      pole.set(side * 0.18, -1, 0.08)
      pole.addScaledVector(v, -pole.dot(v)).normalize()
      const along = (a * a - b * b + d * d) / (2 * d)
      elbow
        .copy(shoulder)
        .addScaledVector(v, along)
        .addScaledVector(pole, Math.sqrt(Math.max(0, a * a - along * along)))
      upper(elbow)
      const seated = body.userData.cockpit
      // In first person the elbow stays below the crop, including at full lock.
      // Move only the hidden end of the sleeve, retaining the wrist target.
      handBone.matrixAutoUpdate = true
      handBone.position.copy(handRest)
      let stretch = 1
      if (seated) {
        elbow.set(x + side * 0.235, y - 0.28, seatZ + 0.025)
        if (juniper) {
          elbow.x += side * 0.045 + (t.x - x - side * 0.202) * 0.25
          elbow.y += (t.y - y) * 0.32
        }
      }
      // Preserve contact at full lock when reaching across the larger Juniper rim.
      const extend = seated || (juniper && shoulder.distanceTo(t) > a + b - 0.001)
      if (extend) {
        stretch = elbow.distanceTo(t) / b
        foreBone.position.copy(elbow).applyMatrix4(body.matrixWorld)
        foreBone.parent!.worldToLocal(foreBone.position)
        foreBone.scale.copy(restScale)
        handBone.position.multiplyScalar(stretch)
      } else {
        foreBone.position.copy(elbowRest)
        foreBone.scale.copy(restScale)
        handBone.scale.copy(handScale)
      }
      fore(t)
      if (palmFrame && thumb) {
        const forward = v.subVectors(grip, t)
        const tangent = toBody(local, 0, 1, 0).sub(hub)
        rotation.copy(basis(forward, tangent)).multiply(palmFrame)
        handBone.quaternion
          .copy(foreBone.getWorldQuaternion(new T.Quaternion()).invert())
          .multiply(body.getWorldQuaternion(new T.Quaternion()))
          .multiply(rotation)
        handBone.updateMatrixWorld(true)
        for (let i = 0; i < 4; i++) {
          const h = 0.043 - i * 0.021
          curl[i](toBody(arc, 0.172, h, -0.027))
          fingers[i](toBody(arc, 0.148, h, -0.014))
        }
        thumb(toBody(arc, 0.148, 0.031, 0.032))
        fingers[4](toBody(arc, 0.129, 0.047, 0.019))
      } else {
        palm(grip)
        arc.copy(grip)
        arc.x -= side * Math.cos(angle) * 0.031
        arc.y -= side * Math.sin(angle) * 0.031
        arc.z -= 0.024
        for (const finger of curl) finger(arc)
      }
      if (extend) {
        // Stretch only along the bone's local length, leaving the palm in its solved pose.
        foreBone.scale.y *= stretch
        handBone.matrixAutoUpdate = false
        const m = handBone.matrix.elements
        for (const i of [1, 5, 9, 13]) m[i] /= stretch
        foreBone.updateMatrixWorld(true)
      }
    }
  })
  const head = bones.get('Head')!,
    neutral = head.quaternion.clone()
  const turn = new T.Quaternion()
  let last = Infinity,
    inside = false
  function steer(input: number) {
    const angle = -0.94 * Math.tanh(input * 5.7)
    if (Math.abs(last - angle) < 0.0008 && inside === !!body.userData.cockpit) return
    inside = !!body.userData.cockpit
    last = angle
    wheel.rotation.z = angle
    body.updateWorldMatrix(true, true)
    for (const arm of arms) arm(angle)
    head.quaternion.copy(neutral).multiply(turn.setFromAxisAngle(axis, angle * 0.1))
  }
  steer(0)
  return steer
}
