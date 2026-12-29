import { place, type World, type Site, type Root } from '../atlas/street/placement.ts'
import type { Building } from '../src/world.ts'
import { crossingRoutes, type WalkPoint } from './routes/index.ts'
import { corridors, doubles } from './coastal/index.ts'
import companions from './navigation/companions.json' with { type: 'json' }
import paths from './navigation/paths.json' with { type: 'json' }
import { hash } from './identity.ts'
export function plan(world: World, obstacles: Building[], roots: readonly Root[]) {
  const accepted = new Set<number>()
  const doubleSites: Site[] = doubles.map(({ id, points, beside }) => {
    const [a, b] = [points[0], points.at(-1)!]
    const length = Math.hypot(a[0] - b[0], a[1] - b[1])
    return {
      seed: hash(id + 90814),
      x: (a[0] + b[0]) * 0.5,
      z: (a[1] + b[1]) * 0.5,
      dx: (b[0] - a[0]) / length,
      dz: (b[1] - a[1]) / length,
      road: -1,
      k: 0,
      length,
      path: points,
      beside,
      household: id % 3 !== 1,
    }
  })
  const coast = [
    ...corridors,
    ...doubles.flatMap(({ points, beside: [x, z] }) => [
      { points, width: 1.06 },
      { points: points.map(([u, v]): WalkPoint => [u + x, v + z]), width: 1.06 },
    ]),
  ]
  const all = place(world, obstacles, roots, {
    companions: companions as unknown as Record<number, WalkPoint>,
    extensions: paths as unknown as Record<number, WalkPoint[][]>,
    passages: crossingRoutes,
    accepted,
    coast,
  })
  // Distribute small outings over the centre, the housing cluster and
  // side streets too. Only choose existing, already validated walk strips.
  const trips = all.filter((s) => s.k === 0 && !s.beside && s.length > 10.8)
  function assign(x: number, z: number, outing: 'family' | 'pet' | 'errand') {
    const dist = (s: Site) => (s.x - x) ** 2 + (s.z - z) ** 2
    const s = trips.filter((s) => !s.outing && dist(s) < 38 ** 2).sort((a, b) => dist(a) - dist(b))[0]
    if (s) s.outing = outing
  }
  assign(729, 196, 'pet')
  assign(740, 307, 'family')
  assign(700, 290, 'pet')
  assign(900, 299, 'pet')
  assign(790, 301, 'errand')
  all.push(...doubleSites)
  return { all, routes: crossingRoutes.filter((r) => accepted.has(r.id)), corridors }
}
