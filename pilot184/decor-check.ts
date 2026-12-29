// From the game root, run: node pilot184/decor-check.ts
// Projection of the pilot overlay only. The original map remains unchanged.
import { Box3, Group, Mesh } from 'three'
import type { Building, Road } from '../src/world'
import { wallClearance } from '../src/city-siting.ts'
import { east66, west66, rowPlan } from '../src/site66.ts'
import world from '../public/world/yali.json' with { type: 'json' }
import pilot from './data.json' with { type: 'json' }
import { addArchitecture } from './architecture.ts'

function points(line: number[][]): [number, number][] {
  return line.map((p) => {
    if (p.length !== 2 || !p.every(Number.isFinite)) throw Error('Geçersiz koordinat')
    return [p[0], p[1]]
  })
}
const buildings: Building[] = pilot.buildings.map((b) => ({ ...b, points: points(b.points) }))
const roads: Road[] = world.roads.map((r) => ({ ...r, points: points(r.points) }))
const ids = new Set(buildings.map((b) => b.id))
if (buildings.length !== 31 || ids.size !== 31 || !ids.has(west66) || !ids.has(east66))
  throw Error('184. Sokak çalışma sınırı değişti.')
if (buildings.reduce((n, b) => n + (rowPlan(b)?.n ?? 0), 0) !== 11)
  throw Error('66 Evler sıra planı değişti.')
const lanes = roads.flatMap((road) =>
  road.points.slice(1).map(([x, z], i) => {
    const [x1, z1] = road.points[i],
      dx = x1 - x,
      dz = z1 - z
    return {
      x,
      z,
      x1,
      z1,
      dx,
      dz,
      inv: 1 / Math.max(1e-5, dx * dx + dz * dz),
      clearance: road.width / 2,
      boulevard: false,
    }
  }),
)
let edges = 0,
  nearest = Infinity,
  low = Infinity
for (const b of buildings) {
  const group = new Group()
  addArchitecture(group, [b], roads)
  if (!group.children.length || group.children.length > 3)
    throw Error('Boş veya bölünmüş mimari katman ' + b.id)
  const box = new Box3().setFromObject(group).expandByScalar(2)
  const around = lanes.filter(
    ({ x, z, x1, z1, clearance: r }) =>
      Math.min(x, x1) - r < box.max.x &&
      Math.max(x, x1) + r > box.min.x &&
      Math.min(z, z1) - r < box.max.z &&
      Math.max(z, z1) + r > box.min.z,
  )
  for (const m of group.children) {
    if (!(m instanceof Mesh)) throw Error('Beklenmeyen geometri ' + b.id)
    const g = m.geometry
    const idx = g.index.array as Uint32Array | Uint16Array
    const pos = g.attributes.position.array as Float32Array,
      normal = g.attributes.normal.array as Float32Array
    if (!pos.every(Number.isFinite) || !normal.every(Number.isFinite)) throw Error('Geçersiz köşe ' + b.id)
    for (let i = 0; i < normal.length; i += 3) {
      if (Math.abs(normal[i] ** 2 + normal[i + 1] ** 2 + normal[i + 2] ** 2 - 1) > 0.001)
        throw Error('Geçersiz yüzey normali ' + b.id)
    }
    for (let i = 0; i < idx.length; i++) {
      const a = idx[i] * 3,
        c = idx[i % 3 === 2 ? i - 2 : i + 1] * 3
      if (Math.max(a, c) >= pos.length) throw Error('Köşe sınırı aşıldı ' + b.id)
      const d = wallClearance([pos[a], pos[a + 2]], [pos[c], pos[c + 2]], around)
      if (d < 0.01) throw Error('Eklenti araç yoluna taşıyor ' + b.id)
      if (Math.min(pos[a + 1], pos[c + 1]) <= 2) low = Math.min(low, d)
      nearest = Math.min(nearest, d)
      edges++
    }
    g.dispose()
    m.material.dispose()
  }
}
console.log(JSON.stringify({ buildings: ids.size, roads: roads.length, edges, nearest, low }))
