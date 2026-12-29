import { Details, type Frame } from './decor-mesh.ts'

// Summer rentals often share the same joinery, but different households
// occupy them. No household, tenant or unit number is encoded in these props.
export function fittings(masonry: Details, metal: Details, fabric: Details) {
  const dark = 0x34383a,
    porcelain = 0xeae7db,
    brass = 0xb99563
  const greens = [0x244833, 0x49652f, 0x50733b, 0x668041, 0x879f54, 0x527e45]
  const petals = [0xd44452, 0xb82141, 0xf0b5bd, 0xe45b47, 0xf8eee0]
  function geranium(
    f: Frame,
    x: number,
    y: number,
    z: number,
    size: number,
    rand: () => number,
    bloom: number,
  ) {
    const { at } = f
    // Three sizes of folded leaves, then upright bud heads held on stems.
    for (let i = 0; i < 19; i++) {
      const a = i * 2.4,
        r = size * (0.52 + rand() * 0.63),
        h = size * (0.12 + rand() * 0.66)
      const u = Math.cos(a) * r,
        v = Math.sin(a) * r
      const edge = (w: number) => at(x + u * 0.68 + v * w, y + h * 0.93, z + v * 0.68 - u * w)
      const base = at(x, y - 0.028, z),
        tip = at(x + u, y + h * 0.57, z + v),
        crest = at(x + u * 0.67, y + h * 1.21, z + v * 0.67)
      const tone = greens[Math.floor(rand() * greens.length)]
      fabric.quad(base, edge(0.31), tip, crest, tone, 0.83)
      fabric.quad(base, crest, tip, edge(-0.3), tone)
    }
    for (let i = 0; i < 5; i++) {
      const a = i * 2.4,
        dx = x + Math.cos(a) * size * 0.64,
        dz = z + Math.sin(a) * size * 0.64,
        dy = y + size * (0.72 + rand() * 0.54)
      fabric.pipe(at(x, y - 0.038, z), at(dx, dy, dz), size * 0.021, 0x466326, 3)
      for (let j = 0; j < 6; j++) {
        const v = j * 2.4,
          rad = size * 0.203,
          offset = rad * (0.43 + rand() * 0.48)
        const sx = dx + Math.cos(v) * offset,
          sz = dz + Math.sin(v) * offset,
          sy = dy + rad * (1 - offset / rad)
        const ux = rad * Math.cos(v) * 0.72,
          uz = rad * Math.sin(v) * 0.72
        fabric.quad(
          at(sx - ux, sy, sz - uz),
          at(sx + uz, sy + rad * 0.44, sz - ux),
          at(sx + ux, sy + rad * 0.61, sz + uz),
          at(sx - uz, sy + rad * 0.81, sz + ux),
          bloom,
          0.61 + rand() * 0.62,
        )
      }
    }
  }

  // The two flower groups at the gate are a few metres from the camera.
  // Each pelargonium leaf fans out from a petiole, curls at the rim and
  // darkens toward its centre. The blooms are small clusters, not flat cards.
  function gatePot(f: Frame, x: number, z: number, r: number, rand: () => number, light: boolean) {
    const { at } = f,
      h = r * 1.47,
      clay = light ? 0xbc7556 : 0xa0533a
    const band = (y: number, dy: number, a: number, b: number, c: number, closed = false) =>
      masonry.pipe(at(x, y, z), at(x, y + dy, z), a * r, c, 36, b * r, closed)
    band(0.001, h, 0.683, 0.988, clay)
    band(0.002, r * 0.107, 0.715, 0.765, 0x874735, true)
    for (const j of [0.31, 0.38, 0.73]) {
      const a = 0.684 + 0.306 * j
      band(h * j, r * 0.033, a + 0.033, a + 0.033, 0xbb7456, true)
    }
    band(h - r * 0.257, r * 0.217, 1.025, 1.048, clay, true)
    band(h - r * 0.049, r * 0.057, 1.057, 1.035, 0xc67e58, true)
    band(h + 0.006, 0.005, 0.956, 0.956, 0x332412, true)
    const root = at(x, h, z)
    for (let k = 0; k < 81; k++) {
      const theta = 2.4 * k,
        reach = r * (0.21 + rand() * 1.118)
      const dx = Math.cos(theta),
        dz = Math.sin(theta)
      const u = reach * dx,
        d = reach * dz
      const y = h + r * (1.24 - (0.89 * reach) / r + 0.43 * rand())
      const sz = r * (0.15 + 0.232 * rand())
      const centre = at(x + u, y, z + d)
      fabric.pipe(root, centre, 0.004, 0x44532a, 3)
      const tone = greens[Math.floor(rand() * greens.length)]
      const edge = (j: number) => {
        const a = (Math.PI * 2 * j) / 11,
          span = sz * (0.93 + rand() * 0.14)
        const out = span * Math.cos(a),
          side = span * Math.sin(a)
        return at(
          x + u + dx * out - dz * side,
          y + 0.035 - out * 0.48 + 0.012 * Math.sin(5 * a),
          z + d + dz * out + dx * side,
        )
      }
      const ring = Array.from({ length: 11 }, (_, i) => edge(i))
      for (let i = 0; i < 11; i++) fabric.triangle(centre, ring[(i + 1) % 11], ring[i], tone)
    }
    for (let k = 0; k < 17; k++) {
      const a = k * 2.4,
        d = r * (0.23 + 0.925 * rand()),
        u = x + Math.cos(a) * d,
        v = z + Math.sin(a) * d
      const y = h + r * (1.42 - (0.67 * d) / r + rand() * 0.72),
        sz = r * (0.15 + rand() * 0.142)
      fabric.pipe(root, at(u, y, v), r * 0.019, 0x617639, 4)
      for (let j = 0; j < 25; j++) {
        const a = j * 2.4,
          t = Math.sqrt(j / 25)
        const x0 = u + sz * t * Math.cos(a),
          z0 = v + sz * t * Math.sin(a),
          y0 = y + sz * (1 - t * t)
        const tone = light
          ? [0xe9cec0, 0xfff1de, 0xf3ddcd][j % 3]
          : [0xbf242f, 0xda1936, 0xa42544, 0xdf4057][j % 4]
        const petal = (u: number, v: number) =>
          at(x0 + u * sz * 0.326, y0 + sz * (0.07 + rand() * 0.3), z0 + v * sz * 0.326)
        fabric.quad(petal(-1, 0), petal(0, 1), petal(1, 0), petal(0, -1), tone, 0.8 + rand() * 0.43)
      }
    }
  }

  function pot(f: Frame, x: number, y: number, z: number, r: number, rand: () => number, bloom = 0xd13948) {
    const { at } = f,
      h = r * 1.57
    const stone = [0x924831, 0xb96043, 0x9b563b, 0xc48164][Math.floor(rand() * 4)]
    masonry.pipe(at(x, y, z), at(x, y + h, z), r * 0.68, stone, 16, r)
    masonry.pipe(at(x, y + h - r * 0.29, z), at(x, y + h, z), r * 1.042, stone, 16, r * 1.058, true)
    masonry.pipe(at(x, y + h, z), at(x, y + h + 0.006, z), r * 0.905, 0x433427, 16, r * 0.905, true)
    geranium(f, x, y + h, z, r * 1.38, rand, bloom)
  }

  function flowerBox(f: Frame, x: number, rail: number, d: number, rand: () => number, w = 0.94) {
    const { at } = f
    const c = rand() < 0.5 ? 0x914533 : 0xc07954
    const y = rail - 0.25
    masonry.box(f, x - w / 2, y, d + 0.045, w, 0.209, 0.195, c)
    masonry.box(f, x - w / 2 - 0.021, y + 0.184, d + 0.028, w + 0.042, 0.046, 0.225, c)
    masonry.box(f, x - w / 2 + 0.018, y + 0.224, d + 0.063, w - 0.036, 0.008, 0.152, 0x3e251e)
    for (const s of [-0.34, 0.34]) {
      metal.box(f, x + w * s - 0.013, y - 0.027, d - 0.033, 0.026, 0.283, 0.036, dark)
      metal.box(f, x + w * s - 0.013, y - 0.027, d - 0.023, 0.026, 0.03, 0.28, dark)
      metal.box(f, x + w * s - 0.013, y + 0.254, d - 0.118, 0.026, 0.019, 0.123, dark)
      metal.pipe(at(x + w * s, y - 0.026, d + 0.183), at(x + w * s, y + 0.12, d - 0.015), 0.009, dark, 5)
    }
    const hue = petals[Math.floor(rand() * petals.length)]
    for (let j = -1; j <= 1; j++)
      geranium(f, x + j * w * 0.31, y + 0.214, d + 0.145, 0.179 + rand() * 0.049, rand, hue)
  }

  function condenser(f: Frame, mid: number, y: number) {
    const { at } = f
    for (const x of [mid - 0.28, mid + 0.25]) {
      metal.box(f, x, y - 0.062, 0.045, 0.039, 0.05, 0.438, 0x666a6a)
      metal.box(f, x, y - 0.36, -0.009, 0.039, 0.357, 0.084, 0x636764)
      metal.pipe(at(x + 0.019, y - 0.059, 0.36), at(x + 0.019, y - 0.34, 0.06), 0.012, 0x555854, 5)
      metal.box(f, x - 0.017, y - 0.015, 0.215, 0.069, 0.043, 0.113, dark)
    }
    metal.box(f, mid - 0.415, y + 0.008, 0.126, 0.83, 0.503, 0.309, 0xd5d6cd)
    metal.box(f, mid - 0.425, y + 0.494, 0.115, 0.85, 0.031, 0.336, porcelain)
    metal.box(f, mid + 0.17, y + 0.025, 0.436, 0.009, 0.457, 0.006, 0x929893)
    metal.box(f, mid + 0.246, y + 0.389, 0.439, 0.115, 0.044, 0.009, 0x819da9)
    metal.box(f, mid + 0.246, y + 0.354, 0.439, 0.072, 0.017, 0.009, 0xad5241)
    const u = mid - 0.112,
      t = y + 0.25
    metal.pipe(at(u, t, 0.427), at(u, t, 0.449), 0.217, 0x676e68, 20, 0.217, true)
    metal.pipe(at(u, t, 0.445), at(u, t, 0.453), 0.193, 0x2d3538, 20, 0.193, true)
    for (let i = -7; i <= 7; i++) {
      const l = i * 0.025,
        r = Math.sqrt(0.19 ** 2 - l ** 2)
      metal.box(f, u - r, t + l - 0.005, 0.455, r * 2, 0.011, 0.007, 0xc5c5b8)
    }
    for (let i = -2; i <= 2; i++) {
      const l = i * 0.065,
        r = Math.sqrt(0.19 ** 2 - l ** 2)
      metal.box(f, u + l - 0.006, t - r, 0.459, 0.012, r * 2, 0.007, 0xb3b8ad)
    }
    metal.pipe(at(u, t, 0.456), at(u, t, 0.47), 0.05, 0x989a94, 12, 0.05, true)
    metal.pipe(at(mid + 0.4, y + 0.15, 0.241), at(mid + 0.473, y + 0.128, 0.221), 0.028, 0xf0ead6)
    metal.pipe(at(mid + 0.473, y + 0.128, 0.221), at(mid + 0.49, y + 0.25, 0.007), 0.028, 0xf0ead6)
  }

  function cafeSet(f: Frame, x: number, y: number, d: number) {
    const { at } = f
    metal.pipe(at(x, y, d), at(x, y + 0.024, d), 0.235, dark, 14, 0.217, true)
    metal.pipe(at(x, y, d), at(x, y + 0.71, d), 0.037, dark)
    masonry.pipe(at(x, y + 0.704, d), at(x, y + 0.754, d), 0.306, 0x955c36, 18, 0.307, true)
    // Bent cafe chair tubing with horizontal beech slats, backs turned toward the side walls.
    for (const s of [-1, 1]) {
      const mid = x + 0.638 * s
      for (const dz of [-0.189, 0.189]) {
        for (const dir of [-1, 1])
          metal.pipe(
            at(mid + dir * 0.218, y, d + dz),
            at(mid - dir * 0.166, y + 0.45, d + dz),
            0.014,
            dark,
            5,
          )
        metal.pipe(at(mid + 0.18 * s, y + 0.39, d + dz), at(mid + 0.237 * s, y + 0.9, d + dz), 0.016, dark, 5)
      }
      for (let i = 0; i < 5; i++)
        masonry.box(f, mid - 0.21 + i * 0.085, y + 0.42, d - 0.205, 0.075, 0.031, 0.41, 0xb07547)
      for (let i = 0; i < 3; i++)
        masonry.box(
          f,
          mid + s * (0.196 + i * 0.012) - 0.016,
          y + 0.605 + i * 0.098,
          d - 0.208,
          0.032,
          0.073,
          0.416,
          0xab7247,
        )
    }
    masonry.pipe(at(x - 0.076, y + 0.754, d), at(x - 0.076, y + 0.84, d), 0.046, porcelain, 9, 0.054, true)
    masonry.pipe(
      at(x + 0.099, y + 0.754, d - 0.035),
      at(x + 0.099, y + 0.889, d - 0.035),
      0.041,
      brass,
      9,
      0.058,
      true,
    )
  }
  // A retractable cotton blind with a bowed panel and scalloped valance.
  function shade(f: Frame, left: number, y: number, w: number, dist: number, tone: number) {
    const { at } = f
    const point = (t: number, z: number) =>
      at(left + t * w, y - 0.48 * z - 0.08 * Math.sin(Math.PI * z), 0.073 + dist * z)
    const n = 17
    for (let k = 0; k < n; k++) {
      const color = k % 2 === 0 ? tone : 0xf5e8ce
      for (let j = 0; j < 5; j++) {
        const t = k / n,
          u = (k + 1) / n
        fabric.quad(point(t, j / 5), point(u, j / 5), point(u, (j + 1) / 5), point(t, (j + 1) / 5), color)
      }
      for (let j = 0; j < 5; j++) {
        const edge = (v: number) =>
          at(left + ((k + v) * w) / n, y - 0.594 - 0.044 * Math.sin(Math.PI * v), 0.073 + dist)
        fabric.quad(
          point((k + j / 5) / n, 1),
          point((k + (j + 1) / 5) / n, 1),
          edge((j + 1) / 5),
          edge(j / 5),
          color,
          0.91,
        )
      }
    }
    metal.pipe(point(0, 1), point(1, 1), 0.021, dark)
    metal.box(f, left, y - 0.032, -0.004, w, 0.065, 0.077, dark)
    metal.pipe(point(0, 0), point(1, 0), 0.044, porcelain)
    for (const k of [0.04, 0.96]) metal.pipe(at(left + k * w, y - 0.98, 0), point(k, 1), 0.016, porcelain)
  }
  function laundry(f: Frame, x: number, y: number, d: number, rand: () => number) {
    const { at } = f
    for (const s of [-1, 1])
      metal.pipe(at(x + s * 0.89, y + 0.43, d), at(x + s * 0.89, y + 1.89, d), 0.013, dark, 6)
    metal.pipe(at(x - 0.89, y + 1.877, d), at(x + 0.89, y + 1.877, d), 0.006, porcelain, 4)
    const palette = [0x5c7597, 0xcfd5d6, 0xb28669, 0xd9c1ae, 0xf4eadf, 0xdba0a0, 0xa7b9b4]
    for (let k = 0; k < 3; k++) {
      const u = x - 0.79 + k * 0.552,
        drop = 0.43 + rand() * 0.31,
        tone = palette[Math.floor(rand() * palette.length)]
      const point = (i: number, t: number) =>
        at(
          u + i * 0.048 + 0.018 * t,
          y + 1.874 - t * (drop + 0.025 * Math.sin(i * 1.4)),
          d + 0.026 * Math.sin(i * 1.8) * t,
        )
      for (let i = 0; i < 10; i++) {
        for (const [a, b, col] of [
          [0, 0.853, tone],
          [0.853, 0.884, porcelain],
          [0.884, 1, tone],
        ])
          fabric.quad(point(i, a), point(i + 1, a), point(i + 1, b), point(i, b), col)
      }
      for (const pos of [0.036, 0.436])
        masonry.box(f, u + pos, y + 1.83, d - 0.009, 0.015, 0.071, 0.026, 0xbd925b)
    }
  }
  return { gatePot, pot, flowerBox, condenser, cafeSet, shade, laundry }
}
