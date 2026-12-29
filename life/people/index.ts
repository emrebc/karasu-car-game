import { fadeAtDistance } from '../../src/stream-fade.ts'
import * as T from 'three'
import { map, library } from './library.ts'
import { actorWidth, createMotion, hash, modelIndex } from './motion.ts'
import { createAccessories } from './objects.ts'

export { stride } from './motion.ts'
export type Pose = {
  seed: number
  x: number
  y: number
  z: number
  yaw: number
  stature: number
  phase: number
  effort: number
  rain: boolean
  child?: boolean
  ride?: boolean
  jog?: boolean
  dog?: boolean
  hand?: [number, number, number]
  head?: [number, number, number]
  bag?: boolean
  action: 'walk' | 'wait' | 'talk' | 'phone' | 'sit' | 'wave' | 'hurry'
  look: number
  distance?: number
}
const tops = [
  0xac4b40, 0xe0c69b, 0x478498, 0x4d5a7b, 0x284c55, 0x689e8f, 0xd6dbd4, 0xb58a5e, 0x454744, 0x8d5b69,
  0xd99e8a, 0xa8b9c3, 0x8d9472, 0x671c28, 0x193044, 0xcb7454,
]
const lower = [0x364557, 0x586c7f, 0x9fa3a8, 0x3e3c3b, 0xb09972, 0x9aaebe, 0x292c30, 0x35465a]
const palette = (colors: number[]) => colors.map((hex) => new T.Color(hex).multiplyScalar(2.52))
const shirts = palette(tops),
  trousers = palette(lower)
const neutral = new T.Color(1, 1, 1)
const hair = [
  new T.Color(0.73, 0.67, 0.61),
  new T.Color(1.06, 0.96, 0.89),
  new T.Color(1.12, 1.1, 1.06),
  neutral,
]
const maxPeople = 112,
  near = 12,
  middle = 36
const maxVertices = near * 5800 + (middle - near) * 2000 + (maxPeople - middle) * 700
const maxIndices = (near * 9100 + (middle - near) * 2800 + (maxPeople - middle) * 840) * 3
const axis = new T.Vector3(0, 1, 0)
function buffer(n: number, item: number) {
  return new T.BufferAttribute(new Float32Array(n * item), item).setUsage(T.DynamicDrawUsage)
}
function sync(attr: T.BufferAttribute, n: number) {
  attr.clearUpdateRanges()
  if (n === 0) return
  attr.addUpdateRange(0, attr.itemSize * n)
  attr.needsUpdate = true
}
// A single animated body buffer shares the material, depth, terrain and
// contact-shadow passes. The same posed vertices are visible to exporters.
export function makePeople(group: T.Group) {
  const g = new T.BufferGeometry(),
    p = buffer(maxVertices, 3),
    n = buffer(maxVertices, 3)
  const color = buffer(maxVertices, 3),
    uv = buffer(maxVertices, 2)
  const indices = new T.BufferAttribute(new Uint32Array(maxIndices), 1).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', p)
  g.setAttribute('normal', n)
  g.setAttribute('uv', uv)
  g.setAttribute('color', color)
  g.setIndex(indices)
  g.setDrawRange(0, 0)
  const material = new T.MeshStandardMaterial({
    map,
    roughness: 0.87,
    metalness: 0,
    vertexColors: true,
    alphaTest: 0.384,
    side: T.DoubleSide,
  })
  fadeAtDistance(material, 104, 125)
  material.name = 'Yalı · yüzler ve dokumalar'
  const crowd = new T.Mesh(g, material)
  crowd.name = 'Yalı · mahalle sakinleri'
  crowd.frustumCulled = false
  crowd.castShadow = crowd.receiveShadow = true
  crowd.visible = false
  group.add(crowd)
  const attachment = new T.Vector3()
  const handIndex = library.joint.indexOf('R_Finger2'),
    headIndex = library.joint.indexOf('Head')
  const motion = createMotion(),
    bones = motion.palette
  const accessory = createAccessories(group, maxPeople)
  const out = p.array,
    norm = n.array,
    rgb = color.array
  const offset = new T.Vector3(),
    quaternion = new T.Quaternion(),
    scale = new T.Vector3(),
    poseMatrix = new T.Matrix4()
  const info = (crowd.userData.statistics = {
    people: 0,
    near: 0,
    middle: 0,
    far: 0,
    vertices: 0,
    triangles: 0,
  })
  function draw(people: Pose[], time: number) {
    let count = 0,
      head = 0
    info.people = info.near = info.middle = info.far = 0
    accessory.reset()
    motion.begin()
    for (let i = 0; i < Math.min(people.length, maxPeople); i++) {
      const person = people[i],
        id = hash(person.seed)
      const distance = person.distance ?? i * 1.7
      const lod = distance < 21 && i < near ? 0 : distance < 47 && i < middle ? 1 : 2
      if (!lod) info.near++
      else if (lod === 1) info.middle++
      else info.far++
      info.people++
      const variant = modelIndex(id, person)
      const body = library.models[variant][lod]
      const shirt = shirts[(id >>> 4) & 15],
        pants = trousers[(id >>> 11) & 7]
      const hue = person.rain ? 0.78 : 1
      motion.sample(person, time, id)
      const size = person.stature
      const width = actorWidth(id, size)
      const c = Math.cos(person.yaw),
        s = Math.sin(person.yaw)
      const flutter =
        0.008 * Math.sin(time * 4.8 + person.seed * 0.109) +
        person.effort * 0.009 * Math.cos(person.phase * 6.283)
      let low = Infinity,
        seat = Infinity
      const pos = body.p,
        w = body.weight
      uv.array.set(body.tex, 2 * count)
      for (let j = 0; j < body.index.length; j++) indices.array[head++] = count + body.index[j]
      for (let j = 0; j < body.count; j++) {
        const k = 6 * j,
          z = 5 * j,
          r = 3 * (count + j)
        const x = pos[k],
          y = pos[k + 1],
          u = pos[k + 2],
          nx = pos[k + 3],
          ny = pos[k + 4],
          nz = pos[k + 5]
        const a = w[z],
          b = w[z + 1],
          f = w[z + 2]
        let px = x * bones[a] + y * bones[a + 4] + u * bones[a + 8] + bones[a + 12]
        let py = x * bones[a + 1] + y * bones[a + 5] + u * bones[a + 9] + bones[a + 13]
        let pz = x * bones[a + 2] + y * bones[a + 6] + u * bones[a + 10] + bones[a + 14]
        let dx = nx * bones[a] + ny * bones[a + 4] + nz * bones[a + 8]
        let dy = nx * bones[a + 1] + ny * bones[a + 5] + nz * bones[a + 9]
        let dz = nx * bones[a + 2] + ny * bones[a + 6] + nz * bones[a + 10]
        if (f !== 0) {
          px += f * (x * bones[b] + y * bones[b + 4] + u * bones[b + 8] + bones[b + 12] - px)
          py += f * (x * bones[b + 1] + y * bones[b + 5] + u * bones[b + 9] + bones[b + 13] - py)
          pz += f * (x * bones[b + 2] + y * bones[b + 6] + u * bones[b + 10] + bones[b + 14] - pz)
          dx += f * (nx * bones[b] + ny * bones[b + 4] + nz * bones[b + 8] - dx)
          dy += f * (nx * bones[b + 1] + ny * bones[b + 5] + nz * bones[b + 9] - dy)
          dz += f * (nx * bones[b + 2] + ny * bones[b + 6] + nz * bones[b + 10] - dz)
        }
        const wind = w[z + 4] * flutter
        px += wind
        pz += 0.49 * wind
        out[r] = person.x + width * (c * px + s * pz)
        out[r + 1] = py * size
        out[r + 2] = person.z + width * (c * pz - s * px)
        norm[r] = c * dx + s * dz
        norm[r + 1] = dy
        norm[r + 2] = c * dz - s * dx
        low = Math.min(low, py * size)
        if (
          y > (person.child ? 0.59 : 0.74) &&
          y < (person.child ? 0.83 : 1.03) &&
          pz < 0.15 &&
          Math.abs(px) < 0.17
        )
          seat = Math.min(seat, py * size)
        const part = w[z + 3],
          tint = part === 1 ? shirt : part === 2 ? pants : part === 3 ? hair[(id >>> 25) & 3] : neutral
        const gain = part ? hue : 1
        rgb[r] = tint.r * gain
        rgb[r + 1] = tint.g * gain
        rgb[r + 2] = tint.b * gain
      }
      // Preserve the short flight interval in a running cycle. Seated
      // characters are placed from the underside of the pelvis, not shoes.
      const lift = person.ride
        ? 0
        : person.action === 'sit'
          ? T.MathUtils.clamp(0.462 - seat, -0.13, 0.13)
          : -Math.min(
              low,
              person.action === 'hurry' || (person.jog && person.effort > 0.5) ? 0.016 : Infinity,
            )
      const y = person.y + lift
      if (person.action === 'sit' && !person.ride && !person.child) {
        // An adult of any stature sits on the same plank. Ease the offset
        // through the calves, keeping both the soles and hips supported.
        const sole = low + lift
        for (let r = count * 3 + 1; r < (count + body.count) * 3; r += 3) {
          const k = T.MathUtils.clamp((out[r] - low) / 0.394, 0, 1)
          out[r] += y - sole * (1 - k * k * (3 - 2 * k))
        }
      } else for (let r = count * 3 + 1; r < (count + body.count) * 3; r += 3) out[r] += y
      count += body.count
      offset.set(person.x, y, person.z)
      quaternion.setFromAxisAngle(axis, person.yaw)
      scale.set(width, size, width)
      poseMatrix.compose(offset, quaternion, scale)
      if (person.ride) {
        attachment.setFromMatrixPosition(motion.bones[headIndex]).applyMatrix4(poseMatrix)
        attachment.toArray((person.head ??= [0, 0, 0]))
      } else if (person.head) person.head = undefined
      if (person.dog) {
        attachment.setFromMatrixPosition(motion.bones[handIndex]).applyMatrix4(poseMatrix)
        attachment.toArray((person.hand ??= [0, 0, 0]))
      } else if (person.hand) person.hand = undefined
      accessory.draw(person, id, poseMatrix, motion.bones, bones, time, lod)
    }
    info.vertices = count
    info.triangles = head / 3
    sync(p, count)
    sync(n, count)
    sync(uv, count)
    sync(color, count)
    sync(indices, head)
    g.setDrawRange(0, head)
    crowd.visible = head > 0
    accessory.flush()
  }
  return { draw }
}
