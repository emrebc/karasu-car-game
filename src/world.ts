import street184 from './map/street184.json'
import research from './map/yali-research.json'
import { surveyedBuilding, surveyedPlace } from './map/survey'
import { roadDetail } from './road-detail'
import { apronHeight } from './crosswalks'
import promenade from './promenade.json'
import { labelRoad } from './road-labels'
import { curbHeight, curbRide } from './curbs'
import { asphalt, normal, grass, pavers, beach, plaster, reliefFor } from './materials'
import { medianGrass } from './median-grass'
import { meadow } from './meadow'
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
  lanes?: number
  speedLimit?: number
  surface?: string
  sidewalk?: string
  sidewalkWidth?: number
  widthSource?: string
  widthEstimated?: boolean
  nominalWidth?: number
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
  levelsSource?: string
  wallColor?: string
  roofColor?: string
  wallMaterial?: string
  roofMaterial?: string
  roofShape?: string
  colorSource?: string
  roofColorSource?: string
  confirmation?: string
  heightSamples?: number
  roofSamples?: number
  zoneId?: number
  zone?: string
  addresses?: string[]
}
export type Place = {
  x: number
  z: number
  name: string
  kind: string
  approximate?: boolean
  warning?: string
  evidenceURL?: string
  confidence?: number
  buildingId?: number
  address?: string
  source?: string
}
export type MapFeature = {
  id: number
  kind: string
  points: Point[]
  name?: string
  surface?: string
  width?: number
  direction?: string
  roadId?: number
  bearing?: number
  crossing?: string
  sport?: string
}
type District = {
  features: MapFeature[]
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
  outside: Surface
  skyline: Building[]
  plaza: Surface
  pool: Surface
  parking: Surface
  paths: Surface
  channel: Surface
  pitch: Surface
  yard: Surface
  gravel: Surface
  ground: Surface
  grass: Surface
  sand: Surface
  road: Surface
  walk: Surface
  median: Surface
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
function surface(kind: 'sand' | 'paint', base: number, tone: number, contrast: number) {
  const canvas = document.createElement('canvas')
  const n = 512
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
  // Small exposed aggregate and irregularly chipped joints, fixed to the stone.
  const rng = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  for (let i = 0; i < 1600; i++) {
    const x = rng() * 1024,
      y = rng() * 32,
      width = rng() ** 3 * 1.6 + 0.34
    g.fillStyle = i % 3 ? '#352d2240' : '#f1e9d83f'
    g.fillRect(x, y, width, width * 0.8)
  }
  for (let i = 0; i < 8; i++) {
    const joint = i * 128
    for (let j = 0; j < 12; j++) {
      const x = joint + rng() * 4 - 2,
        y = rng() * 32
      g.fillStyle = '#342e2948'
      g.fillRect(x, y, 1 + rng() * 3, 1 + rng() * 2.2)
    }
  }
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
  strip(
    x: number,
    z: number,
    c: number,
    d: number,
    s: number,
    t: number,
    l: number,
    r: number,
    y = 0,
    endY = y,
  ) {
    const j = this.positions.length / 3
    for (const [a, b] of [
      [s, l],
      [s, r],
      [t, r],
      [t, l],
    ]) {
      const xx = x + c * a - d * b,
        zz = z + d * a + c * b
      this.positions.push(xx, a === s ? y : endY, zz)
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

// Rasterise just the inland boundary of the mapped beach, in metres.
// A metre-space height per column lets the soil shader extend the dry edge
// several metres, independently of the sea's animated high-water line.
function beachEdge([vertices, indices]: Surface) {
  const n = 8192
  const edge = new Float32Array(n).fill(-4096)
  for (let i = 0; i < indices.length; i++) {
    const p = indices[i] * 2,
      q = indices[i % 3 === 2 ? i - 2 : i + 1] * 2
    const [a, b] = vertices[p] < vertices[q] ? [p, q] : [q, p]
    const x = vertices[a],
      z = vertices[a + 1],
      dx = vertices[b] - x
    if (dx < 1e-6) continue
    for (let j = Math.ceil(x); j <= vertices[b]; j++) {
      const k = j + n / 2
      edge[k] = Math.max(edge[k], z + ((vertices[b + 1] - z) * (j - x)) / dx)
    }
  }
  const data = new T.DataTexture(edge, n, 1, T.RedFormat, T.FloatType)
  data.magFilter = data.minFilter = T.NearestFilter
  data.needsUpdate = true
  return data
}
export function createWorld(scene: T.Scene) {
  // The raw survey remains available to the GIS tools. Apply the recreational
  // shoreline consistently to map footprints, contact shadows and collisions.
  const removed = new Set(promenade.removed)
  const buildings = district.buildings.concat(street184 as Building[]).filter((b) => !removed.has(b.id ?? 0)).map(surveyedBuilding)
  const walk = promenade.walk as Surface,
    border = promenade.border as Surface
  const standard = (map: T.Texture, roughness: number, depth = 0) => {
    const profile = reliefFor(map)
    const strength = profile?.strength ?? 1
    return new T.MeshStandardMaterial({
      map,
      normalMap: profile?.relief ?? null,
      normalScale: new T.Vector2(strength, strength),
      roughness,
      metalness: 0,
      polygonOffset: !!depth,
      polygonOffsetFactor: -depth,
      polygonOffsetUnits: -depth,
    })
  }
  const ground = grass
  const soil = standard(ground, 0.97)
  soil.color.setRGB(0.87, 1.21, 0.85)
  plane(scene, baked.ground, -0.035, 4.6, soil, 'Yalı • toprak')
  const park = standard(ground, 0.91)
  park.color.setRGB(0.67, 1.18, 0.79)
  plane(scene, baked.median, curbHeight, 2.7, park, 'Yalı • sahil refüjü')
  plane(scene, baked.grass, -0.025, 3.4, park, 'Yalı • yeşil alan')
  const goldenSand = beach ?? surface('sand', 0xd4bc94, 23, 43)
  // Join the new strand to the existing sand in a single draw so the surf,
  // grain and edge shaders keep their original continuous world coordinates.
  const [oldXY, oldIdx] = baked.sand
  const sand: Surface = [
    oldXY.concat(promenade.sand[0]),
    oldIdx.concat(promenade.sand[1].map((i) => i + oldXY.length / 2)),
  ]
  const strand = standard(goldenSand, 0.97)
  if (beach) strand.color.setRGB(1.84, 1.88, 1.97)
  plane(scene, sand, -0.015, 9, strand, 'Karasu • kumsal')
  // The importer clips these land-use polygons around the road network.
  // Keep their skins below paths, foundations and raised paving.
  const mapped = (
    surfaceData: Surface | undefined,
    y: number,
    scale: number,
    name: string,
    base: T.Texture,
    roughness: number,
    tint: number,
  ) => {
    if (!surfaceData?.[1].length) return
    const m = standard(base, roughness)
    m.color.setHex(tint)
    plane(scene, surfaceData, y, scale, m, 'Yalı • ' + name)
  }
  const granite = surface('sand', 0xbfb7a7, 19, 44)
  const slabs = granite.image as HTMLCanvasElement
  const joints = slabs.getContext('2d')!
  joints.fillStyle = '#4b4b457d'
  for (let i = 0; i < 512; i += 32) {
    joints.fillRect(i, 0, 0.93, 512)
    joints.fillRect(0, i, 512, 0.93)
  }
  joints.fillStyle = '#575859a9'
  joints.fillRect(0, 0, 16, 512)
  joints.fillRect(0, 0, 512, 16)
  mapped(baked.plaza, 0.016, 8.4, 'sahil meydanı', granite, 0.77, 0xfffefa)
  plane(scene, promenade.lawns as Surface, 0.021, 3.4, standard(ground, 0.94), 'Yalı • yeşil alan')
  const beachDeck = new Batch(),
    playDeck = new Batch()
  for (const paths of [promenade.paths, promenade.playPaths]) {
    const access = paths === promenade.playPaths
    const width = access ? 1.12 : 0.88
    const decking = access ? playDeck : beachDeck
    for (const [x, z, u, v] of paths) {
      const span = Math.hypot(u - x, v - z)
      const section = (start: number, end: number, y: number, endY: number) => {
        decking.strip(x, z, (u - x) / span, (v - z) / span, start, end, -width, width, y, endY)
        decking.uv.splice(-8, 8, 0, start / 3.2, 1, start / 3.2, 1, end / 3.2, 0, end / 3.2)
      }
      if (access) {
        section(0, 1, curbHeight + 0.006, curbHeight + 0.006)
        section(1, 2.4, curbHeight + 0.006, 0.003)
        section(2.4, span - 1, 0.003, 0.003)
        section(span - 1, span, 0.003, 0.033)
      } else section(0, span, 0.003, 0.003)
    }
  }
  const planks = surface('sand', 0xba966d, 27, 58)
  const timber = (planks.image as HTMLCanvasElement).getContext('2d')!
  for (let i = 0; i < 16; i++) {
    const y = i * 32
    timber.fillStyle = 'rgba(83,45,23,' + (0.09 + 0.08 * Math.sin(i * 9)) + ')'
    timber.fillRect(0, y, 512, 32)
    timber.fillStyle = '#452f21'
    timber.fillRect(0, y, 512, 1.8)
    for (const x of [16, 496]) timber.fillRect(x, y + 15, 3, 3)
  }
  const plankMaterial = standard(planks, 0.79)
  plankMaterial.bumpMap = planks
  plankMaterial.bumpScale = 0.015
  beachDeck.add(scene, plankMaterial, 'Yalı • plaj geçişleri')
  // Contrasting edge boards guide the eye from the sidewalk to the play pad.
  const cedar = surface('sand', 0x9d643e, 32, 109)
  const boards = (cedar.image as HTMLCanvasElement).getContext('2d')!
  for (let i = 0; i < 16; i++) {
    boards.fillStyle = i % 2 ? '#532c1030' : '#ecb76b1c'
    boards.fillRect(0, i * 32, 512, 32)
    boards.fillStyle = '#452c20'
    boards.fillRect(0, i * 32, 512, 2.5)
  }
  for (const x of [0, 484]) {
    boards.fillStyle = '#37322e'
    boards.fillRect(x, 0, 28, 512)
    boards.fillStyle = '#e0b578'
    boards.fillRect(x + 4, 0, 20, 512)
    for (const y of [12, 500]) {
      boards.fillStyle = '#382d23'
      boards.fillRect(x + 11, y, 6, 6)
    }
  }
  const cedarMat = standard(cedar, 0.8)
  cedarMat.bumpMap = cedar
  cedarMat.bumpScale = 0.014
  playDeck.add(scene, cedarMat, 'Yalı • oyun alanı yolları')
  const paving = standard(reliefFor(pavers) ? pavers : granite, 0.82)
  if (paving.normalMap) paving.color.setRGB(1.45, 1.72, 2.0)
  else paving.bumpMap = granite
  paving.bumpScale = 0.015
  plane(scene, walk, curbHeight, paving.normalMap ? 3.65 : 9.6, paving, 'Yalı • sahil yürüyüş yolu')
  const trim = standard(paving.normalMap ? pavers : granite, 0.86)
  trim.color.setHex(trim.normalMap ? 0xe2ccbe : 0x987c66)
  plane(scene, border, curbHeight, trim.normalMap ? 2.45 : 4.8, trim, 'Yalı • yürüyüş yolu kenarı')
  const skirt = new Batch()
  const outer = new Map<string, [number, number]>()
  const [xy, indices] = border
  for (let i = 0; i < indices.length; i++) {
    const a = indices[i],
      b = indices[i % 3 === 2 ? i - 2 : i + 1],
      key = Math.min(a, b) + ',' + Math.max(a, b)
    if (outer.has(key)) outer.delete(key)
    else outer.set(key, [a, b])
  }
  for (const [a, b] of outer.values()) {
    const j = skirt.positions.length / 3
    for (const i of [a, b])
      skirt.positions.push(xy[i * 2], -0.05, xy[i * 2 + 1], xy[i * 2], curbHeight, xy[i * 2 + 1])
    skirt.uv.push(0, 0, 0, 0.16, 1, 0, 1, 0.16)
    skirt.indices.push(j, j + 1, j + 2, j + 2, j + 1, j + 3)
  }
  skirt.add(
    scene,
    new T.MeshStandardMaterial({ color: 0x8f8170, side: T.DoubleSide }),
    'Yalı • yürüyüş yolu kaplaması',
  )
  mapped(baked.yard, -0.021, 3.7, 'avlular', pavers, 0.88, 0xe4dbca)
  mapped(baked.pitch, -0.018, 2.74, 'spor sahası', grass, 0.88, 0x8fe6ac)
  mapped(
    promenade.apron as Surface,
    -0.017,
    5.3,
    'liman zemini',
    surface('sand', 0xaaa196, 52, 63),
    0.94,
    0xcec9bd,
  )
  mapped(baked.parking, -0.011, 3.27, 'otopark', asphalt, 0.81, 0xe8e7ea)
  mapped(baked.paths, -0.005, 2.15, 'patikalar', pavers, 0.87, 0xe4d6c2)
  mapped(baked.channel, -0.008, 5.64, 'kanal', surface('sand', 0x486a66, 12, 17), 0.34, 0xffffff)
  mapped(baked.pool, 0.018, 2.58, 'havuz', surface('sand', 0x35969b, 16, 21), 0.19, 0xffffff)
  roadDetail(scene, district.roads)
  const pavement = standard(asphalt, 0.65)
  if (!pavement.normalMap) {
    pavement.normalMap = normal
    pavement.normalScale.set(0.29, 0.29)
  }
  pavement.color.setRGB(0.91, 1.29, 1.65)
  // Share reflections and world-space road UVs across the district edge.
  plane(scene, baked.outside, -0.005, 3.6, pavement, 'Karasu • sınır ötesi yollar')
  plane(scene, baked.road, 0, 3.6, pavement, 'Yalı • asfalt')
  mapped(baked.gravel, 0.004, 2.8, 'stabilize', surface('sand', 0x938b79, 53, 99), 0.93, 0xffffff)
  const stones = standard(pavers, 0.9)
  stones.color.setRGB(1.06, 1.24, 1.42)
  if (!stones.normalMap) stones.bumpMap = pavers
  stones.bumpScale = 0.023
  plane(scene, baked.walk, curbHeight, 2.5, stones, 'Yalı • kaldırımlar')
  const concrete = surface('sand', 0xb0a690, 30, 44)
  const curbTop = standard(concrete, 0.85, 1)
  if (plaster) {
    curbTop.normalMap = plaster
    curbTop.normalScale.set(0.39, 0.39)
  }
  plane(scene, baked.curb, curbHeight, 1.1, curbTop, 'Yalı • bordür')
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
      rims.positions.push(x, -0.046, z, x, curbHeight, z, u, curbHeight, v, u, -0.046, v)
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
  const curbSide = kerbstones()
  rims.add(
    scene,
    new T.MeshStandardMaterial({
      map: curbSide,
      bumpMap: curbSide,
      bumpScale: 0.009,
      roughness: 0.89,
      side: T.DoubleSide,
    }),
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
    // Keep each 40 cm stripe on asphalt, with 8 cm clear of either ramp.
    const pairs = Math.floor((w - 0.6) / 0.81)
    let pitch = 0.81
    while (pitch > 0.6) {
      const reach = pairs * pitch + 0.2 + 0.08
      if (!apronHeight(x - d * reach, z + c * reach) && !apronHeight(x + d * reach, z - c * reach)) break
      pitch -= 0.01
    }
    for (let i = -pairs; i <= pairs; i++)
      edge.strip(x, z, c, d, -1.45, 1.45, i * pitch - 0.2, i * pitch + 0.2)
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
    drains.strip(x, z, c, d, -0.018, 0.729, w - 0.417, w - 0.389)
    drains.strip(x, z, c, d, -0.018, 0.729, w - 0.069, w - 0.042)
    drains.strip(x, z, c, d, -0.018, 0.729, w - 0.238, w - 0.224)
    for (let i = 0; i < 9; i++) drains.strip(x, z, c, d, 0.083 * i, 0.083 * i + 0.047, w - 0.389, w - 0.069)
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
  const verge = medianGrass(scene, baked.median)
  const field = meadow(
    scene,
    [
      baked.road,
      baked.outside,
      baked.walk,
      baked.curb,
      baked.median,
      baked.plaza,
      baked.paths,
      baked.gravel,
      baked.parking,
      baked.channel,
      baked.pool,
      baked.pitch,
      baked.yard,
      walk,
      border,
      sand,
      promenade.apron as Surface,
    ],
    buildings,
    district.coast,
  )
  return {
    ...district,
    roads: district.roads.map(labelRoad),
    buildings,
    places: district.places.filter((p) => !removed.has(p.buildingId ?? 0)).concat(research).map(surveyedPlace),
    harbourBuildings: district.buildings.filter((b) => b.zone === 'harbour' && removed.has(b.id ?? 0)),
    skyline: baked.skyline,
    updateGrass(x: number, z: number, enabled: boolean, t: number) {
      verge(x, z, enabled)
      field(x, z, enabled, t)
    },
    ride: curbRide(
      [
        [baked.curb, curbHeight],
        [baked.walk, curbHeight],
        [walk, curbHeight],
        [border, curbHeight],
        [baked.median, curbHeight],
        [baked.plaza, 0.016],
        [baked.gravel, 0.004],
      ],
      apronHeight,
    ),
    update: groundLight(
      scene,
      [...buildings, ...baked.skyline],
      baked.track,
      baked.rims,
      beachEdge(baked.sand),
      goldenSand,
    ),
  }
}
