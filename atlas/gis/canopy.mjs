import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { freeCrowns } from '../../.local/references/opencities/packages/opencities/src/builder/crowns.mjs'
import { insideOf, project } from '../../.local/references/opencities/packages/opencities/src/builder/geo.mjs'
import { treeHeight } from '../../.local/references/opencities/packages/opencities/src/builder/scene.mjs'
import { withShape } from '../../.local/references/opencities/packages/opencities/src/engine/tree-shapes.mjs'

export function canopy(world, scene, elements) {
  const { to } = project(world.center)
  const from = ([x, z]) => to({ lat: 41.11 - z / 111063, lon: 30.69 + x / 83995 })
  const pair = (flat) => Array.from({ length: flat.length / 2 }, (_, i) => flat.slice(2 * i, 2 * i + 2))
  const inside = insideOf(world.boundary.map(from))
  const land = scene.land.map((r) => insideOf(pair(r))),
    water = scene.water.map((r) => insideOf(pair(r)))
  const wetAt = (q) => !inside(q) || !land.some((on) => on(q)) || water.some((on) => on(q))
  const trees = elements
    .filter((e) => e.type === 'node' && e.tags.natural === 'tree' && !wetAt(to(e)))
    .map((e) => [...to(e), treeHeight(e)])
  const all = JSON.parse(gunzipSync(readFileSync(new URL('../crowns.json.gz', import.meta.url))))
  const crowns = all.filter((t) => inside(to(t)))
  const { spots, groves, standing } = freeCrowns(crowns, {
    to,
    h: scene.reach * 2,
    wetAt,
    trees,
    buildings: world.buildings.map((b) => ({ ring: b.points.map(from) })),
    roads: scene.roads,
    decks: scene.decks ?? [],
    green: scene.green.map(pair),
    pitches: world.features.filter((f) => f.kind === 'pitch').map((f) => f.points.map(from)),
  })
  const rows = [...standing, ...spots.values(), ...groves.values()]
  if (rows.some((q) => wetAt(q))) throw Error('Tree outside Yalı')
  const forest = Buffer.from(
    Int16Array.from(rows.flatMap(([x, y, t]) => [x, y, withShape(Math.round(t * 10))])).buffer,
  )
  return {
    forest,
    counts: {
      total: rows.length,
      osm: standing.length,
      peaks: spots.size,
      groves: groves.size,
      inBounds: crowns.length,
      raw: all.length,
    },
  }
}
