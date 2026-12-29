import * as T from 'three'
import { models, packed } from './pack.ts'
import { hash } from '../identity.ts'
import type { Resident } from '../routines.ts'

const { sin, cos, PI, min, max } = Math
const raw = atob(packed)
const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0))
const data = await new Response(
  new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
).arrayBuffer()
const assets = models.map((m) => ({
  parts: new Uint16Array(data, m.parts[0], m.parts[1]),
  index: new Uint16Array(data, m.indices[0], m.indices[1]),
  clips: m.clips.map((c) => ({ ...c, values: new Int16Array(data, c.span[0], c.span[1]) })),
}))

const coats = [
  [0xc87837, 0xe7ba74, 0x9c542d],
  [0x343641, 0x555861, 0x776459],
]
const leads = [0xa92e21, 0x006e74, 0x355278, 0xd79532]
const up = new T.Vector3(0, 1, 0)
const tau = PI * 2

function sampleClip(
  clip: (typeof assets)[0]['clips'][number],
  phase: number,
  into: Float32Array,
  blend: number,
) {
  const f = (phase - Math.floor(phase)) * clip.frames
  const j = Math.floor(f),
    frac = f - j
  const a = j * into.length,
    b = ((j + 1) % clip.frames) * into.length
  const d = clip.values
  for (let k = 0; k < into.length; k++) {
    const sample = (d[a + k] * (1 - frac) + d[b + k] * frac) / 7500
    into[k] += blend * (sample - into[k])
  }
}
function stream(g: T.BufferGeometry, position: Float32Array) {
  const attr = new T.BufferAttribute(position, 3).setUsage(T.DynamicDrawUsage)
  g.setAttribute('position', attr)
  return attr
}
// Continuous swept tubing shared by the woven lead, collar, brass clasp and tag.
function harness(owner: T.Group) {
  const segments = 12,
    sides = 7
  const g = new T.BufferGeometry(),
    xyz = new Float32Array(4 * (segments + 1) * sides * 3)
  const position = stream(g, xyz),
    color = new T.BufferAttribute(new Float32Array(xyz.length), 3).setUsage(T.DynamicDrawUsage)
  const inds = []
  for (let part = 0; part < 4; part++)
    for (let j = 0; j < segments; j++)
      for (let i = 0; i < sides; i++) {
        const a = (part * (segments + 1) + j) * sides + i,
          b = (part * (segments + 1) + j) * sides + ((i + 1) % sides)
        inds.push(a, b, a + sides, b, b + sides, a + sides)
      }
  g.setIndex(inds)
  g.setAttribute('color', color)
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, side: T.DoubleSide }),
  )
  m.castShadow = m.receiveShadow = true
  m.frustumCulled = false
  m.name = 'Yalı · tasma ve künye'
  owner.add(m)
  const p = new T.Vector3(),
    axis = new T.Vector3(),
    x = new T.Vector3(),
    y = new T.Vector3()
  const top = new T.Vector3(),
    cross = new T.Vector3(),
    along = new T.Vector3(),
    clasp = new T.Vector3(),
    tag = new T.Vector3()
  const shade = new T.Color()
  function ring(n: number, center: T.Vector3, tangent: T.Vector3, width: number) {
    x.crossVectors(tangent, Math.abs(tangent.y) > 0.97 ? cross : up).normalize()
    if (x.lengthSq() < 0.5) x.set(0, 0, 1)
    y.crossVectors(tangent, x).normalize()
    for (let i = 0; i < sides; i++) {
      const u = cos((i * tau) / sides) * width,
        v = sin((i * tau) / sides) * width
      const k = n * sides + i
      position.setXYZ(
        k,
        center.x + x.x * u + y.x * v,
        center.y + x.y * u + y.y * v,
        center.z + x.z * u + y.z * v,
      )
      color.setXYZ(k, shade.r, shade.g, shade.b)
    }
  }
  function draw(neck: T.Vector3, head: T.Vector3, hand: T.Vector3, yaw: number, r: number, hex: number) {
    cross.set(cos(yaw), 0, -sin(yaw))
    along.subVectors(head, neck).normalize()
    top.crossVectors(along, cross).normalize()
    if (top.y < 0) top.negate()
    shade.setHex(hex)
    clasp.copy(neck).addScaledVector(top, r)
    tag.copy(neck).addScaledVector(top, -r)
    const slack = min(0.24, max(0.025, (1.63 - clasp.distanceTo(hand)) * 0.34))
    for (let i = 0; i <= segments; i++) {
      const f = i / segments,
        theta = f * tau
      p.lerpVectors(clasp, hand, f)
      p.y -= slack * 4 * f * (1 - f)
      axis.subVectors(hand, clasp)
      axis.y -= 4 * slack * (1 - 2 * f)
      ring(i, p, axis.normalize(), 0.0078)
      p.copy(neck)
        .addScaledVector(cross, sin(theta) * r)
        .addScaledVector(top, cos(theta) * r)
      axis.copy(cross).multiplyScalar(cos(theta)).addScaledVector(top, -sin(theta))
      ring(i + segments + 1, p, axis, 0.017)
    }
    shade.setHex(0xecc77b)
    for (let i = 0; i <= segments; i++) {
      const f = i / segments,
        a = tau * f
      p.copy(clasp)
        .addScaledVector(cross, 0.026 * cos(a))
        .addScaledVector(up, 0.028 * sin(a))
      axis.copy(cross).multiplyScalar(-sin(a)).addScaledVector(up, cos(a))
      ring(i + 2 * (segments + 1), p, axis, 0.005)
      p.copy(tag).addScaledVector(up, -0.04 * f)
      ring(i + 3 * (segments + 1), p, up, 0.02 * sin(PI * f))
    }
    position.needsUpdate = color.needsUpdate = true
    g.computeVertexNormals()
  }
  return draw
}
function pet(parent: T.Group, breed: number) {
  const asset = assets[breed],
    size = asset.parts.length
  const g = new T.BufferGeometry(),
    offset = new Float32Array(size * 3 + 6),
    xyz = new Float32Array(size * 3)
  const position = stream(g, xyz)
  const color = new T.BufferAttribute(new Float32Array(xyz.length), 3)
  g.setAttribute('color', color)
  g.setIndex(new T.BufferAttribute(asset.index, 1))
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94 })
  const mesh = new T.Mesh(g, mat)
  mesh.name = breed ? 'Yalı · Husky' : 'Yalı · Shiba Inu'
  mesh.castShadow = mesh.receiveShadow = true
  mesh.frustumCulled = false
  const group = new T.Group()
  group.add(mesh)
  parent.add(group)
  const neck = new T.Vector3(),
    head = new T.Vector3(),
    hand = new T.Vector3()
  const leash = harness(group)
  let last = -1
  const tint = new T.Color()
  function draw(owner: Resident, now: number) {
    const d = owner.pet!
    const id = hash(owner.seed)
    const scale = d.scale
    const c = cos(d.yaw),
      s = sin(d.yaw)
    const [walking, rest, sniff, fast] = asset.clips
    const sec = now + (id % 83) * 0.41
    sampleClip(rest, sec / rest.duration, offset, 1)
    if (d.sniff > 0) sampleClip(sniff, 0.47 + 0.135 * sin(sec * 2.1), offset, d.sniff)
    if (d.effort > 0) sampleClip(walking, d.phase, offset, d.effort)
    if (d.run > 0) sampleClip(fast, d.phase, offset, d.run)
    if (id !== last) {
      const palette = [coats[breed][(id >>> 7) % 3], 0xe7dfce, 0x1e1a1b, 0xffe8c9, 0x1c100c, 0x0e0908]
      for (let j = 0; j < size; j++) {
        const part = asset.parts[j]
        tint.setHex(palette[part])
        const f =
          part < 2 ? 0.82 + max(-0.1, min(0.21, offset[j * 3 + 1] * 0.095)) + 0.05 * sin(j * 543.58) : 1
        color.setXYZ(j, tint.r * f, tint.g * f, tint.b * f)
      }
      color.needsUpdate = true
      last = id
    }
    const base = owner.y + 0.005
    for (let k = 0; k < xyz.length; k += 3) {
      const x = offset[k] * scale,
        z = offset[k + 2] * scale
      xyz[k] = d.x + c * x + s * z
      xyz[k + 1] = base + offset[k + 1] * scale
      xyz[k + 2] = d.z + c * z - s * x
    }
    position.needsUpdate = true
    g.computeVertexNormals()
    function at(i: number, out: T.Vector3) {
      const x = offset[i] * scale,
        z = offset[i + 2] * scale
      out.set(d.x + c * x + s * z, base + offset[i + 1] * scale, d.z + c * z - s * x)
    }
    at(xyz.length, neck)
    at(xyz.length + 3, head)
    if (owner.hand) hand.fromArray(owner.hand)
    else hand.set(owner.x - 0.29 * cos(owner.yaw), owner.y + 0.87, owner.z + 0.29 * sin(owner.yaw))
    leash(neck, head, hand, d.yaw, scale * 0.525, leads[id % 4])
    group.visible = true
  }
  return { group, draw }
}
export function dogs(parent: T.Group) {
  const pools: ReturnType<typeof pet>[][] = [[], []]
  return (list: Resident[], time: number) => {
    const n = [0, 0]
    for (const p of list)
      if (p.pet) {
        const b = p.pet.breed,
          k = n[b]++
        const instance = pools[b][k] ?? (pools[b][k] = pet(parent, b))
        instance.draw(p, time)
      }
    for (let b = 0; b < 2; b++) for (let i = n[b]; i < pools[b].length; i++) pools[b][i].group.visible = false
  }
}
