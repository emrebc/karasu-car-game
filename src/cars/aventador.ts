import type * as T from 'three'
import { coachwork, type CarDimensions, type P } from './super-base.ts'

// Hex values approximate the catalogue paint under neutral illumination.
// The overhang is estimated from the vehicle side elevation.
export const spec = {
  id: 'aventador',
  name: 'Lamborghini Aventador LP 700-4',
  generation: '2012',
  length: 4.78,
  width: 2.03,
  height: 1.136,
  wheelbase: 2.7,
  front: 2.475,
  colors: [
    ['Arancio Argos', '8B8B', '#f35c0c'],
    ['Arancio Atlas', '6D6D', '#ff7912'],
    ['Giallo Orion', 'P9P9', '#ffbe03'],
    ['Giallo Evros', '8Q8Q', '#ffdb32'],
    ['Blu Hera', 'D7D7', '#193c70'],
    ['Bianco Isis', '8E8E', '#f5f5f3'],
    ['Grigio Antares', '1B1B', '#8c939a'],
    ['Grigio Estoque', 'F2F2', '#505055'],
    ['Nero Pegaso', 'U9U9', '#232428'],
    ['Nero Aldebaran', 'W6W6', '#111113'],
    ['Bianco Canopus', '7A7A', '#f1f1ee'],
    ['Nero Nemesis', '5T5T', '#242425'],
    ['Marrone Apus', '8D8D', '#55413b'],
  ],
  sources: [
    'https://www.ausmotive.com/downloads/Lamborghini/LP700-4-ordering-guide.pdf#page=7',
    'https://preview.thenewsmarket.com/Previews/lamb/DocumentAssets/200081.pdf',
    'https://www.lamborghiniregistry.com/lamborghini-models/aventador-lp-700-4/tech-specs',
    'https://www.ausmotive.com/downloads/Lamborghini/LP700-4-ordering-guide.pdf',
    'https://autopaintusa.com/paint/2012/lamborghini/aventador',
    'https://www.autogespot.com/driven-lamborghini-aventador-lp700-4',
  ],
} satisfies CarDimensions

export function createCar(scene: T.Scene) {
  const k = coachwork(scene, spec)
  const {
    panel,
    line,
    fillet,
    duct,
    clearLens,
    patch,
    stroke,
    samples,
    deck,
    back,
    nose,
    side,
    both,
    mix,
    emblem,
    black,
    lacquer,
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
    rear,
  } = k
  type Pair = [number, number]
  const { PI, sin, cos, abs } = Math
  // LP 700-4. The rear wing sits flush between the diagonal shut lines.
  const wing = (u: number, v: number): P => {
    const x = (2 * u - 1) * mix(0.506, 0.773, v)
    const z = mix(1.866 + 0.023 * abs(x), rear - 0.013, v)
    return deck(x, z, 0.006 + 0.006 * v)
  }
  panel(paint, 32, 6, wing)
  line(
    lacquer,
    samples(30, (t) => wing(t, 0)),
    0.0045,
    30,
  )
  line(
    paint,
    samples(32, (t) => wing(t, 1)),
    0.012,
    32,
  )
  panel(carbon, 36, 2, (u, v) => k.blend(wing(u, 1), back((u * 2 - 1) * 0.77, 0.813, 0.006), v))
  line(
    stop,
    samples(16, (t) => back(0.488 * (t - 0.5), 0.818, 0.015)),
    0.003,
    17,
  )
  // Bordered registration recess above the painted crossmember.
  const recess = fillet(
    [
      [-0.288, 0.601],
      [-0.248, 0.617],
      [0.248, 0.617],
      [0.288, 0.601],
      [0.246, 0.477],
      [-0.246, 0.477],
    ],
    0.013,
  )
  patch(black, back, recess, 0.011)
  stroke(black, back, [...recess, recess[0]], 0.017, 0.005)
  panel(black, 48, 9, (u, v) => {
    const x = (u * 2 - 1) * 0.872
    const top = 0.322 - 0.128 * k.ramp((abs(x) - 0.396) / 0.214)
    return back(x, mix(0.101, top, v), 0.013)
  })
  panel(paint, 48, 8, (u, v) => {
    const t = 2 * u - 1
    const x = 0.875 * t
    const low = 0.322 - 0.128 * k.ramp((abs(x) - 0.396) / 0.214)
    return back(x, mix(low, 0.445 - 0.019 * t ** 4, v), 0.012 + 0.031 * Math.min(1, 1.42 * v, 3.5 * (1 - v)))
  })
  line(
    carbon,
    samples(40, (t) => {
      const x = (2 * t - 1) * 0.794
      return back(x, 0.318 - 0.128 * k.ramp((abs(x) - 0.396) / 0.214), 0.021)
    }),
    0.011,
    44,
  )
  const exhaust: Pair[] = [
    [-0.218, 0.247],
    [-0.169, 0.138],
    [0.169, 0.138],
    [0.218, 0.247],
    [0.179, 0.291],
    [-0.179, 0.291],
  ]
  // A rigid, nearly vertical exhaust frame. The four individual pipes
  // must not inherit the steep rake of the lower diffuser skin.
  const outlet = (x: number, y: number, depth = 0): P => [x, y, rear - 0.032 + depth + 0.135 * (y - 0.21)]
  patch(black, outlet, exhaust, 0.02)
  stroke(gunmetal, outlet, [...exhaust, exhaust[0]], 0.047, 0.011)
  for (let i = 0; i < 6; i++) {
    const a = exhaust[i],
      b = exhaust[(i + 1) % 6]
    panel(graphite, 7, 4, (u, v) => {
      const x = mix(a[0], b[0], u),
        y = mix(a[1], b[1], u)
      return k.blend(outlet(x, y, 0.04), back(x, y, 0.01), v)
    })
    panel(gunmetal, 7, 2, (u, v) => {
      const x = mix(a[0], b[0], u),
        y = mix(a[1], b[1], u)
      return outlet(x * (1 - 0.08 * v), mix(y, 0.21, 0.159 * v), 0.041 - 0.015 * v)
    })
  }
  for (const t of [-0.127, -0.043, 0.043, 0.127]) {
    const nozzle = (u: number, v: number): P =>
      outlet(t + v * 0.041 * cos(u * PI * 2), 0.218 + v * 0.055 * sin(u * PI * 2), 0.029)
    panel(black, 20, 3, nozzle)
    line(
      graphite,
      samples(19, (u) => nozzle(u, 1)),
      0.004,
      20,
    )
  }
  // Thin, inset central grille below the painted nose.
  panel(black, 36, 7, (u, v) => nose((2 * u - 1) * mix(0.492, 0.385, v), 0.116 + 0.105 * v, 0.008))
  // Fold the splitter under the central mesh. Its upper and lower edges
  // return into the valance, closing the nose from shallow side angles.
  panel(carbon, 44, 8, (u, v) => {
    const x = (2 * u - 1) * 0.51
    const angle = PI * v
    const y = 0.116 - 0.013 * cos(angle)
    const p = nose(x, y, 0.011 + 0.012 * sin(angle))
    p[2] += 0.024 * (1 - sin(angle)) ** 2
    return p
  })
  panel(graphite, 36, 4, (u, v) => nose((u * 2 - 1) * 0.4, 0.176 + v * 0.012, 0.013 + 0.009 * sin(v * PI)))
  for (const s of both) {
    const aft = (x: number, y: number, p = 0.008) => back(s * x, y, p)
    const fore = (x: number, y: number, p = 0.008) => nose(s * x, y, p)
    const bonnet = (x: number, z: number, p = 0.008) => deck(s * x, z, p)
    const flank = (z: number, y: number, p = 0.006) => side(s, z, y, p)
    const haunch = (x: number, z: number, p = 0.006) => deck(s * x, z, p)
    line(
      black,
      samples(11, (t) => wing((s + 1) * 0.5, t)),
      0.005,
      12,
    )
    // Slim smoked sockets under the movable wing. The white inner
    // reflector sits next to three separate chevrons, not over the grille.
    const lens = fillet(
      [
        [0.391, 0.799],
        [0.903, 0.806],
        [0.892, 0.682],
        [0.511, 0.681],
        [0.404, 0.732],
      ],
      0.017,
    )
    patch(black, aft, lens, 0.015)
    stroke(graphite, aft, [...lens, lens[0]], 0.021, 0.005)
    patch(
      red,
      aft,
      [
        [0.478, 0.785],
        [0.87, 0.787],
        [0.856, 0.695],
        [0.497, 0.691],
      ],
      0.02,
    )
    patch(
      brakeLens,
      aft,
      [
        [0.49, 0.78],
        [0.857, 0.779],
        [0.847, 0.705],
        [0.498, 0.7],
      ],
      0.021,
    )
    patch(
      gunmetal,
      aft,
      [
        [0.389, 0.79],
        [0.46, 0.781],
        [0.485, 0.733],
        [0.462, 0.697],
        [0.394, 0.742],
      ],
      0.021,
    )
    patch(
      reverse,
      aft,
      [
        [0.411, 0.765],
        [0.464, 0.771],
        [0.477, 0.737],
        [0.447, 0.723],
      ],
      0.025,
    )
    for (let i = 0; i < 3; i++) {
      const x = 0.481 + 0.126 * i
      const joint = x + 0.043
      stroke(
        tail,
        aft,
        [
          [x + 0.011, 0.782],
          [joint, 0.742],
          [x + 0.01, 0.707],
        ],
        0.029,
        0.008,
      )
      stroke(
        tail,
        aft,
        [
          [joint, 0.742],
          [x + 0.123, 0.742],
        ],
        0.029,
        0.008,
      )
      line(stop, [aft(joint, 0.742, 0.037), aft(x + 0.121, 0.742, 0.037)], 0.0023, 5)
      for (let q = 0; q < 5; q++) {
        const a = x + 0.055 + q * 0.013
        line(red, [aft(a, 0.754, 0.025), aft(a - 0.012, 0.774, 0.025)], 0.0038, 2)
      }
    }
    patch(clearLens, aft, lens, 0.037)
    panel(glow, 16, 2, (u, v) => aft(0.474 + 0.401 * u, 0.651 + 0.176 * v, 0.042))
    const opening = fillet(
      [
        [0.421, 0.617],
        [0.511, 0.652],
        [0.886, 0.659],
        [0.914, 0.431],
        [0.691, 0.421],
        [0.381, 0.433],
      ],
      0.019,
    )
    duct(aft, opening, 0.027, black)
    // Parking sensors follow the upper bumper fold.
    for (const x of [0.339, 0.816]) {
      panel(graphite, 14, 2, (u, v) =>
        aft(x + (0.009 + 0.003 * v) * cos(2 * PI * u), 0.39 + (0.009 + 0.003 * v) * sin(2 * PI * u), 0.054),
      )
    }
    for (const x of [0.266, 0.357, 0.495]) {
      panel(carbon, 5, 4, (u, v) => {
        const p = aft(x, 0.121 + (0.157 - (x - 0.25) * 0.401) * v, 0.032)
        p[2] -= 0.349 * u
        p[1] += 0.012 * u
        return p
      })
    }
    // The door is deeply scalloped in the underlying shell. Only
    // the canted return at its aft end and the guide vane are black.
    // The vane spans the edge of the deep scoop, making a rigid
    // bridge between its two lips instead of tracing the concavity.
    const vane = (u: number, v: number): P => {
      const z = mix(0.362, 0.522, v) + mix(0.095, 0.169, v) * u
      const y = mix(0.354, 0.788, v) + 0.021 * u - 0.078 * v * u
      const p = flank(z, y)
      const x = mix(0.865, 0.954, v) + 0.017 * u - 0.018 * sin(v * PI)
      p[0] = s * (x - 0.034 * (1 - u))
      return p
    }
    panel(black, 10, 17, vane)
    panel(graphite, 6, 16, (u, v) => {
      const p = vane(0.672 + 0.327 * u, v)
      p[0] += s * (0.004 + 0.009 * sin(PI * u))
      return p
    })
    for (const edge of [0, 1]) {
      panel(black, 7, 17, (u, v) => {
        const p = vane(edge, v)
        return k.blend(p, flank(p[2], p[1], -0.009), u)
      })
      panel(black, 12, 5, (u, v) => {
        const p = vane(u, edge)
        return k.blend(p, flank(p[2], p[1], -0.018), v)
      })
    }
    panel(paint, 30, 7, (u, v) => {
      const z = mix(-0.873, 0.769, u)
      const y = 0.639 + 0.126 * (z + 0.88) - 0.049 * u ** 11
      return flank(z, y + 0.045 * v, 0.013 * (1 - v) ** 2 * sin(PI * u))
    })
    panel(paint, 32, 7, (u, v) => {
      const z = mix(-0.91, 0.459, u)
      return flank(z, 0.235 + 0.116 * u - 0.067 * v, 0.021 * (1 - v) ** 2 * sin(PI * u))
    })
    panel(paint, 26, 5, (u, v) => {
      const z = mix(-0.858, 0.684, u)
      const y = 0.152 + 0.064 * (1 - u)
      return flank(z, y - 0.031 * v, 0.002 + 0.019 * sin(PI * v) * sin(PI * u))
    })
    patch(
      black,
      flank,
      fillet(
        [
          [0.838, 0.35],
          [0.982, 0.556],
          [0.911, 0.345],
          [0.951, 0.165],
          [0.871, 0.17],
        ],
        0.012,
      ),
      0.011,
    )
    patch(
      red,
      flank,
      [
        [0.827, 0.35],
        [0.926, 0.499],
        [0.849, 0.351],
        [0.881, 0.164],
        [0.856, 0.166],
      ],
      0.014,
    )
    stroke(
      black,
      flank,
      [
        [-0.901, 0.629],
        [-0.915, 0.492],
        [-0.844, 0.258],
        [0.271, 0.335],
        [0.409, 0.778],
      ],
      0.007,
      0.0024,
    )
    stroke(
      graphite,
      flank,
      [
        [0.141, 0.728],
        [0.269, 0.735],
      ],
      0.013,
      0.006,
    )
    line(paint, [flank(0.141, 0.73, 0.017), flank(0.262, 0.735, 0.017)], 0.003, 4)
    patch(
      lacquer,
      haunch,
      [
        [0.719, 0.786],
        [0.899, 0.705],
        [0.882, 1.312],
        [0.746, 1.522],
      ],
      0.016,
    )
    stroke(
      paint,
      haunch,
      [
        [0.729, 0.777],
        [0.749, 1.549],
        [0.844, 1.814],
      ],
      0.019,
      0.014,
    )
    stroke(
      graphite,
      haunch,
      [
        [0.915, 0.847],
        [0.899, 1.771],
        [0.752, 2.1],
      ],
      0.006,
      0.003,
    )
    panel(emblem, 8, 4, (u, v) => flank(-0.901 + s * (0.5 - u) * 0.061, 0.576 + v * 0.061, 0.006))
    // The LP 700 intake has a sloping inner cut, a separate carbon
    // outboard deflector and an orange return along its lower edge.
    const mouth = fillet(
      [
        [0.391, 0.253],
        [0.428, 0.339],
        [0.675, 0.375],
        [0.801, 0.411],
        [0.913, 0.219],
        [0.803, 0.17],
        [0.482, 0.174],
      ],
      0.013,
    )
    duct(fore, mouth, 0.019)
    patch(
      carbon,
      fore,
      [
        [0.781, 0.399],
        [0.815, 0.41],
        [0.913, 0.219],
        [0.803, 0.17],
        [0.766, 0.183],
        [0.856, 0.213],
      ],
      0.034,
    )
    panel(paint, 16, 6, (u, v) =>
      fore(
        0.363 + 0.107 * u + 0.039 * v,
        0.247 - 0.132 * u + 0.036 * v,
        0.012 + 0.014 * sin(PI * v) * sin(PI * u),
      ),
    )
    panel(paint, 25, 7, (u, v) => {
      const x = mix(0.463, 0.907, u) + 0.008 * v
      const y = 0.111 + 0.004 * u + v * (0.067 + 0.031 * u ** 7)
      return fore(x, y, 0.003 + 0.022 * sin(v * PI) * sin(u * PI))
    })
    panel(carbon, 26, 3, (u, v) => fore(0.459 + 0.451 * u, 0.108 + 0.012 * u + 0.009 * v, 0.025 + 0.01 * v))

    // LP 700-4 optical layout. The clipped pentagon follows the bonnet.
    // The xenon projector sits in the OUTBOARD upper corner of the Y.
    const eyes = fillet(
      [
        [0.567, -2.117],
        [0.6, -2.019],
        [0.882, -1.829],
        [0.837, -2.175],
        [0.764, -2.266],
        [0.697, -2.243],
      ],
      0.016,
    )
    patch(black, bonnet, eyes, 0.005)
    stroke(graphite, bonnet, [...eyes, eyes[0]], 0.006, 0.004)
    patch(
      clearLens,
      (x, z, d) =>
        bonnet(x, z, d + 0.008 * Math.exp(-(((x - 0.766) / 0.132) ** 2 + ((z + 2.089) / 0.175) ** 2))),
      eyes,
      0.019,
    )
    // The projector's slightly elliptical bezel is foreshortened in plan.
    const optic = (a: number, r: number, d: number) =>
      bonnet(0.765 + 0.047 * r * cos(a * PI * 2), -2.023 + 0.096 * r * sin(a * PI * 2), d)
    panel(gunmetal, 32, 4, (u, v) => optic(u, 0.78 + 0.22 * v, 0.008 + 0.006 * sin(PI * v)))
    panel(black, 32, 3, (u, v) => optic(u, v * 0.802, 0.009))
    panel(k.tint, 32, 5, (u, v) => optic(u, v * 0.684, 0.011 + 0.006 * cos(v * 1.571)))
    panel(chrome, 18, 2, (u, v) => optic(0.532 + 0.313 * u, 0.516 + 0.091 * v, 0.018))
    panel(head, 16, 2, (u, v) => optic(0.799 + 0.121 * u, 0.371 + 0.116 * v, 0.019))
    // Two banks of four small reflector cups on the inner leg.
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 2; j++) {
        const xx = 0.614 + 0.033 * j + 0.019 * i
        const zz = -2.042 - 0.042 * i + 0.017 * j
        panel(gunmetal, 10, 2, (u, v) =>
          bonnet(xx + 0.009 * cos(PI * 2 * u) * v, zz + 0.017 * sin(PI * 2 * u) * v, 0.01 + 0.003 * v),
        )
        panel(chrome, 8, 1, (u, v) =>
          bonnet(xx + 0.004 * cos(PI * 2 * u) * v, zz + 0.009 * sin(PI * 2 * u) * v, 0.012),
        )
      }
    const blade = (path: Pair[]) => {
      patch(gunmetal, bonnet, path, 0.011)
      patch(head, bonnet, path, 0.016)
    }
    blade([
      [0.601, -2.141],
      [0.714, -2.207],
      [0.734, -2.207],
      [0.741, -2.242],
      [0.704, -2.236],
    ])
    blade([
      [0.716, -2.227],
      [0.754, -2.237],
      [0.868, -1.865],
      [0.819, -2.061],
    ])
    blade([
      [0.707, -2.217],
      [0.676, -2.006],
      [0.71, -1.986],
      [0.741, -2.219],
    ])
    stroke(
      graphite,
      bonnet,
      [
        [0, -2.216],
        [0.342, -2.19],
        [0.567, -2.117],
        [0.57, -1.195],
        [0.531, -1.109],
      ],
      0.005,
      0.0026,
    )
    panel(paint, 16, 3, (u, v) =>
      bonnet(0.335 + 0.151 * u + 0.081 * v, -2.175 + 0.987 * u, 0.008 * sin(PI * u) * sin(PI * v)),
    )
    stroke(
      black,
      bonnet,
      [
        [0.4, -1.454],
        [0.562, -1.358],
      ],
      0.015,
      0.014,
    )
    stroke(
      chrome,
      flank,
      [
        [-1.974, 0.443],
        [-1.859, 0.457],
      ],
      0.007,
      0.005,
    )
  }
  return k.finish()
}
