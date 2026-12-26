import type { Building, MapFeature } from './world'
import { wallClearance, type StreetSegment } from './city-siting'

type Point = [number, number]
type Run = { x: number; z: number; tx: number; tz: number; length: number; gate: boolean }
export type ShoreYard = {
  runs: Run[]
  gate: number
  path: number
  style: number
  drive?: number
  depth: number
}

// Proposed plot divisions only. Infer the entrance axis from the very same
// bay count used by the renderer. No cadastral boundary is inferred or saved.
export function shoreYard(
  a: Point,
  b: Point,
  bays: number,
  seed: number,
  roads: StreetSegment[],
  walls: StreetSegment[],
  features: MapFeature[],
  obstacles: Building[],
  roots: { x: number; z: number }[],
): ShoreYard | undefined {
  const [x, z] = a,
    w = Math.hypot(b[0] - x, b[1] - z)
  if (w < 6.1 || w > 48) return
  const tx = (b[0] - x) / w,
    tz = (b[1] - z) / w
  const at = (u: number, d: number): Point => [x + tx * u - tz * d, z + tz * u + tx * d]
  const gate = ((Math.floor((bays - 1) * 0.5) + 0.5) * w) / bays
  const open = Math.max(1.42, (0.33 * w) / bays + 0.22)
  const path = wallClearance(at(gate - 1.12, 0), at(gate + 1.12, 0), roads) - 0.21
  if (path < 3.65 || path > 17) return
  const free = roads.map((s) => ({ ...s, clearance: s.clearance + (s.walk ?? 2.4) }))
  const depth = Math.min(8.4, wallClearance(at(0.48, 0), at(w - 0.48, 0), free) - 0.55)
  if (depth < 1.24) return
  const nearby: StreetSegment[] = [...walls]
  function block([x, z]: Point, [a, b]: Point, r: number) {
    const dx = a - x,
      dz = b - z
    nearby.push({
      x,
      z,
      dx,
      dz,
      inv: 1 / Math.max(0.00001, dx * dx + dz * dz),
      clearance: r,
      boulevard: false,
    })
  }
  const near = ([u, v]: Point) => Math.abs(x - u) < w + 15 && Math.abs(z - v) < w + 15
  for (const o of obstacles)
    if (o.points.some(near)) o.points.forEach((p, i) => block(p, o.points[(i + 1) % o.points.length], 0.22))
  for (const p of roots) if (near([p.x, p.z])) block([p.x, p.z], [p.x, p.z], 0.74)
  for (const f of features) {
    if (!['path', 'footway', 'steps', 'cycleway', 'fence', 'crossing_path', 'track'].includes(f.kind))
      continue
    for (let i = 1; i < f.points.length; i++) block(f.points[i - 1], f.points[i], (f.width ?? 1.5) * 0.5)
  }
  if (wallClearance(at(gate, 0.29), at(gate, depth), nearby) < 1.02) return
  // Reserve a full adjacent bay only if the car can reach the street.
  // The sliding gate retracts behind the end wall.
  const bay = w / bays
  const drive =
    bays >= 4 &&
    bay >= 2.98 &&
    w - gate - bay >= 3.41 &&
    depth > 2.3 &&
    Math.abs(seed) % 4 !== 0 &&
    wallClearance(at(gate + bay, 0.24), at(gate + bay, path), nearby) > 1.56
      ? gate + bay
      : undefined
  const runs: Run[] = []
  const colliders: Building[] = []
  function add(a: Point, b: Point, gate: boolean) {
    const length = Math.hypot(a[0] - b[0], a[1] - b[1])
    if (length < 0.9 || wallClearance(a, b, free) < 0.32 || wallClearance(a, b, nearby) < 0.33) return false
    const tx = (b[0] - a[0]) / length,
      tz = (b[1] - a[1]) / length
    const pos = (u: number, d: number): Point => [a[0] + u * tx - d * tz, a[1] + u * tz + d * tx]
    colliders.push({
      points: [
        pos(-0.135, -0.146),
        pos(length + 0.135, -0.146),
        pos(length + 0.135, 0.146),
        pos(-0.135, 0.146),
      ],
      kind: 'prop',
      height: 1.21,
    })
    runs.push({ x: a[0], z: a[1], tx, tz, length, gate })
    return true
  }
  for (const side of [-1, 1]) {
    for (const inset of [0.45, 1.1, 1.95]) {
      const edge = side < 0 ? inset : w - inset
      const jamb = drive && side > 0 ? drive + 1.68 : gate + side * open
      if ((edge - jamb) * side < 1.25) break
      const outer = at(edge, depth)
      if (!add(at(Math.min(edge, jamb), depth), at(Math.max(edge, jamb), depth), true)) continue
      const nearWall = at(edge, 0.37)
      if (side < 0) add(nearWall, outer, false)
      else add(outer, nearWall, false)
      break
    }
  }
  if (!runs.length) return
  obstacles.push(...colliders)
  const reach = drive
    ? Math.min(path, wallClearance(at(gate - 1.07, 0), at(drive + 1.6, 0), roads) - 0.21)
    : path
  return { runs, gate, path: reach, drive, depth, style: Math.abs(seed) % 4 }
}
