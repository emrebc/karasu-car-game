import data from './street-details.json'
import { curbHeight } from './curbs.ts'
export const ramps = data.ramps.map(([x, z, a]) => ({ x, z, c: Math.cos(a), d: Math.sin(a) }))
// Same short, flared concrete apron in the mesh and the wheel contact model.
export function apronHeight(x: number, z: number) {
  for (const p of ramps) {
    const u = x - p.x,
      v = z - p.z
    if (Math.abs(u) > 2 || Math.abs(v) > 2) continue
    const depth = -u * p.d + v * p.c
    if (depth < -0.86 || depth > 0.16) continue
    const edge = (1.28 - Math.abs(u * p.c + v * p.d)) / 0.34
    if (edge > 0) return curbHeight * Math.min(1, edge, (depth + 0.86) / 0.84)
  }
  return 0
}
