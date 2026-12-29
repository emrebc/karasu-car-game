import * as T from 'three'
import { meshData, textile } from './pack.ts'
type Span = [number, number]
type Header = {
  joint: string[]
  rigs: { parent: number; local: number[]; bind: number[] }[][]
  clips: { name: string; step: number; frames: number; duration: number; poses: Span }[][]
  models: {
    id: string
    levels: { table: Span; indices: Span }[]
    position: Span
    normals: Span
    uv: Span
    skin: Span
  }[]
}
function blob(s: string, type: string) {
  const raw = atob(s)
  const bytes = new Uint8Array(raw.length)
  for (let j = 0; j < raw.length; j++) bytes[j] = raw.charCodeAt(j)
  return new Blob([bytes], { type })
}
async function parse() {
  const data = await new Response(
    blob(meshData, 'application/gzip').stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer()
  const end = new Uint8Array(data).indexOf(10)
  const h: Header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 0, end)))
  const base = end + 1
  const wide = ([i, n]: Span) => data.slice(base + i, base + i + 2 * n)
  const bytes = ([i, n]: Span) => new Uint8Array(data, base + i, n)
  const stride = h.joint.length * 4 + 3
  const models = h.models.map((m) => {
    const position = new Int16Array(wide(m.position))
    const normals = new Int8Array(data, base + m.normals[0], m.normals[1])
    const uv = new Uint16Array(wide(m.uv))
    const skin = bytes(m.skin)
    return m.levels.map((l) => {
      const index = new Uint16Array(wide(l.indices)),
        table = new Uint16Array(wide(l.table))
      const count = table.length
      const p = new Float32Array(6 * count),
        tex = new Float32Array(2 * count),
        weight = new Float32Array(5 * count)
      for (let k = 0; k < count; k++) {
        const i = table[k]
        for (let j = 0; j < 3; j++) {
          p[6 * k + j] = position[3 * i + j] / 16000
          p[6 * k + j + 3] = normals[3 * i + j] / 127
        }
        tex[2 * k] = uv[2 * i] / 65535
        tex[2 * k + 1] = uv[2 * i + 1] / 65535
        weight[5 * k] = skin[5 * i] * 16
        weight[5 * k + 1] = skin[5 * i + 1] * 16
        weight[5 * k + 2] = skin[5 * i + 2] / 255
        weight[5 * k + 3] = skin[5 * i + 3]
        weight[5 * k + 4] = skin[5 * i + 4] / 255
      }
      return { index, count, p, tex, weight }
    })
  })
  const rigs = h.rigs.map((r) =>
    r.map((b) => ({
      parent: b.parent,
      local: new T.Vector3().fromArray(b.local),
      bind: new T.Matrix4().fromArray(b.bind),
    })),
  )
  const clips = h.clips.map((cs) =>
    cs.map((c) => ({
      ...c,
      poses: Float32Array.from(new Int16Array(wide(c.poses)), (v, i) => v / (i % stride < 3 ? 18000 : 32767)),
    })),
  )
  return { joint: h.joint, models, rigs, clips, stride }
}
async function atlas() {
  if (typeof createImageBitmap === 'undefined') return null
  const img = await createImageBitmap(blob(textile, 'image/webp'), {
    premultiplyAlpha: 'none',
    imageOrientation: 'none',
    colorSpaceConversion: 'none',
  })
  const map = new T.Texture(img)
  map.flipY = false
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  map.name = 'Kıyı · yüzler ve giysiler'
  map.needsUpdate = true
  return map
}
export const [library, map] = await Promise.all([parse(), atlas()])
