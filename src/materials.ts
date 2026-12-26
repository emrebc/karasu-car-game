import * as T from 'three'
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js'
import { asset } from './asset'

const loader = new T.TextureLoader()
const tiles: T.Texture[] = []
const profiles = new WeakMap<T.Texture, { relief: T.Texture; strength: number }>()
export let bark: T.Texture,
  leaf: T.Texture,
  mask: T.Texture | null = null,
  asphalt: T.Texture,
  normal: T.Texture,
  grass: T.Texture,
  pavers: T.Texture
export let beach: T.Texture | undefined, plaster: T.Texture | undefined

function tile(tex: T.Texture, name: string, data = false) {
  tex.name = name
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.anisotropy = /^(asphalt|paving)/.test(name) ? 16 : 8
  tex.colorSpace = data ? T.NoColorSpace : T.SRGBColorSpace
  tiles.push(tex)
  return tex
}

async function jpg(name: string, data = false) {
  return tile(await loader.loadAsync(asset('materials/' + name + '.jpg')), name, data)
}

export function reliefFor(map: T.Texture) {
  return profiles.get(map)
}

// Only the material library, including mip levels. This is not total driver memory.
export function materialStats() {
  return tiles.map((t) => {
    const { width, height } = t.image as { width: number; height: number }
    const bytes =
      t instanceof T.CompressedTexture
        ? t.mipmaps.reduce((n, m) => n + m.data.byteLength, 0)
        : Math.floor((width * height * 4 * 4) / 3)
    return { name: t.name, width, format: t.format, bytes }
  })
}

const scans = {
  asphalt: 0.44,
  paving: 0.68,
  grass: 0.37,
  bark: 0.56,
  sand: 0.48,
}

async function loadScans(renderer: T.WebGLRenderer) {
  const ktx = new KTX2Loader().setWorkerLimit(2).detectSupport(renderer)
  const names = [...Object.keys(scans).flatMap((key) => [key, key + '-surface']), 'plaster-surface', 'leaves']
  try {
    // Finish every worker job before disposing the pool, also on partial failure.
    const results = await Promise.allSettled(
      names.map((name) => ktx.loadAsync(asset('materials/' + name + '.ktx2'))),
    )
    const failed = results.find((result) => result.status === 'rejected')
    if (failed) {
      for (const result of results) if (result.status === 'fulfilled') result.value.dispose()
      throw failed.reason
    }
    const library = new Map<string, T.Texture>()
    const compact =
      matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('compactTextures')
    for (const [index, result] of results.entries()) {
      if (result.status !== 'fulfilled') continue
      const name = names[index]
      const texture = result.value
      const dataMap = name.endsWith('-surface')
      const limit = Math.min(renderer.capabilities.maxTextureSize, compact ? (dataMap ? 1024 : 2048) : 4096)
      // Drop the largest levels before the first upload, preserving a complete chain.
      if (texture.image.width > limit) {
        texture.mipmaps = texture.mipmaps.filter((level) => level.width <= limit)
        const { width, height } = texture.mipmaps[0]
        texture.image = { width, height }
      }
      library.set(name, tile(texture, name, dataMap))
    }
    for (const [name, strength] of Object.entries(scans)) {
      profiles.set(library.get(name)!, { relief: library.get(name + '-surface')!, strength })
    }
    asphalt = library.get('asphalt')!
    normal = library.get('asphalt-surface')!
    pavers = library.get('paving')!
    grass = library.get('grass')!
    bark = library.get('bark')!
    beach = library.get('sand')
    plaster = library.get('plaster-surface')
    leaf = library.get('leaves')!
  } finally {
    ktx.dispose()
  }
}

export async function loadMaterials(renderer: T.WebGLRenderer) {
  const supported = [
    'WEBGL_compressed_texture_astc',
    'WEBGL_compressed_texture_etc',
    'WEBGL_compressed_texture_s3tc',
    'EXT_texture_compression_bptc',
  ].some((name) => renderer.extensions.has(name))
  if (supported && !new URLSearchParams(location.search).has('legacyTextures')) {
    try {
      await loadScans(renderer)
      return
    } catch (error) {
      console.warn('KTX2 kaplamaları yüklenemedi, temel kaplamalar kullanılacak.', error)
    }
  }
  ;[asphalt, normal, pavers, grass, bark, leaf, mask] = await Promise.all([
    jpg('worn_asphalt_Diffuse'),
    jpg('worn_asphalt_nor_gl', true),
    jpg('concrete_pavers_02_Diffuse'),
    jpg('grass_ground_Diffuse'),
    jpg('bark_platanus_Diffuse'),
    jpg('jacaranda_tree_leaves_diff'),
    jpg('jacaranda_tree_leaves_alpha', true),
  ])
}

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
