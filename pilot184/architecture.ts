import type { Group } from 'three'
import type { Building, Road } from '../src/world'
import { wallClearance } from '../src/city-siting.ts'
import { gate66, rowPlan } from '../src/site66.ts'
import { residence } from '../src/neighbourhood.ts'
import { Details, local, random, type Frame, type XYZ } from './decor-mesh.ts'
import { fittings } from './decor-fittings.ts'

// The facade basis is the same as city.frontage. Keep the orientation and
// window spacing of the current scene. All architectural additions below are
// estimates, not field observations. Never infer a number, sign or tenant.
function oriented(b: Building) {
  const p = b.points
  const area = p.reduce(
    (sum, [x, z], i) => sum + x * p[(i + 1) % p.length][1] - z * p[(i + 1) % p.length][0],
    0,
  )
  return area > 0 ? { ...b, points: p.slice().reverse() } : b
}
const cream = 0xe6ddca,
  dark = 0x3c4141,
  copper = 0x785243,
  stone = 0xc7b5a4

export function addArchitecture(parent: Group, buildings: Building[], roads: Road[] = []) {
  const streets = roads.flatMap(({ width, points }) =>
    points.slice(1).map(([x, z], i) => {
      const dx = points[i][0] - x,
        dz = points[i][1] - z
      return {
        x,
        z,
        dx,
        dz,
        inv: 1 / Math.max(dx * dx + dz * dz, 0.00001),
        clearance: width * 0.5,
        boulevard: false,
      }
    }),
  )
  // The mapped corners of these six properties sit closer than two metres
  // to the carriageway. Do not project balcony details without clearance data.
  const narrow = new Set([-28836, -31514, -10055, -36525, -60822, -71907])
  const masonry = new Details(),
    metal = new Details(),
    fabric = new Details()
  const { gatePot, pot, flowerBox, condenser, cafeSet, laundry, shade } = fittings(masonry, metal, fabric)

  function drain(f: Frame, u: number, h: number, d: number, site = false) {
    const { at } = f
    const tone = site ? 0x857970 : 0xc3bfb6
    const z = site ? 0.198 : 0.219,
      cap = site ? 0.062 : 0.052
    metal.pipe(at(u, 0.115, z), at(u, h - 0.44, z), cap, tone)
    metal.pipe(at(u, h - 0.48, z), at(u, h - 0.15, d), cap, tone)
    metal.pipe(at(u, h - 0.176, d), at(u, h + 0.009, d), cap, tone, 8, cap * 1.41)
    metal.pipe(at(u, 0.299, z), at(u, 0.112, z + 0.155), cap, tone, 8, cap, true)
    for (let y = 0.53; y < h - 0.53; y += 2.89) {
      metal.pipe(at(u, y, z), at(u, y + 0.049, z), cap + 0.009, dark)
      metal.box(f, u - 0.036, y, 0.014, 0.072, 0.046, z - 0.012, 0x736b64)
    }
  }

  function gate() {
    const f = local([gate66.x, gate66.z], [gate66.x + 0.9088, gate66.z + 0.41724])
    const { at } = f,
      rand = random(660184)
    // Leave the existing name panel and the two emissive panes exposed.
    for (const s of [-1, 1]) {
      const u = s * 1.958
      for (let j = 0; j < 8; j++) {
        const tone = [0x9e8269, 0x947b65, 0x876e5e, 0x937864][Math.floor(rand() * 4)]
        const dy = 0.362 + j * 0.268
        if (j === 5 || j === 6) {
          for (const a of [-0.202, 0.124]) masonry.box(f, u + a, dy, 2.091, 0.078, 0.256, 0.553, tone)
        } else masonry.box(f, u - 0.202, dy, 2.091, 0.404, 0.256, 0.553 + (j % 3) * 0.004, tone)
      }
      masonry.box(f, u - 0.245, 2.475, 2.047, 0.49, 0.111, 0.659, stone)
      masonry.box(f, u - 0.241, 0.323, 2.048, 0.482, 0.042, 0.654, 0xaa9279)
      metal.box(f, u - 0.122, 1.795, 2.65, 0.244, 0.047, 0.066, dark)
      metal.box(f, u - 0.139, 2.271, 2.599, 0.278, 0.055, 0.144, dark)
      for (const x of [-0.12, 0.105]) metal.box(f, u + x, 1.79, 2.634, 0.017, 0.495, 0.058, dark)
      metal.box(f, u - 0.115, 2.047, 2.669, 0.23, 0.017, 0.021, dark)
      for (const t of [-1, 1]) {
        metal.pipe(at(u + t * 0.093, 1.823, 2.704), at(u + t * 0.093, 2.297, 2.704), 0.008, 0x9c7a4e, 6)
        for (const y of [1.819, 2.29])
          metal.pipe(
            at(u + t * 0.093, y, 2.697),
            at(u + t * 0.093, y, 2.729),
            0.014,
            0xac8854,
            7,
            0.014,
            true,
          )
      }
      metal.box(f, u - 0.155, 2.313, 2.588, 0.31, 0.018, 0.173, 0x77563d)
      metal.box(f, u - 0.086, 2.328, 2.594, 0.172, 0.033, 0.113, dark)
      // Lantern glass diffusor is behind this cage in the game.
      for (const y of [2.585, 3.151]) {
        metal.pipe(at(s * 2.307, y, 2.732), at(s * 2.307, y, 2.755), 0.024, 0xd1aa74, 10, 0.024, true)
      }
      for (let n = 0; n < 6; n++) {
        const start = s === -1 ? -15.7 : 2
        const x = start + 0.236 + n * 2.255
        masonry.box(f, x, 0.073, 2.531, 2.16, 0.029, 0.051, 0x9e8d79)
        metal.box(f, x, 0.559, 2.364, 2.08, 0.034, 0.046, dark)
        for (let i = 0; i < 8; i++) {
          const a = x + (i * 2.08) / 8 + 0.107
          metal.box(f, a, 0.539, 2.382, 0.021, 0.59, 0.025, dark)
          metal.pipe(at(a + 0.01, 1.17, 2.384), at(a + 0.01, 1.241, 2.384), 0.025, dark, 4, 0.002)
        }
      }
      for (let n = 0; n < 7; n++) {
        const x = (s === -1 ? -15.7 : 2) + n * 2.255
        masonry.box(f, x - 0.009, 0.081, 2.222, 0.208, 0.345, 0.341, 0xc4b3a1)
        masonry.box(f, x - 0.029, 1.207, 2.196, 0.248, 0.047, 0.386, 0xa6927a)
        masonry.box(f, x - 0.013, 1.319, 2.216, 0.216, 0.033, 0.344, 0xe1d4c1)
      }
      gatePot(f, s * 2.422, 3.025, 0.282, rand, false)
      gatePot(f, s * 3.015, 2.963, 0.216, rand, true)
    }
    metal.box(f, -2.421, 2.487, 2.06, 4.842, 0.052, 0.718, copper)
    metal.box(f, -2.526, 3.217, 1.962, 5.052, 0.052, 0.891, copper)
    // Short pitched tile roof with curved ridges over the entry.
    const tile = [0x843e30, 0xac5a41, 0x9b4830, 0x974533]
    for (let i = 0; i < 26; i++) {
      const x = -2.55 + i * 0.196
      for (const s of [-1, 1]) {
        const a = at(x, 3.528, 2.405),
          b = at(x, 3.321, 2.405 + s * 0.514)
        const c = at(x + 0.196, 3.321, 2.405 + s * 0.514),
          d = at(x + 0.196, 3.528, 2.405)
        masonry.quad(a, b, c, d, tile[Math.floor(rand() * 4)])
        masonry.pipe(a, b, 0.041, 0xbc6243, 8, 0.047, true)
      }
    }
    masonry.pipe(at(-2.58, 3.537, 2.405), at(2.58, 3.537, 2.405), 0.074, 0xa65640, 10, 0.074, true)
  }

  function tower(f: Frame, m: number, step: number, rand: () => number) {
    const { at } = f
    // Hollow trim around each stairwell, plus a separate, shaded stone landing.
    for (const side of [-1, 1]) {
      const x = m + side * 1.016
      masonry.box(f, x - 0.047, 2.81, 0.015, 0.094, 6.308, 0.149, cream)
      metal.box(f, x + side * 0.045 - 0.009, 2.879, 0.138, 0.018, 6.116, 0.038, 0x8a7664)
      metal.pipe(at(m + side * 1.236, 2.08, 0.099), at(m + side * 1.236, 2.642, 1.292), 0.019, 0x786756)
      masonry.box(f, m + side * 1.088 - 0.033, 0.193, 1, 0.066, 0.571, 0.067, 0x71614d)
      metal.pipe(at(m + side * 1.088, 0.749, 1.06), at(m + side * 1.088, 0.964, 0.312), 0.026, dark)
      metal.pipe(at(m + side * 1.088, 0.308, 0.484), at(m + side * 1.088, 0.927, 0.484), 0.016, dark)
    }
    masonry.box(f, m - 1.371, 2.548, 0.141, 2.742, 0.061, 1.288, 0x6a5e50)
    metal.box(f, m - 1.437, 2.754, 1.514, 2.874, 0.046, 0.046, copper)
    masonry.box(f, m - 0.411, 0.349, 0.369, 0.822, 0.019, 0.426, 0x51483b)
    // Compact mailboxes beside each entry, without fabricated names.
    for (let j = 0; j < 3; j++) {
      const u = m - 1.399
      metal.box(f, u, 0.928 + j * 0.14, -0.005, 0.247, 0.137, 0.123, 0x645547)
      metal.box(f, u + 0.006, 0.942 + j * 0.14, 0.117, 0.235, 0.105, 0.016, 0x9f9183)
      metal.box(f, u + 0.031, 1.012 + j * 0.14, 0.131, 0.184, 0.019, 0.009, dark)
    }
    // The transom and latch now belong to the recessed leaf in site66.
    for (const level of [1, 2]) {
      const y = 0.32 + level * 2.98
      // Fly screen housings, partly lowered blinds and occasional sill boxes.
      for (const s of [-1, 1]) {
        const u = m + s * step * 0.322,
          w = step * 0.218
        masonry.box(f, u - w / 2 - 0.098, y + 2.368, 0.035, w + 0.196, 0.137, 0.152, cream)
        const n = rand() < 0.32 ? 2 + Math.floor(rand() * 13) : 0
        for (let i = 0; i < n; i++) {
          metal.box(f, u - w / 2, y + 2.309 - i * 0.061, 0.135, w, 0.056, 0.017, 0xd4cfc3)
        }
        if (rand() < 0.26) flowerBox(f, u, y + 0.874, 0.209, rand, 0.843)
        else if (rand() < 0.21) condenser(f, u, y + 0.099)
      }
    }
    for (const s of [-1, 1]) {
      const u = m + s * step * 0.322
      if (rand() < 0.6) flowerBox(f, u, 1.177, 0.209, rand)
    }
    pot(f, m + (rand() < 0.5 ? -1 : 1) * 1.397, 0.004, 0.547, 0.205, rand, rand() < 0.8 ? 0xb9303e : 0xf7d6bc)
  }

  function apartments(f: Frame, k: number, levels: number, step: number, j: number, rand: () => number) {
    const { at } = f,
      u = step * k,
      w = step * 0.55,
      x = u + 0.2,
      mid = x + w / 2
    const cloth = [0x597d77, 0xab5842, 0x54728a, 0xb78e5a]
    for (let level = 0; level < levels; level++) {
      const y = 0.32 + 2.98 * level
      const glazed = level > 0 && (k * 3 + j + level) % 5 === 1
      if (glazed) {
        for (let l = 1; l < 4; l++)
          metal.box(f, x + (l * w) / 4 - 0.018, y + 0.635, 1.069, 0.036, 2.261, 0.052, cream)
        metal.box(f, x + 0.023, y + 2.487, 1.078, w - 0.046, 0.035, 0.045, cream)
      } else {
        // Vine troughs hung outside the rail. Drying rack and furniture remain inside.
        const key = Math.floor(rand() * 6)
        if (key === 0) laundry(f, mid, y, 0.979, rand)
        if (key === 1 || key === 2) cafeSet(f, mid, y + 0.188, 0.531)
        if (key > 2 || rand() < 0.5) pot(f, x + 0.392, y + 0.187, 0.58, 0.216, rand)
        if (key !== 0 && rand() < 0.68) flowerBox(f, mid + (rand() - 0.5) * 0.92, y + 1.129, 1.101, rand)
        if (rand() < 0.23 || (level === 2 && k === 2 && j === 1))
          shade(f, x + 0.05, y + 2.801, w - 0.1, 1.359, cloth[Math.floor(rand() * 4)])
        for (let l = 0; l < 5; l++) {
          const a = x + 0.049 + ((w - 0.098) * l) / 4
          metal.pipe(at(a, y + 0.604, 1.061), at(a, y + 1.125, 1.061), 0.018, dark, 5)
        }
      }
      metal.box(f, x, y + 0.153, 1.096, w, 0.033, 0.031, 0xa89685)
      const wx = u + step * 0.803
      if (rand() < 0.33) condenser(f, wx, y + 0.113)
      else if (rand() < 0.26) flowerBox(f, wx, y + 0.866, 0.203, rand, 0.803)
    }
  }

  function row(b: Building, plan: NonNullable<ReturnType<typeof rowPlan>>) {
    const rand = random(b.id! | 0)
    const p = b.points,
      roof = 9.28
    const frames = p.map((a, j) => local(a, p[(j + 1) % 4]))
    for (let j = 0; j < 4; j++) {
      const f = frames[j],
        { at, w } = f
      const long = w > 26,
        count = long ? plan.n : 3,
        step = w / count
      metal.pipe(
        at(-0.463, roof + 0.08, 0.523),
        at(w + 0.463, roof + 0.08, 0.523),
        0.074,
        copper,
        10,
        0.074,
        true,
      )
      masonry.box(f, -0.199, roof - 0.257, 0.071, w + 0.398, 0.107, 0.287, 0xcdb99d)
      for (let i = 0.5; i < w; i += 1.45) metal.box(f, i, roof - 0.086, 0.249, 0.047, 0.177, 0.298, 0x73584a)
      for (let k = 0; k < count; k++) {
        const u = k * step,
          m = u + step / 2
        if (long || k === 0) drain(f, long ? u + 0.18 : u + 0.093, roof, 0.522, true)
        if (j === plan.entrance) tower(f, m, step, rand)
        else if (long || k !== 1) apartments(f, k, 3, step, j, rand)
        else {
          for (let level = 0; level < 3; level++) {
            const y = 0.32 + level * 2.98
            masonry.box(f, m - 1.319, y + 2.366, 0.013, 2.638, 0.172, 0.211, cream)
            if (level !== 1) flowerBox(f, m, y + 0.869, 0.21, rand, 1.197)
            if (level === 1) condenser(f, m + 1.842, y + 0.727)
          }
        }
      }
    }
    roof66(frames, masonry, rand)
    if (plan.west) gate()
  }

  for (const input of buildings) {
    const b = oriented(input),
      p = b.points
    const plan = rowPlan(b)
    if (plan) {
      row(b, plan)
      continue
    }
    const rand = random(b.id ?? 0)
    const profile = residence(b)
    const hip = p.length <= 5
    const h = b.height
    const floors = b.levels ?? Math.round(h / 3.1)
    const faces = p.map((a, i) => local(a, p[(i + 1) % p.length]))
    const widest = Math.max(...faces.map((f) => f.w))
    for (const [j, f] of faces.entries()) {
      const { w, at } = f
      if (w < 3) continue
      // Thin, continuous edge at the eaves, including the small shed.
      const d = hip ? 0.324 : 0.147
      metal.pipe(
        at(-0.108, h + 0.063, d),
        at(w + 0.108, h + 0.063, d),
        0.049,
        hip ? 0x654940 : 0x696660,
        8,
        0.049,
        true,
      )
      drain(f, 0.105, h, d)
      if (!profile || w < 6 || w < widest * 0.72 || profile.enclosed) continue
      if (streets.length ? wallClearance(p[j], p[(j + 1) % p.length], streets) < 2 : narrow.has(b.id!))
        continue
      // The two outer bays on a broad residential elevation have open
      // loggias. Keep to the top corners of the walls on all other faces.
      const count = Math.round(w / (widest < 14 ? 3.18 : 3.4)),
        bay = w / count
      const dRail = Math.min(1.36, bay * 0.35)
      for (let level = 1; level < floors; level++) {
        const y = (h * level) / floors
        if (rand() < 0.48) flowerBox(f, w - bay * 0.431, y + 1.082, dRail, rand)
        if (rand() < 0.34 && h / floors > 2.62)
          shade(
            f,
            0.08,
            y + h / floors - 0.255,
            bay - 0.15,
            dRail + 0.103,
            rand() < 0.45 ? 0x896047 : 0x547170,
          )
      }
    }
  }
  masonry.finish(parent, '184 · Kiremit ve taş işçiliği', 0.84, 0.025)
  metal.finish(parent, '184 · Doğrama ve tesisat', 0.53, 0.29)
  fabric.finish(parent, '184 · Tekstil ve çiçekler', 0.92, 0)
}

// Four hips run to the same two ridge endpoints as buildSite66.
function roof66(frames: Frame[], masonry: Details, rand: () => number) {
  const ridge = frames.filter((f) => f.w < 26).map((f) => f.at(f.w / 2, 11.502, -6.6))
  const blend = (a: XYZ, b: XYZ, t: number): XYZ => [
    a[0] + t * (b[0] - a[0]),
    a[1] + t * (b[1] - a[1]),
    a[2] + t * (b[2] - a[2]),
  ]
  const tones = [0xb55e49, 0x964a33, 0xa24d3b, 0xb56445]
  function cap(a: XYZ, b: XYZ) {
    const n = Math.ceil(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) / 0.425)
    for (let i = 0; i < n; i++)
      masonry.pipe(
        blend(a, b, i / n),
        blend(a, b, (i + 1.05) / n),
        0.108,
        tones[Math.floor(rand() * 4)],
        10,
        0.129,
        i === 0 || i === n - 1,
      )
  }
  cap(ridge[0], ridge[1])

  // Pan tiles run down the pitch, with their ends clipped by the hips. Keep
  // the same ridge as the base mesh. Extend the courses over the eave trim.
  for (const f of frames) {
    const { w, at } = f
    const edge = 0.477
    const front = at(-edge, 9.478, edge),
      back = at(w + edge, 9.478, edge)
    const near = (p: XYZ) => {
      const distance = (v: XYZ) => Math.hypot(v[0] - p[0], v[2] - p[2])
      return distance(ridge[0]) < distance(ridge[1]) ? ridge[0] : ridge[1]
    }
    const left = near(front),
      right = near(back)
    cap(front, left)
    const origin = at(0, 0, 0),
      unit = at(1, 0, 0)
    const projection = (p: XYZ) =>
      (p[0] - origin[0]) * (unit[0] - origin[0]) + (p[2] - origin[2]) * (unit[2] - origin[2])
    const a = projection(left),
      b = projection(right)
    const d = Math.sqrt((left[0] - origin[0]) ** 2 + (left[2] - origin[2]) ** 2 - a * a) + edge
    const rows = Math.ceil(d / 0.365)
    const tx = 0.245
    const to = (x: number, t: number, offset: number) => at(x, 9.478 + 2.024 * t + offset, edge - d * t)
    const slope = [0xac5439, 0xb2553d, 0xaa4d37, 0x9f4833, 0xac5036, 0xba6144]
    for (let j = 0; j < rows; j++) {
      const t = j / rows,
        v = (j + 1) / rows
      const lo = -edge + t * (a + edge),
        hi = w + edge + t * (b - w - edge)
      const lo2 = -edge + v * (a + edge),
        hi2 = w + edge + v * (b - w - edge)
      for (let i = Math.floor(lo / tx); i * tx < hi; i++) {
        const x = i * tx
        const l = Math.max(x, lo),
          r = Math.min(x + tx, hi)
        const s = Math.min(hi2, Math.max(x, lo2)),
          e = Math.min(hi2, Math.max(x + tx, lo2))
        const p0 = to(l, t, 0.016),
          p1 = to(r, t, 0.016)
        const color = slope[Math.floor(rand() * slope.length)]
        // Clipped triangles at the hip are under the cap. Keep a full
        // trapezoid except at the last point of the triangular sides.
        if (e - s < 0.0002) masonry.triangle(p0, p1, to(e, v, 0.002), color)
        else masonry.quad(p0, p1, to(e, v, 0.002), to(s, v, 0.002), color)
      }
      masonry.quad(to(lo, t, 0.016), to(hi, t, 0.016), to(hi, t, -0.006), to(lo, t, -0.006), 0x7e3625)
    }
    for (let i = 0; i * tx < w + 0.37; i++) {
      const x = i * tx
      const t = Math.min(1, (x + edge) / (a + edge), (w + edge - x) / (w + edge - b))
      const l = to(x, 0, 0.048),
        r = to(x, t, 0.048)
      const tone = tones[Math.floor(rand() * tones.length)]
      for (const s of [-1, 1])
        masonry.quad(to(x + s * 0.05, 0, 0.006), l, r, to(x + s * 0.05, t, 0.006), tone)
    }
  }
}
