import { coachwork, surface, rollUnder } from './euro-base.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drive, Controls } from '../drive.ts'

const { abs, cos, sin, max, min, sqrt, PI } = Math
type P = [number, number, number]
const point = (...p: P) => new T.Vector3(...p)
const ramp = (x: number) => min(1, max(x, 0))
const mix = (a: number, b: number, x: number) => a + (b - a) * x

function paintedLabel(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return new T.MeshBasicMaterial({ map, transparent: true, depthWrite: false })
}

export function createCar(scene: T.Scene) {
  const root = new T.Group(),
    body = new T.Group()
  scene.add(root)
  root.add(body)

  // Batch static parts locally. Only the wheels, lights and sprung body move.
  function batch(container: T.Group) {
    const parts = new Map<T.Material, T.BufferGeometry[]>()
    function add(m: T.Material, g: T.BufferGeometry) {
      if (!parts.has(m)) parts.set(m, [])
      // Keep shared vertices on lofts and tubes. RoundedBoxGeometry
      // is non-indexed, so give it a sequential index before batching.
      if (!g.index) g.setIndex(Array.from({ length: g.getAttribute('position').count }, (_, i) => i))
      parts.get(m)!.push(g)
    }
    function block(m: T.Material, size: P, center: P, r = 0.008, rot: P = [0, 0, 0]) {
      const g = r ? new RoundedBoxGeometry(...size, r > 0.026 ? 2 : 1, r) : new T.BoxGeometry(...size)
      g.rotateX(rot[0])
        .rotateY(rot[1])
        .rotateZ(rot[2])
        .translate(...center)
      add(m, g)
    }
    function line(m: T.Material, p: P[], r: number, n = 18, sides = 5) {
      const nodes = p
        .map((a) => point(...a))
        .filter((a, i, list) => !i || a.distanceToSquared(list[i - 1]) > 1e-10)
      const path = new T.CatmullRomCurve3(nodes)
      add(m, new T.TubeGeometry(path, n, r, sides))
    }
    function panel(m: T.Material, nx: number, ny: number, fn: (u: number, v: number) => P) {
      add(m, surface(nx, ny, fn))
    }
    function finish() {
      for (const [m, g] of parts) {
        const geometry = mergeGeometries(g)
        if (container === body) {
          rollUnder(geometry, axleDistance)
          // Swept corners above both splitters, applied to trim and sheet metal together.
          const p = geometry.getAttribute('position'),
            n = geometry.getAttribute('normal')
          const N = new T.Vector3()
          for (let i = 0; i < p.count; i++) {
            const x = p.getX(i),
              y = p.getY(i),
              z = p.getZ(i)
            if (y > 0.48 || abs(z) < 1.57) continue
            const t = ramp((0.48 - y) / 0.33),
              q = ramp((abs(z) - 1.57) / 0.32)
            const f = (z < 0 ? 0.054 : 0.061) * t * t * ease(q)
            const dy = (-2 * f) / max(0.001, 0.48 - y),
              dz = ((z < 0 ? -0.054 : 0.061) * t * t * 6 * q * (1 - q)) / 0.32
            // Continue the sill up from the bottom of each wheel opening.
            const archLift =
              (z < 0 ? 0.064 : 0.073) * ease((abs(z) - 1.68) / 0.104) * (1 - ease((abs(z) - 1.8) / 0.34))
            const lift = archLift * t * t
            const cut =
              z < 0
                ? 0.015 * ease((-z - 2) / 0.115) * ease((0.208 - y) / 0.051) * ease((0.628 - abs(x)) / 0.24)
                : 0
            p.setXYZ(i, x * (1 - f), y + lift + 0.019 * t * t * ease(q), z + cut)
            N.fromBufferAttribute(n, i)
            N.x /= 1 - f
            N.y = (N.y + x * dy * N.x) / max(0.55, 1 - (2 * t * (archLift + 0.019 * ease(q))) / 0.33)
            N.z += x * dz * N.x
            N.normalize()
            n.setXYZ(i, N.x, N.y, N.z)
          }
        }
        const mesh = new T.Mesh(geometry, m)
        mesh.castShadow = !m.transparent
        mesh.receiveShadow = true
        container.add(mesh)
      }
      parts.clear()
    }
    return { block, add, line, panel, finish }
  }
  const { block, add, line, panel, finish } = batch(body)
  root.name = 'Mercedes-Benz C 200 • W205'
  body.name = 'W205 • Selenite Grey'
  const mat = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const silver = new T.MeshPhysicalMaterial({
    name: 'bodyPaint',
    color: 0x858a91,
    roughness: 0.235,
    metalness: 0.68,
    clearcoat: 1,
    clearcoatRoughness: 0.109,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x112128,
    metalness: 0.22,
    roughness: 0.098,
    clearcoat: 0.95,
    opacity: 0.828,
    transparent: true,
    side: T.DoubleSide,
  })
  // Paint flakes and fine road spray use body coordinates to stay anchored
  // across the separate UV islands of the fenders, bonnet and tailgate.
  const carVaryings = 'varying vec3 carP; varying vec2 panelCoord;\n'
  const carVertex = (source: string) =>
    carVaryings +
    source.replace('#include <begin_vertex>', '#include <begin_vertex>\ncarP=position; panelCoord=uv;')
  silver.onBeforeCompile = (shader) => {
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      `
      float speck(vec3 p){
        vec3 a=fract(floor(p)*vec3(.1031,.1042,.1197));
        a+=dot(a,a.yzx+33.33);
        return fract((a.x+a.y)*a.z);
      }
    ` +
      shader.fragmentShader.replace(
        '#include <roughnessmap_fragment>',
        `
      #include <roughnessmap_fragment>
      float flake=mix(speck(carP*432.),.5,smoothstep(.001,.005,length(fwidth(carP))));
      float dust=mix(speck(carP*147.),.5,smoothstep(.003,.012,length(fwidth(carP))));
      float rearSpray=1.-smoothstep(.17,.66,carP.y);
      float film=rearSpray*(.06+.13*smoothstep(.74,.97,dust));
      roughnessFactor+=flake*.035+.31*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.947+flake*.085),vec3(.107,.078,.062),film);
    `,
      )
  }
  // The broad rear screen has thin resistive heating wires, a ceramic
  // perimeter and a soft centre highlight visible from the chase camera.
  const brakingLight = { value: 0 }
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.brakingLight = brakingLight
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      'uniform float brakingLight;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      if(carP.z>.956 && abs(carP.x)<.7){
        vec2 edge=min(panelCoord,1.-panelCoord);
        float border=smoothstep(.005,.04,min(edge.x,edge.y));
        float defrost=abs(fract(panelCoord.y*11.5)-.5);
        float width=max(.019,fwidth(panelCoord.y)*5.75);
        float wire=(1.-smoothstep(0.,width,defrost))*.014/width;
        outgoingLight=mix(outgoingLight,vec3(.14,.084,.06),wire*border);
        outgoingLight=mix(vec3(.006,.008,.01),outgoingLight,border);
        diffuseColor.a=mix(1.,diffuseColor.a,border);
        // The high-level stop light is behind tinted glass. Reintroduce its
        // projected luminance here, after the environment reflections.
        vec2 lens=abs(panelCoord-vec2(.5,.884));
        float bar=(1.-smoothstep(.115,.121,lens.x))*(1.-smoothstep(.011,.022,lens.y));
        float bleed=exp(-lens.y*39.)*(1.-smoothstep(.104,.155,lens.x));
        outgoingLight+=vec3(1.,.011,.005)*(bar*2.4+bleed*.67)*brakingLight;
      }
      #include <opaque_fragment>
    `,
      )
  }
  const rubber = mat(0x17181b, 0.04, 0.85)
  const graphite = mat(0x21252a, 0.64, 0.33)
  const gunmetal = mat(0x515960, 0.88, 0.24)
  const chrome = mat(0xe7e9ea, 0.86, 0.168)
  const black = mat(0x080a0e, 0.24, 0.55)
  const red = mat(0x710414, 0.38, 0.2)
  const tail = new T.MeshBasicMaterial({ color: 0xff0b18, toneMapped: false, side: T.DoubleSide })
  const brakeLens = new T.MeshBasicMaterial({ color: 0x560408, toneMapped: false })
  const stop = new T.MeshBasicMaterial({ color: 0xff6350, toneMapped: false, side: T.DoubleSide })
  const head = new T.MeshBasicMaterial({ color: 0xe1f8ff, toneMapped: false, side: T.DoubleSide })
  const reverse = new T.MeshBasicMaterial({ color: 0x767678 })
  const both = [-1, 1]
  // Analytic bloom confined to the brake lenses. This stays legible in
  // daylight, without requiring an expensive screen-space bloom pass.
  const glow = paintedLabel(64, 128, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 128)
    for (const i of [0, 0.3, 0.42, 0.49, 0.55, 0.7, 1])
      g.addColorStop(i, 'rgba(255,8,10,' + Math.exp(-abs(i - 0.5) * 11) + ')')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 128)
  })
  glow.side = T.DoubleSide
  glow.blending = T.AdditiveBlending
  glow.toneMapped = false
  glow.opacity = 0.47
  const spill = paintedLabel(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
    g.addColorStop(0, '#e7080afa')
    g.addColorStop(0.54, '#ac080a55')
    g.addColorStop(1, '#ae050800')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  spill.blending = T.AdditiveBlending
  spill.toneMapped = false
  spill.opacity = 0.064
  const splash = new T.Mesh(new T.PlaneGeometry(2.7, 2).rotateX(-PI / 2), spill)
  splash.position.set(0, 0.035, 2.66)
  root.add(splash)
  // W205 saloon. Metres, origin at midpoint of 2840 mm wheelbase.
  // The body lines are hand lofted. The signed longitudinal parameter
  // only differs from Z at the rolled corners of each bumper.
  const samples = (n: number, fn: (u: number) => P) => Array.from({ length: n + 1 }, (_, i) => fn(i / n))
  // Leave room for the front star, bumper sensors and brightwork.
  const front = -2.171,
    rear = 2.476
  const axleDistance = 1.42
  const cowl = -0.84,
    screenBase = 1.922
  const fender = (z: number) => Math.exp(-(((abs(z) - 1.42) / 0.46) ** 2))
  const ease = (n: number) => ramp(n) ** 2 * (3 - 2 * ramp(n))
  // Plan view pinches behind the rear axle and between the wheel housings.
  const width = (z: number) =>
    0.878 + 0.022 * fender(z) - (z < 0 ? 0.078 : 0.072) * (z / (z < 0 ? front : rear)) ** 10
  const deck = (z: number) =>
    0.964 +
    0.027 * z -
    0.118 * max(0, -z - 1.014) ** 2 -
    0.134 * max(0, z - 1.89) ** 2 +
    0.002 * fender(z) +
    0.037 * ease((z - 1.34) / 0.55) -
    0.022 * ease((z - 1.9) / 0.36) +
    0.004 * ease((-z - 1.33) / 0.72) +
    0.003 * Math.exp(-(((z - 2.442) / 0.13) ** 2)) +
    0.011 * Math.exp(-(((z + 0.996) / 0.143) ** 2))
  const crown = (z: number, k: number) => deck(z) + 0.039 - (z < 0 ? 0.078 : 0.098) * k ** 4
  // Leave the wheel-centre sections on-axis. The bumper wraps only
  // beyond the hub, with a continuous slope through the wheel opening.
  const bent = (z: number, x: number) => {
    const lead = axleDistance + 0.296
    const q = ramp((abs(z) - lead) / (abs(z < 0 ? front : rear) - lead))
    return z - Math.sign(z) * q * q * (1.49 - 0.49 * q) * (0.125 * x * x + 0.147 * x ** 10)
  }
  function face(s: number, x: number, y: number) {
    const z = s < 0 ? front : rear,
      k = x / (width(z) * lower(y))
    const drop =
      s > 0
        ? 0.047 * ease((y - 0.465) / 0.161) +
          0.064 * ramp((0.427 - y) / 0.269) ** 1.65 +
          0.031 * ease((y - 0.827) / 0.168)
        : 0.022 * ease((y - 0.624) / 0.186) +
          0.038 * ramp((0.363 - y) / 0.21) ** 1.6 +
          0.02 *
            ease((abs(x) - 0.35) / 0.12) *
            ease((0.748 - abs(x)) / 0.068) *
            ease((y - 0.18) / 0.052) *
            ease((0.393 - y + 0.051 * abs(x)) / 0.073) +
          0.021 * ease((0.495 - abs(x)) / 0.144) * ease((y - 0.203) / 0.049) * ease((0.427 - y) / 0.044)
    const recess =
      s > 0
        ? 0.04 *
          ease((0.492 - abs(x) - 0.119 * ramp((0.805 - y) / 0.24)) / 0.119) *
          ease((y - 0.562) / 0.067) *
          ease((0.832 - y) / 0.04)
        : 0
    const radius = s > 0 ? 0.052 : 0.042
    const roll = radius * ramp(1 - (crown(z, k) - y) / radius) ** 3 * (1 - k ** 8)
    return bent(z, k) - s * (drop * max(0, 1 - k ** 6) + recess + roll)
  }
  const lower = (y: number) =>
    1 - 0.046 * ramp((0.496 - y) / 0.362) ** 2 - 0.065 * ramp((y - 0.537) / 0.459) ** 2
  const arch = (z: number) => {
    const d = abs(abs(z) - 1.42)
    return d < 0.364 ? 0.33 + sqrt(0.364 ** 2 - d * d) : mix(0.33, 0.158, ramp((d - 0.364) * 50))
  }
  function station(z: number): P[] {
    const h = deck(z),
      low = arch(z),
      f = fender(z),
      w = width(z)
    // Two overlapping sweeps, one descending from the front wheel arch
    // and a lower swage rising from the sill into the rear haunch.
    const mid = 1 - ease((abs(z) - 0.68) / 0.511)
    const crease = 0.726 - 0.082 * min(z, 1.32) - 0.004 * z * z
    const door = mix(z, Math.sign(z) * 0.86, ease((abs(z) - 0.76) / 0.41))
    const hood = ease((-z - 0.92) / 0.33)
    const ridge = hood * ease((z - front) / 0.38)
    const shoulder = hood * (0.113 * (z + 1.49))
    const profile = [
      [0.972 - 0.05 * mid, low],
      [0.994 - 0.044 * mid, low + 0.008],
      [1 - 0.035 * mid, low + 0.018],
      [0.998 - 0.022 * mid, max(low + 0.027, 0.219)],
      [0.992 - 0.013 * mid, max(low + 0.035, 0.295 + 0.082 * door)],
      [0.992 - 0.019 * mid, max(low + 0.042, 0.362 + 0.082 * door)],
      [0.985 - 0.003 * mid, max(low + 0.05, min(h - 0.176, crease - 0.092))],
      [0.996, max(low + 0.058, min(h - 0.145, crease - 0.021))],
      [1, max(low + 0.064, min(h - 0.119, crease))],
      [0.996, max(low + 0.071, min(h - 0.092, crease + 0.04))],
      [0.972, max(low + 0.081, h - 0.099 - 0.021 * min(0, z))],
      [0.948, h - 0.055 + 0.012 * f],
      [0.921, h - 0.027 + 0.017 * f],
      [0.899, h - 0.01 + 0.009 * f],
      [0.852, h - 0.001 + 0.009 * f],
      [0.784, h + 0.005 + 0.008 * f],
      [0.702 + 0.038 * hood, h + 0.003 + 0.005 * f],
      [0.598, h + 0.017],
      [0.475 + shoulder, h + 0.028 + 0.002 * ridge],
      [0.416 + shoulder, h + 0.034 + 0.009 * ridge],
      [0.327 + shoulder, h + 0.037 - 0.002 * ridge],
      [0.155, h + 0.041],
      [0, h + 0.042],
    ]
    const b = z < 0 ? front : rear
    const span = abs(b) - axleDistance
    const end = ease((abs(z) - axleDistance - 0.127) / (span - 0.127))
    const corner = ease((abs(z) - axleDistance - 0.38) / (span - 0.38))
    return profile.map(([k, y], t): P => {
      const X = mix(k, 1, end * ramp((13 - t) / 4))
      const crest = crown(z, X)
      const Y = mix(
        y,
        t < 9
          ? mix(0.158, crown(z, 1), [0, 0.017, 0.032, 0.105, 0.198, 0.29, 0.505, 0.695, 0.874][t])
          : crest,
        mix(corner, end, ease((t - 3) / 7)),
      )
      const x = X * w * mix(1, lower(Y), mix(corner, end, ease((Y - 0.425) / 0.386)))
      const yEnd = t >= 9 ? crown(b, X) : Y
      const Z = bent(z, X) + (face(Math.sign(b), X * width(b) * lower(yEnd), yEnd) - bent(b, X)) * end
      return [x, Y, Z]
    })
  }
  const { shell, atHeight, skin } = coachwork(
    station,
    front,
    rear,
    axleDistance,
    cowl + 0.19,
    screenBase - 0.35,
    width,
    lower,
    crown,
    face,
    silver,
    black,
    add,
  )
  for (const s of both) {
    panel(black, 176, 1, (u, v) => {
      const [x, y, z] = shell(mix(front, rear, u), s, 0)
      return [x * (1 - v * 0.48), y + v * 0.012, z]
    })
    for (const axle of both) {
      const z = axle * 1.42
      // Close the wheel house as a dark U section. Leave the aperture
      // open below the rocker, even with the body pitched under braking.
      panel(black, 52, 1, (u, v) => {
        const d = z + 0.37 * cos(PI * u)
        return [s * 0.537, mix(0.17, 0.338 + 0.368 * sin(PI * u), v), d]
      })
      for (const end of both)
        panel(black, 4, 2, (u, v) => {
          const d = z + end * 0.365
          return [s * mix(0.537, width(d) - 0.022, u), mix(0.167, 0.348, v), bent(d, u)]
        })
      // Round over the arch lip, fading it into each vertical return.
      panel(silver, 56, 5, (u, v) => {
        const t = (u * 56 - 6) / 44
        const a = PI * ramp(t)
        const fall = (abs(t - ramp(t)) * 44) / 6
        const d = z + (0.365 + 0.034 * v + 0.017 * fall * (1 - v)) * cos(a)
        const depth = 0.004 - 0.016 * v * v - 0.023 * fall ** 1.6
        return [s * (width(d) + depth), 0.33 + (0.364 + 0.034 * v) * sin(a) - fall * 0.16, bent(d, 1)]
      })
      line(
        black,
        samples(28, (u) => {
          const d = z + 0.364 * cos(u * PI)
          return [s * (width(d) - 0.012), 0.329 + 0.363 * sin(u * PI), bent(d, 1)]
        }),
        0.006,
        34,
      )
    }
    // Four door skins with independent contours and recessed pulls.
    const seam = (points: number[][]) => {
      const p = points
        .flatMap(([t, z], i) => {
          const a = points[max(0, i - 1)]
          return Array.from({ length: i ? 4 : 1 }, (_, j) => [
            mix(a[0], t, (j + 1) / 4),
            mix(a[1], z, (j + 1) / 4),
          ])
        })
        .map(([t, z]) => {
          const [x, y, d] = shell(z, s, t)
          return [x + 0.0019 * s, y, d] as P
        })
      line(black, p, 0.0026, p.length + 14, 4)
    }
    for (const z of [-0.867, 0.237]) {
      seam(
        Array.from({ length: 14 }, (_, i) => [i, z - 0.023 * sin((PI * i) / 13) + 0.067 * ramp(1 - i / 4)]),
      )
    }
    const flank = (y: number, z: number, off: number) => atHeight(s, y, z, off)
    // Rake the back door over the wheel house on an independent curve.
    // The wheel aperture rises steeply here, so interpolate by height.
    line(
      black,
      samples(62, (u) => {
        const z = axleDistance - 0.416 + 0.37 * u ** 2.6 + 0.011 * (1 - u) ** 6
        const y = mix(0.171, shell(axleDistance - 0.046, s, 13)[1], u)
        return flank(y, z, 0.0024)
      }),
      0.0026,
      70,
      4,
    )
    line(
      graphite,
      samples(18, (u) => flank(0.536 + 0.225 * u ** 4, 1.74 + 0.487 * u, 0.0014)),
      0.0023,
      24,
    )
    if (s > 0)
      line(
        graphite,
        samples(26, (u) => flank(0.81 + 0.068 * sin(u * 2 * PI), 1.597 + 0.076 * cos(u * 2 * PI), 0.0015)),
        0.0026,
        30,
      )
    for (const z of [0.046, 0.998]) {
      const [x, y] = shell(z, s, 10)
      add(
        gunmetal,
        new T.SphereGeometry(1, 24, 10).scale(0.009, 0.029, 0.082).translate(x + 0.002 * s, y + 0.004, z),
      )
      panel(silver, 22, 10, (u, v) => {
        const a = PI * 2 * v
        const lift = sin(u * PI) ** 0.54
        return [
          x + s * (0.016 * lift * cos(a) + 0.025 * lift),
          y + 0.011 + 0.015 * lift * sin(a),
          z + 0.194 * (u - 0.5),
        ]
      })
      line(
        chrome,
        samples(14, (u) => [
          x + s * 0.039 * sin((0.07 + 0.86 * u) * PI) ** 0.54,
          y + 0.015,
          z + 0.162 * (u - 0.5),
        ]),
        0.0037,
        18,
      )
    }
    line(
      chrome,
      samples(13, (u) => {
        const [x, y, z] = shell(mix(-1, 1, u), s, 3)
        return [x + s * 0.008, y + 0.008, z]
      }),
      0.008,
    )
    block(black, [0.084, 0.029, 2.06], [0.775 * s, 0.155, 0])
  }
  block(black, [1.39, 0.31, 4.09], [0, 0.306, 0.152], 0.079)

  block(black, [1.31, 0.123, 3.0], [0, 0.208, 0], 0.026)
  // Close both undersides up to the wheel liners. Each cross-section
  // starts on the actual bumper surface, including the rounded corners.
  for (const end of both) {
    const d = end < 0 ? front : rear
    panel(black, 72, 4, (u, v) => {
      const x = (2 * u - 1) * width(d) * lower(0.158)
      return [x * (1 - 0.12 * v), 0.158 + 0.019 * v, mix(face(end, x, 0.158), end * 1.802, v)]
    })
  }
  // Long cabin with a low leading edge and a rounded C-pillar. The side
  // glazing and the screens meet along the very same sampled edges.
  const roof = (u: number, k: number): P => [
    k * (0.557 + 0.049 * sin(PI * u)),
    1.442 - (0.091 - 0.054 * u) * (u * 2 - 1) ** 2 - 0.029 * k * k - 0.024 * k ** 8,
    -0.174 + 1.391 * u + 0.082 * (1 - 2 * u) * k * k,
  ]
  panel(silver, 36, 24, (u, v) => roof(v, 2 * u - 1))
  const pane = (end: number, t: number, k: number): P => {
    const [x, y, z] = roof(end, k)
    const d = end ? screenBase - 0.135 * k * k : cowl + 0.089 * k * k
    return [
      mix(x, k * (end ? 0.753 : 0.762), t) + k * 0.035 * sin(t * PI),
      mix(y, deck(d) + 0.04 - 0.045 * k * k, t) +
        (end ? 0.026 : 0.005) * sin(t * PI) +
        0.054 * t * (1 - t) ** 7 +
        (end ? 0.038 * t ** 9 * (1 - t) : 0),
      mix(z, d, t) + (end ? 0.009 : -0.012) * sin(t * PI) * (1 - k * k),
    ]
  }
  for (const end of [0, 1]) {
    panel(glass, 36, 18, (u, v) => pane(end, v, (2 * u - 1) * (end ? 0.916 : 0.957)))
    for (const v of [0, 1])
      line(
        black,
        samples(21, (u) => pane(end, v, (2 * u - 1) * (end ? 0.915 : 0.957))),
        0.004,
        30,
      )
    panel(silver, 32, 3, (u, v) => {
      const k = 2 * u - 1,
        [x, y, z] = pane(end, 1, k)
      return [x, y + 0.001 - 0.032 * v, z + (end ? 1 : -1) * v * 0.05]
    })
    for (const s of both) {
      panel(silver, 7, 15, (u, v) => {
        const [x, y, z] = pane(end, v, s * mix(end ? 0.912 : 0.953, 1, u))
        return [x, y + 0.002 * sin(u * PI), z]
      })
      line(
        black,
        samples(16, (v) => pane(end, v, s * (end ? 0.915 : 0.957))),
        0.0035,
      )
    }
  }
  for (const s of both) {
    const side = (u: number, v: number, off = 0): P => {
      const a = pane(0, v, s),
        b = pane(1, v, s)
      const p = roof(u, s),
        p0 = roof(0, s),
        p1 = roof(1, s)
      // Transfinite blend. Both screens and the roof rail match along
      // their entire shared edges, including the curved header corners.
      const at = (k: number) => mix(a[k], b[k], u) + (p[k] - mix(p0[k], p1[k], u)) * (1 - v)
      const fullness = 0.023 * v + 0.011 * sin(PI * v)
      const z = at(2)
      const sillHeight = deck(z) - 0.007
      const sillOffset = sillHeight - mix(pane(0, 1, s)[1], pane(1, 1, s)[1], u)
      return [at(0) + s * (fullness * sin(u * PI) + off), at(1) + sillOffset * v ** 3, z]
    }
    const left = (v: number) => 0.025 - 0.013 * v + 0.056 * (1 - v) ** 7
    const right = (v: number) => 0.865 + 0.045 * sin(PI * v) - 0.109 * (1 - v) ** 4
    const window = (u: number, v: number, off = 0) => side(mix(left(v), right(v), u), v, off)
    panel(glass, 36, 12, (u, v) => window(u, v))
    for (const s2 of both)
      panel(silver, 14, 17, (u, v) => side(s2 < 0 ? u * left(v) : mix(right(v), 1, u), v))
    panel(silver, 28, 4, (u, v) => window(u, v * 0.093, 0.003))
    panel(silver, 28, 4, (u, v) => window(u, 0.967 + v * 0.033, 0.003))
    for (const d of [0.09, 0.965]) {
      line(
        black,
        samples(25, (u) => window(u, d, 0.003)),
        0.015,
        32,
      )
      line(
        chrome,
        samples(25, (u) => window(u, d, 0.014)),
        0.007,
        32,
      )
    }
    for (const u of [0, 1]) {
      line(
        black,
        samples(20, (v) => window(u, 0.09 + 0.875 * v, 0.003)),
        0.015,
        24,
      )
      line(
        chrome,
        samples(20, (v) => window(u, 0.09 + 0.875 * v, 0.014)),
        0.007,
        24,
      )
    }
    for (const [u, w] of [
      [0.399, 0.054],
      [0.788, 0.011],
    ]) {
      panel(black, 4, 16, (a, b) => side(u + ((2 * a - 1) * w) / (1 + b), 0.089 + b * 0.877, 0.009))
      line(
        graphite,
        samples(9, (v) => side(u, 0.106 + 0.843 * v, 0.012)),
        0.003,
      )
    }
    line(
      silver,
      samples(17, (u) => side(u, 0)),
      0.008,
    )
    line(
      graphite,
      samples(24, (u) => roof(u, s * 0.919)),
      0.0018,
      26,
    )
    line(
      black,
      samples(14, (u) => side(u, 0.998)),
      0.004,
    )
    panel(silver, 52, 3, (u, v) => {
      const [x, y, z] = side(u, 1)
      const [X, Y] = shell(z, s, 13)
      return [mix(x, X, v), mix(y, Y, v) + 0.002 * sin(v * PI), z]
    })
    // Front and rear head restraints, parcel shelf and mirror repeaters.
    for (const z of [0.32, 1.213]) {
      block(graphite, [0.49, 0.48, 0.174], [s * 0.368, 0.801, z], 0.059, [0.174, 0, 0])
      block(black, [0.23, 0.173, 0.147], [s * 0.368, z > 1 ? 1.053 : 1.11, z + 0.066], 0.059)
    }
    block(black, [0.184, 0.044, 0.083], [0.823 * s, 0.953, -0.61], 0.016, [0, -s * 0.34, s * 0.22])
    block(graphite, [0.203, 0.099, 0.133], [0.8997 * s, 0.97, -0.562], 0.046, [0, -s * 0.28, 0])
    panel(silver, 32, 12, (u, v) => {
      const a = 2 * PI * u
      const t = cos(PI * v * 0.5) ** 0.67
      const x = 0.11 * cos(a) * t
      const z = 0.075 * sin(a) * t
      return [
        s * (0.894 + x * 0.969 - z * 0.246),
        0.973 + 0.079 * sin(PI * v * 0.5) - 0.084 * x,
        -0.562 + 0.246 * x + 0.969 * z,
      ]
    })
    add(
      gunmetal,
      new T.SphereGeometry(1, 16, 8)
        .scale(0.088, 0.044, 0.008)
        .rotateY(-s * 0.28)
        .translate(0.89 * s, 0.978, -0.495),
    )
    line(
      graphite,
      samples(24, (u) => [
        0.89 * s + 0.089 * cos(2 * PI * u),
        0.978 + 0.045 * sin(2 * PI * u),
        -0.495 + 0.026 * s * cos(2 * PI * u),
      ]),
      0.004,
      26,
    )
    for (const [m, h, r] of [
      [graphite, 0.974, 0.008],
      [chrome, 0.976, 0.004],
    ] as const)
      line(
        m,
        samples(22, (u) => {
          const a = -2.18 + 2.29 * u,
            x = 0.11 * cos(a),
            z = 0.076 * sin(a)
          return [s * (0.894 + x * 0.969 - z * 0.246), h - 0.084 * x, -0.562 + 0.246 * x + 0.969 * z]
        }),
        r,
        24,
      )
    // Radiused bonnet and boot lid seams, tucked into the shoulder.
    for (const end of [front, rear]) {
      line(
        black,
        samples(24, (u) => {
          const [x, y, z] = shell(mix(end, end > 0 ? 1.749 : -0.905, u), s, end > 0 ? 15 : 16)
          return [x, y + 0.001, z]
        }),
        0.0027,
        34,
        4,
      )
    }
  }
  block(black, [1.485, 0.182, 2.53], [0, 0.777, 0.344], 0.062)
  block(black, [1.397, 0.185, 0.462], [0, 0.913, 1.543], 0.036)
  add(rubber, new T.TorusGeometry(0.163, 0.016, 7, 30).rotateX(-0.4).translate(-0.375, 0.983, -0.316))
  block(black, [0.368, 0.043, 0.12], [0, 1.013, 1.703], 0.02)
  block(brakeLens, [0.336, 0.013, 0.014], [0, 1.024, 1.766], 0.005)
  function outline(m: T.Material, fn: (u: number, v: number) => P, r: number) {
    line(
      m,
      [
        ...samples(26, (u) => fn(u, 0)),
        ...samples(9, (v) => fn(1, v)).slice(1),
        ...samples(26, (u) => fn(1 - u, 1)).slice(1),
        ...samples(9, (v) => fn(0, 1 - v)).slice(1),
      ],
      r,
      72,
    )
  }
  function star(r: number, y: number, z: number, end: number) {
    const plane = (g: T.BufferGeometry) => g.rotateY(end > 0 ? 0 : PI).translate(0, y, z)
    if (end > 0) {
      // The rear badge follows the sloped trunk lid, including its lower
      // edge. A flat disc at centre depth would sink halfway into the lid.
      const base = (x: number, h: number, depth: number): P => [x, y + h, face(1, x, y + h) + depth]
      for (const [m, radius, depth] of [
        [graphite, 0.004, 0.0025],
        [chrome, 0.003, 0.005],
      ] as const) {
        line(
          m,
          samples(48, (u) => base(r * cos(2 * PI * u), r * sin(2 * PI * u), depth)),
          radius,
          48,
          7,
        )
        for (let i = 0; i < 3; i++) {
          const angle = (i * 2 * PI) / 3
          for (const dir of both)
            panel(m, 7, 2, (u, v) => {
              const x = dir * r * (1 - u) * v * (m === chrome ? 0.141 : 0.177)
              const h = r * (u - (1 - u) * v * 0.082)
              return base(
                x * cos(angle) + h * sin(angle),
                h * cos(angle) - x * sin(angle),
                depth + 0.004 * (1 - v) * (1 - u),
              )
            })
        }
      }
      return
    }
    add(black, plane(new T.TorusGeometry(r, 0.066 * r, 5, 38).translate(0, 0, -0.002)))
    add(chrome, plane(new T.TorusGeometry(r, 0.054 * r, 7, 46)))
    for (let i = 0; i < 3; i++) {
      const a = (i * 2 * PI) / 3
      for (const dir of both) {
        const pointOnStar = (u: number, v: number): P => {
          const x = 0.151 * dir * (1 - u) * v
          const h = u * 0.994 - (1 - u) * v * 0.08
          return [
            r * (x * cos(a) + h * sin(a)),
            y + r * (h * cos(a) - x * sin(a)),
            z + end * r * (0.107 - 0.091 * v) * (1 - u),
          ]
        }
        panel(chrome, 1, 1, pointOnStar)
        panel(graphite, 1, 1, (u, v) => {
          const [x, y, d] = pointOnStar(u, 1)
          return [x, y, d - end * 0.056 * r * v]
        })
      }
    }
  }
  const smoked = mat(0x26080d, 0.24, 0.17),
    clear = mat(0x989ca0, 0.42, 0.155)
  const diffuser = mat(0x1d1d1d, 0.4, 0.51)
  const ruby = new T.MeshPhysicalMaterial({
    color: 0x790008,
    metalness: 0.38,
    roughness: 0.19,
    clearcoat: 1,
    side: T.DoubleSide,
    emissive: 0x130002,
  })
  const reflector = mat(0xc90008, 0.46, 0.19)
  const grill = mat(0x101215, 0.38, 0.35)
  const headGlass = new T.MeshPhysicalMaterial({
    color: 0x455363,
    clearcoat: 1,
    roughness: 0.085,
    metalness: 0.45,
    transparent: true,
    opacity: 0.135,
    side: T.DoubleSide,
  })
  // Boot shut line, pressed licence recess and chrome brow.
  for (const s of both) {
    const [lidX, lidY] = shell(rear, s, 15)
    const shut = [
      [0, 0.535],
      [0.269, 0.539],
      [0.393, 0.556],
      [0.462, 0.589],
      [0.468, 0.646],
      [0.62, 0.814],
      [0.62, 0.868],
      [abs(lidX), lidY],
    ]
    const path = new T.CatmullRomCurve3(shut.map(([x, y]) => point(x, y, 0)))
    line(
      black,
      samples(55, (u) => {
        const p = path.getPoint(u)
        return skin(1, s * p.x, p.y, 0.004)
      }),
      0.0035,
      55,
    )
    // Bordeaux housings with swept LED light pipes and reversing prisms.
    const lens = (u: number, v: number, depth = 0): P => {
      const x = 0.515 + 0.579 * u + 0.154 * v * (1 - u) + 0.015 * (2 * v - 1) ** 6 * (1 - u) ** 8
      const taper = (1 - u ** 3) ** 0.56
      const base = 0.666 + 0.029 * u + 0.151 * u ** 3 + 0.026 * (1 - u) ** 8
      const y = base + taper * (0.231 + 0.048 * sin(PI * u) - 0.106 * u - 0.04 * (1 - u) ** 8) * v
      return skin(1, s * x, y, depth * 0.75 + 0.005 * sin(PI * u) * sin(PI * v))
    }
    panel(smoked, 32, 7, (u, v) => lens(u, v, 0.008))
    outline(black, (u, v) => lens(u, v, 0.009), 0.0045)
    panel(ruby, 32, 7, (u, v) => lens(0.017 + 0.964 * u, 0.034 + 0.929 * v, 0.012))
    panel(red, 32, 4, (u, v) => lens(0.032 + 0.781 * u, 0.134 + 0.152 * v, 0.015))
    panel(clear, 34, 4, (u, v) => lens(0.061 + 0.647 * u, 0.144 + 0.067 * v, 0.018))
    for (let j = 1; j < 22; j++) {
      const u = 0.051 + j * 0.026
      line(j < 8 ? reverse : gunmetal, [lens(u, 0.145, 0.019), lens(u, 0.206, 0.019)], 0.0021, 1, 4)
    }
    for (const row of [0, 1]) {
      // Two swept, closed LED guides. Round the turns and set prisms
      // back inside each guide so they remain distinct in direct sunlight.
      const v = row ? 0.764 : 0.43
      const start = row ? 0.08 : 0.058,
        end = row ? 0.856 : 0.754
      const arc = (u: number, h: number, d: number): P =>
        lens(mix(start, end, u), v + 0.031 * u + 0.018 * sin(PI * u) + h, d)
      const track = (u: number, d: number): P => {
        const t = PI * 2 * u
        const a = 0.5 - 0.5 * Math.sign(cos(t)) * abs(cos(t)) ** 0.67
        const b = 0.109 * Math.sign(sin(t)) * abs(sin(t)) ** 0.74
        return arc(a, b + 0.015 * cos(t), d)
      }
      for (let j = 0; j < 13; j++) {
        const u = 0.14 + j * 0.059
        line(reflector, [arc(u, -0.092, 0.0145), arc(u + 0.042, 0.085, 0.0145)], 0.003, 1, 4)
        line(smoked, [arc(u + 0.013, -0.078, 0.0155), arc(u + 0.05, 0.058, 0.0155)], 0.0016, 1, 4)
      }
      for (const [m, r, d] of [
        [red, 0.01, 0.01],
        [tail, 0.008, 0.021],
        [stop, 0.0036, 0.03],
      ] as const)
        line(
          m,
          samples(60, (u) => track(u, d)),
          r,
          71,
          6,
        )
      panel(glow, 40, 2, (u, t) => arc(u, 0.43 * (t - 0.5), 0.026))
    }
    // A flush reflective cover seals the guide and reflector assembly.
    panel(headGlass, 38, 10, (u, v) => lens(0.015 + 0.96 * u, 0.03 + 0.931 * v, 0.032))
    for (const x of [0.273, 0.651, 0.775]) {
      const y = 0.435 + 0.009 * x
      const p = skin(1, x * s, y, 0.002)
      add(graphite, new T.TorusGeometry(0.011, 0.0016, 4, 14).rotateY(s * x ** 3).translate(...p))
    }
  }
  const garnish = (u: number, v: number): P => {
    const x = (2 * u - 1) * 0.645
    return skin(1, x, 0.813 - 0.012 * x * x + (0.031 - 0.022 * (x / 0.65) ** 4) * v, 0.013)
  }
  panel(chrome, 50, 4, garnish)
  line(
    black,
    samples(26, (u) => garnish(u, 0)),
    0.004,
    36,
  )
  line(
    chrome,
    samples(26, (u) => garnish(u, 1)),
    0.004,
    36,
  )
  star(0.046, 0.894, 0, 1)
  const badge = paintedLabel(600, 112, (ctx) => {
    const g = ctx.createLinearGradient(0, 8, 0, 94)
    g.addColorStop(0, '#fff')
    g.addColorStop(0.48, '#c5cbce')
    g.addColorStop(0.54, '#5c6669')
    g.addColorStop(1, '#e4e7ea')
    ctx.font = 'bold 117px Arial'
    ctx.scale(1.4, 1)
    ctx.fillStyle = '#131517'
    ctx.fillText('C 200', 5, 104)
    ctx.strokeStyle = '#e7e8e9'
    ctx.lineWidth = 2
    ctx.strokeText('C 200', 3, 95)
    ctx.fillStyle = g
    ctx.fillText('C 200', 3, 95)
  })
  badge.side = T.DoubleSide
  panel(badge, 20, 3, (u, v) => skin(1, -0.568 + 0.196 * u, 0.863 + 0.038 * v, 0.008))
  // Lower valance and the rolled trapezoidal outlets.
  const apron = (u: number, v: number): P => {
    const a = 2 * u - 1,
      x = a * (0.714 + 0.105 * (2 * v - v * v))
    return skin(1, x, 0.158 + v * (0.181 + 0.004 * a * a - 0.093 * a ** 10), 0.006)
  }
  panel(diffuser, 52, 6, apron)
  line(
    black,
    samples(46, (u) => apron(u, 1)),
    0.007,
    48,
  )
  line(
    chrome,
    samples(25, (u) => skin(1, (u - 0.5) * 0.964, 0.296 - 0.043 * (2 * u - 1) ** 10, 0.014)),
    0.006,
    33,
  )
  for (const s of both) {
    const tip = (u: number, v: number): P => {
      const a = 2 * u - 1,
        x = 0.586 + 0.123 * a - 0.024 * (v - 0.5)
      const y = 0.254 - 0.006 * a + (v - 0.5) * 0.085 * (1 - 0.79 * a ** 6)
      return skin(1, x * s, y, 0.024)
    }
    panel(black, 26, 5, tip)
    outline(chrome, tip, 0.0065)
    outline(gunmetal, (u, v) => tip(0.058 + 0.884 * u, 0.15 + 0.7 * v), 0.0035)
    line(
      graphite,
      samples(12, (u) => skin(1, s * (0.48 + 0.19 * u), 0.254 - 0.006 * (2 * u - 1), 0.025)),
      0.002,
    )
  }
  // Rear bumper lip and the shadow above the diffuser.
  for (const s of both) {
    const lip = (u: number, v: number): P =>
      skin(1, s * (0.43 + 0.348 * u), 0.375 + 0.011 * u * u + v * 0.018 * Math.sin(PI * u), 0.008)
    panel(silver, 32, 4, lip)
    line(
      gunmetal,
      samples(32, (u) => lip(u, 0)),
      0.0015,
      36,
    )
  }
  // Turkish 520 × 110 mm registration, drawn locally for both bumpers.
  const plate = paintedLabel(1040, 220, (ctx) => {
    ctx.fillStyle = '#e2e5df'
    ctx.fillRect(0, 0, 1040, 220)
    ctx.fillStyle = '#0c3b98'
    ctx.fillRect(0, 0, 90, 220)
    ctx.fillStyle = 'white'
    ctx.font = 'bold 45px Arial'
    ctx.fillText('TR', 14, 181)
    ctx.fillStyle = '#121418'
    ctx.font = 'bold 178px Arial'
    ctx.textAlign = 'center'
    ctx.fillText('54 YL 054', 561, 176, 886)
    ctx.strokeStyle = '#121418'
    ctx.lineWidth = 15
    ctx.strokeRect(0, 0, 1040, 220)
    for (const x of [114, 995]) {
      ctx.beginPath()
      ctx.arc(x, 110, 7, 0, 2 * PI)
      ctx.fill()
    }
  })
  for (const end of both) {
    const y = end > 0 ? 0.713 : 0.414,
      z = end > 0 ? face(1, 0, y) + 0.018 : -2.187
    block(black, [0.55, 0.138, 0.025], [0, y, z - end * 0.017], 0.009)
    add(plate, new T.PlaneGeometry(0.52, 0.11).rotateY(end > 0 ? 0 : PI).translate(0, y, z))
  }
  // Twin louvres in a rounded chrome surround. Diamond weave behind
  // the grille is generated as a tiling texture instead of small meshes.
  const lattice = document.createElement('canvas')
  lattice.width = lattice.height = 64
  const ctx = lattice.getContext('2d')!
  ctx.fillStyle = '#040506'
  ctx.fillRect(0, 0, 64, 64)
  ctx.beginPath()
  ctx.moveTo(32, 0)
  ctx.lineTo(64, 32)
  ctx.lineTo(32, 64)
  ctx.lineTo(0, 32)
  ctx.closePath()
  ctx.strokeStyle = '#34383b'
  ctx.lineWidth = 8
  ctx.stroke()
  const weave = new T.CanvasTexture(lattice)
  weave.wrapS = weave.wrapT = T.RepeatWrapping
  weave.repeat.set(28, 8)
  weave.colorSpace = T.SRGBColorSpace
  grill.map = weave
  grill.color.setHex(0xdedede)
  function intake(u: number, v: number): P {
    const k = 2 * u - 1
    const x = k * (0.382 + 0.107 * v + 0.026 * sin(v * PI))
    return skin(-1, x, 0.491 + 0.032 * k ** 6 + v * (0.229 - 0.014 * k * k - 0.062 * k ** 8), 0.009)
  }
  panel(grill, 46, 9, intake)
  // The two radiator slats return into the grille behind the badge.
  for (const a of both)
    panel(graphite, 18, 4, (u, v) => {
      const x = 0.099 * a * (1 - v * 0.12),
        y = 0.507 + u * 0.18
      return [x, y, mix(face(-1, x, y) + 0.007, -2.188, v)]
    })
  outline(graphite, intake, 0.012)
  outline(
    chrome,
    (u, v) => {
      const [x, y, z] = intake(u, v)
      return [x, y, z - 0.007]
    },
    0.006,
  )
  for (const j of [0.338, 0.71]) {
    const blade = (u: number, v: number): P => {
      const [x, y, z] = intake(u, j + 0.115 * (v - 0.5))
      return [x, y, z - 0.008 - 0.009 * sin(v * PI) + 0.009 * ramp((0.163 - abs(x)) / 0.087)]
    }
    panel(chrome, 32, 5, blade)
    line(
      graphite,
      samples(24, (u) => blade(u, 0)),
      0.004,
      32,
    )
  }
  add(black, new T.CylinderGeometry(0.102, 0.102, 0.049, 48).rotateX(PI / 2).translate(0, 0.598, -2.1719))
  star(0.103, 0.598, -2.1962, -1)
  const center = (u: number, v: number): P => {
    const k = 2 * u - 1
    return skin(-1, k * (0.331 + 0.085 * v), 0.277 + 0.019 * k * k + (0.105 - 0.015 * k * k) * v, 0.005)
  }
  panel(grill, 28, 4, center)
  outline(graphite, center, 0.005)
  // Central shadow below the curved body-colour lip and its satin blade.
  const lip = (u: number, v: number): P => {
    const a = 2 * u - 1
    return skin(-1, 0.477 * a, 0.17 + 0.032 * (1 - a ** 4) ** 2 + v * (0.023 + 0.013 * (1 - a ** 4)), 0.008)
  }
  panel(graphite, 38, 3, lip)
  line(
    chrome,
    samples(36, (u) => lip(u, 1)),
    0.005,
    44,
  )
  for (const s of both) {
    const sideInlet = (u: number, v: number): P => {
      const a = u * 2 - 1
      return skin(
        -1,
        s * (0.628 + 0.175 * a + 0.023 * (1 - v) - 0.025 * v * a ** 3),
        0.246 + 0.021 * a ** 6 + v * (0.162 + 0.014 * a - 0.101 * a ** 4),
        0.007,
      )
    }
    panel(grill, 24, 5, sideInlet)
    panel(silver, 24, 3, (u, v) => {
      const [x, y, z] = sideInlet(u, 1)
      const d = 0.038 * v * sin(u * PI)
      return [x, y + d, z - d * 0.32 * (1 - v)]
    })
    outline(graphite, sideInlet, 0.004)
    for (const v of [0.36, 0.54])
      line(
        gunmetal,
        samples(18, (u) => {
          const [x, y, z] = sideInlet(0.063 + 0.89 * u, v)
          return [x, y, z - 0.006]
        }),
        0.003,
        22,
      )
    // Connect the lamp to the bonnet with a curved return on the wing.
    line(
      graphite,
      samples(25, (u) => {
        const [x, y, z] = shell(mix(front, -1.769, u), s, 16 + 0.16 * sin(u * PI))
        return [x, y + 0.0014, z]
      }),
      0.0019,
      32,
    )
    // Parking sensor and washer flap below the outer end of each lamp.
    const sensor = skin(-1, s * 0.726, 0.414, 0.004)
    add(graphite, new T.TorusGeometry(0.0105, 0.0013, 5, 18).rotateY(-s * 0.63).translate(...sensor))
    line(
      graphite,
      samples(32, (u) => {
        const a = 2 * PI * u
        const oval = (p: number) => Math.sign(p) * abs(p) ** 0.62
        return skin(
          -1,
          s * (0.456 + 0.041 * oval(cos(a)) - 0.016 * sin(a)),
          0.431 + 0.021 * oval(sin(a)),
          0.0035,
        )
      }),
      0.0014,
      36,
      4,
    )
    // A tapered headlamp sweeps back over the wheel arch. The brow
    // rises towards the fender, the inner tip points at the lower louvre.
    const lamp = (u: number, v: number, k: number): P => {
      const x =
        0.466 + 0.591 * u + 0.047 * v * (1 - u) ** 2 - 0.053 * (1 - v) * u ** 2 + 0.015 * sin(PI * v) * u ** 5
      const h = (0.161 + 0.043 * sin(PI * u) - 0.098 * (1 - u) ** 9) * (1 - u ** 3) ** 0.54
      const y = 0.547 + 0.003 * sin(PI * u) + 0.149 * u ** 2.28 + h * v
      const [X, Y, Z] = skin(-1, s * x, y, k * 0.75 + 0.003 * sin(PI * v) * sin(PI * u))
      // The lens rises slightly above the fender at its outer edge.
      const weight = ease((u - 0.28) / 0.72)
      return [X + 0.002 * s * weight, Y, Z - 0.004 * weight]
    }
    panel(black, 38, 8, (u, v) => lamp(u, v, 0.01))
    outline(graphite, (u, v) => lamp(u, v, 0.012), 0.004)
    panel(gunmetal, 36, 7, (u, v) => lamp(0.029 + 0.931 * u, 0.06 + 0.864 * v, 0.014))
    panel(black, 36, 7, (u, v) => lamp(0.036 + 0.9 * u, 0.113 + 0.766 * v, 0.016))
    for (const c of [0.167, 0.376]) {
      // Chrome reflector bowl, clear iris and the cold reflection of the LED.
      const lens = (u: number, v: number): P => {
        const a = PI * 2 * u
        return lamp(
          c + (c < 0.2 ? 0.085 : 0.091) * v * cos(a),
          0.391 + v * (c < 0.2 ? 0.171 : 0.257) * sin(a) + 0.037 * cos(a) * v,
          0.023 + 0.005 * (1 - v),
        )
      }
      panel(gunmetal, 32, 3, lens)
      for (let j = 0; j < 8; j++) {
        panel(j % 3 === 0 ? gunmetal : chrome, 3, 2, (u, v) => {
          const [x, y, z] = lens((j + u) / 8, 0.68 + 0.32 * v)
          return [x, y, z - 0.002 - 0.005 * sin(u * PI)]
        })
      }
      panel(gunmetal, 32, 3, (u, v) => {
        const [x, y, z] = lens(u, 0.852 * v)
        return [x, y, z - 0.0016]
      })
      panel(black, 32, 4, (u, v) => {
        const [x, y, z] = lens(u, 0.71 * v)
        return [x, y, z - 0.003]
      })
      panel(clear, 28, 3, (u, v) => {
        const [x, y, z] = lens(u, 0.61 * v)
        return [x, y, z - 0.009 + 0.005 * v * v]
      })
      panel(head, 24, 3, (u, v) => {
        const [x, y, z] = lens(u, (c > 0.2 ? 0.392 : 0.154) * v)
        return [x, y + 0.003, z - 0.011 + 0.003 * v * v]
      })
      for (let i = 0; i < 13; i++)
        line(chrome, [lens(i / 26 + 0.5, 0.78), lens(i / 26 + 0.5, 0.99)], 0.001, 1, 4)
    }
    // Upper indicator crystals and angular daytime guide.
    for (let i = 0; i < 7; i++) {
      const a = 0.093 + i * 0.048
      panel(gunmetal, 3, 2, (u, v) => lamp(a + 0.037 * u - 0.013 * v, 0.785 + 0.122 * v, 0.025))
    }
    const guide = (u: number, h: number): P =>
      lamp(0.057 + 0.793 * u, 0.726 - 0.512 * (1 - u) ** 10 - 0.045 * sin(PI * u) + 0.063 * u ** 4 + h, 0.032)
    line(
      chrome,
      samples(38, (u) => guide(u, -0.049)),
      0.0047,
      42,
    )
    line(
      head,
      samples(38, (u) => guide(u, 0)),
      0.0046,
      42,
    )
    line(
      chrome,
      samples(24, (u) => lamp(0.083 + 0.697 * u, 0.124 + 0.02 * sin(u * PI), 0.024)),
      0.0027,
      28,
    )
    for (let i = 0; i < 11; i++) {
      const u = 0.507 + 0.024 * i
      line(gunmetal, [lamp(u, 0.28, 0.022), lamp(u + 0.051, 0.664, 0.022)], 0.0024, 3, 4)
    }
    line(
      chrome,
      samples(19, (u) => lamp(0.465 + 0.311 * u, 0.192 + 0.489 * u, 0.025)),
      0.003,
      23,
    )
    panel(headGlass, 26, 5, (u, v) => lamp(u, v, 0.034))
  }
  const [, bonnet, nose] = shell(-2.042, 1, 22)
  line(
    graphite,
    samples(43, (u) => {
      const k = 2 * u - 1
      const [x, h] = shell(front, k, 16)
      return skin(-1, x, mix(0.755, h, k ** 6), 0.003)
    }),
    0.0026,
    46,
  )
  add(
    graphite,
    new T.CylinderGeometry(0.031, 0.031, 0.006, 30).rotateX(-0.18).translate(0, bonnet + 0.001, nose),
  )
  add(
    chrome,
    new T.TorusGeometry(0.029, 0.003, 5, 26).rotateX(-PI / 2 - 0.18).translate(0, bonnet + 0.004, nose),
  )
  for (let i = 0; i < 3; i++)
    line(
      chrome,
      [
        [0, bonnet + 0.005, nose],
        [
          0.027 * sin((i * 2 * PI) / 3),
          bonnet + 0.005 + 0.004 * cos((i * 2 * PI) / 3),
          nose + 0.027 * cos((i * 2 * PI) / 3),
        ],
      ],
      0.002,
      1,
      4,
    )
  finish()
  // 225/50 R17. Continuous shoulder and sidewall profile, shallow tread
  // channels and machined split spokes over a recessed steel rotor.
  const wheels: T.Group[] = []
  const alloy = mat(0xbfc4ca, 0.78, 0.249)
  const rotor = mat(0x77756f, 0.76, 0.51)
  const pad = mat(0x545158, 0.48, 0.38)
  const polished = mat(0xd5d7d8, 0.74, 0.198)
  for (const s of both) {
    const wheel = new T.Group(),
      w = batch(wheel)
    const hub = (m: T.Material, r: number, depth: number, x: number) =>
      w.add(m, new T.CylinderGeometry(r, r, depth, 44).rotateZ(PI * 0.5).translate(x * s, 0, 0))
    const ring = (m: T.Material, r: number, d: number, x: number) =>
      w.add(m, new T.TorusGeometry(r, d, 4, d < 0.005 ? 38 : 54).rotateY(PI * 0.5).translate(x * s, 0, 0))
    const profile = [
      [-0.102, 0.21],
      [-0.113, 0.252],
      [-0.113, 0.284],
      [-0.104, 0.307],
      [-0.09, 0.325],
      [-0.07, 0.328],
      [0.07, 0.328],
      [0.09, 0.325],
      [0.104, 0.307],
      [0.113, 0.284],
      [0.113, 0.252],
      [0.104, 0.21],
    ]
    w.panel(rubber, 70, profile.length - 1, (u, v) => {
      const [x, r] = profile[Math.round(v * (profile.length - 1))]
      return [x * s, r * cos(2 * PI * u), r * sin(2 * PI * u)]
    })
    for (const k of [-0.066, -0.022, 0.022, 0.066]) ring(black, 0.326, 0.004, k)
    for (const r of [0.296, 0.279, 0.236]) ring(rubber, r, 0.002, 0.113)
    hub(black, 0.224, 0.144, 0.013)
    hub(rotor, 0.166, 0.013, 0.066)
    hub(graphite, 0.088, 0.029, 0.073)
    const caliper = new T.Mesh(
      new RoundedBoxGeometry(0.036, 0.125, 0.046, 2, 0.018).translate(s * 0.073, 0.006, -0.151),
      pad,
    )
    for (const radius of [0.101, 0.132, 0.145, 0.159]) ring(gunmetal, radius, 0.0008, 0.074)
    for (let j = 0; j < 32; j++) {
      const a = (2 * PI * j) / 32
      const r = j % 2 ? 0.139 : 0.151
      w.add(
        graphite,
        new T.CircleGeometry(0.0032, 6).rotateY((s * PI) / 2).translate(s * 0.074, r * cos(a), r * sin(a)),
      )
    }
    ring(graphite, 0.097, 0.003, 0.074)
    ring(gunmetal, 0.166, 0.002, 0.074)
    ring(graphite, 0.207, 0.011, 0.099)
    ring(alloy, 0.215, 0.01, 0.106)
    ring(polished, 0.221, 0.002, 0.111)
    ring(black, 0.232, 0.002, 0.11)
    // Moulded shallow sidewall ridges break up the uniform rubber band.
    for (let j = 0; j < 51; j++) {
      const a = (2 * PI * j) / 51
      if (j % 17 > 10) continue
      w.panel(graphite, 1, 1, (u, v) => {
        const r = 0.245 + 0.017 * u,
          t = a + 0.009 * v + 0.027 * u
        return [s * 0.1133, r * cos(t), r * sin(t)]
      })
    }
    for (let j = 0; j < 5; j++) {
      const angle = (2 * PI * j) / 5
      for (const dir of both) {
        const spoke = (u: number, v: number): P => {
          const r = 0.047 + u * 0.168
          const angleOffset = 0.241 + 0.159 * u ** 1.8 - 0.068 * sin(PI * u)
          const sweep = 0.127 * sin(PI * u) - 0.062 * u
          const width = 0.023 - 0.014 * u + 0.051 * u ** 3 + 0.011 * sin(PI * u)
          const a = angle + dir * angleOffset + sweep + ((v - 0.5) * width) / r
          const relief = 0.101 + 0.024 * sin(PI * u * 0.83) - 0.003 * u + 0.003 * sin(v * PI)
          return [s * relief, r * cos(a), r * sin(a)]
        }
        w.panel(alloy, 9, 3, spoke)
        w.panel(polished, 9, 1, (u, v) => {
          const [x, y, z] = spoke(u, (dir < 0 ? 0.02 : 0.82) + 0.16 * v)
          return [x + s * 0.0008, y, z]
        })
        for (const k of [0, 1])
          w.panel(gunmetal, 9, 1, (u, v) => {
            const [x, y, z] = spoke(u, k)
            return [x - s * 0.019 * v, y, z]
          })
      }
      const a = angle + 0.628
      w.add(
        graphite,
        new T.CylinderGeometry(0.008, 0.008, 0.008, 6)
          .rotateZ(PI / 2)
          .translate(s * 0.113, 0.049 * cos(a), 0.049 * sin(a)),
      )
    }
    hub(alloy, 0.064, 0.032, 0.094)
    hub(graphite, 0.034, 0.007, 0.113)
    ring(chrome, 0.031, 0.002, 0.117)
    for (let i = 0; i < 3; i++)
      w.line(
        chrome,
        [
          [s * 0.118, 0, 0],
          [s * 0.118, 0.031 * cos((i * 2 * PI) / 3), 0.031 * sin((i * 2 * PI) / 3)],
        ],
        0.0026,
        1,
        4,
      )
    w.finish()
    for (const axle of both) {
      // The caliper turns with the steering knuckle, the rim and disc spin.
      const node = new T.Group()
      node.add(axle === 1 ? wheel : wheel.clone(), axle === 1 ? caliper : caliper.clone())
      node.position.set(s * (axle > 0 ? 0.785 : 0.794), 0.328, axle * 1.42)
      wheels.push(node)
      root.add(node)
    }
  }
  // Ambient occlusion on the road beneath the chassis and wheel contacts.
  const occlusion = paintedLabel(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 15, 64, 64, 64)
    g.addColorStop(0, '#000d')
    g.addColorStop(0.61, '#000b')
    g.addColorStop(1, '#0000')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
  })
  const shade = (x: number, z: number, w: number, d: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-PI / 2), occlusion)
    mesh.position.set(x, 0.026, z)
    root.add(mesh)
  }
  shade(0, 0.1, 3.27, 6.52)
  for (const w of wheels) shade(w.position.x, w.position.z, 0.65, 0.84)
  return {
    root,
    update(state: Drive, input: Controls, _dt: number) {
      root.position.set(state.x, 0, state.z)
      root.rotation.y = state.yaw
      body.rotation.x = state.longitudinalG * 0.023
      body.rotation.z = state.lateralG * 0.027
      for (const w of wheels) {
        w.rotation.y = w.position.z < 0 ? -state.steering : 0
        w.children[0].rotation.x = -state.travel / 0.328
      }
      const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
      tail.color.setHex(braking ? 0xff3023 : 0xc20913)
      glow.opacity = braking ? 0.58 : 0.17
      spill.opacity = braking ? 0.35 : 0.055
      brakingLight.value = braking ? 1 : 0
      brakeLens.color.setHex(braking ? 0xff2723 : 0x560408)
      stop.color.setHex(braking ? 0xffac76 : 0xff2821)
      reverse.color.setHex(state.gear < 0 ? 0xffffff : 0x767678)
    },
  }
}

export const spec = {
  id: 'mercedes',
  name: 'Mercedes-Benz C 200',
  generation: 'W205 · 2016',
  length: 4.686,
  width: 1.81,
  height: 1.442,
  wheelbase: 2.84,
  front: 2.21,
  colors: [
    ['Selenite Grey', '992', '#858a91'],
    ['Iridium Silver', '775', '#bdc1c7'],
    ['Diamond Silver', '988', '#a4b8c4'],
    ['Polar White', '149', '#f4f5ec'],
    ['designo Diamond White', '799', '#eceddf'],
    ['Black', '040', '#141518'],
    ['Obsidian Black', '197', '#252733'],
    ['Cavansite Blue', '890', '#1c3048'],
    ['Brilliant Blue', '896', '#18539b'],
    ['designo Hyacinth Red', '996', '#ad1231'],
  ],
  sources: [
    'https://www.car-mbenz.com/content/media_library/retailer/product/pc/c-class-w205/mercedes-benz_c-class_w205_facts_technical-data_315_de_de_03-2014.pdf#page=3',
    'https://www.autocar.co.th/2016-mercedes-benz-c200-w205-2-0-sedan/',
    'https://noticias.coches.com/fotos-de-coches/mercedes-clase-c-c200-avantgarde-line-w205-australia-2014/149016',
    'https://xr793.com/wp-content/uploads/2023/10/2016-Mercedes-Benz-C-Class-Sedan-Estate-AUS.pdf#page=9',
    'https://static.oneweb.mercedes-benz.com/css-oom-assets/en-du/pdf/mercedes-c-class-saloon-2018-september-w205-comand-owners-manual-1.pdf#page=488',
  ],
}
