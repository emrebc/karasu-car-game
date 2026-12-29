import * as T from 'three'
import type { PathAhead } from '../src/lookahead'
import { install, relight } from '../pilot184/stage'
import { districtDetails } from './architecture'
import type { DetailWorld } from './arch-plan'
import map from './map-index.json'
import { installTerrain, terrainCamera, elevation } from './terrain'
export { elevation as referenceHeight }
export { finishGlass, finishWalls, gardenLights } from '../pilot184/stage'
export const pilotIds = new Set(map.buildings.map((b) => Number(b[0])))
let tiles: ReturnType<typeof districtDetails>, garden: T.Group
export function installDistrict(
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  renderer: T.WebGLRenderer,
  world: DetailWorld,
) {
  const streets = new Set(map.roads)
  if (
    pilotIds.size !== world.buildings.length ||
    world.buildings.some((b) => !pilotIds.has(b.id!)) ||
    world.roads.length !== map.roads.length ||
    world.roads.some((r) => !streets.has(r.id!))
  )
    throw Error('OpenCities ve yerel mahalle verileri uyuşmuyor')
  installTerrain(scene)
  garden = install(scene, camera, renderer, true)
  const near = new T.Group()
  near.name = 'Yalı • yakın cepheler'
  scene.add(near)
  tiles = districtDetails(near, world)
}
export function advance(c: T.PerspectiveCamera, x: number, z: number, w: number, n: boolean, still: boolean, ahead?: PathAhead) {
  const a = still ? c.position.x : x,
    b = still ? c.position.z : z
  garden.visible = (a - 753) ** 2 + (b - 311) ** 2 < 180 ** 2
  tiles(a, b, still, still ? undefined : ahead)
  terrainCamera(c, x, z)
  relight(w, n)
}
