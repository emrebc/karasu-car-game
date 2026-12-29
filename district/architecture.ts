import { fadeAtDistance } from '../src/stream-fade.ts'
import * as T from 'three'
import { addArchitecture } from '../pilot184/architecture.ts'
import { planDistrict, type DetailWorld, type Site } from './arch-plan.ts'
import { builders } from './decor.ts'

import { pathDistance, stopped, type PathAhead } from '../src/lookahead.ts'

const span = 48
const key = (i: number, j: number) => i * 65536 + j
const reach = 102,
  retire = 115,
  budget = 100
type Tile = {
  x: number
  z: number
  sites: Site[]
  group?: T.Group
  task?: Generator<void, T.Group>
  distance: number
  direct?: number
}

// All coordinates are flat world metres, for the same terrain transform as
// the original walls. Only the transient geometric overlay is managed here.
export function districtDetails(
  parent: T.Group,
  world: DetailWorld,
): (x: number, z: number, force?: boolean, path?: PathAhead) => void {
  const { sites, roadsNear } = planDistrict(world)
  const tiles = new Map<number, Tile>()
  const live = new Set<Tile>()
  const materials = new Map<string, T.MeshStandardMaterial>()
  const queue: Tile[] = []
  // This pair has much heavier hand-authored geometry than a regular tile.
  // Prepare it once at setup, off scene, so entering 184. Sokak never triggers
  // the full pilot build in a driving frame. GPU buffers still leave on exit.
  const rows = sites.filter((s) => s.custom)
  const site66 = new T.Group()
  if (rows.length)
    addArchitecture(
      site66,
      rows.map((s) => s.house),
    )
  const pair: Tile = {
    x: rows.reduce((a, s) => a + s.x, 0) / Math.max(1, rows.length),
    z: rows.reduce((a, s) => a + s.z, 0) / Math.max(1, rows.length),
    sites: rows,
    distance: Infinity,
  }
  for (const s of sites) {
    if (s.custom) continue
    const i = Math.floor(s.x / span),
      j = Math.floor(s.z / span),
      id = key(i, j)
    if (!tiles.has(id))
      tiles.set(id, { x: (i + 0.5) * span, z: (j + 0.5) * span, sites: [], distance: Infinity })
    tiles.get(id)!.sites.push(s)
  }

  function complete(group: T.Group, t: Tile) {
    group.name = t === pair ? '66 Evler · cepheler' : 'Yalı · cepheler'
    group.userData.buildings = t.sites.map((s) => s.house.id)
    for (const child of group.children) {
      const m = child as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
      m.matrixAutoUpdate = false
      const id = m.material.name
      const shared = materials.get(id)
      if (!shared) {
        fadeAtDistance(m.material, 97, 124)
        materials.set(id, m.material)
      }
      else if (shared !== m.material) {
        m.material.dispose()
        m.material = shared
      }
    }
    return group
  }
  function* build(t: Tile): Generator<void, T.Group> {
    if (t === pair) return complete(site66, t)
    const { body, metal, add } = builders()
    for (const site of t.sites) {
      add(site, roadsNear(site))
      yield
    }
    const group = new T.Group()
    body.finish(group, 'Yalı · kiremit, kumaş ve saksılar', 0.86, 0.02)
    yield
    metal.finish(group, 'Yalı · doğrama ve tesisat', 0.55, 0.26)
    return complete(group, t)
  }
  function release(t: Tile) {
    if (t.group) {
      parent.remove(t.group)
      for (const m of t.group.children) (m as T.Mesh).geometry.dispose()
      t.group = undefined
    }
    t.task = undefined
    live.delete(t)
  }
  let lastX = Infinity,
    lastZ = Infinity, lastPath = stopped
  function schedule(x: number, z: number, force: boolean, path: PathAhead) {
    lastPath = path
    lastX = x
    lastZ = z
    queue.length = 0
    const nearby: Tile[] = []
    function consider(t: Tile) {
      t.direct = Math.hypot(t.x - x, t.z - z)
      // Allow time for the facade generator without displacing a nearer row.
      t.distance = Math.max(t.direct - 39, pathDistance(t.x - x, t.z - z, path))
      if (t.distance < (!force && t.group ? retire : reach)) nearby.push(t)
    }
    const radius = Math.ceil((retire + Math.min(path.length, 39)) / span)
    const i = Math.floor(x / span),
      j = Math.floor(z / span)
    for (let u = i - radius; u <= i + radius; u++)
      for (let v = j - radius; v <= j + radius; v++) {
        const t = tiles.get(key(u, v))
        if (t) consider(t)
      }
    if (rows.length) consider(pair)
    const score = (t: Tile) => t.direct! < 99 ? t.direct! : 99 + t.distance
    nearby.sort((a, b) => score(a) - score(b))
    const keep = new Set<Tile>()
    let total = 0
    for (const t of nearby) {
      if (total + t.sites.length > budget + Math.min(path.length, 36)) continue
      total += t.sites.length
      keep.add(t)
      if (!t.group) queue.push(t)
    }
    for (const t of live) if (!keep.has(t)) release(t)
    for (const t of keep) {
      live.add(t)
      if (t.group) t.group.visible = t.direct! <= retire + 15
    }
  }
  return (x, z, force = false, path = stopped) => {
    if (force || (x - lastX) ** 2 + (z - lastZ) ** 2 >= 25 ||
        Math.hypot(lastPath.dx - path.dx, lastPath.dz - path.dz) >= 9)
      schedule(x, z, force, path)
    // Keep prepared blocks out of the draw list until the fade band.
    if (!queue.length) return
    const until = performance.now() + 1.15
    while (queue.length) {
      const t = queue[0]
      const next = (t.task ??= build(t)).next()
      if (next.done) {
        t.task = undefined
        t.group = next.value
        t.group.visible = t.direct! <= retire + 15
        parent.add(t.group)
        queue.shift()
      }
      if (!force && performance.now() >= until) break
    }
  }
}
