import * as T from 'three'
import { asset } from './asset'

const loader = new T.TextureLoader()
async function load(name: string, data = false) {
  const tex = await loader.loadAsync(asset('materials/' + name + '.jpg'))
  tex.name = name
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = 8
  if (!data) tex.colorSpace = T.SRGBColorSpace
  return tex
}
export const [bark, leaf, mask, asphalt, normal, grass, pavers] = await Promise.all([
  load('bark_platanus_Diffuse'),
  load('jacaranda_tree_leaves_diff'),
  load('jacaranda_tree_leaves_alpha', true),
  load('worn_asphalt_Diffuse'),
  load('worn_asphalt_nor_gl', true),
  load('grass_ground_Diffuse'),
  load('concrete_pavers_02_Diffuse'),
])

// Shared non-colour map. The three quite different scales are sampled in
// world space, so an intersection never shows a change of texture phase.
function surfaceWear() {
  const side = 256
  const bytes = new Uint8Array(side * side * 4)
  const fields = new Float32Array(side * side)
  let seed = 5759
  const value = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) | 0) >>> 0) / 4294967296
  const smooth = (x: number) => x * x * (3 - 2 * x)
  const mix = (a: number, b: number, t: number) => a + (b - a) * t
  const byte = (v: number) => Math.min(255, Math.max(0, Math.round(255 * v)))
  for (let channel = 0; channel < 3; channel++) {
    fields.fill(0)
    let gain = 1,
      sum = 0
    for (let n = [5, 13, 65][channel]; n <= side; n *= 2) {
      const layer = Float32Array.from({ length: n * n }, value)
      const at = (x: number, y: number) => layer[(y % n) * n + (x % n)]
      sum += gain
      for (let i = 0; i < side * side; i++) {
        const x = ((i % side) * n) / side,
          y = (Math.floor(i / side) * n) / side
        const u = Math.floor(x),
          v = Math.floor(y)
        const a = smooth(x - u),
          b = smooth(y - v)
        fields[i] += gain * mix(mix(at(u, v), at(u + 1, v), a), mix(at(u, v + 1), at(u + 1, v + 1), a), b)
      }
      gain *= 0.66
    }
    for (let i = 0; i < side * side; i++) {
      bytes[4 * i + channel] = byte(0.5 + (fields[i] / sum - 0.5) * 1.35)
      bytes[4 * i + 3] = 255
    }
  }
  const map = new T.DataTexture(bytes, side, side)
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.generateMipmaps = true
  map.minFilter = T.LinearMipmapLinearFilter
  map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}
export const wear = surfaceWear()
