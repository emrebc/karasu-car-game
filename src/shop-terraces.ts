import { wallClearance, type StreetSegment } from './city-siting'
import type { Building } from './world'

type Point = [number, number]
export type Furnishing = {
  kind: 'table' | 'bench' | 'planter'
  u: number
  d: number
  span: number
  depth: number
}

// Dimensions and arrangement are design choices. Keep the door apron free,
// check each footprint against actual neighbouring walls and the kerb, and
// register matching vehicle colliders once, independent of tile visibility.
export function fitTerrace(
  a: Point,
  b: Point,
  bays: number,
  food: boolean,
  room: number,
  roads: StreetSegment[],
  walls: StreetSegment[],
  obstacles: Building[],
  plants: { x: number; z: number }[],
) {
  const [x, z] = a,
    w = Math.hypot(b[0] - x, b[1] - z)
  const items: Furnishing[] = []
  if (room < 1.87 || w < 3.8) return items
  const tx = (b[0] - x) / w,
    tz = (b[1] - z) / w
  const point = (u: number, d: number): Point => [x + tx * u - tz * d, z + tz * u + tx * d]
  const enter = ((Math.floor((bays - 1) / 2) + 0.5) * w) / bays
  const keep = Math.max(1.23, (w / bays) * 0.22 + 0.42)
  const bounds = obstacles
    .filter((o) => o.points.some(([a, b]) => Math.hypot(x - a, z - b) < w + 6))
    .map((o) => {
      const along = o.points.map(([a, b]) => (a - x) * tx + (b - z) * tz)
      const out = o.points.map(([a, b]) => (b - z) * tx - (a - x) * tz)
      return [Math.min(...along), Math.max(...along), Math.min(...out), Math.max(...out)]
    })
  const nearby = plants.filter((p) => Math.hypot(p.x - x, p.z - z) < w + 5)
  function place(kind: Furnishing['kind'], u: number, d: number, span: number, depth: number) {
    const l = u - span / 2,
      r = u + span / 2,
      inner = d - depth / 2,
      outside = d + depth / 2
    if (
      l < 0.24 ||
      r > w - 0.24 ||
      inner < 0.21 ||
      Math.abs(u - enter) < keep + span / 2 ||
      outside > room - 1.38
    )
      return false
    if (bounds.some(([a, b, c, e]) => l < b + 0.28 && r > a - 0.28 && outside > c - 0.28 && inner < e + 0.28))
      return false
    const [px, pz] = point(u, d)
    if (nearby.some((p) => Math.hypot(p.x - px, p.z - pz) < span / 2 + 0.95)) return false
    const points = [point(l, inner), point(r, inner), point(r, outside), point(l, outside)]
    for (let i = 0; i < 4; i++) {
      const a = points[i],
        b = points[(i + 1) % 4]
      if (wallClearance(a, b, roads) < 1.38 || wallClearance(a, b, walls) < 0.38) return false
    }
    obstacles.push({ kind: 'prop', points, height: kind === 'planter' ? 1.15 : 1.02 })
    items.push({ kind, u, d, span, depth })
    bounds.push([l, r, inner, outside])
    return true
  }
  for (const side of [-1, 1]) {
    const distance = side < 0 ? enter : w - enter
    const inward = (offset: number) => (side < 0 ? offset : w - offset)
    if (food) {
      for (let i = 0; i < 3; i++) {
        const offset = distance - keep - 1.26 - i * 2.67
        if (offset < 1.39) break
        for (const depth of [1.65, 1.13, 0.77]) if (place('table', inward(offset), depth, 2.06, 0.87)) break
      }
    } else {
      const offset = Math.min(distance - keep - 0.98, distance * 0.49)
      for (const d of [0.84, 0.54]) if (place('bench', inward(offset), d, 1.83, 0.56)) break
    }
    for (const offset of [0.64, 1.12, distance - keep - 0.4]) {
      if (place('planter', inward(offset), 0.48, 0.53, 0.49)) break
    }
  }
  return items
}
