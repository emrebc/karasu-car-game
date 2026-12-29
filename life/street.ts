import { fadeAtDistance } from '../src/stream-fade.ts'
import * as T from 'three'
import type { Building } from '../src/world'
import { curbHeight } from '../src/curbs.ts'
import { streetMesh } from '../atlas/street/objects.ts'
import type { World, Root } from '../atlas/street/placement.ts'
import { plan } from './plan.ts'
import { cycles } from './cycles.ts'
import { dogs } from './animals/index.ts'
import { neighborhood } from './simulation.ts'
import { makePeople, stride } from './people/index.ts'

export function addStreet(scene: T.Scene, world: World, obstacles: Building[], roots: readonly Root[]) {
  const { all, routes, corridors } = plan(world, obstacles, roots)
  const life = neighborhood(all, routes, stride, corridors)
  const fixed = new T.Group(),
    people = new T.Group()
  fixed.name = 'Yalı · sokak donatıları'
  people.name = 'Yalı · yaya hareketi'
  scene.add(fixed, people)
  const group = [1, 2, 3].map((k) => streetMesh(k, 64))
  for (const m of group) fadeAtDistance(m.material, 112, 146)
  fixed.add(...group)
  const walkers = makePeople(people),
    pets = dogs(people),
    bikes = cycles(people)
  const furniture = all.filter((s) => s.k !== 0)
  fixed.userData.sites = furniture
  people.userData.sites = all.filter((s) => s.k === 0)
  const matrix = new T.Matrix4()
  let lastX = Infinity,
    lastZ = Infinity
  function render(x: number, z: number, time: number) {
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 > 16) {
      for (const m of group) m.count = 0
      for (const s of furniture) {
        if ((s.x - x) ** 2 + (s.z - z) ** 2 > 158 ** 2) continue
        const m = group[s.k - 1]
        if (m.count === m.instanceMatrix.count) continue
        matrix.makeRotationY(-Math.atan2(s.dz, s.dx)).setPosition(s.x, curbHeight, s.z)
        m.setMatrixAt(m.count++, matrix)
      }
      for (const m of group) {
        m.visible = m.count > 0
        m.instanceMatrix.needsUpdate = true
      }
      lastX = x
      lastZ = z
    }
    const list = life.poses(x, z)
    walkers.draw(list, time)
    pets(list, time)
    bikes(list)
  }
  return Object.assign(render, life)
}
