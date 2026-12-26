import type { FacadeProfile } from './city-profiles'

// See docs/SHOP-ENTRIES.md. Only the first five have matched frontage
// photos. Other finishes are illustrative, even when the name is mapped.
type Style =
  | 'produce'
  | 'dining'
  | 'station'
  | 'grocer'
  | 'discount'
  | 'bottles'
  | 'nursery'
  | 'office'
  | 'anonymous'
  | 'service'
  | 'clinic'
type Design = FacadeProfile & { style: Style }
const entries = new Map<number, Design>([
  [997646850, { style: 'produce', finish: 'ribbed', shell: 0xcb6c46, trim: 0x666567, fascia: 0x47484e }],
  [1086957872, { style: 'dining', finish: 'plaster', shell: 0xe5c294, trim: 0xc48373, fascia: 0xb44d27 }],
  [
    -68093,
    { style: 'station', finish: 'ribbed', shell: 0x655d58, trim: 0x3e4141, fascia: 0xffb600, enclosed: true },
  ],
  [998097085, { style: 'dining', finish: 'plaster', shell: 0xece3d6, trim: 0x985c43, fascia: 0x563125 }],
  [991632030, { style: 'dining', finish: 'ribbed', shell: 0xeee0c8, trim: 0x736c60, fascia: 0xeae3d3 }],
  [991632029, { style: 'dining', finish: 'siding', shell: 0xccbca8, trim: 0x785f4a, fascia: 0x663128 }],
  [997240216, { style: 'discount', finish: 'siding', shell: 0xe4cec2, trim: 0x985c43, fascia: 0x049cc8 }],
  [
    997651840,
    {
      style: 'discount',
      finish: 'plaster',
      shell: 0xded5c5,
      trim: 0x6c7579,
      fascia: 0x049cc8,
      enclosed: true,
    },
  ],
  [-33482, { style: 'bottles', finish: 'plaster', shell: 0xe7ccb2, trim: 0x80685c, fascia: 0x29353f }],
  [-25094, { style: 'clinic', finish: 'plaster', shell: 0xeae1d3, trim: 0x697c78, fascia: 0x176969 }],
  [997646809, { style: 'service', finish: 'ribbed', shell: 0xccc9c4, trim: 0x484c4d, fascia: 0x9d2c25 }],
  [997646829, { style: 'bottles', finish: 'siding', shell: 0xe6d6bc, trim: 0x825e49, fascia: 0x54322b }],
  [
    -4854,
    {
      style: 'bottles',
      finish: 'plaster',
      shell: 0xe4e5df,
      trim: 0x727e7b,
      fascia: 0x242d37,
      enclosed: true,
    },
  ],
  [280090183, { style: 'grocer', finish: 'plaster', shell: 0xe8d6b7, trim: 0xb79575, fascia: 0x24613a }],
  [
    996630960,
    { style: 'grocer', finish: 'ribbed', shell: 0xe0d3c5, trim: 0x917664, fascia: 0x24613a, enclosed: true },
  ],
  [997960308, { style: 'grocer', finish: 'siding', shell: 0xdedbcf, trim: 0x847468, fascia: 0x24613a }],
  [
    280090288,
    {
      style: 'discount',
      finish: 'plaster',
      shell: 0xe2d7c5,
      trim: 0xb59881,
      fascia: 0x049cc8,
      enclosed: true,
    },
  ],
  [906095612, { style: 'discount', finish: 'ribbed', shell: 0xd4d6d4, trim: 0x5c6669, fascia: 0x049cc8 }],
  [997359547, { style: 'discount', finish: 'siding', shell: 0xe6d4c5, trim: 0x956d56, fascia: 0xf7bd12 }],
  [997366863, { style: 'nursery', finish: 'siding', shell: 0xdfd9c7, trim: 0x766e5e, fascia: 0x285747 }],
  [
    1086957868,
    { style: 'office', finish: 'ribbed', shell: 0xc9bfab, trim: 0x41474c, fascia: 0x293039, enclosed: true },
  ],
  [996602024, { style: 'anonymous', finish: 'plaster', shell: 0xf2e8d4, trim: 0x9b8068, fascia: 0xe2e0d9 }],
  [-29617, { style: 'anonymous', finish: 'ribbed', shell: 0xe2d6c4, trim: 0x8e7a65, fascia: 0x544b46 }],
  [-25075, { style: 'anonymous', finish: 'siding', shell: 0xe1d2bd, trim: 0x8a7766, fascia: 0x776b5b }],
])

export function shopProfile(id?: number): FacadeProfile | undefined {
  return id == null ? undefined : entries.get(id)
}

export function anonymousShop(id?: number) {
  return id != null && entries.get(id)?.style === 'anonymous'
}

type Frame = {
  box(
    x: number,
    y: number,
    d: number,
    w: number,
    h: number,
    depth: number,
    color: number,
    sideOnly?: boolean,
  ): void
  panel(x: number, y: number, d: number, w: number, h: number, color: number, tile?: number): void
}

// Build goods on a narrow shelf, inside the span of the facade. The existing
// pavement props start outside this plane, and the door bay is always clear.
function crates({ box, panel }: Frame, x: number, width: number, index: number, plastic: number) {
  const n = Math.max(1, Math.floor(width / 0.57))
  const step = width / n
  box(x, 0.12, -0.14, width, 0.095, 0.331, 0x584838)
  for (let i = 0; i < n; i++) {
    const u = x + i * step + 0.01,
      w = step - 0.02
    const fruit = [0xc53721, 0x7a9220, 0xfa9024, 0x9c2131, 0xe9bd2c][(i + index) % 5]
    const rows = 2 + ((i + index) % 2)
    box(u, 0.216, -0.12, w, rows * 0.21, 0.3, plastic, true)
    for (let j = 0; j < rows; j++) {
      const y = 0.216 + j * 0.21
      panel(u, y + 0.173, 0.186, w, 0.033, 0x293039)
      panel(u + w * 0.34, y + 0.092, 0.185, w * 0.32, 0.053, 0x141f2a)
    }
    const top = 0.216 + rows * 0.21
    // Staggered stacks with the retaining lip against the front edge.
    for (let k = 0; k < 4; k++) {
      const a = u + (w * (k + 0.08)) / 4
      box(a, top - 0.018, 0.017, w * 0.215, 0.108 + (k % 2) * 0.039, 0.137, fruit, true)
      panel(a + 0.011, top + 0.04, 0.157, w * 0.082, 0.016, 0xffda8c)
    }
    box(u, top - 0.005, 0.164, w, 0.052, 0.026, plastic, true)
  }
}

// No invented prices, brands or shop names on these colour-block inserts.
function circular({ panel }: Frame, x: number, y: number, width: number, accent: number) {
  const h = width * 1.36
  panel(x, y, 0.083, width, h, 0xf2f0e1)
  panel(x, y + h * 0.79, 0.089, width, h * 0.21, accent)
  for (let j = 0; j < 2; j++)
    for (let k = 0; k < 2; k++) {
      const a = x + width * (0.065 + 0.48 * j),
        b = y + h * (0.05 + k * 0.37)
      panel(a, b, 0.091, width * 0.34, h * 0.27, [0x7a9870, 0xdf8c45, 0x59788b, 0xd3b05b][j * 2 + k])
      panel(a + 0.05, b, 0.096, width * 0.23, h * 0.048, 0xd33c2b)
    }
}

export function shopEntry(
  id: number | undefined,
  frame: Frame,
  width: number,
  h: number,
  count: number,
  entrance: number,
  room: number,
) {
  const profile = id == null ? undefined : entries.get(id)
  if (!profile || width < 1.8 || count < 1 || h < 2.2) return
  const { box, panel } = frame
  const { style, fascia = 0x30383b } = profile
  const steel = 0x303739,
    silver = 0xbfc2bf
  const bay = width / count,
    top = Math.min(2.48, h - 0.72)
  if (style === 'anonymous') {
    const closed = id === -29617
    const trim = id === 996602024 ? 0xe2e4df : 0x51483e
    box(0, 0, -0.055, width, h, 0.091, steel, true)
    box(0, top, 0.05, width, h - top - 0.025, 0.15, fascia, true)
    for (let i = 0; i < count; i++) {
      const u = i * bay
      const door = i === entrance
      panel(
        u + 0.048,
        0.143,
        0.062,
        bay - 0.096,
        top - 0.145,
        closed ? 0xa6a19c : 0xffffff,
        closed ? 54 : door ? 17 : 21,
      )
      if (closed) {
        box(u + 0.036, 0.116, 0.05, bay - 0.072, 0.067, 0.082, steel, true)
        box(u + bay * 0.5 - 0.103, 0.182, 0.08, 0.206, 0.08, 0.05, 0x65625e, true)
      } else if (!door) {
        box(u + 0.06, 0.119, 0.08, bay - 0.12, 0.25, 0.08, trim, true)
        panel(u + 0.07, 1.02, 0.079, bay - 0.14, 0.078, id === 996602024 ? 0xbd4f49 : 0xc8b086)
        box(u + bay * 0.5 - 0.018, 0.143, 0.08, 0.036, top - 0.149, 0.055, silver, true)
      } else {
        box(u + 0.07, 0.08, 0.06, bay - 0.14, 0.071, 0.19, 0xb8b2a6, true)
        for (const x of [0.43, 0.57]) box(u + bay * x, 0.89, 0.079, 0.029, 0.41, 0.069, silver, true)
      }
    }
    for (let j = 0; j <= count; j++)
      box((j * (width - 0.092)) / count, 0.05, 0.06, 0.092, top - 0.041, 0.11, trim, true)
    box(0, top - 0.055, 0.073, width, 0.086, 0.32, steel, true)
    return
  }
  // Wrap the fascia across bays behind the atlas sign. Its lettering plane
  // sits at 0.286 m. Keep the infill and trims behind it.
  box(0.025, top + 0.009, 0.188, width - 0.05, h - top - 0.051, 0.051, fascia, true)
  const cap = style === 'station' ? 0xf8f6ec : style === 'produce' ? 0x45464b : steel
  box(0.016, h - 0.081, 0.24, width - 0.032, 0.056, 0.034, cap, true)
  const awning = style === 'nursery' || style === 'dining'
  if (!awning) box(0.017, top + 0.011, 0.224, width - 0.034, 0.035, 0.028, cap, true)
  for (let i = 0; i < count; i++) {
    const u = i * bay,
      mid = u + bay * 0.5
    if (style === 'produce') {
      box(u + 0.02, 0.137, 0.143, 0.14, top - 0.142, 0.058, 0x965b37, true)
      for (let j = 0; j < 8; j++) panel(u + 0.024, 0.28 + j * 0.23, 0.207, 0.132, 0.019, 0xe3c197)
    }
    if (style === 'station') {
      for (const offset of [0.03, bay - 0.187]) {
        box(u + offset, 0.11, 0.132, 0.156, top - 0.115, 0.079, 0x4c4742, true)
        for (let y = 0.5; y < top; y += 0.385) panel(u + offset, y, 0.218, 0.156, 0.012, steel)
      }
    }
    if (i === entrance) {
      const span = bay * 0.46
      for (const side of [-1, 1])
        box(mid + (side * span) / 2 - 0.045, 0.162, 0.113, 0.09, top - 0.176, 0.104, cap, true)
      box(mid - span / 2 - 0.05, top - 0.131, 0.128, span + 0.1, 0.091, 0.103, cap, true)
      if (room > 0.57) box(mid - span / 2, 0.119, 0.233, span, 0.013, 0.299, 0x3c3c38, true)
      if (style === 'station') panel(mid - span * 0.42, 1.07, 0.084, span * 0.84, 0.047, 0xd83425)
      continue
    }
    if (style === 'produce' || style === 'grocer') {
      const show =
        style === 'produce' ? Math.abs(i - entrance) <= 2 : i === (id === 280090183 ? count - 1 : 0)
      if (show && room > 0.52)
        crates(frame, u + 0.22, bay - 0.44, i, style === 'produce' ? 0x293e81 : 0x325f42)
      else if (style === 'grocer')
        circular(frame, mid - bay * 0.105, 1.03, Math.min(0.52, bay * 0.21), 0x49854e)
    } else if (style === 'discount') {
      const sok = id === 997359547
      const accent = sok ? 0xc5241e : 0x069cc9
      box(u + 0.017, 0.114, 0.138, 0.088, top - 0.125, 0.064, sok ? accent : steel, true)
      if ((id === 280090288 || id === 997240216 ? i > entrance : i < entrance) || sok) {
        const size = Math.min(0.42, bay * 0.22)
        for (const pos of [1 / 6, 0.5, 5 / 6])
          for (const y of [0.63, 1.28]) circular(frame, u + bay * pos - size * 0.5, y, size, accent)
      } else panel(u + 0.126, 1.1, 0.09, bay - 0.18, 0.048, accent)
      if (sok && room > 1)
        for (let j = 0; j < 18; j++)
          panel(u + (j * bay) / 18, top - 0.189, 0.633, bay / 18, 0.171, j % 2 ? 0xece1d6 : accent)
    } else if (style === 'service') {
      // Sectional garage doors, transom lights and protective side strips.
      panel(u + 0.086, 0.145, 0.192, bay - 0.156, top - 0.172, 0xb9bbb9, 54)
      for (const x of [0.082, bay - 0.125]) box(u + x, 0.121, 0.125, 0.068, top - 0.137, 0.093, steel, true)
      for (let j = 0; j < 4; j++) {
        const x = u + 0.15 + (j * (bay - 0.24)) / 4
        panel(x, 1.43, 0.197, (bay - 0.4) / 4, 0.29, steel)
        panel(x + 0.024, 1.46, 0.202, (bay - 0.4) / 4 - 0.048, 0.23, 0xdee3e4, 16)
      }
      box(mid - 0.186, 0.54, 0.196, 0.372, 0.043, 0.041, steel, true)
    } else if (style === 'clinic') {
      // Frosted lower glazing and staggered clear safety strips.
      panel(u + 0.09, 0.345, 0.066, bay - 0.167, 0.743, 0xb7ceca)
      for (let j = 0; j < 4; j++)
        panel(u + 0.09, 1.104 + j * 0.06, 0.075, bay - 0.167, 0.042 - j * 0.006, 0xb7ceca)
      for (const off of [0.333, 0.666])
        box(u + bay * off - 0.02, 0.185, 0.084, 0.04, top - 0.202, 0.046, silver, true)
    } else if (style === 'office' || style === 'nursery') {
      const wood = style === 'office' ? 0x6c4c38 : 0x9f7249
      if (i === 0 || i === count - 1) {
        const start = i === 0 ? u + 0.108 : u + bay - 0.59
        for (let j = 0; j < 7; j++)
          box(start + j * 0.064, 0.136, 0.092, 0.037, top - 0.147, 0.094, wood, true)
      }
      if (style === 'office')
        for (const y of [0.98, 1.062, 1.144]) panel(u + 0.13, y, 0.078, bay - 0.19, 0.053, 0xc5ccca)
    } else if (style === 'bottles') {
      const color = id === -4854 ? 0x759fa9 : 0xe6b36f
      for (const off of [0.104, bay - 0.104]) box(u + off, 0.152, 0.1, 0.034, top - 0.187, 0.046, color, true)
      panel(u + 0.116, top - 0.245, 0.082, bay - 0.21, 0.119, steel)
      for (let j = 0; j < 5; j++)
        panel(u + 0.18 + (j * (bay - 0.37)) / 5, top - 0.21, 0.091, 0.128, 0.041, color)
    } else if (style === 'dining') {
      if (id === 991632030) {
        box(u + 0.017, 0.122, 0.142, 0.143, top - 0.135, 0.079, 0x376a83, true)
        panel(u + 0.011, top - 0.287, 0.189, bay - 0.026, 0.199, 0xede4cd)
        for (let j = 0; j < 5; j++)
          panel(u + 0.093 + (j * bay) / 5, top - 0.26, 0.201, bay * 0.15, 0.141, j % 2 ? 0x9a2927 : 0xb59d60)
      }
      if (id === 998097085) {
        box(u + 0.032, 0.125, 0.142, 0.084, top - 0.129, 0.07, 0x232224, true)
        for (let j = 0; j < 3; j++)
          panel(u + 0.015, top + 0.14 + j * 0.136, 0.247, bay - 0.03, 0.015, 0x38251a)
      }
      box(u + 0.084, 0.142, 0.109, bay - 0.152, 0.213, 0.08, 0x8d4230, true)
      for (const p of [0.175, 0.835]) {
        box(u + bay * p - 0.01, top - 0.71, -0.235, 0.02, 0.648, 0.02, steel, true)
        box(u + bay * p - 0.126, top - 0.805, -0.319, 0.252, 0.12, 0.213, 0x553529)
        panel(u + bay * p - 0.106, top - 0.811, -0.101, 0.212, 0.024, 0xffdf97)
      }
    }
  }
}
