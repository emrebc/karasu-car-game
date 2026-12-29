import type { Layers, facade } from './city'
import type { Building } from './world'

// Inferred architecture only. Keep the original elevation, frontage orientation
// and footprint. All faces, including the distant mesh, share a single plan.
const designs = [
  // type, bay spacing, clear glazing fraction, sill, roof rise, accent tile,
  // cladding tint, window detail, unrecorded roof colour
  ['brick', 3.05, 0.49, 0.32, 0.17, 64, 0xa86952, 'shutters', 0x66524b],
  ['arcade', 3.92, 0.62, 0.25, 0.135, 65, 0xd4bc98, 'terrace', 0xbd7355],
  ['timber', 3.34, 0.66, 0.18, 0, 66, 0x976341, 'screen', 0x736860],
  ['ribbon', 4.05, 0.79, 0.23, 0, 67, 0x42525c, 'loggia', 0x646568],
  ['coast', 3.75, 0.635, 0.26, 0.095, 53, 0xf3eee0, 'canopy', 0xa0604a],
  ['bay', 3.38, 0.7, 0.235, 0.21, 66, 0x76513e, 'loggia', 0x8d493c],
  ['garden', 2.94, 0.515, 0.295, 0.18, 65, 0xbcb09f, 'shutters', 0xa95b45],
  ['frame', 3.6, 0.655, 0.195, 0, 67, 0x545755, 'terrace', 0x707275],
] as const
export type Design = ReturnType<typeof design>
function design(index: number, seed: number) {
  const [kind, spacing, glazing, sill, pitch, tile, tint, style, roof] = designs[index]
  const tone = kind === 'brick' ? [0xab6248, 0x986858, 0xb77b58, 0x90533c][(seed >>> 6) % 4] : tint
  return { kind, spacing, glazing, sill, pitch, tile, tint: tone, style, roof, mirror: Boolean(seed & 1) }
}

type Site = { house: Building; design?: Design }
export function distributeDesigns(sites: Site[]) {
  const cells = new Map<string, { x: number; z: number; index: number }[]>()
  const block = 44
  const center = (site: Site) => {
    const { id, points } = site.house
    const x = points.reduce((sum, p) => sum + p[0], 0) / points.length
    const z = points.reduce((sum, p) => sum + p[1], 0) / points.length
    const key = (id ?? 0) ^ Math.imul(Math.round(x * 10), 73856093) ^ Math.imul(Math.round(z * 10), 19349663)
    const seed = Math.imul(key ^ (key >>> 16), 0x45d9f3b) >>> 0
    return { site, x, z, seed }
  }
  // Resolve ties in property order so streaming or a different input order
  // never swaps neighbouring designs. Penalise repeats across cell edges too.
  for (const { site, x, z, seed } of sites
    .map(center)
    .sort((a, b) => a.seed - b.seed || a.x - b.x || a.z - b.z)) {
    const u = Math.floor(x / block),
      v = Math.floor(z / block)
    const key = u + ',' + v
    const penalty = designs.map((d, i) => {
      const jitter = (Math.imul(seed ^ (seed >>> 13), 1103515245 + i * 31337) >>> 0) / 4294967296
      const low = site.house.height < 7.4
      return (
        jitter + (low && ['frame', 'ribbon'].includes(d[0]) ? 0.72 : !low && d[0] === 'garden' ? 0.37 : 0)
      )
    })
    for (let a = u - 1; a <= u + 1; a++)
      for (let b = v - 1; b <= v + 1; b++) {
        for (const p of cells.get(a + ',' + b) ?? []) {
          const distance = Math.hypot(p.x - x, p.z - z)
          if (distance < block) penalty[p.index] += 3 * (1 - distance / block)
        }
      }
    const index = penalty.indexOf(Math.min(...penalty))
    site.design = design(index, seed)
    if (!cells.has(key)) cells.set(key, [])
    cells.get(key)!.push({ x, z, index })
  }
}

export function hasBalcony(plan: Design, i: number, count: number, entrance: number) {
  if (count < 2 || (i === entrance && count > 2)) return false
  const a = plan.mirror ? count - 1 - i : i
  const edge = a === 0 || a === count - 1
  switch (plan.kind) {
    case 'brick':
      return a === 0 || (count > 5 && a === count - 2)
    case 'arcade':
      return edge
    case 'timber':
      return a === 0 || a === count - 2
    case 'ribbon':
      return a === 0 || (a === 1 && count > 3) || (count > 5 && a === count - 1)
    case 'coast':
      return edge || (count >= 6 && a === 1)
    case 'bay':
      return count === 2 ? a === 1 : (!edge && a % 2 === 1) || a === count - 1
    case 'garden':
      return count >= 3 && a === count - 1
    case 'frame':
      return a % 3 === 0
  }
}

type Frame = ReturnType<typeof facade>
export function elevation(
  frame: Frame,
  plan: Design,
  w: number,
  h: number,
  floors: number,
  bays: number,
  accent: number,
  wall: number,
  close: boolean,
  freeRoof: boolean,
) {
  const { box, panel } = frame
  const height = h * floors
  const bay = w / bays
  const upper = floors > 1 ? h : 0
  const corner = plan.mirror ? w - 0.24 : 0
  if (plan.kind === 'brick' || plan.kind === 'garden') {
    // Cornices with a shadow gap and staggered cut-stone quoins.
    box(0, height - 0.28, 0.02, w, 0.18, 0.205, 0xeee3ce, true)
    if (plan.kind === 'brick' && height > 5) {
      for (const side of [0, w - 0.21]) box(side, 0.25, 0.02, 0.21, height - 0.51, 0.15, 0xded3c0, true)
      box(0, h - 0.216, 0.025, w, 0.14, 0.181, 0xe6d7bc, true)
    }
    if (close) {
      for (const u of [0, w - 0.33]) {
        for (let k = 0; k < Math.floor((height - upper) / 0.44); k++) {
          const width = k % 2 ? 0.215 : 0.33
          const edge = u === 0 ? 0 : w - width
          const base = upper + k * 0.44
          const tint = plan.kind === 'brick' ? 0xe7d6bf : accent
          // A projecting quoin with a short return and a shaded lower bed.
          const front = k % 2 ? 0.198 : 0.183
          const rear = plan.kind === 'brick' ? 0.166 : 0
          box(edge, base, rear, width, 0.409, front - rear, tint, true)
          panel(edge, base, front + 0.002, width, 0.409, tint, 65)
        }
      }
    }
  } else if (plan.kind === 'ribbon' || plan.kind === 'coast') {
    for (let f = 1; f <= floors; f++) {
      const y = f * h - 0.205
      box(0, y, 0.01, w, 0.178, 0.298, plan.kind === 'coast' ? 0xfff8eb : plan.tint, true)
      if (close) panel(0, y - 0.052, 0.235, w, 0.05, accent)
    }
  } else if (plan.kind === 'frame' || plan.kind === 'timber') {
    const width = Math.min(bay * 0.125, 0.355)
    for (const x of [0, w - width])
      box(x, upper, 0.018, width, height - upper + 0.18, 0.34, plan.kind === 'frame' ? plan.tint : wall, true)
    box(0, height - 0.24, 0.007, w, 0.38, 0.48, plan.kind === 'frame' ? plan.tint : wall, true)
    if (close && plan.kind === 'timber')
      for (let j = 0; j < 3; j++)
        panel(corner + 0.015 + j * 0.074, upper, 0.372, 0.054, height - upper - 0.26, plan.tint, 66)
  } else if (plan.kind === 'bay') {
    box(0, height - 0.22, 0.018, w, 0.147, 0.48, plan.tint, true)
    if (close)
      for (let j = 0; j < bays * 3; j++)
        box(((j + 0.5) * bay) / 3 - 0.045, height - 0.38, 0.046, 0.09, 0.16, 0.225, accent, true)
  }
  if (plan.kind === 'frame' && w > 7 && floors > 1) {
    const p = plan.mirror ? w - bay : 0
    box(p, upper, 0.323, 0.184, height - upper, 0.35, plan.tint, true)
    box(p + bay - 0.184, upper, 0.323, 0.184, height - upper, 0.35, plan.tint, true)
    box(p, height - 0.16, 0.33, bay, 0.246, 0.383, plan.tint, true)
  }
  if (freeRoof && !plan.pitch && floors >= 2 && w > 6.8) {
    const a = plan.mirror ? w - bay : 0
    box(a, height, 0.012, bay, 0.53, 0.21, plan.tint, true)
    box(a - 0.03, height + 0.53, 0.004, bay + 0.06, 0.085, 0.255, wall, true)
  }
}

// A shallow segmental arch above the opening. Both edges are real geometry,
// so the arch has a continuous silhouette when viewed down the street.
export function arch(l: Layers, { at }: Frame, u: number, y: number, w: number, d: number, tint: number) {
  for (let i = 0; i < 8; i++) {
    const pt = (k: number, outer: number) =>
      at(u + (w * k) / 8, y + 0.23 * Math.sin((Math.PI * k) / 8) + outer, d)
    l.solid.quad(pt(i, 0), pt(i + 1, 0), pt(i + 1, 0.124), pt(i, 0.124), tint)
  }
}

// Rounded sea-facing balcony with a cantilevered slab, frosted panels and
// continuous metal capping. The frame clips its depth on narrow streets.
export function curvedBalcony(
  l: Layers,
  { at }: Frame,
  u: number,
  y: number,
  bay: number,
  d: number,
  accent: number,
  close: boolean,
) {
  const steps = close ? 8 : 4
  const p = (i: number, h: number) =>
    at(
      u + 0.032 + ((bay - 0.064) * i) / steps,
      y + h,
      0.12 + (d - 0.12) * (0.59 + 0.41 * Math.sin((Math.PI * i) / steps)),
    )
  const axis = at(u + bay * 0.5, y, 0)
  const below = at(u + bay * 0.5, y - 0.22, 0)
  for (let i = 0; i < steps; i++) {
    l.solid.quad(axis, p(i, 0), p(i + 1, 0), axis, 0xe9dfd1)
    l.solid.quad(below, p(i + 1, -0.22), p(i, -0.22), below, 0xa19786)
    l.solid.quad(p(i, -0.22), p(i + 1, -0.22), p(i + 1, 0), p(i, 0), 0xf5ece0)
    l.glass.quad(p(i, 0), p(i + 1, 0), p(i + 1, 0.88), p(i, 0.88), 0xc9e3dc, 20)
    l.solid.quad(p(i, 0.88), p(i + 1, 0.88), p(i + 1, 0.944), p(i, 0.944), accent)
  }
  for (const i of [0, steps]) {
    const rear = (h: number) => at(u + (i ? bay - 0.032 : 0.032), y + h, 0.005)
    l.glass.quad(rear(0), p(i, 0), p(i, 0.88), rear(0.88), 0xc9e3dc, 20)
    l.solid.quad(rear(0.88), p(i, 0.88), p(i, 0.944), rear(0.944), accent)
    l.solid.quad(rear(-0.22), p(i, -0.22), p(i, 0), rear(0), 0xf5ece0)
    l.solid.quad(axis, rear(0), p(i, 0), axis, 0xe9dfd1)
    l.solid.quad(below, p(i, -0.22), rear(-0.22), below, 0xa19786)
  }
}
