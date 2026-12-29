import type { Building, Road } from '../../src/world'
import { wallClearance, type StreetSegment } from '../../src/city-siting.ts'
import sites from './sites.json' with { type: 'json' }

export type World = { buildings: Building[]; roads: Road[] }
export type Root = { x: number; z: number }
export type Site = {
  k: number
  x: number
  z: number
  dx: number
  dz: number
  length: number
  seed: number
  road: number
  path?: Point[]
  beside?: Point
  household?: boolean
  outing?: 'pet' | 'family' | 'errand'
}
type Block = { road?: boolean; bounds: StreetSegment[]; polygon?: Building['points']; site?: Site }
type Point = [number, number]
const cell = 24
const key = (i: number, j: number) => i * 65536 + j
function inside(x: number, z: number, p: Point[]) {
  let hit = false
  for (let j = 0; j < p.length; j++) {
    const [a, b] = p[j],
      [u, v] = p[(j + 1) % p.length]
    if (b > z !== v > z && x < a + ((u - a) * (z - b)) / (v - b)) hit = !hit
  }
  return hit
}
function line(x: number, z: number, a: number, b: number, clearance: number): StreetSegment {
  const dx = a - x,
    dz = b - z
  return { x, z, dx, dz, inv: 1 / Math.max(dx * dx + dz * dz, 1e-8), clearance, boulevard: false }
}
function hash(x: number, z: number) {
  const h = Math.imul(Math.round(x * 500), 18356491) ^ Math.imul(Math.round(z * 500), 37231421)
  return Math.imul(h ^ (h >>> 16), 1597334677) >>> 0
}
export const radii = [0.57, 0.42, 0.39, 0.31]
// The offline pass knows about curb cuts, crossings, beach furniture and
// walking surfaces. Check all *live* roads, buildings, roots and fixtures too.
export type WalkOptions = {
  extensions: Record<number, Point[][]>
  companions?: Record<number, Point>
  passages: { id: number; points: Point[] }[]
  accepted: Set<number>
  coast?: { points: Point[]; width: number }[]
}
export function place(
  world: World,
  obstacles: Building[] = [],
  trees: readonly Root[] = [],
  walks?: WalkOptions,
) {
  const grid = new Map<number, Block[]>()
  function reserve(block: Block, extra = 0) {
    let lo = Infinity,
      top = Infinity,
      hi = -Infinity,
      bot = -Infinity
    for (const { x, z, dx, dz, clearance: r } of block.bounds) {
      lo = Math.min(lo, x - r, x + dx - r)
      hi = Math.max(hi, x + r, x + dx + r)
      top = Math.min(top, z - r, z + dz - r)
      bot = Math.max(bot, z + r, z + dz + r)
    }
    const margin = extra + 13
    for (let u = Math.floor((lo - margin) / cell); u <= Math.floor((hi + margin) / cell); u++)
      for (let v = Math.floor((top - margin) / cell); v <= Math.floor((bot + margin) / cell); v++) {
        const k = key(u, v)
        if (!grid.has(k)) grid.set(k, [])
        grid.get(k)!.push(block)
      }
  }
  for (const { points: p, width } of world.roads)
    for (let j = 1; j < p.length; j++)
      reserve({ road: true, bounds: [line(...p[j - 1], ...p[j], width / 2 + 0.13)] })
  for (const b of new Set([...world.buildings, ...obstacles])) {
    const p = b.points
    if (!p.length) continue
    reserve({
      bounds: p.map((a, j) => line(...a, ...p[(j + 1) % p.length], b.kind === 'prop' ? 0.08 : 0.24)),
      polygon: p,
    })
  }
  for (const { x, z } of trees) reserve({ bounds: [line(x, z, x, z, 0.4)] })
  // Short (<= 24 m) segments fit inside the 13 m lookup margin. The road
  // footprint itself is permitted only for a prevalidated crossing.
  function clear(a: Point, b: Point, r: number, passage = false, owner?: Site) {
    const x = (a[0] + b[0]) / 2,
      z = (a[1] + b[1]) / 2
    const near = grid.get(key(Math.floor(x / cell), Math.floor(z / cell))) ?? []
    return !near.some((o) => {
      if ((owner && owner === o.site) || (passage && o.road)) return false
      return (o.polygon && inside(x, z, o.polygon)) || wallClearance(a, b, o.bounds) < r
    })
  }
  if (walks)
    for (const { id, points } of walks.passages) {
      if (!points.slice(1).every((b, i) => clear(points[i], b, 0.43, true))) continue
      walks.accepted.add(id)
      reserve({ bounds: points.slice(1).map((b, i) => line(...points[i], ...b, 0.68)) })
    }
  // The promenade survey already checked live obstacles and painted crossings.
  // Reserve both running lanes and the swept width of bicycles before local trips.
  for (const path of walks?.coast ?? []) {
    const bounds = path.points.slice(1).map((p, i) => line(...path.points[i], ...p, path.width / 2 + 0.06))
    for (const segment of bounds) reserve({ bounds: [segment] })
  }
  const extended = new Map<Site, number>()
  const selected: Site[] = []
  const roadIds = new Set(world.roads.map((r) => r.id))
  const spacing = [walks ? 27 : 39, 114, 94, 76]
  const candidates = sites
    .map(([k, x, z, u, v, road], index) => ({ index, k, x, z, u, v, road, seed: hash(x, z) }))
    .sort((a, b) => a.seed - b.seed)
  for (const { index, k, x, z, u, v, road, seed } of candidates) {
    if (!roadIds.has(road) && k !== 1) continue
    const a: Point = [x, z],
      b: Point = [u, v]
    const mx = (x + u) / 2,
      mz = (z + v) / 2
    const near = grid.get(key(Math.floor(mx / cell), Math.floor(mz / cell))) ?? []
    if (
      near.some((o) => {
        if (o.site) {
          const d = o.site.k === k ? spacing[k] : o.site.k && k ? 11 : 0
          if ((o.site.x - mx) ** 2 + (o.site.z - mz) ** 2 < d * d) return true
        }
        return (o.polygon && inside(mx, mz, o.polygon)) || wallClearance(a, b, o.bounds) < radii[k]
      })
    )
      continue
    const length = Math.hypot(u - x, v - z)
    if (length < 0.01) continue
    const site = { k, x: mx, z: mz, dx: (u - x) / length, dz: (v - z) / length, length, seed, road }
    selected.push(site)
    if (!k && (walks?.extensions[index] || walks?.companions?.[index])) extended.set(site, index)
    reserve({ bounds: [line(x, z, u, v, radii[k] + 0.15)], site }, spacing[k])
  }
  // Extend only after all other sites have claimed their footprints.
  if (walks)
    for (const [site, index] of extended) {
      const [, x, z, u, v] = sites[index]
      const ends: Point[] = [
        [x, z],
        [u, v],
      ]
      const [left, right] = (walks.extensions[index] ?? [[], []]).map((path, i) => {
        let a = ends[i]
        const safe: Point[] = []
        for (const b of path) {
          if (!clear(a, b, 0.57, false, site)) break
          safe.push(b)
          reserve({ site, bounds: [line(...a, ...b, 0.72)] })
          a = b
        }
        return safe
      })
      if (left.length || right.length) site.path = [...left.reverse(), ...ends, ...right]
    }
  if (walks?.companions)
    for (const [site, index] of extended) {
      const shift = walks.companions[index]
      if (!shift) continue
      const [, x, z, u, v] = sites[index]
      const route: Point[] = site.path ?? [
        [x, z],
        [u, v],
      ]
      const next: Point[] = route.map((p) => [p[0] + shift[0], p[1] + shift[1]])
      if (!next.slice(1).every((b, i) => clear(next[i], b, 0.57, false, site))) continue
      reserve({ bounds: next.slice(1).map((b, i) => line(...next[i], ...b, 0.72)) })
      site.beside = shift
    }
  return selected
}
