import { ShapeUtils, Vector2 } from 'three'
import type { Layers, Frontage, facade as frame, branch as ring, placeLabel as plaque } from './city'

// Reference images and limits of the survey are recorded in docs/CAMPUS.md.
// The two schools with courts open away from the nearest road. Their entrance
// axes follow the recesses in the footprint, not the roadside sign algorithm.
type Face = ReturnType<typeof frame>
type XYZ = ReturnType<Face['at']>
const ivory = 0xf6f1e8,
  umber = 0x875749,
  brass = 0xc8a569

function flight(l: Layers, f: Face, mid: number, width: number, rise: number, detail: number) {
  const count = detail ? Math.ceil(rise / 0.16) : 1
  for (let j = 0; j < count; j++) {
    const y = rise * (1 - j / count),
      depth = 0.67 + (1.62 * rise * (j + 1)) / count
    f.box(mid - width / 2, y - rise / count - 0.01, 0, width, rise / count + 0.01, depth, 0xc7b9a6, true)
    if (detail === 2) f.panel(mid - width / 2, y - 0.034, depth + 0.01, width, 0.035, ivory)
  }
  for (const x of [mid - width / 2 - 0.18, mid + width / 2]) {
    f.box(x, 0, 0, 0.18, rise + 0.21, 0.72, ivory, true)
    if (!detail || rise < 0.5) continue
    const top = rise + 0.21,
      end = 0.67 + 1.62 * rise
    for (const u of [x, x + 0.18])
      l.solid.quad(f.at(u, 0, 0.72), f.at(u, 0, end), f.at(u, 0.26, end), f.at(u, top, 0.72), 0xe3d3c1)
    l.solid.quad(
      f.at(x, 0.26, end),
      f.at(x + 0.18, 0.26, end),
      f.at(x + 0.18, top, 0.72),
      f.at(x, top, 0.72),
      ivory,
    )
    f.panel(x, 0, end, 0.18, 0.26, ivory)
  }
}

// Inset pointed arch with a separately shaded reveal, using the same
// facade axes as the lower rectangular opening. No alpha sorting.
function arch(
  l: Layers,
  f: Face,
  mid: number,
  y: number,
  w: number,
  rise: number,
  d: number,
  trim: number,
  inside: number,
  detail: number,
) {
  const steps = detail === 2 ? 12 : detail ? 6 : 4
  function pt(i: number, inset: number): XYZ {
    const t = (2 * i) / steps - 1
    return f.at(mid + t * (w / 2 - inset), y + (1 - Math.abs(t) ** 1.65) * (rise - inset), d)
  }
  const center = f.at(mid, y, d)
  for (let j = 0; j < steps; j++) {
    const a = pt(j, 0.14),
      b = pt(j + 1, 0.14)
    if (detail) l.solid.quad(a, b, pt(j + 1, 0), pt(j, 0), trim)
    l.solid.quad(center, b, a, a, inside)
  }
}

function uluRoof(l: Layers, f: Face, span: number, y: number, detail: number, branch: typeof ring) {
  const green = 0x768667
  function dome(u: number, d: number, rad: number, rise: number, main = false) {
    const n = detail ? (main ? 32 : 16) : 12
    const band = (low: number, high: number, r0: number, r1: number, color: number) =>
      branch(l.solid, f.at(u, y + low, d), f.at(u, y + high, d), r0, r1, color, n)
    const base = main ? 2.85 : 0.34
    if (main) {
      band(0, 1.02, rad * 1.29, rad * 1.17, green)
      band(1.02, 1.24, rad * 1.2, rad * 1.2, ivory)
      band(1.24, 1.65, rad * 1.19, rad, green)
      if (detail)
        for (let i = 0; i < 16; i++) {
          const a = ((i + 0.5) * Math.PI) / 8,
            c = Math.cos(a),
            s = Math.sin(a)
          const v = (x: number, h: number): XYZ =>
            f.at(u + c * rad * 1.01 - s * x, y + h, d + s * rad * 1.01 + c * x)
          l.solid.quad(v(-0.44, 1.82), v(-0.44, 2.57), v(0.44, 2.57), v(0.44, 1.82), ivory)
          const pane = (x: number, h: number): XYZ =>
            f.at(u + c * rad * 1.012 - s * x, y + h, d + s * rad * 1.012 + c * x)
          l.solid.quad(pane(-0.32, 1.89), pane(-0.32, 2.5), pane(0.32, 2.5), pane(0.32, 1.89), 0x556362)
        }
    }
    band(main ? 1.65 : 0, base, rad, rad, green)
    band(base - 0.14, base + 0.02, rad * 1.03, rad * 1.03, 0x52624b)
    const layers = detail ? 7 : 4
    for (let j = 0; j < layers; j++) {
      const a = (j * Math.PI) / (2 * layers),
        b = ((j + 1) * Math.PI) / (2 * layers)
      band(
        base + rise * Math.sin(a),
        base + rise * Math.sin(b),
        rad * Math.cos(a),
        rad * Math.cos(b),
        main ? 0xac7762 : 0xa88774,
      )
    }
    band(base + rise - 0.08, base + rise + (main ? 1.18 : 0.4), 0.14, 0.02, brass)
  }
  dome(span / 2, -14.4, 7.06, 4.25, true)
  for (const t of [0.24, 0.5, 0.76]) dome(span * t, -2.82, 2.35, 1.6)
  for (const u of [1.65, span - 1.65]) {
    const band = (a: number, b: number, r: number, r1: number, c = ivory) =>
      branch(l.solid, f.at(u, a, -3.1), f.at(u, b, -3.1), r, r1, c, detail ? 16 : 8)
    band(y - 0.1, y + 2, 1.28, 0.86)
    band(y + 2, 24.5, 0.86, 0.62)
    for (const h of [17, 21.4]) {
      band(h - 1, h - 0.86, 0.82, 0.82, brass)
      band(h - 0.86, h, 0.8, 1.22)
      band(h, h + 0.65, 1.22, 1.22, 0xe4dfd2)
      band(h + 0.65, h + 0.75, 1.26, 1.26, brass)
    }
    band(24.5, 29.2, 0.76, 0.065, 0x858981)
    band(29.2, 29.87, 0.12, 0.03, brass)
  }
}

export function buildCampus(
  l: Layers,
  front: Frontage,
  detail: number,
  facade: typeof frame,
  branch: typeof ring,
  placeLabel: typeof plaque,
): boolean {
  const { house, labels, clearance } = front
  const points = house.points,
    n = points.length
  const lise = house.id === -15336 && n === 16,
    ferhat = house.id === 997240217 && n === 20
  const nursery = house.id === -46723 && n === 4,
    ulu = house.id === 279611645 && n === 4
  if (!lise && !ferhat && !nursery && !ulu) return false

  // Locate the surveyed bay by its endpoints. Cyclic changes in the GIS
  // vertex order must not move either school portal onto a side elevation.
  const [ax, az, bx, bz] = lise
    ? [1068.01, 1074.84, 1100.38, 1090.82]
    : ferhat
      ? [-125.3, 242.44, -129.18, 252.51]
      : nursery
        ? [282.01, 1064.15, 307.02, 1063.96]
        : [417.28, 798.68, 395.2, 802.94]
  const main = points.findIndex(([x, z], i) => {
    const [u, v] = points[(i + 1) % n]
    return Math.hypot(x - ax, z - az) < 1.2 && Math.hypot(u - bx, v - bz) < 1.2
  })
  if (main < 0) return false
  const y = ferhat ? 12.25 : lise ? 13.34 : nursery ? 3.68 : 9.36
  const shell = ferhat ? 0xf5ede0 : lise ? 0xd8b4aa : nursery ? 0xead0bf : 0xf9efe1
  const cornice = ferhat ? 0x786052 : lise ? 0xb08c81 : nursery ? 0x974e35 : 0x718263
  const roof = (i: number): XYZ => [points[i][0], y, points[i][1]]
  if (!nursery) {
    const outline = points.map(([x, z]) => new Vector2(x, z))
    for (const [a, b, c] of ShapeUtils.triangulateShape(outline, []))
      l.solid.quad(roof(a), roof(c), roof(b), roof(b), 0x95897d, 30)
  }
  for (let j = 0; j < n; j++) {
    const [x, z] = points[j],
      [xx, zz] = points[(j + 1) % n]
    const w = Math.hypot(xx - x, zz - z)
    if (w < 0.1) continue
    const bay = (j - main + n) % n,
      entry = bay === 0,
      mid = w / 2
    const f = facade(l.solid, x, z, (xx - x) / w, (zz - z) / w, Math.max(0.17, clearance[j] - 0.21), w)
    const { panel, box, at } = f
    panel(0, -0.11, 0, w, y + 0.11, shell, 57)
    panel(0, 0, 0.009, w, nursery ? 0.47 : 0.38, 0x897f76, 30)
    box(-0.04, y - 0.18, -0.04, w + 0.08, 0.25, 0.46, cornice, true)
    if (detail) {
      panel(0, y - 0.43, 0.012, w, 0.24, ivory)
      box(0.1, 0, 0.02, 0.085, y - 0.18, 0.096, 0x968d83, true)
    }
    const opening = (
      u: number,
      b: number,
      width: number,
      h: number,
      d = 0.058,
      code = 16,
      border = ivory,
    ) => {
      if (detail || entry) panel(u - width / 2 - 0.09, b - 0.09, d, width + 0.18, h + 0.18, border)
      panel(u - width / 2, b, d + 0.012, width, h, 0xffffff, code, l.glass)
      if (detail === 2) {
        box(u - width / 2 - 0.13, b - 0.13, d - 0.015, width + 0.26, 0.092, 0.16, 0xd7ccc0, true)
        panel(u - 0.03, b, d + 0.025, 0.06, h, ivory)
        panel(u - width / 2, b + h * 0.72, d + 0.026, width, 0.048, ivory)
      }
    }
    const plaque = (b: number, d: number, width: number, h: number, color: number, center = mid) => {
      const title = labels.find((v) => !v.retail && /LİSESİ|OKULU|CAMİİ/.test(v.text))
      if (!title) return
      box(center - width / 2 - 0.055, b - 0.055, d - 0.06, width + 0.11, h + 0.11, 0.09, color, true)
      placeLabel(l, at, title, center - width / 2, b, d + 0.045, width, h)
    }
    if (ulu) {
      if (entry) uluRoof(l, f, w, y, detail, branch)
      const count = entry ? 5 : 7,
        step = (w - 1.2) / count
      for (let k = 0; k < count; k++) {
        const u = 0.6 + step * (k + 0.5),
          door = entry && k === 2
        box(u - step / 2 - 0.13, 0, 0, 0.26, y - 0.22, 0.22, 0xe1cdb1, true)
        const width = step * 0.78
        opening(u, door ? 0.18 : 0.97, width, door ? 3.02 : 2.23, 0.064, door ? 17 : 56, 0x915f43)
        arch(l, f, u, 3.2, width + 0.18, 1.68, 0.1, 0x915f43, 0x405050, detail)
        panel(u - 0.047, 3.2, 0.118, 0.094, 1.55, 0x915f43)
        if (detail === 2 && k > 0) {
          const cx = u - step / 2
          for (let i = 0; i < 8; i++) {
            const angle = (v: number) =>
              f.at(
                cx + Math.cos((v * Math.PI) / 4) * 0.196,
                4.29 + Math.sin((v * Math.PI) / 4) * 0.196,
                0.235,
              )
            const center = at(cx, 4.29, 0.235)
            l.solid.quad(center, angle(i), angle(i + 1), center, 0xb78352)
          }
        }
        if (detail || entry) {
          opening(u, 5.96, 1.24, 1.45, 0.075, 16, 0x907055)
          arch(l, f, u, 7.41, 1.42, 0.98, 0.12, 0x907055, 0x506567, detail)
        }
      }
      box(0, 5.4, 0, w, 0.18, 0.26, cornice, true)
      if (entry) {
        flight(l, f, mid, 4.5, 0.18, detail)
        plaque(4.85, 0.29, 3.6, 0.52, brass)
      }
      continue
    }

    if (nursery) {
      // Repeat clay courses on reducing trapezoids. A single triangular
      // texture stretches the tiles across the entire twenty-five metre eave.
      const divisions = detail ? 4 : 1
      const course = (level: number, i: number): XYZ => {
        const t = level / divisions,
          u = i / divisions
        return [
          x * (1 - t - u) + xx * u + 294.42 * t,
          y + (6.42 - y) * t,
          z * (1 - t - u) + zz * u + 1051.78 * t,
        ]
      }
      for (let row = 0; row < divisions; row++)
        for (let i = 0; i < divisions - row; i++)
          l.solid.quad(
            course(row, i),
            course(row, i + 1),
            course(row + 1, Math.min(i + 1, divisions - row - 1)),
            course(row + 1, i),
            0xb66949,
            29,
          )
      if (entry) {
        for (const u of [5.6, 10.5]) {
          box(u, 4.16, -5.84, 0.67, 2.56, 0.67, 0xe1c2aa)
          box(u - 0.09, 6.72, -5.93, 0.85, 0.14, 0.85, 0x66554b)
        }
        flight(l, f, mid, 3.8, 0.33, detail)
        opening(mid, 0.32, 2.56, 2.38, 0.07, 17, 0x855757)
        for (const u of [mid - 2, mid + 1.89]) box(u, 0, 1.45, 0.11, 2.68, 0.11, 0x765455)
        // Segmental canopy over the gate, kept within the available setback.
        for (let i = 0; i < 10; i++) {
          const u = i * 0.4 - 2,
            top = (t: number) => 2.68 + 0.62 * (1 - (t * t) / 4)
          l.solid.quad(
            at(mid + u, top(u), 1.65),
            at(mid + u + 0.4, top(u + 0.4), 1.65),
            at(mid + u + 0.4, top(u + 0.4), 0),
            at(mid + u, top(u), 0),
            0xbc818c,
          )
          l.solid.quad(
            at(mid + u, 2.63, 1.65),
            at(mid + u + 0.4, 2.63, 1.65),
            at(mid + u + 0.4, top(u + 0.4), 1.65),
            at(mid + u, top(u), 1.65),
            0xd6a6b6,
          )
        }
        plaque(2.69, 1.68, 2.85, 0.4, 0xb48398)
      }
      for (let i = 0; i < 9; i++) {
        if (entry && i === 4) continue
        const u = ((i + 0.5) * w) / 9
        opening(u, 0.97, 1.68, 1.64, 0.06, 16, [0x86a152, 0xa75653, 0x6594ab][i % 3])
        if (detail === 2 && entry && (i === 1 || i === 2)) panel(u + 0.26, 2.68, 0.16, 0.74, 0.53, ivory, 26)
      }
      continue
    }
    if (ferhat && entry) {
      // Raised ground floor and four deep, stepped bays. The doors sit
      // behind the colonnade. Both school names refer to this single hall.
      const step = w / 4
      flight(l, f, mid, w - 1.24, 2.11, detail)
      box(0, 2.02, 0, w, 0.11, 1.08, ivory, true)
      box(0, 10.12, 0, w, 1.89, 1.09, 0xeac394, true)
      for (let k = 0; k <= 4; k++) {
        const u = step * k
        box(u - 0.18, 2.12, 0, 0.36, 8.08, 1.08, 0xd6a577, true)
        box(u - 0.23, 2.12, 0.92, 0.46, 0.38, 0.22, ivory)
        if (k === 4) break
        const c = u + step / 2
        opening(c, 2.16, step - 0.8, 2.74, 0.07, 17)
        opening(c, 6.51, step - 1.12, 1.79)
        arch(l, f, c, 8.3, step - 0.74, 1.29, 0.089, ivory, 0x405055, detail)
        for (let row = 0; row < 4; row++) {
          const inset = 0.15 + row * 0.22
          for (const edge of [u, u + step - inset])
            box(edge, 8.43 + row * 0.425, 0.12, inset, 0.43, 0.92, umber, true)
        }
        for (let i = 0; i < 2; i++)
          panel(u + ((i + 0.5) * step) / 2 - 0.46, 10.65, 1.104, 0.92, 0.62, 0x45677c)
      }
      box(0, 5.56, 0, w, 0.36, 1.12, umber, true)
      plaque(5.28, 1.25, 5.21, 0.83, ivory)
      continue
    }
    // Paired stair towers cap the wings facing the playground.
    if (ferhat && (bay === 14 || bay === 6)) {
      const stripe = w * 0.33
      panel(0, 0, 0.02, w, y - 0.18, umber, 57)
      box(mid - stripe, 0, 0, 2 * stripe, y + 0.56, 0.31, 0xe2b78f, true)
      panel(mid - stripe * 0.43, 0.3, 0.33, stripe * 0.86, y - 0.44, 0x527386)
      const light = stripe * 0.46
      opening(mid, 0.33, light, 9.55, 0.345, 56)
      arch(l, f, mid, 9.88, light + 0.18, 1.45, 0.38, ivory, 0x3b5565, detail)
      for (let i = 1; i <= 3; i++) panel(mid - light / 2, 0.22 + i * 2.45, 0.392, light, 0.13, ivory)
      for (const side of [-1, 1])
        for (let i = 0; i < 3; i++) opening(mid + side * w * 0.412, 3.04 + i * 3.13, 0.88, 2.24, 0.07)
      box(mid - stripe * 0.55, y + 0.52, 0, 1.1 * stripe, 0.39, 0.34, 0xe2b78f, true)
      continue
    }
    if (ferhat && (bay === 18 || bay === 2)) {
      box(0, 0, -0.02, w, y + 0.73, 0.23, 0xe2b78f, true)
      for (let i = 0; i < 3; i++) {
        opening(mid, 2.84 + i * 3.1, w - 1.54, 1.67, 0.255)
        if (i === 0) continue
        box(0, 2.48 + i * 3.1, 0.23, w, 0.95, 0.8, umber)
        for (const t of [0.32, 0.68]) panel(t * w - 0.32, 2.7 + i * 3.1, 1.052, 0.64, 0.46, 0x526578)
      }
      arch(l, f, mid, 10.61, w - 1.1, 1.94, 0.29, 0xcb966f, 0x966d4d, detail)
      continue
    }

    if (lise && entry) {
      // The projecting stair landing shelters a recessed glazed lobby.
      const center = w * 0.61,
        step = 2.84
      flight(l, f, center, 6.12, 1.33, detail)
      box(center - 5.49, 4.02, 0, 10.98, 0.85, 1.47, 0xe2c1af, true)
      for (const u of [center - 5.1, center - 2.21, center + 2.21, center + 5.1])
        box(u - 0.2, 0, 0.96, 0.4, 4.04, 0.4, 0xca9c8c)
      opening(center, 1.34, 3.79, 2.62, 0.075, 17)
      for (const side of [-1, 1]) opening(center + side * 3.6, 1.81, 2.29, 1.97)
      plaque(4.1, 1.51, 5.58, 0.69, 0xe7c871, center)
      for (let i = -3; i <= 3; i++) {
        const u = center + step * i
        if (Math.abs(i) >= 2) opening(u, 1.18, 1.58, 1.92)
        for (let k = 0; k < 3; k++) opening(u, 5.04 + k * 2.87, 1.63, 1.71)
        box(u - step / 2 - 0.12, 0, 0, 0.24, y - 0.19, 0.18, 0xc39b91, true)
      }
      for (let i = 0; i < 4; i++) {
        for (const u of [7.74, 9.31, 10.88]) opening(u, 1.33 + i * 3.08, 0.72, 1.54)
        opening(4.34, 1.08 + i * 3.1, 4.12, 1.69, 0.32, 56)
        if (i === 0) box(1.96, 0, 0, 4.76, y, 0.28, 0xb18579, true)
      }
      box(1.56, y, 0, 5.56, 0.24, 0.84, ivory, true)
      box(w - 4.15, y, -6.21, 3.84, 1.11, 5.8, 0xbb968c)
      continue
    }

    if (w < 2.9) continue
    const count = Math.max(1, Math.floor(w / (ferhat ? 2.36 : 2.89))),
      step = w / count
    for (let k = 0; k < count; k++) {
      const u = (k + 0.5) * step
      if (ferhat) {
        opening(u, 0.54, 1.03, 0.87)
        for (let i = 0; i < 3; i++) {
          const b = 2.25 + i * 3.24
          opening(u, b + 0.49, 1.43, 1.81)
          if (detail) panel(u - 0.66, b - 0.19, 0.045, 1.32, 0.42, 0x597580)
          if (detail === 2)
            for (let m = 1; m < 4; m++) panel(u - 0.68 + 0.34 * m, b - 0.19, 0.063, 0.043, 0.42, ivory)
        }
      } else {
        const strip = bay === 4 && k === 0
        for (let i = 0; i < 4; i++)
          opening(u, 1.1 + i * 3.14, strip ? step - 0.38 : 1.63, 1.73, 0.062, strip ? 56 : 16)
        if (detail) box(u - step / 2, 0.4, 0, 0.16, y - 0.57, 0.16, 0xbd9589, true)
      }
    }
  }
  return true
}
