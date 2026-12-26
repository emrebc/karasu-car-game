import { inside } from '../navigation.ts'
import type { Road } from '../world.ts'
type Point = [number, number]
export type Network = { roads: Road[]; boundary: Point[]; coast: Point[] }
export type Lane = {
  x: number
  z: number
  dx: number
  dz: number
  length: number
  speed: number
  road: Road
  exits: Turn[]
  ring: boolean
  inset: number
}
export type Turn = { lane: Lane; points: Point[]; lengths: number[]; speed: number }
export type Start = { lane: Lane; distance: number; x: number; z: number }
const dot = (a: Lane, b: Lane) => a.dx * b.dx + a.dz * b.dz
// The cubic runs between the two trimmed lanes. Sampling by distance
// prevents speed jumps when crossing between roads with different widths.
function connector(a: Lane, b: Lane): Turn {
  const angle = dot(a, b)
  const x = a.x + a.dx * a.length,
    z = a.z + a.dz * a.length
  const distance = Math.hypot(b.x - x, b.z - z)
  const handle = Math.min(distance * 0.39, Math.max(a.inset, b.inset))
  const count = angle > 0.998 ? 2 : 10
  const points: Point[] = [[x, z]],
    lengths = [0]
  for (let i = 1; i <= count; i++) {
    const t = i / count,
      s = 1 - t,
      c = s * s * (1 + 2 * t),
      d = t * t * (1 + 2 * s)
    const px = c * x + d * b.x + 3 * s * t * handle * (s * a.dx - t * b.dx)
    const pz = c * z + d * b.z + 3 * s * t * handle * (s * a.dz - t * b.dz)
    const last = points[i - 1]
    lengths.push(lengths[i - 1] + Math.hypot(px - last[0], pz - last[1]))
    points.push([px, pz])
  }
  return { lane: b, points, lengths, speed: angle > 0.95 ? b.speed : angle > 0.65 ? 7 : 4.2 }
}
export function makeNetwork(world: Network) {
  const sea: Point[] = [...world.coast, [4500, -4500], [-4500, -4500]]
  // Leave a full vehicle length at the coast and the closed district exits.
  const validity = new Map<string, boolean>()
  function safe(x: number, z: number) {
    const key = x + ',' + z
    const known = validity.get(key)
    if (known !== undefined) return known
    let valid = inside(x, z, world.boundary) && !inside(x, z, sea)
    for (const line of [world.boundary, world.coast]) {
      for (let i = 1; i < line.length && valid; i++) {
        const [a, b] = line[i - 1],
          [c, d] = line[i]
        if (
          x < Math.min(a, c) - 6 ||
          x > Math.max(a, c) + 6 ||
          z < Math.min(b, d) - 6 ||
          z > Math.max(b, d) + 6
        )
          continue
        const dx = c - a,
          dz = d - b
        const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / Math.max(0.001, dx * dx + dz * dz)))
        if ((x - a - t * dx) ** 2 + (z - b - t * dz) ** 2 < 36) valid = false
      }
    }
    validity.set(key, valid)
    return valid
  }
  const links = new Map<string, Lane[]>(),
    targets = new Map<Lane, string>()
  function add([x, z]: Point, [u, v]: Point, road: Road) {
    const len = Math.hypot(u - x, v - z)
    if (len < 0.05) return
    const dx = (u - x) / len,
      dz = (v - z) / len
    const offset = road.oneway && road.width < 6.6 ? 0 : Math.min(road.width * 0.25, 2.1)
    const inset = Math.min(5.5, len * 0.42)
    const first = road.points[0],
      last = road.points.at(-1)!
    const ring = road.oneway && first[0] === last[0] && first[1] === last[1]
    const speed = road.speedLimit
      ? road.speedLimit / 3.6
      : road.kind === 'trunk'
        ? 17
        : road.kind === 'primary'
          ? 13.5
          : road.kind === 'secondary'
            ? 11
            : 8.5
    const lane: Lane = {
      x: x - dz * offset + inset * dx,
      z: z + dx * offset + inset * dz,
      dx,
      dz,
      length: len - 2 * inset,
      inset,
      road,
      exits: [],
      ring,
      speed: ring ? 6 : Math.min(18, speed),
    }
    const key = x + ',' + z
    if (!links.has(key)) links.set(key, [])
    links.get(key)!.push(lane)
    targets.set(lane, u + ',' + v)
  }
  for (const r of world.roads) {
    if (r.width < 5.8 || r.kind === 'service') continue
    for (let i = 1; i < r.points.length; i++) {
      const a = r.points[i - 1],
        b = r.points[i]
      if (!safe(...a) || !safe(...b) || !safe((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) continue
      add(a, b, r)
      if (!r.oneway) add(b, a, r)
    }
  }
  // Reject immediate U-turns and recursively prune routes to closed exits.
  for (const [a, key] of targets)
    for (const b of links.get(key) ?? []) {
      const cosine = dot(a, b)
      if (cosine < -0.48 || (cosine < 0.65 && Math.min(a.inset, b.inset) < 2.1)) continue
      a.exits.push(connector(a, b))
    }
  let changed = true
  while (changed) {
    changed = false
    for (const a of targets.keys()) {
      if (a.exits.length === 0) {
        targets.delete(a)
        changed = true
      } else if (a.exits.some((turn) => !turn.lane.exits.length)) {
        a.exits = a.exits.filter((turn) => turn.lane.exits.length)
        changed = true
      }
    }
  }
  const starts: Start[] = []
  for (const lane of targets.keys()) {
    if (lane.length < 6) continue
    const n = Math.ceil(lane.length / 22)
    for (let i = 0; i < n; i++) {
      const distance = (lane.length * (i + 0.5)) / n
      starts.push({ lane, distance, x: lane.x + distance * lane.dx, z: lane.z + distance * lane.dz })
    }
  }
  return starts
}
