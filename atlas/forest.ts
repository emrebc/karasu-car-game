import trees from './trees.json'
type Plant = { x: number; z: number; kind: 'tree' | 'bush'; chm?: number }
type Tile = { plants: Plant[] }
export function canopy(roots: Plant[], tile: (x: number, z: number) => Tile) {
  const covered = new Set<string>()
  const key = (x: number, z: number) => Math.floor(x / 2.5) + ',' + Math.floor(z / 2.5)
  const mark = (x: number, z: number) => covered.add(key(x, z))
  for (const p of roots) mark(p.x, p.z)
  let n = 0
  for (const [x, z, h] of trees) {
    if ([-2.5, 0, 2.5].some((dx) => [-2.5, 0, 2.5].some((dz) => covered.has(key(x + dx, z + dz))))) continue
    if (Math.hypot(x - 746, z - 309) < 33) continue
    const tree: Plant = { x, z, kind: 'tree', chm: Math.max(0.55, Math.min(1.75, h / 8.3)) }
    tile(x, z).plants.push(tree)
    roots.push(tree)
    mark(x, z)
    n++
  }
  return n
}
