// Adapted from BuildingGeneratorThreeJS (src/rng.ts and the windowCellContent
// pane placement in src/generator.ts), 74cb71b. See BuildingGeneratorThreeJS-LICENSE.txt.
// Keep the same window type across rebuilds, but vary the paired leaf angles per floor.
function hashU32(a: number, b: number): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x165667b1, 0x85ebca77)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  h = h ^ (h >>> 16)
  return h >>> 0
}
export function hash01(id: number, seed: number): number {
  return hashU32(id, seed) / 4294967296
}
export function hash01x(id: number, seed: number, extra: number): number {
  return hashU32(hashU32(id, extra), seed) / 4294967296
}
export function randVecComponent(min: number, max: number, id: number, seed: number, axis: number): number {
  return min + hash01x(id, seed, 100 + axis) * (max - min)
}

export function leafAngle(cell: number, seed: number, leafWidth: number, depth: number) {
  if (leafWidth < 0.32 || hash01(cell, seed ^ 9471) > 0.16) return 0
  // The outer leaf swings away from the hinge. Leave its entire swept arc
  // inside the opening to avoid the shutters, flower boxes and railings.
  const maxAngle = Math.asin(Math.min(0.49, Math.max(0, depth - 0.096) / leafWidth))
  const sign = hash01(cell, seed ^ 9115) < 0.5 ? 1 : -1
  return sign * randVecComponent(0.55 * maxAngle, maxAngle, cell, seed, 2)
}
