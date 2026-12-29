import { hasBalcony } from '../src/architecture.ts'
import { estimatedFinish } from '../src/city-profiles.ts'
import { wallClearance, type StreetSegment } from '../src/city-siting.ts'
import { Details, local, random, type Frame, type XYZ } from '../pilot184/decor-mesh.ts'
import { fittings } from '../pilot184/decor-fittings.ts'
import { facadeSeed, frontage, type Site } from './arch-plan.ts'

// Extra construction and household details are illustrative. They never
// supply identities, dimensions, floor counts, addresses or points of interest.
const sunColours = [0x93624c, 0x877044, 0x43665f, 0x516677, 0xb7654e]
const fixtureColours = [0xe1ded1, 0xbcbbb0, 0x797771, 0x5b5650, 0x827567]
const slate = 0x434342

// Keep the flat, central portion of the game's hip roof free for its solar
// collector, aerial and chimney. Each flute follows the same trapezoid as
// buildHouse, including the 74% pull of the top corners toward the centroid.
function panTiles(body: Details, frame: Frame, site: Site, top: number, ridge: number, colour: number) {
  const { at, w } = frame
  const r = 0.33
  const upper = (u: number): XYZ => {
    const [x, , z] = at(u, 0, 0)
    return [x + (site.x - x) * 0.74, ridge + 0.007, z + (site.z - z) * 0.74]
  }
  const lo = at(-r, top, r),
    hi = upper(0)
  const [x, , z] = at(1, 0, 0),
    [a, , b] = at(0, 0, 0)
  const tx = x - a,
    tz = z - b
  const run = tz * (hi[0] - lo[0]) - tx * (hi[2] - lo[2])
  // Concave and very thin pitches can fold over. Keep their original surface.
  if (run < 0.5 || w < 3.4) return
  const point = (u: number, t: number, h: number): XYZ => [
    lo[0] + (hi[0] - lo[0]) * t + u * tx,
    top + (ridge - top) * t + h,
    lo[2] + (hi[2] - lo[2]) * t + u * tz,
  ]
  const left = (hi[0] - lo[0]) * tx + (hi[2] - lo[2]) * tz
  const right = w + 2 * r - left - w * 0.26
  if (left < 0.1 || right < 0.1) return
  // A capped joint along each hip, recessed shadow line along the headwall.
  body.pipe(lo, hi, 0.089, colour, 6, 0.092, true)
  body.pipe(hi, upper(w), 0.065, colour, 6)
  for (let u = 0.196; u < w + 2 * r - 0.1; u += 0.253) {
    const t = Math.min(1, (u - 0.048) / left, (w + 2 * r - 0.048 - u) / right)
    if (t < 0.025) continue
    const trough = point(u, 0, 0.033),
      head = point(u - left * t, t, 0.033)
    for (const s of [-1, 1]) {
      body.quad(
        point(u + s * 0.05, 0, 0.002),
        trough,
        head,
        point(u - left * t + s * 0.05, t, 0.002),
        colour,
        s < 0 ? 1.05 : 0.94,
      )
    }
  }
}

function drain(
  metal: Details,
  f: Frame,
  roof: number,
  hip: boolean,
  colour: number,
  deep: boolean,
  clearance: number,
) {
  const { at, w } = f
  const end = hip ? roof + 0.071 : roof + 0.252
  // Match the narrowed eave on close street corners in city.facade.
  const room = clearance - 0.24
  const eave = Math.min(room * 0.65, 0.33)
  const extension = Math.min(1, (room - 0.22) / 1.34)
  const d = hip ? 0.251 + (eave - 0.22) * extension : 0.154
  const overlap = room < 1.56 ? 0.055 : 0.333
  const z = Math.min(deep ? 0.419 : 0.251, clearance - 0.408),
    u = w - 0.096
  if (hip) {
    metal.pipe(at(-overlap, end, d), at(w + overlap, end, d), 0.063, colour, 7, 0.063, true)
    metal.pipe(at(-overlap, end + 0.037, d + 0.061), at(w + overlap, end + 0.037, d + 0.061), 0.014, slate, 4)
  } else {
    metal.box(f, -0.069, end + 0.03, -0.034, w + 0.138, 0.044, 0.204, colour)
  }
  if (w < 4.4) return
  metal.pipe(at(u, end - 0.21, d), at(u, end, d), 0.055, colour, 6, 0.073, true)
  metal.pipe(at(u, end - 0.42, z), at(u, end - 0.204, d), 0.052, colour, 6)
  metal.pipe(at(u, 0.139, z), at(u, end - 0.409, z), 0.052, colour, 7)
  metal.pipe(at(u, 0.147, z), at(u, 0.08, z + 0.148), 0.052, colour, 6, 0.052, true)
  for (let y = 0.57; y < end - 0.51; y += 3.06) {
    metal.box(f, u - 0.027, y, 0.016, 0.054, 0.043, z - 0.017, slate)
    metal.pipe(at(u, y, z), at(u, y + 0.041, z), 0.061, slate, 6)
  }
}

function rollerBlind(
  metal: Details,
  f: Frame,
  mid: number,
  head: number,
  width: number,
  drop: number,
  colour: number,
) {
  const left = mid - width / 2
  metal.box(f, left - 0.071, head + 0.026, 0.036, width + 0.142, 0.146, 0.154, colour)
  metal.box(f, left, head - drop, 0.122, width, drop + 0.035, 0.018, colour)
  for (let y = 0.055; y < drop; y += 0.063)
    metal.quad(
      f.at(left, head - y, 0.14),
      f.at(left + width, head - y, 0.14),
      f.at(left + width, head - y + 0.009, 0.146),
      f.at(left, head - y + 0.009, 0.146),
      colour,
      0.51,
    )
  metal.box(f, left - 0.015, head - drop - 0.019, 0.109, width + 0.03, 0.026, 0.041, slate)
}

// A pair of merged materials per spatial cell. Dynamic work is split between
// buildings. No individual balcony, air conditioner or gutter is a draw call.
export function builders() {
  const body = new Details(),
    metal = new Details()
  const { flowerBox, condenser, shade, cafeSet, pot } = fittings(body, metal, body)
  function add(site: Site, roads: StreetSegment[]) {
    const { house: b, design, profile, coastal, office, institutional, utility } = site
    const p = b.points,
      roof = b.height
    const floors = Math.max(1, Math.min(16, b.levels ?? Math.round(roof / 3.1)))
    const h = roof / floors
    const faces = p.map((a, j) => local(a, p[(j + 1) % p.length]))
    const wide = Math.max(...faces.map((f) => f.w))
    const seed = facadeSeed(site.x, site.z),
      rand = random(seed)
    const { face, boulevard } = frontage(site, roads)
    const modern =
      !profile &&
      !institutional &&
      !(boulevard && floors <= 4) &&
      floors >= 3 &&
      b.kind !== 'house' &&
      ((coastal && floors >= 4) || wide >= 18 || b.name?.includes('İnci Evler') === true)
    const hip =
      (!design || design.pitch > 0 || !!b.roofShape) &&
      b.roofShape !== 'flat' &&
      !office &&
      p.length <= 5 &&
      wide < 40
    const xs = p.map((v) => v[0]),
      zs = p.map((v) => v[1])
    const span = Math.min(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs))
    const pitch = b.roofShape ? 0.148 : (design?.pitch ?? (profile?.finish === 'siding' ? 0.072 : 0.148))
    const ridge = roof + 0.12 + Math.min(2.8, span * pitch)
    const tile =
      b.roofColor && /^#[0-9a-f]{6}$/i.test(b.roofColor)
        ? Number.parseInt(b.roofColor.slice(1), 16)
        : (design?.roof ?? (modern && !coastal ? 0x777675 : 0xb77254))
    const deep = design?.kind === 'frame' || design?.kind === 'timber'
    const pipe = fixtureColours[seed % fixtureColours.length]
    const style =
      design?.style ?? (!profile && !b.wallColor && !b.wallMaterial ? estimatedFinish(seed).style : undefined)
    let plants = 0,
      awnings = 0,
      compressors = 0,
      furniture = 0
    for (let j = 0; j < p.length; j++) {
      const f = faces[j],
        { w } = f
      if (w < 2.2) continue
      const clearance = wallClearance(p[j], p[(j + 1) % p.length], roads)
      // All projections here are in metres, including their corner overhang.
      // Skip a tight frontage rather than scaling household objects unnaturally.
      if (clearance < 0.64) continue
      drain(metal, f, roof, hip, pipe, deep, clearance)
      if (hip && !utility && b.roofMaterial !== 'metal' && clearance > 1.8)
        panTiles(body, f, site, roof + 0.12, ridge, tile)
      if (institutional || b.id === -68093 || floors < 2 || h < 2.38 || clearance < 2.1 || w < 4.6) continue
      const main = j === face,
        sea = coastal && p[(j + 1) % p.length][0] - p[j][0] < -0.4 * w
      const exposed = main || sea || w >= wide * 0.72
      const count = Math.max(1, Math.round(w / (design?.spacing ?? (modern ? 3.72 : wide < 14 ? 3.18 : 3.4))))
      const bay = w / count,
        entrance = Math.floor((count - 1) * 0.5)
      const rail = Math.min(1.36, bay * 0.35)
      for (let i = 0; i < count; i++) {
        const end = i === 0 || i === count - 1
        const stair = main && i === entrance && !end
        if (stair) continue
        const u = i * bay,
          mid = u + bay / 2
        const balcony = exposed && count >= 2 && (design ? hasBalcony(design, i, count, entrance) : end)
        if (balcony) {
          // The base renderer already provides furnishing in some bays.
          // Preserve curved, enclosed and screened balcony silhouettes.
          if (
            design?.kind === 'coast' ||
            style === 'screen' ||
            profile?.enclosed ||
            style === 'loggia' ||
            bay < 2.55
          )
            continue
          for (let level = 1; level < floors; level++) {
            const y = level * h
            const existing = (seed + i + level) % 4 === 2
            const occupied =
              (main || sea) &&
              bay > 2.61 &&
              h > 2.6 &&
              [0, 1, 2, 5, 6].includes(facadeSeed(site.x + level * 11.83 + i * 2.14, site.z + j * 6.98) % 8)
            if (!existing && !occupied && plants < 2 && rand() < 0.29) {
              flowerBox(f, mid, y + 1.095, rail, rand)
              plants++
            } else if (!occupied && furniture < 1 && rail >= 1.05 && rand() < 0.2) {
              if (rand() < 0.54) cafeSet(f, mid, y + 0.16, rail * 0.53)
              else pot(f, mid - 0.65, y + 0.16, rail * 0.54, 0.185, rand)
              furniture++
            }
            if (!occupied && style !== 'canopy' && awnings < 2 && h > 2.64 && rand() < 0.21) {
              shade(
                f,
                u + 0.164,
                y + h - 0.28,
                bay - 0.328,
                rail + 0.071,
                sunColours[seed % sunColours.length],
              )
              awnings++
            }
          }
        } else if (design && !end && !(design.kind === 'bay' && exposed)) {
          // Only use upper window bays whose sill and head are known. Leave
          // every retail ground floor, arcade and sign in the original layer.
          for (let level = 1; level < floors; level++) {
            const y = level * h
            const sill = y + design.sill * h
            const existing = exposed && (seed + i + 2 * level + j) % 6 === 1
            if (!existing && h * design.sill > 0.745 && compressors < 1 && rand() < 0.19) {
              condenser(f, mid, y + 0.127)
              compressors++
            } else if (!existing && plants < 2 && design.sill * h > 0.6 && rand() < 0.093) {
              flowerBox(f, mid, sill, 0.191, rand, 0.819)
              plants++
            }
            if (design.kind !== 'arcade' && rand() < 0.27)
              rollerBlind(
                metal,
                f,
                mid,
                y + h * 0.839,
                bay * design.glazing,
                (0.154 + rand() * 0.631) * (0.839 - design.sill) * h,
                seed % 2 ? 0xdad6ca : 0xc6c9c5,
              )
          }
        }
      }
    }
  }
  return { body, metal, add }
}
