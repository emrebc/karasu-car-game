import * as T from 'three'
import { coachwork, type CarDimensions, type P } from './super-base.ts'

// Hex values approximate catalogue paints. The nose includes the 1213 mm
// overhang from the 2020 recovery manual. Height follows the launch sheet.
export const spec = {
  id: 'ferrari',
  name: 'Ferrari SF90 Stradale',
  generation: '2020',
  length: 4.71,
  width: 1.972,
  height: 1.186,
  wheelbase: 2.65,
  front: 2.538,
  colors: [
    ['Rosso Corsa', '322', '#d60913'],
    ['Rosso Scuderia', '323', '#fb2515'],
    ['Rosso Mugello', '325', '#8c0d1a'],
    ['Rosso Fiorano', '321', '#921632'],
    ['Giallo Modena', '4305', '#ffbc09'],
    ['Avorio', '190', '#eee3bf'],
    ['Bianco Avus', '100', '#efede7'],
    ['Argento', '101', '#bec4cd'],
    ['Grigio Titanio', '704', '#81858a'],
    ['Grigio Silverstone', '740', '#515457'],
    ['Canna di Fucile', '703', '#464445'],
    ['Nero', '1250', '#161619'],
    ['Nero Daytona', '508', '#25252b'],
    ['Verde British Racing', '611', '#124336'],
    ['Blu Pozzi', '520', '#152033'],
    ['Blu Tour de France', '522', '#204594'],
    ['Azzurro California', '524', '#89b3cb'],
    ['Blu Mirabeau', '525', '#4274a3'],
    ['Blu Abu Dhabi', '526', '#146184'],
  ],
  sources: [
    'https://www.automotivetouchup.com/touch-up-paint/ferrari/2020/sf90/',
    'https://www.easymanua.ls/ferrari/sf90-stradale-2020/manual?p=54',
    'https://cdn.ferrari.com/cms/network/media/pdf/pr_ferrari_sf90_stradale_gbr.pdf',
    'https://autopaintusa.com/paint/2025/ferrari/sf90-stradale',
    'https://www.eastwood.com/oempaint/colors/ferrari/sf90%20stradale',
    'https://en.wikipedia.org/wiki/Ferrari_SF90_Stradale',
  ],
} satisfies CarDimensions

export function createCar(scene: T.Scene) {
  const k = coachwork(scene, spec)
  const {
    panel,
    line,
    add,
    fillet,
    ridge,
    clearLens,
    patch,
    stroke,
    samples,
    deck,
    back,
    nose,
    side,
    both,
    ramp,
    mix,
    emblem,
    black,
    lacquer,
    mesh,
    carbon,
    gunmetal,
    chrome,
    red,
    brakeLens,
    tail,
    head,
    stop,
    reverse,
    paint,
    glow,
    graphite,
  } = k
  const { PI, sin, cos, abs, sign } = Math
  type Pair = [number, number]
  // The SF90's floating bridge crosses the active shut-off Gurney.
  // Its undercut, painted lip and carbon spine are separate curved skins.
  const spoiler = (u: number, v: number): P => {
    const k = u * 2 - 1
    const z = mix(1.866 + 0.139 * k * k, 2.237 - 0.114 * k * k, v)
    return [k * 0.769, 0.887 - 0.041 * k ** 4 - 0.028 * (1 - v) ** 2 + 0.012 * v * v, z]
  }
  panel(paint, 36, 8, spoiler)
  panel(carbon, 36, 4, (u, v) => {
    const [x, y, z] = spoiler(u, 1)
    return [x, y - v * 0.024, z + 0.007 * v]
  })
  panel(lacquer, 32, 6, (u, v) => {
    const [x, y, z] = spoiler(u, v)
    return [x, y - 0.022, z]
  })
  line(
    paint,
    samples(37, (t) => spoiler(t, 1)),
    0.008,
    38,
    6,
  )
  panel(carbon, 28, 5, (u, v) => deck((0.427 + 0.187 * v) * (u * 2 - 1), 1.914 + 0.256 * v, 0.007))
  panel(black, 32, 2, (u, v) => back((u * 2 - 1) * 0.634, 0.778 + 0.05 * v, 0.011))
  line(
    stop,
    samples(12, (t) => back((t - 0.5) * 0.392, 0.811, 0.016)),
    0.006,
    15,
  )
  line(
    brakeLens,
    samples(12, (t) => back((t - 0.5) * 0.389, 0.801, 0.018)),
    0.005,
    15,
  )
  // The lower valance is one continuous black undertray, with a deep
  // centre tunnel and vertical fences behind each rear tyre.
  panel(carbon, 46, 8, (u, v) => {
    const x = (u * 2 - 1) * 0.836,
      h = 0.303 - 0.096 * ramp((abs(x) - 0.31) / 0.53)
    return back(x, mix(0.113, h, v), 0.011)
  })
  for (const s of both) {
    const aft = (x: number, y: number, p = 0.01) => back(s * x, y, p)
    const fore = (x: number, y: number, p = 0.01) => nose(s * x, y, p)
    const bonnet = (x: number, z: number, p = 0.008) => deck(s * x, z, p)
    const flank = (z: number, y: number, p = 0.006) => side(s, z, y, p)
    const haunch = (x: number, z: number, p = 0.006) => deck(s * x, z, p)
    panel(paint, 12, 5, (a, b) => {
      const p = spoiler((s + 1) / 2, a)
      const d = deck(s * 0.811, p[2], 0.005)
      return k.blend(p, d, b)
    })
    // Canted inset for two superelliptical LED tail lights on each side.
    patch(
      lacquer,
      aft,
      fillet(
        [
          [0.415, 0.751],
          [0.451, 0.783],
          [0.837, 0.764],
          [0.864, 0.715],
          [0.831, 0.657],
          [0.465, 0.661],
        ],
        0.036,
      ),
      0.009,
    )
    for (let i = 0; i < 2; i++) {
      const cx = 0.543 + i * 0.188,
        cy = 0.718 + i * 0.001
      const ring = (a: number, r: number, d: number): P => {
        const power = (x: number) => sign(x) * abs(x) ** 0.568
        return aft(cx + r * 0.089 * power(cos(a)), cy + r * 0.053 * power(sin(a)), d)
      }
      panel(graphite, 32, 3, (u, v) => ring(u * PI * 2, 1 - 0.053 * v, 0.011 + 0.017 * v))
      panel(red, 32, 4, (u, v) => ring(u * PI * 2, 0.942 * v, 0.032))
      panel(tail, 36, 3, (u, v) => ring(u * PI * 2, 0.59 + 0.28 * v, 0.037 + 0.004 * sin(v * PI)))
      panel(brakeLens, 30, 2, (u, v) => ring(u * PI * 2, 0.485 * v, 0.039))
      line(
        red,
        samples(36, (t) => ring(t * PI * 2, 0.93, 0.032)),
        0.0035,
        38,
      )
      line(
        stop,
        samples(13, (t) => ring(PI * (1.16 + t * 0.68), 0.736, 0.043)),
        0.002,
        14,
      )
    }
    panel(glow, 16, 2, (u, v) => aft(0.403 + 0.453 * u, 0.581 + 0.274 * v, 0.051))
    // High-mounted circular exhausts. The stepped inner pipe projects
    // through a rubber gasket just below the painted horizontal bridge.
    const exhaust = (u: number, r: number, d: number): P => {
      const x = 0.308 + r * cos(2 * PI * u),
        y = 0.572 + r * sin(2 * PI * u)
      const p = aft(x, y, d)
      const tip = aft(0.308, 0.572, d)
      p[2] = mix(p[2], tip[2] + 0.032, ramp((d - 0.009) / 0.029))
      return p
    }
    panel(black, 40, 3, (u, v) => exhaust(u, 0.096 * v, 0.009))
    panel(gunmetal, 40, 3, (u, v) => exhaust(u, 0.074 + 0.006 * v, 0.011 + 0.028 * v))
    panel(chrome, 40, 2, (u, v) => exhaust(u, 0.069 + 0.011 * v, 0.042))
    panel(black, 40, 2, (u, v) => exhaust(u, 0.068, 0.041 - 0.026 * v))
    panel(graphite, 36, 2, (u, v) => exhaust(u, 0.049 + 0.013 * v, 0.018))
    // Rising diffuser cheeks and thin vertical reflectors on the corners.
    const inlet: Pair[] = [
      [0.215, 0.192],
      [0.267, 0.333],
      [0.411, 0.456],
      [0.631, 0.468],
      [0.747, 0.397],
      [0.823, 0.151],
      [0.799, 0.122],
    ]
    patch(graphite, aft, fillet(inlet, 0.049), 0.016)
    patch(
      mesh,
      aft,
      [
        [0.284, 0.25],
        [0.405, 0.413],
        [0.632, 0.421],
        [0.692, 0.374],
        [0.746, 0.234],
      ],
      0.022,
    )
    stroke(
      carbon,
      aft,
      [
        [0.218, 0.179],
        [0.292, 0.314],
        [0.411, 0.454],
        [0.626, 0.464],
        [0.743, 0.392],
        [0.821, 0.16],
      ],
      0.026,
      0.012,
    )
    stroke(
      red,
      aft,
      [
        [0.374, 0.293],
        [0.683, 0.3],
      ],
      0.029,
      0.014,
    )
    stroke(
      tail,
      aft,
      [
        [0.398, 0.294],
        [0.672, 0.301],
      ],
      0.034,
      0.004,
    )
    stroke(
      reverse,
      aft,
      [
        [0.38, 0.245],
        [0.654, 0.252],
      ],
      0.034,
      0.006,
    )
    for (const x of [0.071, 0.209, 0.337, 0.703]) {
      const a = aft(x, 0.133, 0.028),
        b = aft(x, 0.287, 0.028)
      panel(carbon, 4, 4, (u, v) => {
        const p = k.blend(a, b, v)
        return [p[0], p[1] - 0.025 * (1 - u), p[2] - 0.45 * (1 - u)]
      })
      line(graphite, [a, b], 0.007, 1)
    }
    // Curved side intake and raised spine over the rear buttress.
    const scoop: Pair[] = [
      [0.196, 0.65],
      [0.349, 0.723],
      [0.586, 0.767],
      [0.861, 0.748],
      [0.803, 0.691],
      [0.594, 0.57],
      [0.464, 0.531],
    ]
    patch(black, flank, fillet(scoop, 0.045), 0.008)
    patch(
      mesh,
      flank,
      [
        [0.336, 0.65],
        [0.524, 0.735],
        [0.806, 0.74],
        [0.61, 0.601],
        [0.483, 0.559],
      ],
      0.012,
    )
    ridge(
      paint,
      flank,
      [
        [0.161, 0.632],
        [0.407, 0.713],
        [0.651, 0.771],
        [0.835, 0.756],
        [0.891, 0.723],
      ],
      0.086,
      0.052,
    )
    ridge(
      paint,
      flank,
      [
        [0.158, 0.652],
        [0.412, 0.531],
        [0.551, 0.534],
        [0.803, 0.687],
      ],
      0.056,
      0.027,
    )
    patch(
      lacquer,
      haunch,
      [
        [0.773, 0.614],
        [0.838, 0.56],
        [0.906, 0.842],
        [0.881, 1.067],
        [0.791, 0.906],
      ],
      0.009,
    )
    for (const path of [
      [
        [-0.901, 0.621],
        [-0.874, 0.398],
        [-0.734, 0.19],
        [0.223, 0.178],
        [0.483, 0.305],
        [0.588, 0.46],
        [0.629, 0.565],
      ],
      [
        [-0.917, 0.624],
        [-0.669, 0.648],
        [-0.106, 0.637],
        [0.198, 0.647],
      ],
      [
        [0.825, 0.714],
        [0.905, 0.553],
        [0.925, 0.387],
        [0.864, 0.185],
      ],
    ] as Pair[][])
      stroke(black, flank, path, 0.006, 0.0028)
    // Rising lower-door blade and recessed flush handle.
    panel(paint, 26, 4, (u, v) => {
      const z = mix(-0.741, 0.813, u)
      const y = 0.171 + u * u * 0.182 + v * (0.023 + 0.047 * u)
      return flank(z, y, 0.013 * sin(PI * u) * sin(PI * v))
    })
    line(
      graphite,
      samples(6, (t) => flank(0.012 + 0.126 * t, 0.619, 0.008)),
      0.012,
      7,
    )
    line(
      paint,
      samples(6, (t) => flank(0.023 + 0.106 * t, 0.621, 0.017)),
      0.007,
      7,
    )
    panel(emblem, 8, 6, (u, v) => flank(-0.884 + s * (0.5 - u) * 0.077, 0.607 + v * 0.092, 0.007))
    // Low wrap-around grille with the central spear rising into the nose.
    patch(
      mesh,
      fore,
      [
        [0.024, 0.18],
        [0.091, 0.321],
        [0.283, 0.351],
        [0.604, 0.34],
        [0.764, 0.246],
        [0.778, 0.197],
        [0.618, 0.163],
        [0.197, 0.151],
      ],
      0.009,
    )
    ridge(
      paint,
      fore,
      [
        [0.0, 0.128],
        [0.109, 0.176],
        [0.187, 0.229],
        [0.274, 0.339],
        [0.493, 0.36],
        [0.731, 0.286],
        [0.796, 0.189],
      ],
      0.063,
      0.044,
    )
    patch(
      black,
      fore,
      [
        [0.0, 0.154],
        [0.0, 0.335],
        [0.121, 0.317],
        [0.226, 0.206],
        [0.225, 0.146],
      ],
      0.013,
    )
    line(
      carbon,
      samples(26, (t) => fore(0.788 * t, 0.133 + 0.021 * t ** 2, 0.023)),
      0.019,
      27,
      7,
    )
    stroke(
      carbon,
      fore,
      [
        [0.731, 0.176],
        [0.786, 0.223],
        [0.769, 0.27],
      ],
      0.013,
      0.011,
    )
    // A deep rectangular projector bay, wrapped in the two-level SF90
    // white light blade. The aperture fans out over the sculpted fender.
    const lamp = (u: number, v: number, d: number): P => {
      const x = 0.408 + 0.436 * u + 0.023 * v - 0.016 * (2 * u - 1) ** 9 * (2 * v - 1) ** 8
      const near = -2.244 + 0.022 * u + 0.108 * u ** 4
      const far = -1.993 + 0.089 * u + 0.058 * u ** 4
      const p = bonnet(x, mix(near, far, v), d)
      p[1] += 0.012 * sin(PI * u) * sin(PI * v)
      return p
    }
    panel(lacquer, 30, 12, (u, v) => lamp(u, v, 0.008))
    panel(clearLens, 23, 9, (u, v) => lamp(u, v, 0.017 + 0.017 * sin(PI * u) * sin(PI * v)))
    for (const e of [0, 1]) {
      line(
        black,
        samples(21, (t) => lamp(t, e, 0.008)),
        0.006,
        22,
      )
      line(
        black,
        samples(8, (t) => lamp(e, t, 0.009)),
        0.005,
        8,
      )
    }
    panel(carbon, 22, 5, (u, v) => lamp(0.025 + 0.87 * u, 0.234 + 0.456 * v, 0.011))
    panel(head, 30, 3, (u, v) => lamp(0.025 + 0.923 * u, 0.681 + 0.132 * v + 0.037 * sin(PI * u), 0.021))
    line(
      head,
      samples(9, (t) => lamp(0.022 + 0.022 * t * t, 0.704 - 0.564 * t, 0.022)),
      0.0075,
      11,
      6,
    )
    line(
      head,
      samples(22, (t) => lamp(0.04 + 0.79 * t, 0.149 + 0.028 * t, 0.022)),
      0.0063,
      25,
      6,
    )
    for (let j = 0; j < 4; j++) {
      const u = 0.086 + 0.137 * j
      panel(gunmetal, 5, 3, (t, v) => lamp(u + t * 0.101, 0.241 + 0.351 * v, 0.018))
      panel(j === 1 || j === 2 ? head : chrome, 5, 2, (t, v) => lamp(u + t * 0.079, 0.29 + 0.197 * v, 0.021))
    }
    panel(paint, 18, 4, (u, v) => lamp(0.431 + 0.535 * u, 0.32 + 0.132 * v + 0.153 * u, 0.025))
    for (let j = 0; j < 4; j++)
      line(
        graphite,
        [lamp(0.663 + j * 0.077, 0.135, 0.018), lamp(0.689 + j * 0.077, 0.326, 0.018)],
        0.0035,
        2,
      )
    stroke(
      graphite,
      bonnet,
      [
        [0.106, -2.283],
        [0.333, -2.16],
        [0.552, -1.731],
        [0.593, -1.467],
        [0.513, -1.102],
      ],
      0.005,
      0.0027,
    )
    panel(paint, 20, 6, (u, v) =>
      bonnet(0.256 + 0.314 * u - 0.074 * v, -2.163 + 0.968 * u, 0.027 * sin(PI * u) * sin(PI * v)),
    )
    stroke(
      black,
      bonnet,
      [
        [0.384, -1.258],
        [0.449, -1.21],
        [0.512, -1.144],
      ],
      0.012,
      0.013,
    )
  }
  // Central prancing horse in satin metal above the registration plate.
  const silhouette = new T.Shape()
  const coords: Pair[] = [
    [0.035, 0.033],
    [0.018, 0.021],
    [0.012, 0.007],
    [0.024, -0.013],
    [0.045, -0.002],
    [0.025, -0.028],
    [0.014, -0.028],
    [0.016, -0.047],
    [0.001, -0.059],
    [0.006, -0.031],
    [-0.018, -0.04],
    [-0.014, -0.059],
    [-0.028, -0.04],
    [-0.009, -0.019],
    [-0.013, 0.009],
    [-0.035, 0.012],
    [-0.043, -0.004],
    [-0.046, 0.004],
    [-0.037, 0.021],
    [-0.012, 0.018],
    [-0.008, 0.037],
    [-0.036, 0.03],
    [-0.022, 0.049],
    [0.003, 0.052],
    [0.019, 0.044],
  ]
  coords.forEach(([x, y], i) => (i ? silhouette.lineTo(x, y) : silhouette.moveTo(x, y)))
  silhouette.closePath()
  add(
    chrome,
    new T.ExtrudeGeometry(silhouette, {
      depth: 0.008,
      bevelSize: 0.002,
      bevelThickness: 0.002,
      bevelSegments: 1,
    }).translate(0, 0.589, back(0, 0.59, 0.009)[2]),
  )
  panel(black, 16, 3, (u, v) => back((u - 0.5) * 0.518, 0.418 + (v - 0.5) * 0.124, 0.015))
  return k.finish()
}
