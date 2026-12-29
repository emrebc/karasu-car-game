import type { Building, Place, Road } from '../src/world'
import { distributeDesigns, type Design } from '../src/architecture.ts'
import { facades } from '../src/city-profiles.ts'
import { shopProfile } from '../src/shop-entries.ts'
import { residence, observedFace } from '../src/neighbourhood.ts'
import { rowPlan } from '../src/site66.ts'
import type { StreetSegment } from '../src/city-siting.ts'
import type { Point } from '../pilot184/decor-mesh.ts'

export type DetailWorld = { buildings: Building[]; roads: Road[]; coast?: Point[]; places?: Place[] }
export type Site = ReturnType<typeof describe>
export const facadeSeed = (x: number, z: number) =>
  Math.abs(Math.imul(Math.round(x * 121), 73856093) ^ Math.imul(Math.round(z * 121), 19349663))

// Work in the exact local XZ frame of city.ts. Only index roads and footprints
// here. Building meshes are produced separately, when their area becomes active.
const cell = (x: number, z: number) => Math.floor(x / 32) * 65536 + Math.floor(z / 32)
function streetGrid(roads: Road[]) {
  const grid = new Map<number, StreetSegment[]>()
  for (const road of roads) {
    const clearance = road.width / 2
    const margin = clearance + 94
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [u, v] = road.points[i]
      const dx = u - x,
        dz = v - z,
        d = dx * dx + dz * dz
      if (d < 0.001) continue
      const s = {
        x,
        z,
        dx,
        dz,
        inv: 1 / d,
        clearance,
        boulevard: road.name?.includes('Karadeniz Caddesi') ?? false,
      }
      for (
        let a = Math.floor((Math.min(x, u) - margin) / 32);
        a <= Math.floor((Math.max(x, u) + margin) / 32);
        a++
      )
        for (
          let b = Math.floor((Math.min(z, v) - margin) / 32);
          b <= Math.floor((Math.max(z, v) + margin) / 32);
          b++
        ) {
          const key = cell(a * 32, b * 32)
          if (!grid.has(key)) grid.set(key, [])
          grid.get(key)!.push(s)
        }
    }
  }
  return grid
}

function coastGrid(coast: Point[] = []) {
  const grid = new Map<number, number>()
  for (let i = 1; i < coast.length; i++) {
    const [x, z] = coast[i - 1],
      [u, v] = coast[i]
    const n = Math.max(1, Math.ceil(Math.abs(x - u)))
    for (let j = 0; j <= n; j++) {
      const k = Math.round(x + ((u - x) * j) / n)
      grid.set(k, Math.max(grid.get(k) ?? -Infinity, z + ((v - z) * j) / n))
    }
  }
  return grid
}

// These sites have individual shell models in buildCampus, beachHouse and
// parkPavilion. Their cornices and entrances aren't generic apartment bays.
const bespoke = new Set([
  -15336, 997240217, -46723, 279611645, -15330, -31889, -36141, -28829, -4106, -48667, -53227, -29605,
])
function describe(raw: Building, coast: Map<number, number>, uses: Map<number, string>) {
  const p = raw.points
  const area = p.reduce((a, [x, z], j) => a + x * p[(j + 1) % p.length][1] - z * p[(j + 1) % p.length][0], 0)
  const house = area > 0 ? { ...raw, points: p.slice().reverse() } : raw
  const x = house.points.reduce((s, p) => s + p[0], 0) / p.length,
    z = house.points.reduce((s, p) => s + p[1], 0) / p.length
  const id = house.id ?? NaN
  const profile = facades.get(id) ?? shopProfile(id) ?? residence(house)
  const utility =
    ['industrial', 'harbour', 'pitch', 'park', 'military'].includes(house.zone ?? '') ||
    ['warehouse', 'industrial', 'garage', 'garages', 'shed', 'service', 'farm_auxiliary'].includes(
      house.kind ?? '',
    )
  const label = uses.get(id) ?? (id > 0 ? house.name?.toLocaleUpperCase('tr-TR') : '') ?? ''
  const office = house.kind === 'commercial' || label.includes('MERKEZ OFİS')
  const school = house.kind === 'school' || house.zone === 'school' || label.includes('OKULU')
  const institutional = utility || office || school || house.kind === 'mosque'
  const custom = !!rowPlan(house)
  const coastal = z - (coast.get(Math.round(x)) ?? -1e5) < 240
  return {
    house,
    x,
    z,
    custom,
    coastal,
    profile,
    office,
    institutional,
    utility,
    design: undefined as Design | undefined,
  }
}

export function planDistrict({ buildings, roads, coast, places }: DetailWorld) {
  const grid = streetGrid(roads),
    shore = coastGrid(coast)
  const uses = new Map<number, string>()
  for (const p of places ?? []) {
    if (
      p.approximate ||
      p.buildingId == null ||
      !p.name?.trim() ||
      (!p.source?.startsWith('osm:') && !p.evidenceURL)
    )
      continue
    uses.set(p.buildingId, (uses.get(p.buildingId) ?? '') + ' ' + p.name.toLocaleUpperCase('tr-TR'))
  }
  const sites = buildings
    .filter((b) => b.points.length >= 3 && b.height > 0 && b.points.every(([x, z]) => Number.isFinite(x + z)))
    .map((b) => describe(b, shore, uses))
  // The global design distribution depends on neighbouring houses, so compute
  // it once, before filtering out buildings served by bespoke architecture.
  distributeDesigns(
    sites.filter(
      ({ house: b, profile, institutional, custom }) =>
        !profile &&
        !institutional &&
        !b.wallColor &&
        !b.wallMaterial &&
        !custom &&
        b.id !== -68093 &&
        b.id !== -15330 &&
        b.height >= 2.9,
    ),
  )
  return {
    sites: sites.filter((s) => !bespoke.has(s.house.id ?? NaN) && s.house.kind !== 'mosque'),
    roadsNear: (s: Site) => grid.get(cell(s.x, s.z)) ?? [],
  }
}

// Same frontage choice as city.frontage. A wrong entrance on a corner moves
// the stairwell and could put a planter on a pane rather than its railing.
export function frontage({ house }: Site, roads: StreetSegment[]) {
  const p = house.points
  let face = 0,
    best = Infinity,
    boulevard = false
  for (let j = 0; j < p.length; j++) {
    const [x, z] = p[j],
      [a, b] = p[(j + 1) % p.length]
    const w = Math.hypot(a - x, b - z)
    if (w < 1.8) continue
    let distance = 200,
      main = false
    for (const r of roads) {
      const u = (a + x) * 0.5 - r.x,
        v = (z + b) * 0.5 - r.z
      const t = Math.max(0, Math.min(1, (u * r.dx + v * r.dz) * r.inv))
      const dx = t * r.dx - u,
        dz = t * r.dz - v,
        d = Math.hypot(dx, dz)
      if (d < 0.01) continue
      const alignment = ((z - b) * dx + (a - x) * dz) / (d * w)
      if (r.boulevard && alignment > 0.865 && a < x && d - r.clearance < 12.5) main = true
      if (alignment > 0.2) distance = Math.min(distance, d - r.clearance + 17 * (1 - alignment))
    }
    boulevard ||= main
    const cost = distance - Math.min(w, 30) * 0.23 - (main ? 4 : 0)
    if (cost < best) {
      best = cost
      face = j
    }
  }
  return { face: observedFace(house.id, p, face), boulevard }
}
