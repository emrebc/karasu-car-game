import type { Building } from './world'
import type { Layers, branch, facade } from './city'
import type { FacadeProfile } from './city-profiles'

type Skin = ReturnType<typeof facade>
type Home = FacadeProfile & {
  rhythm: 'brick' | 'pilaster' | 'wood' | 'frame' | 'stripe' | 'bay'
  gallery?: boolean
  parapet?: boolean
  stone: number
}

// A common architectural vocabulary for blocks in the same mapped courtyard.
// No POI is created, and inferred clusters receive no name or address.
const blocks = new Map<number, Home>()
const compounds = new Map<number, Home>()
function design(rhythm: Home['rhythm'], shell: number, trim: number, stone: number, gallery = false): Home {
  return {
    rhythm,
    shell,
    trim,
    stone,
    gallery,
    parapet: rhythm === 'stripe' || rhythm === 'bay',
    enclosed: rhythm === 'bay',
    finish: rhythm === 'brick' || rhythm === 'stripe' ? 'siding' : 'plaster',
  }
}
function group(ids: number[], spec: Home) {
  for (const id of ids) blocks.set(id, spec)
}
compounds.set(280027158, design('brick', 0xd2af98, 0x8c4a33, 0x743b28))
compounds.set(997359550, design('stripe', 0xeee8db, 0x7e959c, 0x68665d, true))
compounds.set(317527409, design('frame', 0xe4d7c4, 0xa66146, 0x806856))
group([996615324, 996615325, 996615326], design('wood', 0xe0ded5, 0x474b52, 0x935c3a, true))
group([385764038], design('pilaster', 0xe2c5ad, 0x734e3d, 0x675143))
group([385764039], design('bay', 0xf0e0c5, 0x658080, 0x706359))
group([997210698], design('stripe', 0xe8dcc5, 0xa8764a, 0x696652))
group([1308588667], design('wood', 0xe4d4b8, 0x554d45, 0xaa7248))
group([1308588668], design('frame', 0xe3ded1, 0x58636a, 0x423934, true))
// Pool 991193783. The roof lanterns and warm, full-height surrounds are
// interpreted from the project photos. No guessed unit numbers.
group(
  [
    991193766, 991193767, 991193768, 991193769, 991193770, 991193772, 991193773, 991193774, 991193775,
    991193776, 991193777, 991193778, 991193779, 991193780, 991193781, 991193782,
  ],
  design('pilaster', 0xf1ebe0, 0x8b5b45, 0x56453a, true),
)
group(
  [991629339, 991629340, 991629341, 991629342, 991629343, 991629344],
  design('stripe', 0xf2ede5, 0xab5c49, 0xa09a8e, true),
)
group(
  [996630983, 996630984, 996630985, 996630989, 996630990],
  design('frame', 0xeeeef0, 0x364457, 0x344058, true),
)
// 2019 street sequence, east side of Plaj Cd. No historical shop signs.
group([1086957871], design('bay', 0xe4d5c9, 0x6d4740, 0x81665d))
group([998097092], design('pilaster', 0xe5d2b2, 0x936453, 0x6e594e))

// The two connected segments of 184. Sokak and the end lots within 30 m.
// Maintain common roof and window details on each group of repeated plans.
compounds.set(846948672, design('stripe', 0xeee5d3, 0xb78058, 0x836457, true))
group([-6007, -41503, -71907], design('frame', 0xe6d9ca, 0xa16950, 0x76503f, true))
group([-281, -43043, -20622], design('pilaster', 0xe6dbc8, 0x96735e, 0x6c5b44))
group([-26955, -283, -38801], design('bay', 0xe9dccf, 0x90624c, 0x655345))
group([-46735, -26207, -23221, -45641], design('wood', 0xf3eade, 0x65574b, 0x9a6b4d))
group([-70373, -57445, -24365, -10055], design('stripe', 0xedd5b2, 0x9a654b, 0x664c40, true))
group([-30383, -49808, -75232, -54375], design('bay', 0xdfd3b9, 0x758788, 0x5e5550))
group([-67345, -74888, -33081], design('frame', 0xdacea8, 0x6f6354, 0x67594e))
group([-70736, -48691, -60822], design('pilaster', 0xd8c0a4, 0xa57a68, 0x6e5849, true))
group([-60824, -20625], design('wood', 0xd4c0a7, 0x736157, 0x8a7463))
group([-31514, -36525], design('stripe', 0xe5dacc, 0x938778, 0x766b5f, true))
group([-60819, -19809, -51713, -43442], design('bay', 0xe3c698, 0x91755f, 0x6c5643))

export function residence(b: Building) {
  return blocks.get(b.id ?? NaN) ?? compounds.get(b.zoneId ?? NaN)
}

export function apartmentTrim(
  style: Home,
  { box, panel }: Skin,
  w: number,
  h: number,
  floors: number,
  count: number,
  entrance: number,
  foyer: boolean,
  close: boolean,
) {
  if (w < 3.4 || floors < 2) return
  const { trim, stone, rhythm } = style,
    bay = w / count,
    roof = h * floors
  const cream = 0xf2efe5
  const course = rhythm === 'brick' ? 0xc29478 : rhythm === 'wood' ? 0x584437 : trim
  const projection = rhythm === 'brick' ? 0.49 : 0.24
  box(0, roof - 0.18, 0, w, 0.21, projection, trim, true)
  panel(0, roof - 0.22, projection - 0.01, w, 0.039, 0x463c38)
  if (rhythm === 'stripe' || rhythm === 'brick' || rhythm === 'bay') {
    for (let k = 1; k < floors; k++) {
      box(0, k * h - 0.112, 0, w, 0.158, 0.196, course, true)
      panel(0, k * h + 0.049, 0.193, w, 0.048, cream)
    }
    if (close && rhythm === 'brick') {
      // Bonded terracotta corner dressings and timber fascia tails.
      for (let x = 0.13; x < w - 0.08; x += 0.68) box(x, roof - 0.28, 0, 0.086, 0.133, 0.48, 0x663d2e, true)
      for (let k = 0; k < roof / 0.25 - 2; k++) {
        const width = k % 2 ? 0.34 : 0.49
        for (const u of [0, w - width])
          panel(u, 0.22 + k * 0.25, 0.137, width, 0.234, k % 3 ? 0xb37a61 : 0xb99179, 57)
      }
    }
  } else {
    // Deep reveals and staggered slats around the stair core, leaving
    // the pane openings between structural axes clear.
    for (let j = 0; j <= count; j++) {
      if (rhythm === 'frame' && j !== entrance && j !== entrance + 1 && j > 0 && j < count) continue
      const bw = rhythm === 'frame' ? 0.36 : 0.205
      const x = Math.max(0, Math.min(w - bw, j * bay - bw / 2))
      box(x, h - 0.04, 0, bw, roof - h, 0.205, trim, true)
      if (close) {
        panel(x + 0.035, h + 0.02, 0.207, bw - 0.07, roof - h - 0.1, stone, rhythm === 'wood' ? 30 : 57)
        if (rhythm === 'pilaster')
          for (let k = 1; k < floors; k++)
            box(x - 0.04, k * h + 0.076, 0.12, bw + 0.08, 0.125, 0.164, cream, true)
      }
    }
    if (rhythm === 'frame' && count >= 3) {
      for (let k = 1; k <= floors; k++) box(entrance * bay, k * h - 0.19, 0.1, bay, 0.212, 0.18, trim, true)
    }
    if (close && rhythm === 'wood') {
      for (let k = 1; k < floors; k++)
        for (let j = 0; j < 4; j++)
          panel(
            entrance * bay + 0.193,
            k * h + 0.1 * j,
            0.095,
            bay - 0.386,
            0.088,
            j % 2 ? 0x905c3d : 0x815435,
          )
    }
  }
  if (!foyer || !close || bay < 2.25 || h < 2.46) return
  const left = entrance * bay + 0.075,
    width = bay - 0.15
  const top = Math.min(h - 0.36, 2.62)
  box(left, top, 0.135, width, 0.123, 1.05, stone, true)
  box(left, top + 0.123, 0.14, width, 0.077, 1.08, trim, true)
  for (const x of [left, left + width - 0.156]) {
    box(x, 0.11, 0.08, 0.156, top - 0.11, 0.235, stone, true)
    box(x + 0.016, 1.72, 0.31, 0.123, 0.32, 0.072, 0x303438, true)
    panel(x + 0.032, 1.76, 0.384, 0.091, 0.233, 0xffdea7, 24, undefined, 2)
    if (rhythm === 'brick' || rhythm === 'pilaster')
      box(x, 0.092, 1.016, 0.14, top - 0.093, 0.141, trim, true)
  }
  if (rhythm === 'wood' || rhythm === 'frame')
    for (let j = 0; j < 6; j++)
      box(left + (width * j) / 6, top - 0.059, 0.23, 0.061, 0.058, 0.91, stone, true)
  panel(left + 0.125, top - 0.055, 1.17, width - 0.25, 0.048, 0xe4d6bd)
}

export function workshop(
  l: Layers,
  { box, panel }: Skin,
  detail: number,
  w: number,
  roof: number,
  seed: number,
) {
  const span = w / Math.max(1, Math.round(w / 6.2))
  const top = Math.min(4.5, roof * 0.63)
  const colours = [0x4b6870, 0x3d515f, 0xa3957a, 0x906352, 0x7c8686]
  for (let j = 0; j < Math.round(w / span); j++) {
    const a = span * j,
      tint = colours[(seed + 7 * j) % colours.length]
    panel(a, -0.1, 0, span, roof + 0.22, 0xd0c8b9, 30)
    panel(a + 0.18, 0.058, 0.035, span - 0.36, top, tint, 54)
    if (!detail) continue
    const clear = roof - top - 0.68
    box(a, 0, 0, 0.18, roof + 0.09, 0.23, 0x706c60, true)
    box(a + 0.11, top, 0.03, span - 0.11, 0.4, 0.41, 0x4e4e48, true)
    panel(a + 0.13, top + 0.043, 0.45, span - 0.2, 0.307, tint, 30)
    if (clear > 1) {
      const y = top + 0.64 + 0.42 * clear,
        high = Math.min(1.59, 0.49 * clear)
      panel(a + 0.26, y, 0.064, span - 0.52, high, 0xb6c1c4, 16, l.glass)
      box(a + 0.2, y - 0.109, 0, span - 0.4, 0.106, 0.19, 0x78786d, true)
      if (detail === 2)
        for (let k = 1; k < 5; k++) panel(a + 0.26 + ((span - 0.52) * k) / 5, y, 0.077, 0.061, high, 0x495050)
    }
    if (detail === 2) {
      for (let k = 0; k < 5; k++) {
        const x = a + 0.36 + (k * (span - 0.59)) / 5
        panel(x, top - 0.78, 0.047, (span - 0.59) / 5 - 0.12, 0.35, 0x404848)
        panel(x + 0.04, top - 0.742, 0.054, (span - 0.59) / 5 - 0.2, 0.26, 0x919c9c, 16, l.glass)
      }
      if ((seed + j) % 3 !== 1) {
        box(a + span - 1.31, 0.05, 0.06, 1.02, 2.22, 0.085, 0x383d39, true)
        panel(a + span - 1.254, 0.11, 0.15, 0.91, 2.09, tint, 30)
        panel(a + span - 1.207, 1.16, 0.157, 0.81, 0.97, 0xd3dcda, 16, l.glass)
        box(a + span - 1.18, 1.01, 0.145, 0.18, 0.04, 0.06, 0xcac3b7, true)
      }
      for (let k = 0; k < 6; k++)
        panel(a + 0.01, 0.12 + 0.157 * k, 0.24, 0.16, 0.158, k % 2 ? 0xe2ad3f : 0x292d2d)
    }
  }
  box(0, roof - 0.23, 0, w, 0.34, 0.31, 0x575e5d, true)
}

type Point = [number, number]
// Anonymous memorial stones. Regular walking aisles and small clusters of
// trees are an interpretation, not a record of individual graves.
export function graveGarden(ring: Point[]) {
  const places: { x: number; z: number; tree: boolean }[] = []
  const xs = ring.map((p) => p[0]),
    zs = ring.map((p) => p[1])
  let seed = 319
  const r = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  for (let z = Math.min(...zs); z < Math.max(...zs); z += 4.3)
    for (let x = Math.min(...xs); x < Math.max(...xs); x += 3.5) {
      const a = x + 0.7 * r(),
        b = z + 0.7 * r()
      let inside = false,
        margin = Infinity
      for (let i = 0; i < ring.length; i++) {
        const [u, v] = ring[i],
          [e, f] = ring[(i + 1) % ring.length]
        if (v > b !== f > b && a < ((e - u) * (b - v)) / (f - v) + u) inside = !inside
        const dx = e - u,
          dz = f - v
        const k = Math.max(0, Math.min(1, ((a - u) * dx + (b - v) * dz) / Math.max(1e-9, dx * dx + dz * dz)))
        margin = Math.min(margin, Math.hypot(a - u - k * dx, b - v - k * dz))
      }
      if (inside && margin > 1.85 && (a + b * 0.43) % 34 > 3 && r() > 0.18)
        places.push({ x: a, z: b, tree: r() < 0.077 })
    }
  return places
}
export function marker(l: Layers, { at, box }: Skin, ring: typeof branch, detail: number, r: () => number) {
  const stone = [0xc9c0aa, 0xe7e4da, 0xb7ab94, 0xc5bfae, 0x918877][Math.floor(r() * 5)]
  const top = 0.72 + r() * 0.74,
    width = 0.21 + r() * 0.24
  box(-width / 2, 0, -0.7, width, top, 0.17, stone)
  if (detail < 2) return
  if (r() < 0.22) {
    ring(l.solid, at(0, top, -0.606), at(0, top + 0.27, -0.606), width * 0.33, width * 0.59, stone, 7)
    ring(l.solid, at(0, top + 0.27, -0.606), at(0, top + 0.34, -0.606), width * 0.59, width * 0.38, stone, 7)
  } else box(-width / 2 - 0.01, top, -0.71, width + 0.02, 0.068, 0.19, stone)
  box(-0.47, 0.02, -0.914, 0.94, 0.159, 1.94, stone)
  l.solid.quad(
    at(-0.384, 0.182, -0.51),
    at(0.384, 0.182, -0.51),
    at(0.384, 0.182, 0.928),
    at(-0.384, 0.182, 0.928),
    0x82765f,
    57,
  )
}

// Unit normals in the XZ plane, independent of ring winding and vertex order.
// The shortest distance to a road picks a side lane on a number of corners.
const directions = new Map<number, Point>([
  [997646850, [-1, 0]],
  [1086957872, [-1, 0]],
  [996630960, [-1, 0]],
  [991632030, [1, 0]],
  [998097085, [1, 0]],
  [991632029, [1, 0]],
  [-68093, [0.968, 0.25]],
])
export function observedFace(id: number | undefined, points: Point[], fallback: number) {
  const direction = directions.get(id ?? NaN)
  if (!direction) return fallback
  let best = 0.82,
    choice = fallback
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i],
      [a, b] = points[(i + 1) % points.length],
      width = Math.hypot(a - x, b - z)
    if (width < 5) continue
    const score = ((z - b) * direction[0] + (a - x) * direction[1]) / width
    if (score > best) {
      choice = i
      best = score
    }
  }
  return choice
}

// The two pump islands are estimates in the apron east of the mapped shop.
// Their positions and shade are deliberately independent of shop signage.
export function forecourt(l: Layers, frame: typeof facade, ring: typeof branch, detail: number) {
  const { box, panel, at } = frame(l.solid, -1525.61, -33.99, 0.9676, 0.2525)
  const white = 0xf3f1eb,
    grey = 0x535453,
    yellow = 0xffbc13
  box(-4, -0.01, -6.77, 21, 0.089, 13.92, 0x99948c)
  // Paved vehicle access on the east side, away from the neighbouring block.
  box(11.84, -0.014, 7.14, 5.15, 0.084, 15.12, 0x99948c)
  box(0, 4.63, -5.6, 14.9, 0.69, 11.6, white)
  box(-0.03, 5.05, -5.63, 14.96, 0.23, 11.66, yellow)
  box(-0.04, 5.0, -5.64, 14.98, 0.054, 11.68, 0xbd3424)
  for (const x of [3.1, 11.8]) {
    box(x - 0.215, 0.1, -0.2, 0.43, 4.56, 0.43, white)
    if (!detail) continue
    box(x - 0.89, 0.08, -1.54, 1.78, 0.17, 3.08, 0x6a6765)
    for (const d of [-1.26, 0.51]) {
      box(x - 0.55, 0.25, d, 1.1, 1.02, 0.66, white)
      box(x - 0.57, 1.27, d - 0.02, 1.14, 0.49, 0.7, grey)
      box(x - 0.56, 1.76, d - 0.035, 1.12, 0.1, 0.72, yellow)
      if (detail < 2) continue
      panel(x - 0.39, 1.38, d + 0.69, 0.78, 0.3, 0xbbdbcd)
      for (const s of [-1, 1]) {
        let p = at(x + s * 0.52, 1.51, d + 0.32)
        for (let k = 1; k <= 8; k++) {
          const a = (k * Math.PI) / 8
          const q = at(
            x + s * (0.52 + 0.235 * Math.sin(a)),
            1.51 - 0.99 * Math.sin(a) - (0.35 * k) / 8,
            d + 0.32 - (0.207 * k) / 8,
          )
          ring(l.solid, p, q, 0.022, 0.022, 0x292826)
          p = q
        }
      }
    }
    for (const d of [-3.7, 3.7]) {
      box(x - 0.67, 4.595, d, 1.34, 0.036, 0.34, 0xaca9a1)
      l.solid.quad(
        at(x - 0.63, 4.592, d),
        at(x + 0.63, 4.592, d),
        at(x + 0.63, 4.592, d + 0.31),
        at(x - 0.63, 4.592, d + 0.31),
        0xffeac5,
        24,
        2,
      )
    }
  }
}

export function poolEdge(
  l: Layers,
  points: Point[],
  frame: typeof facade,
  ring: typeof branch,
  detail: number,
) {
  const n = points.length
  let area = 0,
    longest = 0,
    long = 0
  for (let j = 0; j < n; j++) {
    const [x, z] = points[j],
      [u, v] = points[(j + 1) % n]
    area += x * v - z * u
    const w = Math.hypot(x - u, z - v)
    if (w > longest) {
      longest = w
      long = j
    }
  }
  for (let j = 0; j < n; j++) {
    const a = points[j],
      b = points[(j + 1) % n]
    const [[x, z], [u, v]] = area > 0 ? [b, a] : [a, b]
    const w = Math.hypot(u - x, v - z)
    if (w < 0.8) continue
    const { at, box } = frame(l.solid, x, z, (u - x) / w, (v - z) / w)
    box(-0.125, 0.017, -0.08, w + 0.25, 0.149, 0.352, 0xe9deca)
    box(0, 0.019, 0.27, w, 0.117, 0.18, 0x888780)
    box(0, 0.019, 0.45, w, 0.113, 0.95, 0xceb597)
    box(0, 0.025, -0.094, w, 0.072, 0.017, 0x2d818f)
    if (detail < 2) continue
    for (let k = 0.525; k < w; k += 0.525) {
      box(k, 0.165, -0.075, 0.014, 0.003, 0.35, 0x9d988e, true)
      for (let q = 0; q < 5; q++) box(k - 0.51 + q * 0.105, 0.134, 0.269, 0.073, 0.009, 0.18, 0xdad9ce, true)
    }
    if (j !== long) continue
    for (const s of [2.1, 2.8]) {
      let p = at(s, 0.13, 0.48)
      for (let i = 0; i <= 12; i++) {
        const t = (i * Math.PI) / 12
        const q = at(s, 0.46 + 0.43 * Math.sin(t), 0.04 + 0.44 * Math.cos(t))
        ring(l.solid, p, q, 0.033, 0.033, 0xc5c9c6, 6)
        p = q
      }
      ring(l.solid, p, at(s, 0.017, -0.4), 0.033, 0.033, 0x878f8e, 6)
    }
    box(2.1, 0.08, -0.48, 0.7, 0.047, 0.16, 0x667674)
  }
}
