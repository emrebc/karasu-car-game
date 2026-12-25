// Minimum clearance between a surveyed wall and a finite road capsule.
// Checking the midpoint alone misses corners and the ends of curved roads.
export type StreetSegment = {
  x: number
  z: number
  dx: number
  dz: number
  inv: number
  clearance: number
  boulevard: boolean
  walk?: number
}
type Point = [number, number]
function distanceSquared(x: number, z: number, dx: number, dz: number, inv: number) {
  const t = Math.max(0, Math.min(1, (x * dx + z * dz) * inv))
  const u = x - dx * t,
    v = z - dz * t
  return u * u + v * v
}

export function wallClearance([x, z]: Point, [u, v]: Point, streets: StreetSegment[]) {
  let room = 18
  const dx = u - x,
    dz = v - z
  const inv = 1 / Math.max(1e-10, dx * dx + dz * dz)
  for (const s of streets) {
    const ax = s.x - x,
      az = s.z - z
    const det = dx * s.dz - dz * s.dx
    if (Math.abs(det) > 1e-9) {
      const t = (ax * s.dz - az * s.dx) / det
      const f = (ax * dz - az * dx) / det
      if (t >= 0 && t <= 1 && f >= 0 && f <= 1) return 0
    }
    const d = Math.min(
      distanceSquared(-ax, -az, s.dx, s.dz, s.inv),
      distanceSquared(u - s.x, v - s.z, s.dx, s.dz, s.inv),
      distanceSquared(ax, az, dx, dz, inv),
      distanceSquared(ax + s.dx, az + s.dz, dx, dz, inv),
    )
    room = Math.min(room, Math.sqrt(d) - s.clearance)
    if (room <= 0) return 0
  }
  return room
}
