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
    rear,
  } = k
  type Pair = [number, number]
  const { PI, sin, cos, abs } = Math
  // LP 700-4. The rear wing sits flush between the diagonal shut lines.
  const wing = (u: number, v: number): P => {
    const x = (2 * u - 1) * mix(0.506, 0.773, v)
    const z = mix(1.866 + 0.023 * abs(x), rear - 0.013, v)
    return deck(x, z, 0.014 + 0.018 * v)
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
  panel(carbon, 36, 2, (u, v) => k.blend(wing(u, 1), back((u * 2 - 1) * 0.77, 0.839, 0.009), v))
  line(
    stop,
    samples(16, (t) => back(0.62 * (t - 0.5), 0.843, 0.015)),
    0.007,
    17,
  )
  // A recessed trapezoidal plate mount and central six-sided exhaust.
  patch(
    black,
    back,
    [
      [-0.316, 0.578],
      [0.316, 0.578],
      [0.273, 0.414],
      [-0.273, 0.414],
    ],
    0.014,
  )
  const lower = (u: number, v: number): P => {
    const x = 0.891 * (u * 2 - 1)
    return back(x, mix(0.113, 0.239 + 0.079 * (1 - abs(x)), v), 0.012)
  }
  panel(carbon, 48, 7, lower)
  const exhaust: Pair[] = [
    [-0.231, 0.302],
    [-0.175, 0.198],
    [0.175, 0.198],
    [0.231, 0.302],
    [0.179, 0.361],
    [-0.179, 0.361],
  ]
  patch(black, back, exhaust, 0.023)
  stroke(chrome, back, [...exhaust, exhaust[0]], 0.041, 0.012)
  for (let i = 0; i < 6; i++) {
    const a = exhaust[i],
      b = exhaust[(i + 1) % 6]
    panel(gunmetal, 7, 2, (u, v) => {
      const x = mix(a[0], b[0], u),
        y = mix(a[1], b[1], u)
      return back(x * (1 - 0.08 * v), mix(y, 0.28, 0.159 * v), 0.041 - 0.015 * v)
    })
  }
  for (const t of [-0.127, -0.043, 0.043, 0.127]) {
    const nozzle = (u: number, v: number): P =>
      back(t + v * 0.041 * cos(u * PI * 2), 0.278 + v * 0.052 * sin(u * PI * 2), 0.029)
    panel(black, 20, 3, nozzle)
    line(
      graphite,
      samples(19, (u) => nozzle(u, 1)),
      0.004,
      20,
    )
  }
  patch(
    black,
    nose,
    [
      [-0.51, 0.297],
      [-0.323, 0.311],
      [0, 0.274],
      [0.323, 0.311],
      [0.51, 0.297],
      [0.365, 0.131],
      [-0.365, 0.131],
    ],
    0.007,
  )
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
    // Wide, horizontal stop-light sockets with characteristic three Ys.
    const lens: Pair[] = fillet(
      [
        [0.31, 0.775],
        [0.87, 0.779],
        [0.908, 0.739],
        [0.846, 0.647],
        [0.37, 0.64],
        [0.277, 0.694],
      ],
      0.023,
    )
    patch(black, aft, lens, 0.008)
    stroke(carbon, aft, [...lens, lens[0]], 0.014, 0.009)
    patch(
      red,
      aft,
      [
        [0.318, 0.751],
        [0.878, 0.759],
        [0.837, 0.664],
        [0.379, 0.661],
        [0.317, 0.699],
      ],
      0.015,
    )
    patch(
      brakeLens,
      aft,
      [
        [0.332, 0.744],
        [0.866, 0.75],
        [0.829, 0.673],
        [0.371, 0.668],
      ],
      0.018,
    )
    for (let n = 0; n < 3; n++) {
      const x = 0.341 + 0.167 * n
      const y = 0.706 + 0.003 * n
      const yShape: Pair[] = [
        [x, y + 0.034],
        [x + 0.054, y],
        [x + 0.148, y],
      ]
      stroke(tail, aft, yShape, 0.028, 0.013)
      stroke(
        tail,
        aft,
        [
          [x + 0.056, y],
          [x + 0.016, y - 0.032],
        ],
        0.028,
        0.012,
      )
      stroke(
        stop,
        aft,
        [
          [x + 0.057, y],
          [x + 0.142, y],
        ],
        0.041,
        0.0025,
      )
      for (let i = 0; i < 3; i++)
        stroke(
          red,
          aft,
          [
            [x + 0.09 + 0.016 * i, y + 0.021],
            [x + 0.105 + 0.016 * i, y + 0.034],
          ],
          0.026,
          0.003,
        )
    }
    panel(glow, 17, 2, (u, v) => aft(0.282 + 0.613 * u, 0.575 + 0.27 * v, 0.043))
    // The honeycomb radiator outlets are divided into three diagonal
    // slats and turn down into the glossy black rear bumper.
    const opening: Pair[] = fillet(
      [
        [0.344, 0.605],
        [0.855, 0.624],
        [0.89, 0.553],
        [0.808, 0.354],
        [0.465, 0.383],
        [0.312, 0.523],
      ],
      0.021,
    )
    patch(mesh, aft, opening, 0.01)
    stroke(black, aft, [...opening, opening[0]], 0.019, 0.011)
    for (let i = 0; i < 3; i++) {
      const y = 0.424 + i * 0.068
      stroke(
        graphite,
        aft,
        [
          [0.455 - 0.043 * i, y],
          [0.816 + 0.019 * i, y - 0.011],
        ],
        0.024,
        0.009,
      )
    }
    patch(
      lacquer,
      aft,
      [
        [0.0, 0.406],
        [0.303, 0.415],
        [0.494, 0.388],
        [0.797, 0.341],
        [0.851, 0.252],
        [0.847, 0.149],
        [0.427, 0.184],
        [0, 0.259],
      ],
      0.017,
    )
    stroke(
      paint,
      aft,
      [
        [0.279, 0.439],
        [0.411, 0.345],
        [0.759, 0.311],
        [0.83, 0.228],
      ],
      0.026,
      0.021,
    )
    stroke(
      reverse,
      aft,
      [
        [0.584, 0.437],
        [0.743, 0.434],
      ],
      0.03,
      0.007,
    )
    stroke(
      red,
      aft,
      [
        [0.542, 0.277],
        [0.754, 0.253],
      ],
      0.031,
      0.012,
    )
    for (const x of [0.277, 0.428, 0.645, 0.778]) {
      const a = aft(x, 0.117, 0.031),
        b = aft(x, 0.26, 0.029)
      panel(carbon, 5, 3, (u, v) => {
        const p = k.blend(a, b, v)
        return [p[0], p[1] - 0.019 * (1 - u), p[2] - 0.349 * (1 - u)]
      })
      line(graphite, [a, b], 0.008, 2, 5)
    }
    // The large, deep, forward-facing side inlets are bound by hard angled
    // folds in the doors and a carbon turning vane at the rocker panel.
    const intake: Pair[] = [
      [0.155, 0.63],
      [0.329, 0.719],
      [0.877, 0.777],
      [0.727, 0.336],
      [0.462, 0.242],
      [0.34, 0.291],
    ]
    patch(black, flank, fillet(intake, 0.018), 0.012)
    patch(
      mesh,
      flank,
      [
        [0.351, 0.688],
        [0.799, 0.765],
        [0.658, 0.357],
        [0.469, 0.281],
      ],
      0.017,
    )
    panel(carbon, 12, 7, (u, v) => {
      const z = mix(0.476, 0.79, v) + u * 0.089,
        y = mix(0.244, 0.769, v)
      return flank(z, y, 0.021 + 0.046 * sin(PI * u))
    })
    ridge(
      paint,
      flank,
      [
        [0.092, 0.616],
        [0.318, 0.737],
        [0.389, 0.748],
        [0.893, 0.786],
      ],
      0.064,
      0.043,
    )
    stroke(
      carbon,
      flank,
      [
        [0.16, 0.63],
        [0.343, 0.289],
        [0.457, 0.244],
        [0.724, 0.344],
      ],
      0.026,
      0.012,
    )
    stroke(
      paint,
      flank,
      [
        [0.17, 0.633],
        [0.358, 0.273],
        [0.443, 0.241],
      ],
      0.029,
      0.014,
    )
    panel(paint, 24, 4, (u, v) => {
      const z = -0.919 + u * 1.226
      const y = mix(0.347, 0.671, u)
      return flank(z, y + v * 0.102, 0.017 * sin(PI * v) * sin(u * PI))
    })
    panel(paint, 18, 4, (u, v) => {
      const z = -0.881 + u * 1.752
      return flank(z, 0.152 + 0.16 * u * u + v * 0.063, 0.03 * (1 - v) ** 2 * sin(u * PI))
    })
    patch(
      carbon,
      flank,
      fillet(
        [
          [-0.868, 0.156],
          [0.472, 0.202],
          [0.89, 0.277],
          [0.914, 0.123],
          [0.483, 0.128],
          [-0.789, 0.117],
        ],
        0.032,
      ),
      0.024,
    )
    stroke(
      black,
      flank,
      [
        [-0.899, 0.604],
        [-0.872, 0.424],
        [-0.673, 0.189],
        [0.337, 0.197],
        [0.414, 0.24],
        [0.309, 0.335],
        [0.118, 0.641],
        [0.274, 0.707],
      ],
      0.006,
      0.0027,
    )
    stroke(
      black,
      flank,
      [
        [-0.869, 0.601],
        [-0.43, 0.632],
        [0.116, 0.642],
      ],
      0.007,
      0.0026,
    )
    stroke(
      graphite,
      flank,
      [
        [-0.116, 0.627],
        [0.009, 0.635],
      ],
      0.01,
      0.008,
    )
    stroke(
      paint,
      flank,
      [
        [-0.111, 0.628],
        [0.005, 0.636],
      ],
      0.015,
      0.004,
    )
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
    // Front LP 700-4 bumper: paired trapezoidal intakes, projecting
    // central wedge and an outboard vertical edge in the body colour.
    const mouth: Pair[] = fillet(
      [
        [0.388, 0.185],
        [0.502, 0.381],
        [0.766, 0.384],
        [0.811, 0.306],
        [0.781, 0.164],
        [0.534, 0.148],
      ],
      0.023,
    )
    patch(black, fore, mouth, 0.013)
    patch(
      mesh,
      fore,
      [
        [0.423, 0.199],
        [0.509, 0.357],
        [0.737, 0.364],
        [0.776, 0.319],
        [0.733, 0.183],
      ],
      0.018,
    )
    stroke(lacquer, fore, [...mouth, mouth[0]], 0.023, 0.014)
    ridge(
      paint,
      fore,
      [
        [0.298, 0.118],
        [0.33, 0.163],
        [0.474, 0.371],
        [0.505, 0.402],
        [0.748, 0.406],
        [0.775, 0.395],
        [0.833, 0.245],
      ],
      0.069,
      0.046,
    )
    stroke(
      carbon,
      fore,
      [
        [0, 0.135],
        [0.313, 0.125],
        [0.565, 0.117],
        [0.801, 0.154],
      ],
      0.025,
      0.016,
    )
    stroke(
      paint,
      fore,
      [
        [0, 0.303],
        [0.314, 0.332],
        [0.532, 0.387],
      ],
      0.017,
      0.014,
    )
    stroke(
      graphite,
      fore,
      [
        [0.056, 0.182],
        [0.329, 0.191],
      ],
      0.016,
      0.009,
    )
    // LP700 xenon projector inside the large angular clear lens. The
    // Y-shaped daytime lights run to the deep outer tip of each wing.
    const eyes: Pair[] = fillet(
      [
        [0.368, -2.127],
        [0.465, -2.245],
        [0.669, -2.179],
        [0.847, -1.94],
        [0.908, -1.678],
        [0.658, -1.787],
        [0.462, -1.964],
      ],
      0.023,
    )
    patch(lacquer, bonnet, eyes, 0.011)
    patch(
      clearLens,
      (x, z, depth) => {
        const lensHeight = 0.018 * Math.exp(-(((x - 0.598) / 0.22) ** 2 + ((z + 2.03) / 0.213) ** 2))
        return bonnet(x, z, depth + lensHeight)
      },
      eyes,
      0.028,
    )
    stroke(black, bonnet, [...eyes, eyes[0]], 0.014, 0.006)
    patch(
      graphite,
      bonnet,
      [
        [0.412, -2.109],
        [0.476, -2.204],
        [0.642, -2.15],
        [0.776, -1.982],
        [0.835, -1.799],
        [0.661, -1.829],
      ],
      0.018,
    )
    const lamp = (t: number, r: number, d: number): P =>
      bonnet(0.564 + 0.084 * r * cos(t * 2 * PI), -2.103 + 0.084 * r * sin(t * 2 * PI), d)
    panel(chrome, 28, 2, (u, v) => lamp(u, 0.82 + 0.17 * v, 0.022))
    panel(black, 28, 3, (u, v) => lamp(u, 0.826 * v, 0.023))
    panel(gunmetal, 24, 5, (u, v) => lamp(u, 0.605 * v, 0.027 + 0.01 * cos((PI * v) / 2)))
    panel(head, 20, 3, (u, v) => lamp(u, 0.299 * v, 0.04))
    stroke(
      head,
      bonnet,
      [
        [0.404, -2.118],
        [0.504, -2.011],
        [0.693, -1.925],
        [0.864, -1.756],
      ],
      0.028,
      0.0125,
    )
    stroke(
      head,
      bonnet,
      [
        [0.693, -1.925],
        [0.711, -2.084],
      ],
      0.028,
      0.0125,
    )
    for (let i = 0; i < 5; i++) {
      const u = i * 0.029
      stroke(
        chrome,
        bonnet,
        [
          [0.687 + u, -2.112 + u * 1.67],
          [0.711 + u, -2.099 + u * 1.67],
        ],
        0.023,
        0.004,
      )
    }
    stroke(
      graphite,
      bonnet,
      [
        [0, -2.225],
        [0.301, -2.192],
        [0.328, -2.062],
        [0.486, -1.241],
        [0.478, -1.109],
      ],
      0.005,
      0.0026,
    )
    panel(paint, 16, 3, (u, v) =>
      bonnet(0.308 + 0.19 * u + 0.067 * v, -2.175 + 1.045 * u, 0.018 * sin(PI * u) * (1 - v)),
    )
    stroke(
      black,
      bonnet,
      [
        [0.406, -1.284],
        [0.561, -1.201],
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
      0.007,
    )
  }
  return k.finish()
}
