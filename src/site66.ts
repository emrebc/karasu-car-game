import { wall, opening, casement, portal, type Opening } from './facades/openings.ts'
import type { Frontage, Layers, facade, placeLabel } from './city'
import type { Building } from './world'

// The two shells are surveyed. Eleven attached blocks and inward-facing
// entries were confirmed by the user. The 5+6 division, floor count, portals,
// furniture and roof height are interpretations. See docs/66-EVLER.md.
export const teachersSource = 'overture:9a65ba31-4d2b-434a-8bfd-ba47e203493f'
export const west66 = 846948674,
  east66 = 846948675
export const gate66 = { x: 745.605, z: 325.325 }
type Frame = ReturnType<typeof facade>
type XYZ = ReturnType<Frame['at']>
const cream = 0xf3e8d5,
  plaster = 0xe7cfab,
  iron = 0x454942,
  tile = 0xb55c41
const ex = 0.9088,
  ez = 0.41724
export function gardenPoint(u: number, d: number) {
  return { x: gate66.x + u * ex - d * ez, z: gate66.z + u * ez + d * ex }
}
export const siteTrees = [
  [-9, -6],
  [8, -7],
  [-7, -26],
  [9, -29],
  [4, -22],
  [-4, -11],
  [-8, -18],
  [8, -16],
].map(([x, z]) => gardenPoint(x, z))

export function rowPlan(h: Building) {
  if (h.points.length !== 4 || (h.id !== west66 && h.id !== east66)) return
  const west = h.id === west66
  const n = west ? 5 : 6
  const long = h.points
    .map(([x, z], i) => {
      const [a, b] = h.points[(i + 1) % 4]
      return { i, x, z, a, b, span: Math.hypot(x - a, z - b), east: (x + a) * ex + (z + b) * ez }
    })
    .filter((v) => v.span > 30 && v.span < 38)
    .sort((a, b) => a.east - b.east)
  if (long.length !== 2) return
  return { n, west, entrance: long[west ? 1 : 0].i }
}

function landing(l: Layers, f: Frame, u: number, close: boolean, holes: Opening[], seed: number) {
  const { box, panel } = f
  if (close) {
    const cut = opening(u - 0.865, 0.35, 1.73, 2.13)
    holes.push(cut)
    wall(l, f, opening(u - 1.13, 0.08, 2.26, 2.64), [cut], 0.19, 0x877561, 24)
    for (const edge of [u - 1.13, u + 1.13]) box(edge - 0.02, 0.08, 0, 0.04, 2.64, 0.19, 0x877561, true)
    portal(l, f, cut, seed, 0.19)
  } else {
    box(u - 1.13, 0.08, 0, 2.26, 2.64, 0.19, 0x877561, true)
    panel(u - 0.865, 0.31, 0.201, 1.73, 2.17, 0x363d3e, 17)
  }
  box(u - 1.39, 2.61, 0.075, 2.78, 0.173, 1.41, cream, true)
  box(u - 1.42, 2.78, 0.07, 2.84, 0.057, 1.45, 0x994d36, true)
  for (let i = 0; i < 2; i++)
    box(u - 1.19 + i * 0.045, 0.08 + 0.135 * i, 0.122, 2.38 - i * 0.09, 0.135, 1.04 - i * 0.36, 0xc4bbab)
  if (!close) return
  for (const a of [-1.087, 0.945]) {
    box(u + a, 0.19, 0.18, 0.142, 2.41, 0.16, cream, true)
    box(u + a, 1.56, 0.35, 0.148, 0.32, 0.06, iron, true)
    panel(u + a + 0.027, 1.605, 0.42, 0.094, 0.2, 0xffe4b3, 24, undefined, 2)
  }
  for (let k = 0; k < 5; k++) panel(u - 1.29, 1.02 + 0.059 * k, 0.099, 0.122, 0.048, 0x594f44)
}

function loggia(
  l: Layers,
  f: Frame,
  x: number,
  y: number,
  w: number,
  rise: number,
  close: boolean,
  tone: number,
  glazed: boolean,
) {
  const { box, panel, at } = f
  const depth = 1.11
  box(x, y, 0, w, 0.187, depth, cream, true)
  box(x, y + 0.18, depth - 0.142, w, 0.443, 0.142, tone, true)
  if (glazed) {
    panel(x + 0.049, y + 0.631, depth - 0.035, w - 0.098, rise - 0.718, 0xffffff, 56, l.glass)
    for (const a of [x + 0.032, x + w - 0.085]) box(a, y + 0.62, 1.01, 0.051, rise - 0.65, 0.1, cream)
  } else {
    panel(x + 0.06, y + 0.61, depth - 0.04, w - 0.12, 0.48, iron, 25, l.cutout)
    for (const a of [x + 0.042, x + w - 0.042])
      l.cutout.quad(
        at(a, y + 0.59, 0),
        at(a, y + 0.59, depth),
        at(a, y + 1.09, depth),
        at(a, y + 1.09, 0),
        iron,
        25,
      )
  }
  box(x, y + 1.085, depth - 0.065, w, 0.053, 0.073, iron, true)
  if (!close) return
  for (const a of [x, x + w - 0.098]) {
    box(a, y + 0.16, 0, 0.098, 0.48, depth, tone, true)
    box(a, y + 1.08, 0, 0.055, 0.06, depth, iron, true)
  }
  box(x + 0.04, y + 0.56, depth, w - 0.08, 0.065, 0.036, cream, true)
}

function garden(l: Layers, front: Frontage, detail: number, frame: typeof facade, label: typeof placeLabel) {
  if (!detail) return
  const { at, box, panel } = frame(l.solid, gate66.x, gate66.z, ex, ez)
  const close = detail === 2
  function paving(x: number, z: number, w: number, d: number) {
    const m = Math.ceil(d / 3)
    for (let i = 0; i < m; i++) {
      const y = z + (d * i) / m,
        a = z + (d * (i + 1)) / m
      l.solid.quad(at(x, 0.076, y), at(x + w, 0.076, y), at(x + w, 0.076, a), at(x, 0.076, a), 0xddc6ac, 55)
    }
  }
  paving(-13.4, -1.7, 26.8, 2.18)
  paving(-1.6, 0.48, 3.2, 5.0)
  paving(-11.56, -18.3, 23.12, 1.4)
  for (const s of [-1, 1]) {
    paving(s * 12.48 - 0.92, -34.7, 1.84, 33.0)
    const x = s === -1 ? -15.7 : 2
    box(x, 0, 2.26, 13.7, 0.438, 0.283, 0xb1a58f)
    box(x - 0.015, 0.432, 2.218, 13.73, 0.092, 0.36, cream)
    box(x, 1.12, 2.34, 13.7, 0.058, 0.066, iron)
    for (let j = 0; j <= 6; j++) {
      const u = x + (13.53 * j) / 6
      box(u, 0.43, 2.235, 0.19, 0.81, 0.302, 0xb6aa98)
      if (close) box(u - 0.025, 1.24, 2.2, 0.24, 0.078, 0.38, cream)
    }
    panel(x, 0.49, 2.39, 13.7, 0.65, iron, 25, l.cutout)
    box(s * 1.958 - 0.178, 0, 2.12, 0.356, 2.86, 0.497, 0x74685a)
    box(s * 1.958 - 0.25, 0.05, 2.06, 0.5, 0.31, 0.61, 0xc4b8a6)
    if (close) {
      for (let k = 0; k < 8; k++) panel(s * 1.958 - 0.17, 0.43 + k * 0.264, 2.625, 0.34, 0.015, 0xbda88c)
      panel(s * 1.958 - 0.111, 1.85, 2.638, 0.222, 0.421, 0xffd798, 24, l.solid, 2)
    }
    // Planted border and seats on the inner side of the front path.
    for (let j = 0; j < 8; j++) {
      const u = s * 10.83 - 0.38,
        z = -3.3 - j * 3.88
      box(u - 0.17, 0.08, z - 1.05, 1.12, 0.177, 2.45, 0xa49980)
      for (let k = 0; k < 3; k++) {
        const zz = z - 0.77 + k * 0.72
        l.leaves.quad(
          at(u - 0.32, 0.21, zz),
          at(u + 1.14, 0.21, zz),
          at(u + 1.14, 1.2, zz),
          at(u - 0.32, 1.2, zz),
          0x9baa73,
          33,
        )
        l.leaves.quad(
          at(u + 0.41, 0.21, zz - 0.68),
          at(u + 0.41, 0.21, zz + 0.68),
          at(u + 0.41, 1.32, zz + 0.68),
          at(u + 0.41, 1.32, zz - 0.68),
          0x98aa70,
          33,
        )
      }
    }
    for (const z of [-3.7, -19.6]) {
      for (const dx of [-0.78, 0.78]) box(s * 5 + dx, 0.052, z, 0.077, 0.45, 0.48, iron)
      for (let j = 0; j < 4; j++) box(s * 5 - 1.04, 0.486, z + 0.129 * j, 2.08, 0.062, 0.112, 0x955e3d)
      for (let j = 0; j < 3; j++) box(s * 5 - 1.04, 0.51 + 0.15 * j, z - 0.059, 2.08, 0.14, 0.057, 0x915538)
    }
  }
  box(-2.36, 2.52, 2.12, 4.72, 0.734, 0.58, 0x483d34)
  box(-2.51, 3.245, 1.98, 5.02, 0.112, 0.86, tile)
  const sign = front.labels.find((s) => s.text.includes('ÖĞRETMENLER'))
  if (sign) label(l, at, sign, -2.279, 2.556, 2.71, 4.558, 0.644)
  box(-14.7, 0.025, -35.51, 29.4, 0.55, 0.28, 0xaaa395)
  panel(-14.7, 0.56, -35.38, 29.4, 0.656, iron, 25, l.cutout)
}

// Each long mapped shell is continuous. Party walls mark the divisions.
// LOD changes drop small fittings but never merge entrances or move ridges.
export function buildSite66(
  l: Layers,
  front: Frontage,
  detail: number,
  frame: typeof facade,
  label: typeof placeLabel,
) {
  const plan = rowPlan(front.house)
  if (!plan) return false
  const { n, west, entrance } = plan
  const p = front.house.points
  const roofY = 9.28,
    rise = 2.98
  const shortSides: XYZ[] = []
  const corners: XYZ[] = p.map(([x, z]) => [x, roofY, z])
  for (let j = 0; j < 4; j++) {
    const [x, z] = p[j],
      [a, b] = p[(j + 1) % 4],
      w = Math.hypot(a - x, b - z)
    const tx = (a - x) / w,
      tz = (b - z) / w
    const f = frame(l.solid, x, z, tx, tz, Math.max(0, front.clearance[j] - 0.28), w)
    const { box, panel, at } = f
    const long = w > 26,
      inside = j === entrance,
      count = long ? n : 3,
      step = w / count
    if (!long) shortSides.push(at(w / 2, roofY + 2.16, -6.6))
    const holes: Opening[] = []
    const paint: { rect: Opening; tint: number }[] = []
    const seed = front.house.id! + j * 109
    function windowBay(x: number, y: number, width: number, height: number, code: number) {
      if (detail !== 2) {
        panel(x - 0.083, y - 0.091, 0.039, width + 0.166, height + 0.19, 0x938679)
        panel(x, y, 0.064, width, height, 0xf7f7f7, code, l.glass)
        return
      }
      const cut = opening(x, y, width, height)
      holes.push(cut)
      casement(
        l,
        f,
        cut,
        seed,
        holes.length,
        code,
        width > 2.12 ? 3 : 2,
        cream,
        false,
        height < 1.7 && y > 3,
        code === 16 ? 0.028 : 0,
      )
    }
    box(-0.14, roofY - 0.16, -0.05, w + 0.28, 0.25, 0.55, cream, true)
    box(-0.15, roofY + 0.064, 0.41, w + 0.3, 0.119, 0.117, 0x703e30, true)
    for (let k = 0; k < count; k++) {
      const u = step * k,
        mid = u + step / 2
      const tone = [0xc58866, 0xb87858, 0xcf9573][(k + Number(west)) % 3]
      const exposed = detail === 2
      if (long) {
        box(u + 0.011, 0.19, 0, 0.16, roofY - 0.19, 0.136, cream, true)
        if (exposed) box(u + 0.143, 0.23, 0.15, 0.074, roofY - 0.29, 0.084, 0x716455, true)
        if (inside) {
          paint.push({ rect: opening(mid - 1.03, 2.92, 2.06, roofY - 3.03), tint: tone })
          landing(l, f, mid, exposed, holes, seed + k)
          if (detail) {
            const left = mid - 0.814
            l.solid.quad(
              at(left, 0.078, 1.01),
              at(left + 1.628, 0.078, 1.01),
              at(left + 1.628, 0.078, 4.98),
              at(left, 0.078, 4.98),
              0xd7cabc,
              55,
            )
          }
        }
        if (inside && detail) {
          const a = mid - 0.34
          box(a, roofY - 0.14, -3.56, 0.62, 2.16, 0.66, 0xb28362)
          box(a - 0.056, roofY + 2, -3.617, 0.732, 0.12, 0.775, 0x624940)
          box(a + 0.114, roofY + 2.11, -3.516, 0.186, 0.31, 0.188, 0x85543f)
        }
      }
      for (let level = 0; level < 3; level++) {
        const y = 0.32 + rise * level
        if (inside) {
          if (level) windowBay(mid - 0.618, y + 0.33, 1.236, 1.986, 16)
          for (const dir of [-1, 1]) {
            const width = step * 0.218
            windowBay(mid + dir * step * 0.322 - width / 2, y + 0.81, width, 1.54, 2 + 2 * ((k + level) % 4))
          }
        } else {
          const balcony = long || k !== 1
          const code = (k + level) % 3
          if (balcony) {
            const span = step * 0.55
            const left = u + 0.2
            windowBay(left + 0.188, y + 0.1, span - 0.376, 2.24, 10 + 2 * code)
            loggia(l, f, left, y, span, rise, exposed, tone, level > 0 && (k * 3 + j + level) % 5 === 1)
            windowBay(u + step * 0.68, y + 0.82, step * 0.247, 1.47, 2 + code * 2)
          } else {
            windowBay(mid - 1.18, y + 0.79, 2.36, 1.53, 6)
          }
        }
      }
    }
    wall(l, f, opening(0, -0.08, w, roofY + 0.14), holes, 0, plaster, 57)
    wall(l, f, opening(0, 0.008, w, 0.54), holes, 0.014, 0x887866, 30)
    for (const { rect, tint } of paint) wall(l, f, rect, holes, 0.028, tint, 53)
    if (detail) for (const y of [3.26, 6.24]) box(0, y, 0, w, 0.089, 0.139, cream, true)
  }
  for (let j = 0; j < 4; j++) {
    const a = corners[j],
      b = corners[(j + 1) % 4]
    const closest = (p: XYZ) =>
      Math.hypot(p[0] - shortSides[0][0], p[2] - shortSides[0][2]) <
      Math.hypot(p[0] - shortSides[1][0], p[2] - shortSides[1][2])
        ? shortSides[0]
        : shortSides[1]
    l.solid.quad(a, b, closest(b), closest(a), tile, 29)
  }
  if (west) garden(l, front, detail, frame, label)
  return true
}
