import { groundLight } from './ground-light'
import { asset } from './asset'
import * as T from 'three'

type Point = [number, number]
export type Road = {
  points: Point[]
  width: number
  name: string
  kind: string
  nameSource?: string
  oneway: boolean
  id: number
}
export type Building = {
  points: Point[]
  height: number
  id?: number
  name?: string
  kind?: string
  estimated?: boolean
  source?: string
  heightSource?: string
  levels?: number
  addresses?: string[]
}
export type Place = {
  x: number
  z: number
  name: string
  kind: string
  approximate?: boolean
  confidence?: number
  buildingId?: number
  address?: string
  source?: string
}
type District = {
  places: Place[]
  roads: Road[]
  buildings: Building[]
  coast: Point[]
  boundary: Point[]
  spawn: { x: number; z: number; yaw: number }
  snapshot: string
}
type Surface = [number[], number[]]
type Baked = {
  ground: Surface
  grass: Surface
  sand: Surface
  road: Surface
  walk: Surface
  curb: Surface
  rims: Point[][]
  edge: Point[][]
  dash: Point[][]
  track: [Point[], number][]
  crossings: [number, number, number, number][]
  drains: [number, number, number, number][]
  arrows: [number, number, number, number][]
}
async function load<T>(name: string): Promise<T> {
  const response = await fetch(asset('world/' + name + '.json'))
  if (!response.ok) throw Error('Harita yüklenemedi: ' + response.status)
  return response.json()
}
const [district, baked] = await Promise.all([load<District>('yali'), load<Baked>('surfaces')])

// Seeded aggregate, frost cracks, paving joints and granular shoulders. The same
// world-space UVs continue across junctions and changes of OSM way id.
function surface(
  kind: 'road' | 'ground' | 'walk' | 'sand' | 'paint',
  base: number,
  tone: number,
  contrast: number,
) {
  const canvas = document.createElement('canvas')
  const n = kind === 'road' ? 1024 : 512
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')!
  const img = ctx.createImageData(n, n),
    px = img.data
  let seed = 99345
  const random = () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
  const rgb = [base >> 16, (base >> 8) & 255, base & 255]
  const field = (size: number) => {
    const values = Float32Array.from({ length: size * size }, () => random() - 0.5)
    const at = (x: number, y: number) => values[(y % size) * size + (x % size)]
    return (x: number, y: number) => {
      x *= size / n
      y *= size / n
      const i = x | 0,
        j = y | 0,
        u = x - i,
        v = y - j
      return (
        (at(i, j) * (1 - u) + at(i + 1, j) * u) * (1 - v) +
        (at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u) * v
      )
    }
  }
  const large = field(6),
    medium = field(21),
    small = field(92)
  for (let y = 0, i = 0; y < n; y++)
    for (let x = 0; x < n; x++, i += 4) {
      const k = (large(x, y) + medium(x, y) * 0.72 + small(x, y) * 0.55) * tone + (random() - 0.5) * contrast
      for (let c = 0; c < 3; c++) px[i + c] = rgb[c] + k
      px[i + 3] = 255
    }
  ctx.putImageData(img, 0, 0)
  if (kind === 'road') {
    ctx.lineCap = 'round'
    for (let i = 0; i < 18; i++) {
      let x = random() * n,
        y = random() * n,
        a = random() * Math.PI * 2
      ctx.beginPath()
      ctx.moveTo(x, y)
      for (let j = 0; j < 8 + random() * 24; j++) {
        a += random() - 0.5
        x += Math.cos(a) * (random() * 15 + 2)
        y += Math.sin(a) * (random() * 15 + 2)
        ctx.lineTo(x, y)
      }
      ctx.lineWidth = random() * 2 + 0.4
      ctx.strokeStyle = '#211d1a72'
      ctx.stroke()
    }
  }
  if (kind === 'ground') {
    // Thin bristles break up the verge at a grazing angle.
    for (let i = 0; i < 23000; i++) {
      const x = random() * n,
        y = random() * n
      ctx.fillStyle = i % 2 ? '#d1c47456' : '#39492a87'
      ctx.fillRect(x, y, 0.36 + random() * 0.72, 0.45 + random() * 1.72)
    }
  }
  if (kind === 'walk') {
    for (let y = 0; y < n; y += 32)
      for (let x = -32 * ((y / 32) % 2); x < n; x += 64) {
        ctx.strokeStyle = 'rgba(45,33,17,.3)'
        ctx.lineWidth = 1.9
        ctx.strokeRect(x, y, 64, 32)
        ctx.fillStyle = 'rgba(255,240,210,.28)'
        ctx.fillRect(x + 1, y + 1, 62, 1)
        ctx.fillStyle = 'rgba(73,53,24,' + random() * 0.11 + ')'
        ctx.fillRect(x + 1, y + 1, 62, 30)
      }
  }
  if (kind === 'paint') {
    // Broken paint at aggregate scale and small flakes worn away by traffic.
    for (let i = 0; i < 9500; i++) {
      const x = random() * n,
        y = random() * n,
        size = random() ** 5 * 4 + 0.3
      ctx.fillStyle = 'rgba(35,36,38,' + (0.4 + random() * 0.55) + ')'
      ctx.fillRect(x, y, size, size * (0.5 + random()))
    }
  }
  const tex = new T.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = T.RepeatWrapping
  tex.colorSpace = T.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

// One UV repeat covers eight concrete stones. The bottom edge fades into
// the shadowed gutter for a continuous contact line along irregular corners.
function kerbstones() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 32
  const g = canvas.getContext('2d')!
  const pixels = g.createImageData(1024, 32)
  const tones = [134, 148, 124, 142, 140, 135, 142, 157]
  let seed = 455
  for (let x = 0; x < 1024; x++)
    for (let y = 0; y < 32; y++) {
      const j = (x + y * 1024) * 4,
        local = x % 128
      const grain = ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 24) - 127
      let c = tones[x >> 7] + grain * 0.12
      if (local <= 1) c *= 0.54
      if (local === 2 || local === 127) c += 16
      c *= 0.55 + 0.45 * Math.min(y / 10, 1)
      if (y > 29) c += 22
      pixels.data.set([c + 5, c, c - 10, 255], j)
    }
  g.putImageData(pixels, 0, 0)
  const texture = new T.CanvasTexture(canvas)
  texture.wrapS = T.RepeatWrapping
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

function mesh(
  scene: T.Scene,
  vertices: number[],
  uvs: number[],
  indices: number[],
  mat: T.Material,
  name: string,
) {
  if (!indices.length) return
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2))
  g.setIndex(indices)
  g.computeVertexNormals()
  const m = new T.Mesh(g, mat)
  m.name = name
  m.receiveShadow = true
  scene.add(m)
}

function plane(scene: T.Scene, data: Surface, y: number, scale: number, mat: T.Material, name: string) {
  const [coords, idx] = data,
    vertices: number[] = [],
    uvs: number[] = [],
    indices: number[] = []
  for (let i = 0; i < coords.length; i += 2) {
    vertices.push(coords[i], y, coords[i + 1])
    uvs.push(coords[i] / scale, coords[i + 1] / scale)
  }
  for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 2,
      b = idx[i + 1] * 2,
      c = idx[i + 2] * 2
    if (
      (coords[b] - coords[a]) * (coords[c + 1] - coords[a + 1]) >
      (coords[c] - coords[a]) * (coords[b + 1] - coords[a + 1])
    )
      indices.push(idx[i], idx[i + 2], idx[i + 1])
    else indices.push(idx[i], idx[i + 1], idx[i + 2])
  }
  mesh(scene, vertices, uvs, indices, mat, name)
}

class Batch {
  positions: number[] = []
  uv: number[] = []
  indices: number[] = []
  // Local longitudinal span [s,t] and lateral span [l,r] in the street frame.
  strip(x: number, z: number, c: number, d: number, s: number, t: number, l: number, r: number, y = 0) {
    const j = this.positions.length / 3
    for (const [a, b] of [
      [s, l],
      [s, r],
      [t, r],
      [t, l],
    ]) {
      const xx = x + c * a - d * b,
        zz = z + d * a + c * b
      this.positions.push(xx, y, zz)
      this.uv.push(xx / 4, zz / 4)
    }
    this.indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
  }
  path(points: Point[], width: number, period = 0, offset = 0) {
    let distance = 0
    for (let i = 1; i < points.length; i++) {
      const [x, z] = points[i - 1],
        [u, v] = points[i]
      const length = Math.hypot(u - x, v - z)
      if (length < 0.001) continue
      const c = (u - x) / length,
        d = (v - z) / length
      const fill = (a: number, b: number) =>
        this.strip(x, z, c, d, a, b, offset - width / 2, offset + width / 2)
      if (period) {
        for (let s = -(distance % period); s < length; s += period)
          if (s + period * 0.43 > 0) fill(Math.max(0, s), Math.min(length, s + period * 0.43))
      } else fill(0, length)
      distance += length
    }
  }
  add(scene: T.Scene, mat: T.Material, name: string) {
    mesh(scene, this.positions, this.uv, this.indices, mat, name)
  }
}

export function createWorld(scene: T.Scene) {
  const standard = (map: T.Texture, roughness: number, depth = 0) =>
    new T.MeshStandardMaterial({
      map,
      roughness,
      metalness: 0,
      polygonOffset: !!depth,
      polygonOffsetFactor: -depth,
      polygonOffsetUnits: -depth,
    })
  const ground = surface('ground', 0x79734c, 46, 72)
  plane(scene, baked.ground, -0.035, 32, standard(ground, 0.97), 'Yalı • toprak')
  const park = standard(ground, 0.91)
  park.color.set(0x9ede86)
  plane(scene, baked.grass, -0.025, 15, park, 'Yalı • yeşil alan')
  plane(scene, baked.sand, -0.015, 9, standard(surface('sand', 0xd4bc94, 23, 43), 0.97), 'Karasu • kumsal')
  const asphalt = surface('road', 0x514f4d, 17, 40)
  const pavement = standard(asphalt, 0.65)
  pavement.bumpMap = asphalt
  pavement.bumpScale = 0.022
  plane(scene, baked.road, 0, 10, pavement, 'Yalı • asfalt')
  const stones = surface('walk', 0x978f81, 33, 55)
  plane(scene, baked.walk, 0.115, 4.8, standard(stones, 0.91), 'Yalı • kaldırımlar')
  const concrete = surface('sand', 0xb0a690, 30, 44)
  plane(scene, baked.curb, 0.115, 1.1, standard(concrete, 0.85, 1), 'Yalı • bordür')
  const rims = new Batch(),
    edge = new Batch(),
    drains = new Batch(),
    gutters = new Batch()
  let distance = 0
  for (const path of baked.rims)
    for (let i = 1; i < path.length; i++) {
      const [x, z] = path[i - 1],
        [u, v] = path[i],
        j = rims.positions.length / 3
      rims.positions.push(x, -0.015, z, x, 0.115, z, u, 0.115, v, u, -0.015, v)
      const length = Math.hypot(u - x, v - z)
      const a = distance / 6.4,
        b = (distance += length) / 6.4
      rims.uv.push(a, 1, a, 0, b, 0, b, 1)
      rims.indices.push(j, j + 1, j + 2, j, j + 2, j + 3)
      if (length > 0.01) {
        const dx = (u - x) / length,
          dz = (v - z) / length
        gutters.strip(x, z, dx, dz, 0, length, -0.39, 0.39)
        gutters.uv.splice(-8, 8, a, 0, a, 1, b, 1, b, 0)
      }
    }
  rims.add(
    scene,
    new T.MeshStandardMaterial({ map: kerbstones(), side: T.DoubleSide }),
    'Yalı • bordür yanları',
  )
  const shadow = document.createElement('canvas')
  shadow.width = 2
  shadow.height = 64
  const ctx = shadow.getContext('2d')!,
    grad = ctx.createLinearGradient(0, 0, 0, 64)
  for (const stop of [0, 0.24, 0.4, 0.48, 0.5, 0.52, 0.6, 0.76, 1]) {
    grad.addColorStop(stop, 'rgba(25,19,14,' + 0.75 * Math.pow(1 - Math.abs(2 * stop - 1), 4) + ')')
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 2, 64)
  const shade = new T.CanvasTexture(shadow)
  shade.wrapS = T.RepeatWrapping
  gutters.add(
    scene,
    new T.MeshBasicMaterial({
      map: shade,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    'Yalı • yağmur olukları',
  )
  for (const line of baked.edge) edge.path(line, 0.12)
  for (const line of baked.dash) edge.path(line, 0.135, 8)
  for (const [x, z, a, w] of baked.crossings) {
    const c = Math.cos(a),
      d = Math.sin(a)
    for (let i = -Math.floor((w - 0.6) / 0.81); i <= Math.floor((w - 0.6) / 0.81); i++)
      edge.strip(x, z, c, d, -1.45, 1.45, i * 0.81 - 0.2, i * 0.81 + 0.2)
  }
  for (const [x, z, a, w] of baked.arrows) {
    const c = Math.cos(a),
      d = Math.sin(a)
    for (const lane of [-w / 2, w / 2]) {
      edge.strip(x, z, c, d, -2.15, 0.5, lane - 0.096, lane + 0.096)
      const j = edge.positions.length / 3
      for (const [f, l] of [
        [0.5, 0],
        [0.12, -0.6],
        [2.15, 0],
        [0.12, 0.6],
      ]) {
        const u = x + f * c - (lane + l) * d,
          v = z + f * d + (lane + l) * c
        edge.positions.push(u, 0, v)
        edge.uv.push(u / 4, v / 4)
      }
      edge.indices.push(j, j + 2, j + 1, j, j + 3, j + 2)
    }
  }
  for (const [x, z, a, w] of baked.drains) {
    const c = Math.cos(a),
      d = Math.sin(a)
    for (let i = 0; i < 8; i++) drains.strip(x, z, c, d, 0.09 * i, 0.09 * i + 0.058, w - 0.38, w - 0.065)
  }
  edge.add(scene, standard(surface('paint', 0xada99c, 76, 99), 0.82, 2), 'Yalı • şeritler')
  drains.add(
    scene,
    new T.MeshStandardMaterial({
      color: 0x181b20,
      metalness: 0.47,
      roughness: 0.7,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    }),
    'Yalı • mazgallar',
  )
  return {
    ...district,
    buildings: [...district.buildings],
    update: groundLight(scene, district.buildings, baked.track, baked.rims),
  }
}
