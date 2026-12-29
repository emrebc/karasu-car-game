// Offline only. A halo lets Detour find paths across tile boundaries.
import { init, NavMeshQuery } from 'recast-navigation'
import { generateSoloNavMesh } from 'recast-navigation/generators'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
const read = (path) => JSON.parse(readFileSync(path))
const park = read('.local/atlas/world/promenade.json'),
  tiles = new Map(),
  triangles = []
const size = 158,
  halo = 32
for (const [xy, ix] of [read('.local/atlas/world/surfaces.json').walk, park.walk, park.border]) {
  for (let j = 0; j < ix.length; j += 3) {
    const [a, b, c] = ix.slice(j, j + 3).map((i) => [xy[2 * i], xy[2 * i + 1]])
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
    if (Math.abs(area) < 0.00001) continue
    const minX = Math.min(a[0], b[0], c[0]),
      maxX = Math.max(a[0], b[0], c[0])
    const minZ = Math.min(a[1], b[1], c[1]),
      maxZ = Math.max(a[1], b[1], c[1])
    triangles.push({ minX, maxX, minZ, maxZ, points: area < 0 ? [a, b, c] : [a, c, b] })
  }
}
for (const [id, [k, x, z, u, v]] of read('atlas/street/sites.json').entries()) {
  if (k) continue
  const i = size * Math.floor(((x + u) * 0.5) / size),
    j = size * Math.floor(((z + v) * 0.5) / size),
    key = i + ',' + j
  if (!tiles.has(key)) tiles.set(key, { i, j, sites: [] })
  tiles.get(key).sites.push({ id, x, z, u, v })
}
await init()
const routes = {}
for (const { i, j, sites } of tiles.values()) {
  console.log(i, j, sites.length)
  const x0 = i - halo,
    z0 = j - halo,
    x1 = i + size + halo,
    z1 = j + size + halo,
    vertices = [],
    indices = []
  for (const t of triangles) {
    if (t.maxX < x0 || t.minX > x1 || t.maxZ < z0 || t.minZ > z1) continue
    for (const [x, z] of t.points) {
      indices.push(vertices.length / 3)
      vertices.push(x, 0, z)
    }
  }
  const result = generateSoloNavMesh(vertices, indices, {
    cs: 0.15,
    ch: 0.1,
    walkableRadius: 3,
    walkableClimb: 1,
    walkableHeight: 16,
    minRegionArea: 8,
    maxSimplificationError: 1.1,
    detailSampleDist: 6,
    maxEdgeLen: 40,
    bounds: [
      [x0, -1, z0],
      [x1, 3, z1],
    ],
  })
  if (!result.success) continue
  const query = new NavMeshQuery(result.navMesh)
  const point = (x, z, r) => query.findClosestPoint({ x, y: 0, z }, { halfExtents: { x: r, y: 1, z: r } })
  for (const { id, x, z, u, v } of sites) {
    const d = Math.hypot(x - u, z - v)
    function extend(x, z, u, v) {
      const start = point(x, z, 0.45)
      if (!start.success) return []
      const paths = []
      for (const r of [17, 10, 5]) {
        const end = point(x + ((x - u) * r) / d, z + ((z - v) * r) / d, 3)
        if (!end.success) continue
        const { success, path } = query.computePath(start.point, end.point)
        if (!success || path.length < 2) continue
        const last = path.at(-1)
        if (
          Math.hypot(last.x - x, last.z - z) < r * 0.72 ||
          Math.hypot(last.x - end.point.x, last.z - end.point.z) > 0.2
        )
          continue
        const p = path.slice(1).map((o) => [+o.x.toFixed(3), +o.z.toFixed(3)])
        paths.push(p)
      }
      return paths
    }
    routes[id] = [extend(x, z, u, v), extend(u, v, x, z)]
  }
  query.destroy()
  result.navMesh.destroy()
}
mkdirSync('.local/life', { recursive: true })
writeFileSync('.local/life/candidates.json', JSON.stringify(routes))
console.log(Object.keys(routes).length, 'sites')
