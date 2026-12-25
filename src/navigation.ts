type Point = [number, number]
type Street = { points: Point[]; width: number; name: string; oneway?: boolean; id?: number }
export function streets(roads: Street[]) {
  const segments = roads
    .flatMap((r) =>
      r.points.slice(1).map(([x2, z2], i) => {
        const [x, z] = r.points[i],
          dx = x2 - x,
          dz = z2 - z
        return { x, z, dx, dz, r, len: dx * dx + dz * dz, angle: Math.atan2(-dx, -dz) }
      }),
    )
    .filter((s) => s.len > 0)
  const grid = new Map<number, typeof segments>()
  for (const s of segments) {
    const { x, z, dx, dz } = s
    for (let i = Math.floor(Math.min(x, x + dx) / 48) - 1; i <= Math.floor(Math.max(x, x + dx) / 48) + 1; i++)
      for (
        let j = Math.floor(Math.min(z, z + dz) / 48) - 1;
        j <= Math.floor(Math.max(z, z + dz) / 48) + 1;
        j++
      ) {
        const id = i * 500 + j
        if (!grid.has(id)) grid.set(id, [])
        grid.get(id)!.push(s)
      }
  }
  return (x: number, z: number, yaw = 0) => {
    const bucket = grid.get(Math.floor(x / 48) * 500 + Math.floor(z / 48))
    let best = Infinity,
      u = 0,
      v = 0,
      s = segments[0]
    function check(candidates: typeof segments) {
      for (const a of candidates) {
        const t = Math.max(0, Math.min(1, ((x - a.x) * a.dx + (z - a.z) * a.dz) / a.len))
        const px = a.x + t * a.dx,
          pz = a.z + t * a.dz,
          d = (x - px) ** 2 + (z - pz) ** 2
        if (d < best) {
          s = a
          best = d
          u = px
          v = pz
        }
      }
    }
    if (bucket) check(bucket)
    if (best > 48 ** 2) check(segments)
    const distance = Math.sqrt(best)
    return {
      x: u,
      z: v,
      yaw: s.angle + (!s.r.oneway && Math.cos(s.angle - yaw) < 0 ? Math.PI : 0),
      oneway: !!s.r.oneway,
      roadId: s.r.id,
      name: s.r.name || 'Yalı Mahallesi',
      distance,
      onRoad: distance < s.r.width / 2 + 0.4,
    }
  }
}
export function inside(x: number, z: number, ring: Point[]) {
  let hit = false
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [a, b] = ring[i],
      [c, d] = ring[j]
    if (b > z != d > z && x < ((c - a) * (z - b)) / (d - b) + a) hit = !hit
  }
  return hit
}

// Limit a camera boom by intersecting its horizontal projection with nearby walls.
// Static index keeps map size out of the frame cost.
export function cameraClearance(buildings: { points: Point[] }[]) {
  type Edge = { x: number; z: number; dx: number; dz: number }
  const cells = new Map<number, Edge[]>()
  for (const { points } of buildings)
    points.forEach(([x, z], i) => {
      const [u, v] = points[(i + 1) % points.length],
        edge = { x, z, dx: u - x, dz: v - z }
      for (let j = Math.floor((Math.min(x, u) - 11) / 32); j <= Math.floor((Math.max(x, u) + 11) / 32); j++)
        for (
          let k = Math.floor((Math.min(z, v) - 11) / 32);
          k <= Math.floor((Math.max(z, v) + 11) / 32);
          k++
        ) {
          const id = j * 4096 + k
          if (!cells.has(id)) cells.set(id, [])
          cells.get(id)!.push(edge)
        }
    })
  return (x: number, z: number, yaw: number, d: number) => {
    const u = Math.sin(yaw),
      v = Math.cos(yaw)
    for (const wall of cells.get(Math.floor(x / 32) * 4096 + Math.floor(z / 32)) ?? []) {
      const k = u * wall.dz - v * wall.dx
      if (Math.abs(k) < 1e-8) continue
      const a = wall.x - x,
        b = wall.z - z
      const t = (a * wall.dz - b * wall.dx) / k,
        m = (a * v - b * u) / k
      if (t > 0 && m >= 0 && m <= 1) d = Math.min(d, Math.max(0.45, t - 0.35))
    }
    return d
  }
}

// A hard stop at a wall, a damped extension as soon as it clears.
// Retain the current camera mode's nominal length when switching views.
export function followDistance(previous: number, available: number, dt: number) {
  if (previous <= 0 || available <= previous) return available
  return available + (previous - available) * Math.exp(-dt * 6.5)
}
