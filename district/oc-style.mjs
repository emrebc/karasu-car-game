// Display-only OpenCities styling. The original scene remains the index for
// the GIS bridge. Original OSM ids and anonymous Microsoft geometry stay intact.
import assert from 'node:assert/strict'
import { distributeDesigns } from '../src/architecture.ts'
import { west66, east66 } from '../src/site66.ts'

const site = new Set([west66, east66])
const roof = { flat: 0, hip: 1, gable: 3 }
const windows = { ribbon: 2, plain: 3, separate: 4 }
const plaster = ['#e7d4bd', '#f2e6d2', '#e5dbce', '#ddccba', '#eed7c6', '#e2d2b4', '#d6d9cc', '#e7e5dd']
const concrete = ['#a69e93', '#a39d98', '#999898', '#b4ada3']
const inferred = (values, id) => values[(Math.imul(id ^ (id >>> 15), 0x45d9f3b) >>> 0) % values.length]
const paint = (color) => '#' + color.toString(16).padStart(6, '0')
const utility = (house) =>
  ['industrial', 'harbour', 'military', 'pitch'].includes(house.zone) ||
  ['shed', 'farm_auxiliary', 'warehouse', 'garage', 'service'].includes(house.kind)

// The upstream point roof follows the longest edge. Use the same axes to
// avoid putting a ridge across a recessed courtyard or a concave footprint.
function dimensions(ring) {
  let dx = 1,
    dy = 0,
    longest = 0,
    cross = 0,
    convex = true
  for (let i = 0; i < ring.length; i += 2) {
    const j = (i + 2) % ring.length,
      k = (i + 4) % ring.length
    const x = ring[j] - ring[i],
      y = ring[j + 1] - ring[i + 1],
      length = Math.hypot(x, y)
    if (length > longest) {
      longest = length
      dx = x / length
      dy = y / length
    }
    if (x * (ring[k + 1] - ring[j + 1]) - y * (ring[k] - ring[j]) < 0) convex = false
    cross += ring[i] * ring[j + 1] - ring[j] * ring[i + 1]
  }
  const span = (a, b) => {
    const p = []
    for (let i = 0; i < ring.length; i += 2) p.push(ring[i] * a + ring[i + 1] * b)
    return (Math.max(...p) - Math.min(...p)) / 2
  }
  const a = span(dx, dy),
    b = span(-dy, dx),
    area = cross / 8
  return {
    area,
    width: Math.min(a, b),
    simple: convex && ring.length <= 10 && area >= 0.88 * a * b && Math.max(a, b) < 40,
  }
}

function material(house, design, ring) {
  const { area, width, simple } = dimensions(ring)
  const { height, roofColor, roofShape, wallColor, id } = house
  const outbuilding = utility(house) || area < 45 || height < 2.9
  // Sentinel-2 estimates a colour class only. Tile profile and plaster are
  // design choices, except where the local survey already specifies them.
  const redTile = roofColor && parseInt(roofColor.slice(1, 3), 16) > parseInt(roofColor.slice(3, 5), 16) + 24
  const pitch = roofColor ? redTile : (design?.pitch ?? 0) > 0 && height <= 13.5
  const hip =
    roofShape === 'hipped' || (!roofShape && simple && width > 4 && width < 26 && !outbuilding && pitch)
  const shape = roofShape === 'gabled' ? roof.gable : hip ? roof.hip : roof.flat
  const roofRate = Math.min(0.16, design?.pitch || 0.148)
  const rise = shape ? Math.round(Math.min(2.6, width * roofRate, height * 0.25) * 100) / 100 : 0
  // Measured OSM heights and the smaller surveyed beach hut include the ridge.
  // Other local heights describe the eaves, as in src/city.ts.
  const top = height + (house.heightSource === 'OSM' || id === -31889 ? 0 : rise)
  const wall = wallColor ?? (outbuilding ? '#cdc8bb' : inferred(plaster, id))
  const cover = roofColor ?? (shape && design?.pitch ? paint(design.roof) : inferred(concrete, id))
  const look = outbuilding
    ? windows.plain
    : design?.kind === 'ribbon' || house.kind === 'commercial'
      ? windows.ribbon
      : windows.separate
  return { area, top, shape, rise, look, wall, cover }
}

export function styleCity(scene, buildings, records) {
  const out = structuredClone(scene)
  const list = new Map()
  for (const house of buildings) {
    const ref = records.get(house.id)
    assert(ref, 'No OpenCities footprint for ' + house.id)
    if (ref.layer !== 'buildings' || site.has(house.id)) continue
    assert.equal(scene.buildings[ref.index][0], ref.id)
    assert(!list.has(ref.index))
    list.set(ref.index, { house })
  }
  distributeDesigns(
    [...list.values()].filter(
      ({ house: h }) =>
        !utility(h) &&
        !h.wallColor &&
        h.height >= 2.9 &&
        h.kind !== 'school' &&
        h.zone !== 'school' &&
        h.kind !== 'commercial' &&
        h.id !== -68093,
    ),
  )
  const kept = [],
    gone = [...(scene.gone ?? [])],
    old = new Set(gone),
    groups = new Set(out.parts.map((p) => p[8]))
  let ordinal = -1
  for (const [index, row] of out.buildings.entries()) {
    do ordinal++
    while (old.has(ordinal))
    const plan = list.get(index)
    if (!plan) {
      kept.push(row)
      continue
    }
    const { house: h, design } = plan
    const [id, , ...ring] = row
    const { area, top, shape, rise, look, wall, cover } = material(h, design, ring)
    assert(Number.isFinite(top) && top > rise && area > 0)
    // Keep the native roof equipment on large, otherwise unrecorded flat
    // blocks. The original ordinal is used by OpenCities for their variations.
    if (!shape && !h.wallColor && !h.roofColor && id && area >= 260 && top > 7 && !utility(h)) {
      kept.push([id, 2 * top, ...ring])
      continue
    }
    const group = 100_000 + ordinal
    assert(!groups.has(group) && group < 1_000_000)
    groups.add(group)
    out.parts.push([
      Math.round(200 * top) / 100,
      0,
      shape,
      2 * rise,
      0,
      look,
      wall,
      cover,
      group,
      id,
      ...ring,
    ])
    gone.push(ordinal)
  }
  out.gone = gone.sort((a, b) => a - b)
  out.buildings = kept
  assert.equal(out.buildings.length + out.parts.length, scene.buildings.length + scene.parts.length)
  return out
}
