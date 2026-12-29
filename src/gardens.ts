import { fadeAtDistance } from './stream-fade.ts'
import * as T from 'three'
import { leaf, mask } from './materials'
import { wallClearance, type StreetSegment } from './city-siting'
import type { Building, createWorld } from './world'
import type { CityPlant } from './city'

type World = ReturnType<typeof createWorld>
type Point = [number, number]
type Bed = { x: number; z: number; tx: number; tz: number; w: number; d: number; style: number; seed: number }

// Inferred beds, not surveyed parcel boundaries. Only use the first row of
// homes facing Karadeniz Caddesi. Keep the central approach and corners open.
function plots(world: World, roadside: Building[], roots: readonly CityPlant[]) {
  const beds: Bed[] = []
  const obstacles: Building[] = []
  const avenue: StreetSegment[] = []
  const blocks = new Map<number, StreetSegment[]>()
  const key = (x: number, z: number) => Math.floor(x / 40) + Math.floor(z / 40) * 4096
  function line([x, z]: Point, [u, v]: Point, clearance: number, boulevard = false) {
    const dx = u - x,
      dz = v - z,
      inv = 1 / Math.max(0.000001, dx * dx + dz * dz)
    const s = { x, z, dx, dz, inv, clearance, boulevard }
    if (boulevard) avenue.push(s)
    const m = clearance + 7
    for (let a = Math.floor((Math.min(x, u) - m) / 40); a <= Math.floor((Math.max(x, u) + m) / 40); a++)
      for (let b = Math.floor((Math.min(z, v) - m) / 40); b <= Math.floor((Math.max(z, v) + m) / 40); b++) {
        const k = a + b * 4096
        if (!blocks.has(k)) blocks.set(k, [])
        blocks.get(k)!.push(s)
      }
  }
  function ring(points: Point[], margin: number) {
    points.forEach((p, i) => line(p, points[(i + 1) % points.length], margin))
  }
  for (const r of world.roads) {
    const coastal = r.name.includes('Karadeniz Caddesi')
    const margin = r.width * 0.5 + (r.sidewalkWidth ?? (coastal ? 2.4 : 1.4)) + 0.26
    for (let i = 1; i < r.points.length; i++) line(r.points[i - 1], r.points[i], margin, coastal)
  }
  for (const b of world.buildings) ring(b.points, 1.24)
  for (const b of roadside) ring(b.points, 0.38)
  for (const { x, z, kind } of roots) line([x, z], [x, z], kind === 'tree' ? 1.17 : 0.94)
  for (const f of world.features) {
    const path = [
      'footway',
      'path',
      'steps',
      'track',
      'cycleway',
      'footbridge',
      'crossing_path',
      'fence',
    ].includes(f.kind)
    if (path)
      for (let i = 1; i < f.points.length; i++)
        line(f.points[i - 1], f.points[i], (f.width ?? 1.8) * 0.5 + 0.24)
    else ring(f.points, 0.45)
  }
  const commercial = new Set(world.places.filter((p) => p.buildingId).map((p) => p.buildingId))
  for (const house of world.buildings) {
    if (
      (house.kind && !['house', 'apartments'].includes(house.kind)) ||
      (house.zone && house.zone !== 'residential') ||
      commercial.has(house.id) ||
      house.height < 3
    )
      continue
    const ring = house.points
    const area = ring.reduce(
      (s, [x, z], i) => s + x * ring[(i + 1) % ring.length][1] - z * ring[(i + 1) % ring.length][0],
      0,
    )
    const pts = area > 0 ? [...ring].reverse() : ring
    for (let i = 0; i < pts.length; i++) {
      const [x, z] = pts[i],
        [u, v] = pts[(i + 1) % pts.length]
      const width = Math.hypot(u - x, v - z)
      if (width < 7.6 || width > 48 || u >= x) continue
      const tx = (u - x) / width,
        tz = (v - z) / width
      const point = (a: number, d: number): Point => [x + a * tx - d * tz, z + a * tz + d * tx]
      const [mx, mz] = point(width * 0.5, 0)
      let space = 15
      for (const road of avenue) {
        const t = Math.max(0, Math.min(1, ((mx - road.x) * road.dx + (mz - road.z) * road.dz) * road.inv))
        const dx = road.x + road.dx * t - mx,
          dz = road.z + road.dz * t - mz
        const dist = Math.sqrt(dx * dx + dz * dz)
        const facing = tx * dz - tz * dx
        if (facing > 0.9 * dist) space = Math.min(space, ((dist - road.clearance) * dist) / facing)
      }
      if (space < 2.55 || space >= 15) continue
      const seed = Math.abs(Math.imul(house.id ?? Math.floor(mx), 2654435761))
      const style = seed % 5
      // Even bay counts put the entrance half a bay off-centre. Reserve
      // every possible door position across the three residential styles.
      const gate = Math.min(
        ...[3.18, 3.4, 3.72].map((spacing) => {
          const bays = Math.round(width / spacing)
          return ((Math.floor((bays - 1) / 2) + 0.5) * width) / bays
        }),
      )
      for (const side of [0, 1]) {
        // Keep the stone border inside the new side walls. For shallow
        // parcels try a narrower bed behind the fence before omitting it.
        bedSize: for (const factor of [1, 0.76, 0.52, 0.39]) {
          // Preserve adjacent vehicle access for broad residential plots.
          const reserve = side && width >= 11.7 && Math.abs(house.id ?? 0) % 4 !== 0 ? 4.48 : 0
          const w = Math.min(6.1, (side ? width * 0.5 - reserve : gate) - 2.78) * factor
          if (w < 1.82) break
          const d = Math.min(1.96, w - 0.12, (space - 1.56) * 0.87, 1.96 * factor)
          const a = side ? width - 1.33 - w / 2 : 1.33 + w / 2
          for (let setback = Math.min(7.49, space - 1.28) - d / 2; setback > 1.35 + d / 2; setback -= 0.38) {
            const [cx, cz] = point(a, setback)
            const blockers = blocks.get(key(cx, cz)) ?? []
            const ends = [a - (w - d) * 0.5, a + (w - d) * 0.5]
            // Circumscribe the full bed with a capsule, including the border.
            if (wallClearance(point(ends[0], setback), point(ends[1], setback), blockers) < d * 0.5 + 0.09)
              continue
            // Reject hidden courtyards, crossed fences and offset approaches.
            if (wallClearance(point(a, 1.32), point(a, setback), blockers) < 0.05) continue
            const outline = border(w, d, style, 0).map(([along, depth]) => point(a + along, setback + depth))
            beds.push({ x: cx, z: cz, tx, tz, w, d, style, seed: seed + side * 139 })
            obstacles.push({ kind: 'prop', height: themes[style][3], points: outline })
            line(point(ends[0], setback), point(ends[1], setback), d * 0.5 + 0.42)
            break bedSize
          }
        }
      }
    }
  }
  return { beds, obstacles }
}

// Use precisely the same rim for collision and rendering.
function border(w: number, d: number, style: number, inset: number) {
  const half = (w - d) * 0.5
  const r = d * 0.5 - inset
  const taper = style === 0 ? 0.87 : style === 4 ? 0.81 : 1
  const corners = style === 2 || style === 3 ? 2 : 8
  const ring: Point[] = []
  for (const side of [-1, 1])
    for (let k = 0; k <= corners; k++) {
      const a = (k / corners - 0.5) * Math.PI
      ring.push([side * (half + r * Math.cos(a) * taper), side * r * Math.sin(a)])
    }
  return ring
}

class Batch {
  p: number[] = []
  c: number[] = []
  uv: number[] = []
  idx: number[] = []
  vertex(p: T.Vector3, c: T.Color, u = 0, v = 0) {
    this.p.push(...p.toArray())
    this.c.push(c.r, c.g, c.b)
    this.uv.push(u, v)
    return this.p.length / 3 - 1
  }
  quad(a: number, b: number, c: number, d: number) {
    this.idx.push(a, b, c, c, d, a)
  }
  finish(material: T.MeshStandardMaterial) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.p, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.c, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const mesh = new T.Mesh(g, material)
    mesh.name = 'Yalı • sahil bahçeleri'
    mesh.receiveShadow = mesh.castShadow = true
    return mesh
  }
}
const tau = 2 * Math.PI
const themes = [
  // Stone, foliage, blossom, border height in metres.
  [0xb98265, 0x477345, 0xdf4870, 0.33],
  [0xd8c9ab, 0x5d7645, 0xaca0f3, 0.25],
  [0x918476, 0x376451, 0xf7ecca, 0.41],
  [0xbeb19d, 0x567430, 0xebae35, 0.23],
  [0x98654d, 0x59682e, 0xec929e, 0.37],
]
function plant(b: Bed, solid: Batch, canopy: Batch) {
  const { x, z, tx, tz, w, d, style } = b
  let seed = b.seed
  const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const at = (a: number, y: number, v: number) => new T.Vector3(x + tx * a - tz * v, y, z + tz * a + tx * v)
  const [stone, green, flower, top] = themes[style]
  const tint = (c: number, f: number) => new T.Color(c).multiplyScalar(f)
  const rim = style === 1 || style === 4 ? 0.108 : 0.078
  // Curved coping with a recessed bed, earth and a shaded plinth.
  const perimeter = (inset: number, y: number, col: number, light: number) =>
    border(w, d, style, inset).map(([a, v]) =>
      solid.vertex(at(a, y, v), tint(col, light * (0.9 + rand() * 0.2))),
    )
  const base = perimeter(0.025, -0.05, stone, 0.2)
  const lip = perimeter(0.022, top - 0.064, stone, 0.81)
  const cap = perimeter(0, top - 0.057, stone, 0.57)
  const edge = perimeter(0.008, top, stone, 1.2)
  const inside = perimeter(rim, top, stone, 1.1)
  const soil = perimeter(rim, top - 0.043, 0x594031, 0.68)
  const center = solid.vertex(at(0, top - 0.043, 0), tint(0x412b20, 0.58))
  const contours = [base, lip, cap, edge, inside, soil]
  for (let i = 0; i < base.length; i++) {
    const j = (i + 1) % base.length
    for (let k = 1; k < contours.length; k++) {
      const l = contours[k - 1],
        h = contours[k]
      solid.quad(l[i], h[i], h[j], l[j])
    }
    solid.idx.push(center, soil[j], soil[i])
  }
  // Radial whorls of textured stems around an occluded core. The same
  // plant varies from a compact mound to a slender evergreen.
  function shrub(a: number, v: number, r: number, h: number, flowering: boolean) {
    const bottom = top - 0.047
    const column = h > 1.2
    const count = column ? 64 : 34
    for (let i = 0; i < count; i++) {
      const f = i / count,
        angle = i * 2.39996 + rand() * 0.42
      const cos = Math.cos(angle),
        sin = Math.sin(angle)
      const span = r * (0.77 + 0.23 * rand()) * (column ? 1 - 0.75 * f : Math.sqrt(1 - f * f))
      const length = r * (0.23 + 0.28 * rand())
      const y = bottom + f * h * 0.82
      const offset = column ? 0.15 : 0.06
      const tone = tint(column ? 0x95b6b4 : 0xd8ecbb, (0.72 + 1.44 * f) * (0.84 + 0.59 * rand()))
      const branch = canopy.p.length / 3
      for (const end of [0, 1])
        for (const s of [-1, 1]) {
          const cross = s * length
          const reach = span * (end || offset)
          const point = at(
            a + cos * reach - sin * cross,
            y + end * h * (column ? 0.18 : 0.22) + cross * 0.41,
            v + sin * reach + cos * cross,
          )
          canopy.vertex(
            point,
            tone.clone().multiplyScalar(end ? 1 : 0.48),
            0.149 + 0.847 * end,
            0.738 + s * 0.253,
          )
        }
      canopy.quad(branch, branch + 1, branch + 3, branch + 2)
    }
    // Bent stems, slender blades and clustered four-petal flower heads.
    const spikes = style === 1 || style === 3
    const n = flowering ? 16 : 9
    for (let i = 0; i < n; i++) {
      const angle = i * 2.39996
      const x = Math.cos(angle) * r * Math.sqrt(i / n),
        z = Math.sin(angle) * r * Math.sqrt(i / n)
      const y = bottom + h * (0.66 + 0.35 * rand() - (0.18 * i) / n)
      const unit = tint(green, 0.69 + rand() * 0.83)
      const foot = solid.vertex(at(a, bottom, v), tint(green, 0.22))
      const l = solid.vertex(at(a + x * 0.7 - 0.045, y - h * 0.23, v + z * 0.73), unit)
      const m = solid.vertex(at(a + x * 0.7 + 0.045, y - h * 0.23, v + z * 0.73), unit)
      const tip = solid.vertex(at(a + x, y, v + z), unit)
      solid.idx.push(foot, l, m, m, l, tip)
      if (!flowering || y < top + 0.08) continue
      const radius = (spikes ? 0.025 : 0.042) * (0.63 + 0.76 * rand())
      const pigment = tint(flower, 0.66 + 0.71 * rand())
      const crown = solid.vertex(at(a + x, y + radius * (spikes ? 4 : 1), v + z), pigment)
      for (let j = 0; j < 4; j++) {
        const theta = (j * Math.PI) / 2 + angle
        const petal = (angle: number, dy: number) =>
          solid.vertex(
            at(a + x + Math.cos(angle) * radius, y + dy, v + z + Math.sin(angle) * radius),
            pigment,
          )
        const p = petal(theta - 0.71, 0),
          q = petal(theta, 0.02),
          s = petal(theta + 0.71, 0)
        solid.quad(crown, p, q, s)
      }
    }
  }
  const r = Math.min(0.53, (d * 0.5 - rim) * 0.89)
  const count = Math.max(2, Math.round(w / (r * 1.68)))
  const span = w / count
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) * span - w * 0.5 + (rand() - 0.5) * 0.12
    const tall = style === 2 ? i === 0 || i === count - 1 : style === 4 && i === Math.floor(count / 2)
    const h = tall ? 1.54 + rand() * 0.62 : (0.54 + rand() * 0.37) * (style === 3 ? 0.7 : 1)
    shrub(a, -d * (0.06 + 0.12 * rand()), r * (0.81 + 0.22 * rand()), h, !tall && style !== 1 && i % 3 !== 0)
    shrub(
      a + (0.5 - rand()) * 0.24,
      d * (0.18 + 0.07 * rand()),
      Math.min(r * 0.7, 0.32),
      0.25 + rand() * 0.24,
      true,
    )
  }
}

export function createGardens(
  scene: T.Scene,
  world: World,
  roadside: Building[] = [],
  roots: readonly CityPlant[] = [],
  planting: [number, number, number][] = [],
) {
  const { beds, obstacles } = plots(world, roadside, roots)
  for (const [i, [x, z, yaw]] of planting.entries()) {
    const tx = Math.cos(yaw),
      tz = -Math.sin(yaw),
      w = 6.6,
      d = 2.05,
      style = [0, 1, 3][i % 3]
    beds.push({ x, z, tx, tz, w, d, style, seed: i * 151 + 471 })
    const points = border(w, d, style, 0).map(([a, b]): Point => [x + a * tx - b * tz, z + a * tz + b * tx])
    obstacles.push({ points, kind: 'prop', height: themes[style][3] })
  }
  const stone = new T.MeshStandardMaterial({ roughness: 0.88, vertexColors: true, side: T.DoubleSide })
  const leaves = new T.MeshStandardMaterial({
    map: leaf,
    alphaMap: mask,
    roughness: 0.91,
    vertexColors: true,
    side: T.DoubleSide,
    alphaTest: 0.34,
    alphaToCoverage: true,
  })
  for (const material of [stone, leaves]) fadeAtDistance(material, 260, 310)
  const sectors = new Map<number, Bed[]>()
  for (const bed of beds) {
    const cell = Math.floor(bed.x / 106)
    if (!sectors.has(cell)) sectors.set(cell, [])
    sectors.get(cell)!.push(bed)
  }
  const tiles = Array.from(sectors.values(), (list) => {
    const solid = new Batch(),
      green = new Batch()
    for (const b of list) plant(b, solid, green)
    const meshes = [solid.finish(stone), green.finish(leaves)]
    scene.add(...meshes)
    const box = new T.Box3().setFromObject(meshes[0])
    return { box, meshes }
  })
  const position = new T.Vector3()
  function update(x: number, z: number) {
    position.set(x, 0, z)
    for (const t of tiles) {
      const visible = t.box.distanceToPoint(position) < 320
      for (const m of t.meshes) m.visible = visible
    }
  }
  return { obstacles, update }
}
