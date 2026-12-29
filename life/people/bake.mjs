// Convert a selected set of MIT-licensed Rocketbox avatars and motion clips.
// All source assets are read locally. See acquire.py and NOTICE.txt.
import { readFileSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import * as T from 'three'
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js'
import { MeshoptSimplifier as simplifier } from 'meshoptimizer'
import sharp from 'sharp'
import { fabric, neutral } from './garments.mjs'
await simplifier.ready
const root = new URL('../../.local/life/people/', import.meta.url)
const file = (name) => new URL(name, root)
const manager = new T.LoadingManager()
class BlankLoader extends T.TextureLoader {
  load() {
    return new T.Texture()
  }
}
manager.addHandler(/\.tga/i, new BlankLoader())
function model(name) {
  const f = new FBXLoader(manager).parse(new Uint8Array(readFileSync(file(name + '.fbx'))).buffer, '')
  f.updateMatrixWorld(true)
  return f
}
const avatars = [
  'Female_Adult_17',
  'Male_Adult_01',
  'Female_Adult_09',
  'Male_Adult_03',
  'Female_Adult_01',
  'Male_Adult_14',
  'Female_Adult_06',
  'Male_Adult_16',
  'Female_Adult_08',
  'Male_Adult_12',
  'Sports_Female_02',
  'Sports_Male_04',
  'Female_Child_01',
  'Male_Child_01',
  'Female_Child_02',
  'Male_Child_02',
]
const motion = [
  'walk_neutral_01',
  'run_slow_01',
  'walk_stroll_01',
  'walk_fast_01',
  'wave_01',
  'idle_neutral_01',
  'cell_phone_textmessage',
  'gestic_talk_neutral_01',
  'sit_chair_breathe_01',
  'umbrella_idle_01',
  'run_neutral_01',
]
const joint = ['Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'MJaw']
for (const side of ['L_', 'R_']) {
  for (const j of ['Thigh', 'Calf', 'Foot', 'Toe0', 'Clavicle', 'UpperArm', 'Forearm', 'Hand'])
    joint.push(side + j)
  for (let i = 0; i < 5; i++) for (const n of ['', '1', '2']) joint.push(side + 'Finger' + i + n)
}
const get = (m, j) => m.getObjectByName('Bip01_' + j) ?? m.getObjectByName('Bip02_' + j)
const output = []
let cursor = 0
function pack(arr) {
  const start = cursor
  cursor += arr.byteLength
  output.push(Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength))
  return [start, arr.length]
}
const atlas = [],
  rigs = [],
  models = [],
  clips = []
const width = 4096,
  height = 4096
let hairSlot = 0
const v = new T.Vector3(),
  n = new T.Vector3(),
  q = new T.Quaternion()

for (const [index, id] of avatars.entries()) {
  const m = model(id)
  let body
  m.traverse((o) => {
    if (o.isSkinnedMesh) body = o
  })
  const g = body.geometry,
    at = g.attributes
  const bones = joint.map((name) => get(m, name))
  const cross = joint.map((name) => get(m, name)?.name)
  if (!bones.every(Boolean)) throw Error('Missing ' + id + ' ' + joint.filter((_, i) => !bones[i]))
  if (index < 2 || index === 12 || index === 13)
    rigs.push(
      bones.map((b, i) => {
        const parent = cross.indexOf(b.parent.name)
        if (i > 0 && (parent < 0 || parent >= i)) throw Error(b.name)
        const inv = b.matrixWorld.clone()
        inv.elements[12] *= 0.01
        inv.elements[13] *= 0.01
        inv.elements[14] *= 0.01
        return {
          parent,
          bind: inv.invert().toArray(),
          local: b.position.clone().multiplyScalar(0.01).toArray(),
        }
      }),
    )
  const remap = body.skeleton.bones.map((b) => {
    if (b.name === 'Bip02') return 0
    let t = b
    while (t && !cross.includes(t.name)) t = t.parent
    if (!t) throw Error('Missing joint ' + b.name)
    return cross.indexOf(t.name)
  })
  const materials = []
  for (const mat of body.material) {
    const part = mat.name.split('_')[1]
    const tile = part === 'opacity' ? hairSlot++ : index
    const x =
      part === 'body' ? (tile % 4) * 768 : part === 'head' ? 3072 + (tile % 2) * 512 : (tile % 6) * 512
    const y =
      part === 'body'
        ? Math.floor(tile / 4) * 768
        : part === 'head'
          ? Math.floor(tile / 2) * 512
          : 3072 + Math.floor(tile / 6) * 512
    const size = part === 'body' ? 768 : 512
    if (x + size > width || y + size > height) throw Error('Atlas overflow')
    const input = readFileSync(file(mat.name + '_color.png'))
    const image =
      part === 'body'
        ? await neutral(sharp, input, index)
        : await sharp(input).resize(size, size).sharpen({ sigma: 0.83, m1: 0.35, m2: 0.76 }).png().toBuffer()
    atlas.push({ input: image, left: x, top: y })
    const color = part === 'body' ? await sharp(input).ensureAlpha().raw().toBuffer() : null
    materials.push({ part, x, y, size, color })
  }
  const pos = [],
    norm = [],
    uv = [],
    skin = [],
    idx = [],
    unique = new Map()
  const normalMatrix = new T.Matrix3().getNormalMatrix(body.matrixWorld)
  for (const group of g.groups) {
    const mat = materials[group.materialIndex]
    for (let i = group.start; i < group.start + group.count; i++) {
      body.getVertexPosition(i, v).applyMatrix4(body.matrixWorld).multiplyScalar(0.01)
      n.fromBufferAttribute(at.normal, i).applyNormalMatrix(normalMatrix)
      const u = (mat.x + at.uv.getX(i) * mat.size) / width,
        w = (mat.y + (1 - at.uv.getY(i)) * mat.size) / height
      const map = new Map()
      for (let k = 0; k < 4; k++) {
        const joint = remap[at.skinIndex.getComponent(i, k)]
        const weight = at.skinWeight.getComponent(i, k)
        if (weight > 0) map.set(joint, (map.get(joint) || 0) + weight)
      }
      const [a, b] = [...map.entries()].sort((a, b) => b[1] - a[1])
      const key = [
        ...v.toArray().map((x) => Math.round(x * 20000)),
        ...n.toArray().map((x) => Math.round(x * 100)),
        Math.round(u * 65535),
        Math.round(w * 65535),
      ].join()
      if (!unique.has(key)) {
        unique.set(key, pos.length / 3)
        pos.push(...v.toArray())
        norm.push(...n.toArray())
        uv.push(u, w)
        // Keep natural skin and hands. Apply user-independent wardrobe tint
        // only to fabric and trousers. The fourth byte controls loose strands.
        let part = 0,
          flex = 0
        if (mat.part === 'body') {
          const ux = at.uv.getX(i),
            uy = 1 - at.uv.getY(i)
          const tx = Math.min(767, Math.max(0, Math.floor(ux * 768))),
            ty = Math.min(767, Math.max(0, Math.floor(uy * 768)))
          const ip = (ty * 768 + tx) * 4
          part = fabric(index, ux * 256, uy * 256, mat.color[ip], mat.color[ip + 1], mat.color[ip + 2])
          if (part === 1 && [2, 3, 6, 9, 14].includes(index))
            flex = Math.max(0, Math.min(1, (1.12 - v.y) * 5)) * Math.min(1, (v.y - 0.13) * 3)
        }
        if (mat.part === 'opacity' && v.z < -0.02) {
          flex = T.MathUtils.clamp((1.72 - v.y) * 5, 0, 1)
          if (index !== 6) part = 3
        }
        skin.push(
          a[0],
          b ? b[0] : a[0],
          b ? Math.round((b[1] * 255) / (a[1] + b[1])) : 0,
          part,
          Math.max(0, Math.round(flex * 255)),
        )
      }
      idx.push(unique.get(key))
    }
  }
  const p = Float32Array.from(pos),
    t = Float32Array.from(uv)
  const levels = [idx.length, 2800 * 3, 840 * 3].map((count, level) => {
    let ids = Uint32Array.from(idx)
    if (level)
      [ids] = simplifier.simplifyWithAttributes(
        ids,
        p,
        3,
        t,
        2,
        [0.38, 0.38],
        null,
        count,
        level === 1 ? 0.018 : 0.045,
        ['Permissive', 'Prune'],
      )
    const [remap, countV] = simplifier.compactMesh(ids)
    const table = new Uint16Array(countV)
    for (let i = 0; i < remap.length; i++) if (remap[i] < countV) table[remap[i]] = i
    return { table: pack(table), indices: pack(new Uint16Array(ids)) }
  })
  console.log(
    id,
    'verts',
    p.length / 3,
    levels.map((l) => [l.table[1], l.indices[1] / 3]),
  )
  models.push({
    id,
    levels,
    position: pack(Int16Array.from(pos, (x) => Math.round(x * 16000))),
    normals: pack(Int8Array.from(norm, (x) => Math.round(x * 127))),
    uv: pack(Uint16Array.from(uv, (x) => Math.round(x * 65535))),
    skin: pack(Uint8Array.from(skin)),
  })
}
for (const gender of ['f', 'm']) {
  const list = []
  const all = [...motion, gender === 'f' ? 'hold_bag_idle_01' : 'hold_bag_idle']
  for (const [index, name] of all.entries()) {
    const f = model(gender + '_' + name + '.max')
    const clip = f.animations[0]
    const mixer = new T.AnimationMixer(f)
    mixer.clipAction(clip).play()
    const bones = joint.map((j) => get(f, j))
    const rootPosition = (t) => {
      mixer.setTime(t)
      f.updateMatrixWorld(true)
      return bones[0].getWorldPosition(new T.Vector3()).multiplyScalar(0.01)
    }
    const duration = clip.duration
    const start = rootPosition(0),
      delta = rootPosition(duration - 0.00001).sub(start)
    const locomotion = index < 4 || index === 10
    const frames = locomotion
      ? 32
      : Math.min(index === 11 ? 72 : 145, Math.ceil(duration * (index === 4 ? 22 : 12)))
    const data = []
    for (let j = 0; j < frames; j++) {
      const root = rootPosition((j * duration) / frames)
      if (locomotion) root.addScaledVector(delta, -j / frames)
      data.push(...root.toArray().map((x) => Math.round(x * 18000)))
      for (let i = 0; i < joint.length; i++) {
        const b = bones[i]
        if (!b) throw Error(name + ' ' + joint[i])
        if (i === 0) b.getWorldQuaternion(q)
        else q.copy(b.quaternion)
        data.push(...q.toArray().map((x) => Math.round(x * 32767)))
      }
    }
    list.push({ name, duration, frames, step: delta.z, poses: pack(Int16Array.from(data)) })
    console.log(gender, name, frames, duration.toFixed(1), delta.z.toFixed(3))
  }
  clips.push(list)
}
const albedo = await sharp({ create: { width, height, channels: 4, background: '#00000000' } })
  .composite(atlas)
  .webp({ quality: 89, alphaQuality: 92, effort: 5, smartSubsample: true })
  .toBuffer()
writeFileSync(file('costume.webp'), albedo)
const header = JSON.stringify({ joint, rigs, models, clips }) + '\n'
const archive = gzipSync(Buffer.concat([Buffer.from(header), ...output]), { level: 9 })
writeFileSync(
  new URL('./pack.ts', import.meta.url),
  "// Generated by bake.mjs from the MIT-licensed Rocketbox assets.\nexport const meshData='" +
    archive.toString('base64') +
    "'\nexport const textile='" +
    albedo.toString('base64') +
    "'\n",
)
console.log('Bytes', archive.length, albedo.length)
