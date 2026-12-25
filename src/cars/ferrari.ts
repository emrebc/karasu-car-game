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
  // The four lamp sockets and central bridge lie on one level.
  panel(black, 42, 6, (u, v) => back((u * 2 - 1) * 0.596, 0.726 + 0.053 * v, 0.011))
  line(
    stop,
    samples(24, (t) => back((t - 0.5) * 0.374, 0.778, 0.014)),
    0.0034,
    24,
  )
  panel(black, 46, 9, (u, v) => {
    const x = (u * 2 - 1) * 0.816
    return back(x, mix(0.102, 0.309 - 0.062 * ramp((abs(x) - 0.37) / 0.344), v), 0.013)
  })
  patch(
    black,
    back,
    fillet(
      [
        [-0.23, 0.389],
        [0.23, 0.389],
        [0.095, 0.19],
        [-0.095, 0.19],
      ],
      0.029,
    ),
    0.017,
  )
  patch(
    red,
    back,
    fillet(
      [
        [-0.135, 0.367],
        [0.135, 0.367],
        [0.082, 0.233],
        [-0.082, 0.233],
      ],
      0.029,
    ),
    0.027,
  )
  patch(
    lacquer,
    back,
    fillet(
      [
        [-0.087, 0.369],
        [0.087, 0.369],
        [0.056, 0.276],
        [-0.056, 0.276],
      ],
      0.019,
    ),
    0.032,
  )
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
    const socket = fillet(
      [
        [0.482, 0.789],
        [0.788, 0.795],
        [0.843, 0.765],
        [0.829, 0.709],
        [0.519, 0.695],
        [0.488, 0.707],
      ],
      0.031,
    )
    patch(lacquer, aft, socket, 0.017)
    for (let i = 0; i < 2; i++) {
      const cx = 0.554 + i * 0.177,
        cy = 0.751 - i * 0.008
      const ring = (a: number, r: number, d: number): P => {
        const power = (x: number) => sign(x) * abs(x) ** 0.568
        return aft(
          cx + r * (i ? 0.076 : 0.082) * power(cos(a)),
          cy + r * (i ? 0.048 : 0.055) * power(sin(a)),
          d,
        )
      }
      panel(graphite, 32, 3, (u, v) => ring(u * PI * 2, 1 - 0.053 * v, 0.011 + 0.017 * v))
      panel(red, 32, 4, (u, v) => ring(u * PI * 2, 0.942 * v, 0.032))
      panel(tail, 36, 3, (u, v) => ring(u * PI * 2, 0.656 + 0.206 * v, 0.037 + 0.004 * sin(v * PI)))
      panel(brakeLens, 30, 2, (u, v) => ring(u * PI * 2, 0.587 * v, 0.039))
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
    panel(glow, 16, 2, (u, v) => aft(0.47 + 0.359 * u, 0.655 + 0.18 * v, 0.051))
    // High-mounted circular exhausts. The stepped inner pipe projects
    // through a rubber gasket just below the painted horizontal bridge.
    const exhaust = (u: number, r: number, d: number): P => {
      const x = 0.254 + r * cos(2 * PI * u),
        y = 0.563 + r * sin(2 * PI * u)
      const p = aft(x, y, d)
      const tip = aft(0.254, 0.563, d)
      p[2] = mix(p[2], tip[2] + 0.032, ramp((d - 0.009) / 0.029))
      return p
    }
    panel(black, 40, 3, (u, v) => exhaust(u, 0.089 * v, 0.009))
    panel(gunmetal, 40, 3, (u, v) => exhaust(u, 0.064 + 0.006 * v, 0.011 + 0.028 * v))
    panel(gunmetal, 40, 4, (u, v) => exhaust(u, 0.059 + 0.01 * v, 0.042 + 0.003 * sin(v * PI)))
    panel(black, 40, 2, (u, v) => exhaust(u, 0.059, 0.041 - 0.026 * v))
    panel(graphite, 36, 2, (u, v) => exhaust(u, 0.049 + 0.01 * v, 0.018))
    // The mesh is high and shallow. A separate deep carbon pod
    // stands proud of the mesh and encloses the four diffuser fences.
    const inlet = fillet(
      [
        [0.164, 0.443],
        [0.429, 0.498],
        [0.669, 0.526],
        [0.804, 0.492],
        [0.851, 0.205],
        [0.206, 0.193],
      ],
      0.077,
    )
    patch(black, aft, inlet, 0.011)
    patch(
      mesh,
      aft,
      fillet(
        [
          [0.201, 0.437],
          [0.647, 0.517],
          [0.765, 0.486],
          [0.818, 0.274],
          [0.219, 0.252],
        ],
        0.071,
      ),
      0.018,
    )
    const pod = (u: number, v: number, push: number) => {
      const end = 0.836 - 0.023 * v
      const x = mix(0.221 + 0.085 * v, end, u)
      const top = 0.413 + 0.048 * u - 0.057 * u ** 9
      const y = mix(0.137, top, v)
      return aft(x, y, push + 0.071 * sin(0.5 * PI * v) * (0.721 + 0.279 * sin(PI * u)))
    }
    panel(carbon, 25, 11, (u, v) => pod(u, v, 0.024))
    for (const edge of [0, 1]) {
      panel(graphite, 8, 3, (u, v) => k.blend(pod(edge, u, 0.024), pod(edge, u, -0.077), v))
    }
    panel(graphite, 26, 3, (u, v) => k.blend(pod(u, 1, 0.024), pod(u, 1, -0.077), v))
    panel(black, 18, 4, (u, v) => pod(0.076 + 0.857 * u, 0.594 + 0.151 * v, 0.028))
    panel(red, 18, 3, (u, v) => pod(0.171 + 0.54 * u, 0.612 + 0.084 * v, 0.033))
    panel(reverse, 14, 2, (u, v) => pod(0.216 + 0.483 * u, 0.695 + 0.014 * v, 0.035))
    panel(graphite, 24, 5, (u, v) => pod(0.04 + 0.926 * u, 0.379 + 0.029 * v, 0.039))
    panel(black, 16, 4, (u, v) => pod(0.037 + 0.909 * u, 0.017 + 0.361 * v, 0.03))
    for (const x of [0.113, 0.308, 0.531, 0.791]) {
      panel(graphite, 6, 3, (u, v) => {
        const p = pod(x + 0.049 * (1 - v), v * 0.413, 0.064)
        return [p[0], p[1] - 0.017 * (1 - v), p[2] - 0.34 * u]
      })
    }
    // Narrow extraction gap at the outer rear seam and two gills over
    // the arch. They follow the corner rather than ending at the lamp.
    panel(black, 4, 25, (u, v) =>
      aft(0.838 - 0.025 * v ** 2 + (0.009 + 0.018 * sin(PI * v)) * u, 0.182 + 0.523 * v, 0.021),
    )
    for (const y of [0.652, 0.692]) {
      panel(graphite, 17, 3, (u, v) =>
        flank(1.709 + 0.43 * u, y + 0.037 * u + 0.014 * v * sin(PI * u), 0.005),
      )
    }
    // A compact intake on top of the haunch, just behind the
    // C-pillar, follows the turn from the door skin onto the deck.
    // Invert the rounded fender section to follow the actual skin across
    // the change from the vertical door return to the deck. An independent
    // planar scoop would protrude or vanish as the camera moves.
    const channel = (u: number, v: number, push: number): P => {
      const z = 0.36 + 0.521 * v
      const high = 0.729 + 0.158 * v + 0.051 * sin(PI * v)
      const low = 0.729 + 0.158 * v ** 1.41
      const y = mix(low, high, u)
      const w = k.width(z)
      const edge = haunch(w, z, 0)
      let p: P
      if (y <= edge[1]) p = flank(z, y, 0)
      else {
        let lo = 0.817,
          hi = 1
        for (let i = 0; i < 15; i++) {
          const mid = (lo + hi) / 2
          if (haunch(mid * w, z, 0)[1] < y) hi = mid
          else lo = mid
        }
        p = haunch(w * (lo + hi) * 0.5, z, 0)
      }
      p[0] += s * push
      p[1] += push * 0.36
      return p
    }
    panel(black, 14, 30, (u, v) => channel(u, v, 0.007))
    panel(graphite, 4, 27, (u, v) => channel(0.713 + 0.186 * u, v, 0.009))
    for (const edge of [0, 1]) {
      panel(paint, 30, 5, (v, u) => {
        const p = channel(edge, v, 0.009 + 0.003 * sin(PI * u))
        p[1] += (edge === 1 ? 0.022 : -0.019) * u * sin(PI * v)
        p[0] -= s * u * u * (edge === 1 ? 0.049 : 0.016)
        return p
      })
    }
    for (const path of [
      [
        [-0.901, 0.626],
        [-0.878, 0.375],
        [-0.818, 0.195],
        [-0.126, 0.205],
        [0.243, 0.312],
        [0.363, 0.47],
        [0.389, 0.724],
      ],
      [
        [-0.902, 0.62],
        [-0.668, 0.631],
        [-0.059, 0.65],
        [0.281, 0.681],
        [0.389, 0.724],
      ],
    ] as Pair[][])
      stroke(black, flank, path, 0.006, 0.0021)
    panel(carbon, 26, 7, (u, v) => {
      const z = mix(-0.89, 0.829, u)
      const y = 0.111 + (0.038 + 0.091 * Math.exp(-(((u - 0.667) / 0.215) ** 2))) * v
      return flank(z, y, 0.017 + 0.023 * sin(PI * v))
    })
    line(
      graphite,
      samples(6, (t) => flank(0.118 + 0.117 * t, 0.648, 0.012)),
      0.006,
      7,
    )
    panel(emblem, 8, 6, (u, v) => flank(-0.884 + s * (0.5 - u) * 0.077, 0.607 + v * 0.092, 0.007))
    // A horizontal splitter extends under the two wide radiator mouths.
    // The painted nose carries straight across their top, over a black keel.
    const slot = fillet(
      [
        [0.121, 0.322],
        [0.392, 0.339],
        [0.762, 0.378],
        [0.817, 0.346],
        [0.91, 0.189],
        [0.854, 0.168],
        [0.401, 0.148],
        [0.178, 0.151],
      ],
      0.039,
    )
    duct(fore, slot, 0.017)
    panel(black, 12, 7, (u, v) => fore(u * mix(0.118, 0.182, v), 0.122 + 0.195 * v, 0.014))
    panel(carbon, 10, 6, (u, v) =>
      fore(0.113 + 0.054 * u + 0.069 * v, 0.127 + 0.191 * v, 0.015 + 0.014 * sin(PI * u)),
    )
    panel(paint, 34, 6, (u, v) => {
      const x = 0.151 + 0.777 * u
      return fore(x, 0.119 + 0.049 * v + 0.056 * u ** 6, 0.019 + 0.018 * sin(PI * v))
    })
    panel(carbon, 36, 4, (u, v) =>
      fore(0.931 * u, 0.102 + 0.025 * v + 0.022 * u ** 5, 0.028 + 0.013 * sin(v * PI)),
    )

    // The SF90 headlight is a C wrapped around a red, body-height shelf.
    // The lower black slit extends inward, below the lit outer staircase.
    const upper = fillet(
      [
        [0.559, -2.228],
        [0.583, -2.133],
        [0.672, -2.091],
        [0.889, -1.968],
        [0.843, -2.182],
        [0.714, -2.212],
      ],
      0.016,
    )
    const lower = fillet(
      [
        [0.472, -2.394],
        [0.636, -2.351],
        [0.722, -2.285],
        [0.747, -2.201],
        [0.876, -2.178],
        [0.814, -2.331],
        [0.68, -2.373],
      ],
      0.017,
    )
    for (const part of [upper, lower]) {
      patch(black, bonnet, part, 0.005)
      stroke(graphite, bonnet, [...part, part[0]], 0.006, 0.003)
      patch(clearLens, bonnet, part, 0.021)
    }
    for (let i = 0; i < 3; i++) {
      const cx = 0.596 + i * 0.07
      panel(gunmetal, 8, 3, (u, v) =>
        bonnet(cx + 0.055 * u, -2.209 + i * 0.021 + 0.071 * v, 0.011 + 0.005 * sin(PI * u)),
      )
      panel(k.tint, 16, 4, (u, v) =>
        bonnet(
          cx + 0.027 + 0.021 * v * cos(PI * 2 * u),
          -2.17 + i * 0.021 + 0.033 * v * sin(PI * 2 * u),
          0.014 + 0.005 * (1 - v * v),
        ),
      )
      stroke(
        chrome,
        bonnet,
        [
          [cx + 0.005, -2.202 + i * 0.021],
          [cx + 0.046, -2.196 + i * 0.021],
        ],
        0.017,
        0.0025,
      )
    }
    for (let i = 0; i < 3; i++) {
      const z = -2.317 + 0.047 * i
      panel(head, 12, 3, (u, v) => bonnet(0.701 + 0.022 * i + 0.111 * u, z + 0.025 * v + 0.041 * u, 0.016))
    }
    panel(paint, 18, 5, (u, v) => {
      const x = mix(0.5, 0.731, u)
      const z = mix(-2.368 + 0.076 * u, -2.245 + 0.012 * u, v)
      return bonnet(x, z, 0.017 * sin(PI * u) + 0.007 * v)
    })
    // The two hood depressions flow all the way to the cut line.
    stroke(
      graphite,
      bonnet,
      [
        [0, -2.246],
        [0.276, -2.228],
        [0.547, -2.196],
        [0.62, -1.941],
        [0.641, -1.458],
        [0.554, -1.068],
      ],
      0.005,
      0.0027,
    )

    stroke(
      black,
      bonnet,
      [
        [0.384, -1.28],
        [0.453, -1.259],
        [0.56, -1.179],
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
    })
      .scale(0.645, 0.645, 1)
      .translate(0, 0.714, back(0, 0.714, 0.023)[2]),
  )
  panel(black, 16, 3, (u, v) => back((u - 0.5) * 0.518, 0.411 + (v - 0.5) * 0.124, 0.029))
  return k.finish()
}
