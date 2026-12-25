import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Drive, Controls } from '../drive.ts'

// Manufacturer dimensions (PASM). Swatches are screen approximations.
export const spec = {
  id: 'porsche',
  name: 'Porsche 911 Carrera',
  generation: '992.2 · 2026',
  length: 4.542,
  width: 1.852,
  height: 1.302,
  wheelbase: 2.45,
  front: 2.241,
  colors: [
    ['GT Silver Metallic', 'M7Z', '#a4a5a5'],
    ['Guards Red', '84A', '#e62823'],
    ['Gentian Blue Metallic', 'M5D', '#25477b'],
    ['Jet Black Metallic', 'C9X', '#1a1c21'],
    ['White', 'C9A', '#ecece9'],
    ['Carmine Red', 'M3C', '#a41727'],
    ['Cartagena Yellow Metallic', 'M1Q', '#eac766'],
    ['Lugano Blue', 'Q5G', '#297ab4'],
    ['Provence', 'M4C', '#b4a6be'],
    ['Aventurine Green Metallic', 'M6T', '#686f63'],
    ['Oak Green Metallic Neo', 'M6E', '#344638'],
    ['Shade Green Metallic', 'M6F', '#879992'],
    ['Chalk', 'M9A', '#c6c5bd'],
    ['Ice Gray Metallic', 'M7N', '#dbdfe2'],
    ['Vanadium Gray Metallic', 'M7B', '#62696f'],
    ['Slate Gray Neo', 'M7J', '#747b81'],
    ['Black', '741', '#090b0d'],
  ],
  sources: [
    'https://download.newsroom.porsche.com/dam/jcr%3A7f3751ae-477c-48a5-b087-31f4fde1c124/pag-911-carrera-en.pdf.PDF#page=3',
    'https://www.porsche.com/uk/models/911/carrera-models/911-carrera/',
    'https://www.caranddriver.com/photos/g61543891/2025-porsche-911-carrera-drive-gallery/',
    'https://www.caranddriver.com/photos/g63829703/2025-porsche-911-carrera-test-exterior-gallery/',
    'https://www.stuttcars.com/porsche-911-carrera-coupe-9922-pictures/',
    'https://newsroom.porsche.com/en/press-kits/911/Exterior--design-and-body.html',
    'https://penang.porsche.com/en/inventory/porsche/porsche-911-carrera-new-QOQV0W',
    'https://download.newsroom.porsche.com/dam/jcr%3A7f3751ae-477c-48a5-b087-31f4fde1c124/pag-911-carrera-en.pdf.PDF#page=3',
    'https://autopaintusa.com/paint/2026/porsche/911',
    'https://www.carsdirect.com/porsche/911/2026/colors',
    'https://www.carwhere.com/porsche/colors/911',
    'https://autocolorcode.com/color-codes/porsche/911/',
  ],
}

const { abs, cos, sin, max, min, sqrt, PI } = Math
type P = [number, number, number]
const point = (...p: P) => new T.Vector3(...p)
const ramp = (x: number) => min(1, max(x, 0))
const mix = (a: number, b: number, x: number) => a + (b - a) * x

// Surface of a panel, sampled at evenly spaced parameter values.
function surface(nx: number, ny: number, fn: (u: number, v: number) => P) {
  const positions: number[] = [],
    uv: number[] = [],
    index: number[] = []
  for (let j = 0; j <= ny; j++)
    for (let i = 0; i <= nx; i++) {
      const u = i / nx,
        v = j / ny
      positions.push(...fn(u, v))
      uv.push(u, v)
      const k = j * (nx + 1) + i
      if (i && j) index.push(k - nx - 2, k - nx - 1, k, k, k - 1, k - nx - 2)
    }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return g
}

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

  // Shared continuous undercut for both aprons. Transform every attached
  // part, including normals via the inverse transpose of this deformation.
  function undercut(g: T.BufferGeometry) {
    const pos = g.getAttribute('position'),
      normal = g.getAttribute('normal')
    const n = new T.Vector3()
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i),
        z = pos.getZ(i)
      const a = ramp((abs(z) - 1.579) / 0.413)
      if (a === 0) continue
      const influence = a * a * (3 - 2 * a),
        derivative = (Math.sign(z) * 6 * a * (1 - a)) / 0.413
      const h = max(0, (0.568 - y) / 0.449)
      const crown = max(0, (y - 0.545) / 0.325)
      const lower = z > 0 ? 0.085 : 0.033
      const pinch = lower * h * h + 0.046 * crown * crown
      const dp = (-2 * lower * h) / 0.449 + (0.092 * crown) / 0.325
      const scale = 1 - pinch * influence
      const roll = z > 0 ? 0.043 : 0.01
      const rise = roll * h * h
      const sx = -x * dp * influence,
        sz = -x * pinch * derivative
      const sy = 1 - (2 * roll * h * influence) / 0.449
      n.x = normal.getX(i) / scale
      n.y = (normal.getY(i) - n.x * sx) / sy
      n.z = normal.getZ(i) - n.x * sz - n.y * rise * derivative
      n.normalize()
      pos.setXYZ(i, x * scale, y + rise * influence, z)
      normal.setXYZ(i, n.x, n.y, n.z)
    }
  }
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
      const g = r ? new RoundedBoxGeometry(...size, 1, r) : new T.BoxGeometry(...size)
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
        if (container === body) undercut(geometry)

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
  root.name = 'Porsche 911 Carrera • 992.2'
  body.name = '992.2 • GT Silver Metallic'
  const mat = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({
      color,
      metalness,
      roughness,
      side: T.DoubleSide,
    })
  const silver = new T.MeshPhysicalMaterial({
    color: 0xa4a5a5,
    name: 'bodyPaint',
    roughness: 0.164,
    metalness: 0.71,
    clearcoat: 1,
    clearcoatRoughness: 0.105,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x071722,
    metalness: 0.17,
    roughness: 0.067,
    clearcoat: 0.95,
    opacity: 0.755,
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
      float film=rearSpray*(.049+.073*smoothstep(.74,.97,dust));
      roughnessFactor+=flake*.024+.19*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.947+flake*.085),vec3(.107,.078,.062),film);
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      float shoulder=mix(.63,1.,smoothstep(.22,.88,carP.y));
      float archDistance=length(vec2(abs(carP.z)-1.225,carP.y-.345));
      float wheelOcclusion=mix(.41,1.,smoothstep(.352,.398,archDistance));
      float rolloff=mix(.87,1.,smoothstep(.25,.91,abs(dot(geometryNormal,geometryViewDir))));
      outgoingLight*=shoulder*rolloff*wheelOcclusion;
      #include <opaque_fragment>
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
      vec2 margin=min(panelCoord,1.-panelCoord);
      float frit=smoothstep(.002,.04,min(margin.x,margin.y));
      float upper=smoothstep(.99,1.24,carP.y);
      outgoingLight=mix(vec3(.002,.005,.008),outgoingLight*(.77-.16*upper),frit);
      diffuseColor.a=mix(1.,diffuseColor.a,frit);
      if(carP.z>.67 && abs(carP.x)<.58){
        outgoingLight+=vec3(.22,.014,.002)*brakingLight*exp(-abs(carP.x)*15.)*smoothstep(1.1,1.62,carP.z);
        vec2 edge=min(panelCoord,1.-panelCoord);
        float border=smoothstep(.005,.04,min(edge.x,edge.y));
        float defrost=abs(fract(panelCoord.y*11.5)-.5);
        float width=max(.019,fwidth(panelCoord.y)*5.75);
        float wire=(1.-smoothstep(0.,width,defrost))*.014/width;
        outgoingLight=mix(outgoingLight,vec3(.14,.084,.06),wire*border);
        outgoingLight=mix(vec3(.006,.008,.01),outgoingLight,border);
        diffuseColor.a=mix(1.,diffuseColor.a,border);
      }
      #include <opaque_fragment>
    `,
      )
  }
  const rubber = mat(0x17181b, 0.04, 0.85)
  rubber.onBeforeCompile = (shader) => {
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      // Continuous sidewall and drainage grooves in rolling wheel space.
      float radius=length(carP.yz);
      float run=mix(.117,.147,step(.341,radius));
      float x=abs(carP.x)/run;
      float tread=fract(x*2.55+.01);
      float dark=1.-smoothstep(.025,.084,abs(tread-.5));
      float theta=atan(carP.z,carP.y);
      float rib=sin(82.*theta+18.*x);
      float shadow=.45+.55*smoothstep(.815,.99,x);
      float side=smoothstep(.955,1.,x);
      float bead=.14*cos(875.*radius)+.06*cos(170.*theta);
      outgoingLight*=mix(shadow*(1.-.85*dark+.08*rib),.81+bead,side);
      #include <opaque_fragment>
    `,
      )
  }
  const graphite = mat(0x21252a, 0.64, 0.33)
  const gunmetal = mat(0x515960, 0.88, 0.24)
  const chrome = mat(0xe7e9ea, 0.86, 0.168)
  const black = mat(0x080a0e, 0.24, 0.55)
  const red = mat(0x710414, 0.38, 0.2)
  const tail = new T.MeshBasicMaterial({ color: 0xff0b18, toneMapped: false, side: T.DoubleSide })
  const brakeLens = new T.MeshBasicMaterial({ color: 0x560408, toneMapped: false, side: T.DoubleSide })
  const stop = new T.MeshBasicMaterial({ color: 0xff6350, toneMapped: false, side: T.DoubleSide })
  const head = new T.MeshBasicMaterial({ color: 0xeaffff, toneMapped: false, side: T.DoubleSide })
  const reverse = new T.MeshBasicMaterial({ color: 0x767678, side: T.DoubleSide })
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
  const samples = (n: number, f: (u: number) => P) => Array.from({ length: n + 1 }, (_, i) => f(i / n))
  const seam = (f: (u: number) => P, m: T.Material = black, r = 0.0026, n = 34) =>
    line(m, samples(n, f), r, n)
  const ease = (x: number) => ramp(x) ** 2 * (3 - 2 * ramp(x))
  const bell = (x: number, spread: number) => Math.exp(-((x / spread) ** 2))
  const front = -2.222,
    rear = 2.277
  const width = (z: number) => {
    const side = 0.838 + 0.079 * bell(z + 1.247, 0.61) + 0.088 * bell(z - 1.271, 0.682)
    const t = ramp((abs(z) - 1.49) / ((z > 0 ? rear : -front) - 1.49))
    return mix(side, z > 0 ? 0.83 : 0.827, t * t * (3 - 2 * t)) + 0.141 * t * t * (1 - t)
  }
  const deck = (z: number) =>
    0.803 +
    0.014 * z +
    0.048 * bell(z - 1.47, 0.724) -
    0.269 * ramp((-z - 0.886) / 1.336) ** 1.72 -
    0.039 * ease((z - 2.046) / 0.248)
  const peak = (z: number) => deck(z) + 0.128 * bell(z + 1.725, 0.626) + 0.062 * bell(z - 1.28, 0.535) - 0.007
  const arch = (z: number) => {
    const r = z > 0 ? 0.384 : 0.361,
      h = z > 0 ? 0.357 : 0.335,
      d = abs(abs(z) - 1.225)
    return d < r ? h + sqrt(r * r - d * d) : mix(h, 0.15, ease((d - r) / 0.034))
  }
  // An elliptical plan-view wrap and a radiused top edge are shared by the
  // light carriers, fascia, grilles and shoulder. Both meet the flank tangent.
  const edgeDrop = (k: number) => 0.058 * k ** 4 + 0.016 * k ** 8
  function bumper(end: number, x: number, y: number, d = 0): P {
    const z = end < 0 ? front : rear,
      k = x / width(z)
    const corner = 0.092 * k * k + 0.082 * k ** 4 + 0.088 * k ** 12
    const ymax = deck(z) - edgeDrop(k)
    const radius = end > 0 ? 0.052 : 0.061
    const roll = ramp(1 - (ymax - y) / radius)
    const upper = radius * 0.8 * roll ** 2
    const lower = (end > 0 ? 0.074 : 0.029) * max(0, (0.49 - y) / 0.35) ** 2
    const pinch = (end > 0 ? 0.031 : 0.009) * ease((y - 0.425) / 0.251)
    const flute =
      end > 0 ? 0.027 * bell(y - 0.682, 0.064) * (1 - 0.75 * k * k) : 0.003 * bell(y - 0.383, 0.079)
    const plinth = end > 0 ? 0.022 * bell(y - 0.513, 0.14) * (1 - ease((abs(x) - 0.2) / 0.274)) : 0
    return [x, y, z + end * (plinth + d - corner - lower - upper - pinch - flute)]
  }
  // Cubic uniform splines carry the reflections from the door into the
  // rear haunch. The cross section tightens around the wheel opening.
  const profile = (a: number[], t: number) => {
    const j = Math.floor(t),
      v = t - j
    const last = a.length - 1,
      A = a[max(j - 1, 0)],
      B = a[j],
      C = a[min(last, j + 1)],
      D = a[min(last, j + 2)]
    if (t === 0 || t === last) return B
    return (
      (A * (1 - v) ** 3 +
        B * (4 - 6 * v * v + 3 * v ** 3) +
        C * (1 + 3 * v + 3 * v * v - 3 * v ** 3) +
        D * v ** 3) /
      6
    )
  }
  const haunch = [
    0, 0, 0, 0, 0, 0, 0, 0, 0, 0.004, 0.013, 0.027, 0.047, 0.055, 0.038, 0.026, 0.01, 0, 0, 0, 0, 0, 0,
  ]
  const lateral = [
    0.957, 0.985, 0.996, 1, 0.996, 0.993, 0.989, 0.994, 0.998, 1, 0.989, 0.966, 0.943, 0.911, 0.856, 0.772,
    0.647, 0.566, 0.52, 0.44, 0.29, 0.16, 0,
  ]
  const door = lateral.map(
    (_, i) => -0.043 * (1 - ease((i - 3) / 5.8)) + 0.027 * (bell(i - 4.6, 0.83) - bell(i - 6, 1.05)),
  )
  function section(z: number, s: number, t: number): P {
    const w = width(z),
      h = peak(z),
      l = arch(z),
      a = deck(z)
    const f = z < 0 ? front : rear,
      end = Math.sign(f)
    const k = ramp((abs(z) - 1.566) / (abs(f) - 1.566)) ** 1.58
    const mid = bell(z, 0.719),
      bulge = bell(z - 1.29, 0.825)
    const x =
      profile(lateral, t) -
      profile(haunch, t) * bulge +
      profile(door, t) * mid +
      0.016 * bell(t - 14, 1.95) * bell(z + 1.64, 0.67)
    const u = mix(x, 1, k * (1 - ease((t - 9) / 5)))
    const curve = [
      l,
      l + 0.005,
      l + 0.009,
      l + 0.018,
      max(l + 0.023, 0.221),
      max(l + 0.026, 0.261),
      max(l + 0.031, 0.336),
      max(l + 0.036, 0.432),
      max(l + 0.04, min(h - 0.188, 0.545)),
      max(l + 0.044, h - 0.141),
      max(l + 0.048, h - 0.092),
      max(l + 0.052, h - 0.056),
      h - 0.028,
      h - 0.008,
      h,
      mix(h, a, 0.166),
      mix(h, a, 0.468),
      mix(h, a, 0.801),
      a - 0.013,
      a - 0.009,
      a - 0.005,
      a - 0.0014,
      a,
    ]
    const endHeight =
      t < 9
        ? mix(
            0.15,
            a - edgeDrop(1),
            profile([0, 0.028, 0.06, 0.125, 0.205, 0.339, 0.547, 0.715, 0.903, 1, 1, 1], t),
          )
        : a - edgeDrop(u)
    const y = mix(profile(curve, t), endHeight, k)
    const displacement = bumper(end, u * width(f), y)[2] - f
    return [s * u * w, y, z + displacement * k]
  }
  // The side, bonnet and both wraparound aprons share every boundary
  // vertex. Fair the two bumper transitions before computing one normal
  // field, so reflections follow the skin across each corner.
  const patches: T.BufferGeometry[] = []
  const patch = (g: T.BufferGeometry, flip: boolean) => {
    const idx = g.index!.array
    if (flip)
      for (let i = 0; i < idx.length; i += 3) {
        const a = idx[i]
        idx[i] = idx[i + 1]
        idx[i + 1] = a
      }
    g.deleteAttribute('normal')
    g.deleteAttribute('uv')
    patches.push(g)
  }
  const ringAt = (u: number) => (u < 18 ? u * 0.5 : 9 + (u - 18) / 3)
  for (const s of both) {
    patch(
      surface(208, 57, (u, v) => section(mix(front, rear, u), s, ringAt(57 * v))),
      s > 0,
    )
    for (const end of both) {
      const z = end < 0 ? front : rear
      patch(
        surface(39, 18, (u, v) => {
          const [x, top] = section(z, s, 22 - 13 * u)
          const left = section(z, s, 9 * v)[1],
            yTop = deck(z) - edgeDrop(1)
          return bumper(end, x, mix(0.15, top, (left - 0.15) / (yTop - 0.15)))
        }),
        s !== end,
      )
    }
  }
  const monocoque = mergeVertices(mergeGeometries(patches), 0.00002)
  const skin = monocoque.getAttribute('position')
  const adjacent = Array.from({ length: skin.count }, () => new Set<number>())
  const index = monocoque.index!.array
  for (let i = 0; i < index.length; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = index[i + j],
        b = index[i + ((j + 1) % 3)]
      adjacent[a].add(b)
      adjacent[b].add(a)
    }
  }
  const targets = new Map<number, number>()
  for (let i = 0; i < skin.count; i++) {
    const x = abs(skin.getX(i)),
      z = abs(skin.getZ(i)),
      y = skin.getY(i)
    const w = ease((z - 1.61) / 0.17) * (0.196 + 0.804 * ease((x - 0.404) / 0.31)) * ease((y - 0.145) / 0.027)
    if (w > 0) targets.set(i, w)
  }
  const moved = new Float32Array(skin.array)
  for (let pass = 0; pass < 19; pass++) {
    for (const [i, influence] of targets) {
      const neighbours = adjacent[i]
      for (let j = 0; j < 3; j++) {
        let mean = 0
        for (const other of neighbours) mean += skin.array[3 * other + j]
        moved[3 * i + j] = mix(skin.array[i * 3 + j], mean / neighbours.size, influence * 0.62)
      }
    }
    skin.array.set(moved)
  }
  // Fair the actual fenders onto the inclined lamp plane. Project each
  // point into local optical coordinates before rolling the rim away.
  for (let i = 0; i < skin.count; i++) {
    const x = abs(skin.getX(i)),
      y = skin.getY(i),
      z = skin.getZ(i)
    if (x < 0.403 || z > -1.39 || y < 0.417) continue
    const height = y - 0.701,
      reach = z + 1.769 - (0.054 * (x - 0.689)) / 0.128
    const b = (reach + (0.723 * height) / 0.691) / (0.136 - (0.054 * 0.009) / 0.128 + (0.723 * 0.117) / 0.691)
    const a = (x - 0.689 - 0.009 * b) / 0.128
    const d = (height - 0.117 * b) / 0.691
    const radius = Math.hypot(a, b)
    const w = (1 - ease((radius - 1.02) / 0.96)) * ease((d + 0.19) / 0.12)
    const delta = w * (-0.003 - 0.037 * max(0, radius - 1.05) ** 1.39 - d)
    skin.setY(i, y + 0.691 * delta)
    skin.setZ(i, z - 0.723 * delta)
  }
  monocoque.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(2 * skin.count), 2))
  monocoque.computeVertexNormals()
  add(silver, monocoque)
  // Project trim onto the faired front and rear skins. A build-time XY
  // grid keeps searches local. This prevents floating bumper sensors.
  function lookup(
    project: (x: number, y: number, z: number) => P,
    limit: (x: number, y: number, z: number) => boolean,
  ) {
    const cells = new Map<number, number[]>()
    const bucket = (x: number) => Math.floor(x * 28)
    const coords: P[] = []
    for (let i = 0; i < skin.count; i++) {
      const x = skin.getX(i),
        y = skin.getY(i),
        z = skin.getZ(i)
      if (limit(x, y, z)) coords[i] = project(x, y, z)
    }
    for (let i = 0; i < index.length; i += 3) {
      const a = coords[index[i]],
        b = coords[index[i + 1]],
        c = coords[index[i + 2]]
      if (!a || !b || !c) continue
      for (let j = bucket(min(a[0], b[0], c[0])); j <= bucket(max(a[0], b[0], c[0])); j++)
        for (let k = bucket(min(a[1], b[1], c[1])); k <= bucket(max(a[1], b[1], c[1])); k++) {
          const key = j * 129 + k
          if (!cells.has(key)) cells.set(key, [])
          cells.get(key)!.push(i)
        }
    }
    return (x: number, y: number, sign = 1) => {
      let depth = 0
      for (const i of cells.get(bucket(x) * 129 + bucket(y)) ?? []) {
        const a = coords[index[i]],
          b = coords[index[i + 1]],
          c = coords[index[i + 2]]
        const bx = b[0] - a[0],
          by = b[1] - a[1],
          cx = c[0] - a[0],
          cy = c[1] - a[1]
        const det = bx * cy - by * cx
        if (abs(det) < 1e-10) continue
        const u = ((x - a[0]) * cy - (y - a[1]) * cx) / det,
          v = ((y - a[1]) * bx - (x - a[0]) * by) / det
        if (u >= -1e-7 && v >= -1e-7 && u + v <= 1.0000001)
          depth = max(depth, sign * ((1 - u - v) * a[2] + u * b[2] + v * c[2]))
      }
      return depth
    }
  }
  const faceDepth = lookup(
    (x, y, z) => [x, y, z],
    (_x, _y, z) => abs(z) > 1.5,
  )
  const onSkin = (end: number, x: number, y: number, d: number): P => {
    const h = faceDepth(x, y, end)
    return h ? [x, y, end * (h + d)] : bumper(end, x, y, d)
  }
  const topDepth = lookup(
    (x, y, z) => [x, z, y],
    (x, y, z) => abs(x) < 0.69 && y > 0.356 && z < -0.7,
  )
  const quarter = lookup(
    (x, y, z) => [abs(x) - abs(z), y, Math.sign(z) * (abs(x) + abs(z))],
    (x, _y, z) => abs(x) > 0.305 && abs(z) > 1.409,
  )
  // Switch projection at the corner tangent, so lights and molding can
  // continue past the extremal face and around to the rear wheel.
  const wrap = (s: number, end: number, t: number, y: number, d: number): P => {
    const pivot = 0.62
    const x = min(t, pivot)
    const point = onSkin(end, s * x, y, d)
    if (t <= pivot) return point
    const q = mix(x - end * point[2], -0.785, (t - pivot) / (1 - pivot))
    const r = quarter(q, y, end) + d * 1.415
    if (r < 1) return point
    return [s * (r + q) * 0.5, y, end * (r - q) * 0.5]
  }
  for (const s of both) {
    panel(black, 208, 1, (u, v) => {
      const [x, y, z] = section(mix(front, rear, u), s, 0)
      return [x * (1 - 0.46 * v), y - 0.016 * v, z]
    })
    seam((u) => section(-0.823 + 1.632 * u, s, 1), graphite, 0.018)
    seam(
      (u) => {
        const [x, y, z] = section(-0.69 + 0.909 * u, s, 4.77)
        return [x + s * 0.003, y + 0.001 * sin(PI * u), z]
      },
      graphite,
      0.0018,
      34,
    )
    panel(black, 38, 4, (u, v) => {
      const z = -0.836 + 1.647 * u
      return [s * (width(z) - 0.024 - 0.02 * v * v), 0.166 - 0.044 * v, z]
    })
    panel(silver, 42, 6, (u, v) => {
      const z = -0.807 + 1.6 * u
      const [x, y] = section(z, s, 3 + 1.7 * v)
      return [x + s * 0.003 * sin(PI * v) * sin(PI * u), y, z]
    })
    for (const axle of both) {
      const z = axle * 1.225
      const r = axle > 0 ? 0.384 : 0.361
      const h = axle > 0 ? 0.357 : 0.335
      panel(black, 54, 2, (u, v) => {
        const a = u * PI,
          d = z + r * cos(a)
        return [s * width(d) * (0.965 - 0.22 * v), h + r * sin(a) - 0.005 * v, d]
      })
      // An inboard wheel liner stops at the floor rather than projecting
      // a second tyre silhouette when viewed along the longitudinal axis.
      panel(black, 40, 1, (u, v) => {
        const a = PI * u
        return [s * 0.573, mix(0.153, h + r * Math.sin(a), v), z + (r + 0.006) * Math.cos(a)]
      })
      for (const end of both)
        panel(black, 5, 2, (u, v) => {
          const d = z + end * (r + 0.004)
          return [s * mix(0.573, width(d) * 0.968, u), mix(0.151, h, v), d]
        })
    }
  }
  block(black, [1.41, 0.16, 3.89], [0, 0.224, 0], 0.036)
  // A single roof arc through windscreen, crown and backlight. The
  // glass opens towards its foot. The C-pillar rolls over into the gutter.
  const crown = (z: number) =>
    1.302 - 0.179 * (z - 0.223) ** 2 - 0.274 * max(0, -z - 0.05) ** 2 - 0.071 * ease((z - 0.65) / 0.88)
  const gutter = (z: number) => 0.507 + 0.112 * ease((-z + 0.03) / 1.02) + 0.06 * ease((z - 0.63) / 0.96)
  const base = (z: number) => 0.744 - 0.146 * ease((z - 0.95) / 0.74) - 0.05 * ease((-z - 0.715) / 0.246)
  const waist = (z: number) =>
    0.855 +
    0.027 * z +
    0.045 * ease((z - 0.46) / 0.92) -
    0.116 * ease((z - 1.19) / 0.438) -
    0.062 * ease((-z - 0.703) / 0.264)
  const roof = (z: number, k: number): P => {
    const inset = 1 - 0.8 * ease((abs(z) - 0.5) / 1.08)
    const t = abs(k)
    // Slip the corners down the arc to round the upper window corners.
    const arc = z + 0.064 * t ** 10 * (bell(z - 0.667, 0.22) - bell(z + 0.146, 0.256))
    return [
      k * gutter(arc),
      crown(arc) - inset * (0.044 * t * t + 0.035 * t ** 5),
      arc + 0.053 * (1 - k * k) * Math.tanh(z * 3),
    ]
  }
  const pillar = (s: number, z: number, v: number): P => {
    const top = roof(z, 1)
    return [
      s * mix(base(z), top[0], v * (0.221 + 0.779 * v)),
      mix(waist(z), top[1], v * (1.386 - 0.386 * v)),
      mix(z, top[2], v ** 3),
    ]
  }
  panel(black, 38, 3, (u, v) => {
    const [x, y, z] = roof(-0.976, 2 * u - 1)
    return [x, y - 0.045 * v, z + 0.026 * v]
  })
  for (const [a, b, m] of [
    [-0.98, -0.146, glass],
    [-0.146, 0.667, silver],
    [0.667, 1.645, glass],
  ] as const) {
    const glassEdge = a < 0 ? 0.939 : 0.902
    if (m === glass) {
      panel(m, 46, 28, (u, v) => roof(mix(a, b, v), (2 * u - 1) * glassEdge))
      for (const s of both) {
        panel(silver, 6, 28, (u, v) => roof(mix(a, b, v), s * mix(glassEdge, 1, u)))
        seam((u) => roof(mix(a, b, u), s * glassEdge), black, 0.0034)
      }
      for (const z of [a, b]) seam((u) => roof(z, (2 * u - 1) * glassEdge), black, 0.0027)
    } else panel(m, 46, 28, (u, v) => roof(mix(a, b, v), 2 * u - 1))
  }
  for (const s of both) {
    // Aperture bounded by a slim A pillar, quarterlight and swept C pillar.
    const fraction = (z: number) =>
      0.075 + 0.82 * ease((z + 0.688) / 0.326) ** 0.536 * (1 - ease((z - 0.58) / 0.613)) ** 0.268
    for (const [a, b, m] of [
      [-0.98, -0.688, silver],
      [-0.688, 0.55, glass],
      [0.55, 0.612, black],
      [0.612, 1.193, glass],
      [1.193, 1.645, silver],
    ] as const) {
      const f = (u: number, v: number) => {
        const z = mix(a, b, u)
        return pillar(s, z, mix(0.075, fraction(z), v))
      }
      if (m === silver) panel(m, 21, 13, (u, v) => pillar(s, mix(a, b, u), v))
      else {
        panel(m, 28, 10, f)
        for (const k of [0, 1]) {
          panel(silver, 28, 6, (u, v) => {
            const z = mix(a, b, u)
            return pillar(s, z, mix(k, k ? fraction(z) : 0.075, v))
          })
          seam((u) => f(u, k), black, 0.011)
        }
      }
      panel(silver, 25, 6, (u, v) => {
        const z = mix(a, b, u),
          p = section(z, s, 13.31)
        return [mix(s * base(z), p[0], v), mix(waist(z), p[1] - 0.016, v) + 0.003 * sin(PI * v), z]
      })
    }
    seam((u) => pillar(s, 0.551 + 0.005 * u, 0.05 + 0.812 * u), black, 0.012)
    for (const z0 of [-0.69, 0.565]) {
      seam(
        (u) => {
          const z = z0 + (z0 > 0 ? -0.346 * (1 - u) ** 2 : 0.033 * sin(PI * u)),
            p = section(z, s, 4.77 + 9.23 * u)
          return [p[0] + s * 0.001, p[1], p[2]]
        },
        black,
        0.0017,
        28,
      )
    }
    // Flush retractable handle follows the curved door skin.
    for (const [m, r, depth] of [
      [black, 1, 0.002],
      [silver, 0.82, 0.004],
    ] as const) {
      panel(m, 18, 5, (u, v) => {
        const z = 0.368 + 0.186 * r * (u - 0.5)
        return [
          s * (width(z) - 0.004 + depth + 0.003 * sin(PI * v)),
          0.707 + 0.04 * r * (v - 0.5) * sqrt(max(0, 1 - (2 * u - 1) ** 8)) + 0.015 * (u - 0.5),
          z,
        ]
      })
    }
    // Close the door at the window sill on both ends.
    for (const z of [-0.69, 0.565]) {
      const [x, y] = section(z, s, 14)
      seam(
        (u) => [mix(x, s * base(z), u), mix(y, waist(z), u) + 0.003 * sin(PI * u), z],
        graphite,
        0.0018,
        10,
      )
    }
    // Body-coloured mirror cap, rolled black lower edge and inset glass.
    const mirror = (u: number, v: number): P => {
      const a = PI * 2 * u
      const l = v * PI * 0.652
      const smooth = (t: number) => Math.sign(t) * abs(t) ** 0.77
      const outer = smooth(cos(a)) * sin(l)
      return [
        s * (0.9145 + 0.102 * outer),
        0.898 + 0.062 * smooth(sin(a)) * sin(l) - 0.016 * outer,
        -0.55 - 0.096 * cos(l) + 0.029 * outer,
      ]
    }
    for (const k of [0, 1]) panel(k ? black : silver, 20, 12, (u, v) => mirror((u + k) * 0.5, v))
    seam((u) => mirror(u, 1), black, 0.005, 40)
    panel(gunmetal, 40, 5, (u, v) => {
      const [x, y, z] = mirror(u, 1)
      return [mix(s * 0.9145, x, v), mix(0.898, y, v), mix(-0.492, z, v)]
    })
    line(
      black,
      [
        [s * 0.779, 0.763, -0.526],
        [s * 0.833, 0.809, -0.545],
        [s * 0.857, 0.867, -0.534],
      ],
      0.033,
    )
    block(graphite, [0.419, 0.476, 0.157], [0.36 * s, 0.777, 0.328], 0.075, [0.18, 0, 0])
    block(black, [0.23, 0.197, 0.147], [0.36 * s, 1.017, 0.384], 0.073, [0.19, 0, 0])
  }
  // Rear-view mirror, steering hub and sculpted dashboard brow.
  block(black, [0.246, 0.074, 0.045], [0, 1.143, -0.343], 0.022)
  block(graphite, [0.057, 0.09, 0.062], [0, 1.187, -0.322], 0.015)
  block(black, [0.139, 0.118, 0.062], [-0.34, 0.884, -0.432], 0.045)
  for (const s of both)
    line(
      graphite,
      [
        [-0.34, 0.86, -0.435],
        [-0.34 + s * 0.144, 0.902, -0.447],
      ],
      0.018,
      3,
    )
  add(black, new T.SphereGeometry(1, 24, 10).scale(0.235, 0.109, 0.155).translate(-0.338, 0.853, -0.616))
  block(black, [1.3, 0.119, 1.828], [0, 0.788, 0.174], 0.041)
  add(black, new T.TorusGeometry(0.157, 0.017, 8, 24).rotateX(-0.34).translate(-0.34, 0.884, -0.44))
  block(graphite, [1.26, 0.156, 0.28], [0, 0.802, -0.638], 0.047)
  // Tail. Recessed continuous strip, a second line of stop elements and
  // longitudinal ribs across the rear engine air intake.
  const back = (x: number, y: number, d = 0.01): P => onSkin(1, x, y, d)
  const lamp = (u: number, v: number, d = 0.008): P => {
    const k = abs(2 * u - 1)
    const h = 0.079 - 0.012 * k ** 4 - 0.018 * k ** 16
    return wrap(
      u < 0.5 ? -1 : 1,
      1,
      k * (0.923 + 0.048 * (v - 0.5) * k ** 5),
      0.737 + 0.004 * k * k + 0.014 * k ** 6 + (v - 0.5) * h,
      d,
    )
  }
  panel(black, 112, 5, (u, v) => lamp(u, v))
  panel(graphite, 128, 3, (u, v) => lamp(u, 0.038 + 0.242 * v, 0.01))
  panel(red, 128, 3, (u, v) => lamp(0.5 + (u - 0.5) * 0.936, 0.49 + 0.387 * v, 0.011))
  panel(tail, 128, 2, (u, v) => lamp(0.5 + (u - 0.5) * 0.925, 0.663 + 0.123 * v, 0.013))
  panel(glow, 128, 3, (u, v) => lamp(0.5 + (u - 0.5) * 0.925, 0.717 + (v - 0.5) * 1.32, 0.018))
  for (const s of both) {
    panel(brakeLens, 30, 2, (u, v) => lamp(0.5 + s * (0.293 + 0.15 * u), 0.29 + 0.196 * v, 0.014))
    panel(reverse, 16, 2, (u, v) => lamp(0.5 + s * (0.346 + 0.119 * u), 0.15 + 0.112 * v, 0.014))
    seam((u) => lamp(0.5 + s * 0.5 * u, 0.992, 0.009), black, 0.003, 64)
    seam((u) => lamp(0.5 + s * 0.5 * u, 0.014, 0.009), graphite, 0.003, 64)
    const reflector = (u: number, v: number, d: number): P =>
      wrap(s, 1, 0.551 + 0.295 * u + 0.024 * (v - 0.5), 0.365 + 0.043 * v - 0.018 * u, d)
    panel(black, 26, 4, (u, v) => reflector(u, v, 0.018))
    panel(red, 26, 4, (u, v) => reflector(0.032 + u * 0.917, 0.14 + 0.731 * v, 0.02))
    seam((u) => reflector(0.084 + u * 0.734, 0.503, 0.024), brakeLens, 0.003, 22)
  }
  // The light-bar letters and the narrow, linked script below it are
  // drawn locally at different stroke weights to survive downsampling.
  const lettering = paintedLabel(1024, 144, (c) => {
    c.lineJoin = 'round'
    c.lineWidth = 18
    c.strokeStyle = '#cdd2d8'
    const paths = [
      'M4 108V34H86Q98 34 98 48V59Q98 73 86 73H4',
      'M24 34H78Q100 34 100 54V88Q100 108 78 108H24Q2 108 2 88V54Q2 34 24 34Z',
      'M4 108V34H85Q98 34 98 49V58Q98 72 85 72H4M61 72L99 109',
      'M100 34H19Q2 34 2 53Q2 71 19 71H83Q100 71 100 90Q100 108 83 108H2',
      'M100 34H26Q2 34 2 56V86Q2 108 26 108H100',
      'M4 34V108M4 71H96M96 34V108',
      'M99 34H4V108H99M4 71H93',
    ]
    c.translate(34, 0)
    for (const path of paths) {
      c.stroke(new Path2D(path))
      c.translate(142, 0)
    }
  })
  const script = paintedLabel(1024, 148, (c) => {
    const text = new Path2D(
      'M14 113C80 122 126 49 102 34C77 17 17 51 28 73C34 88 78 79 98 58M129 55L173 32L117 116M192 55L236 32L180 116' +
        'M438 47C459 -8 310 29 281 92C257 153 417 81 455 68C405 38 342 166 428 99L461 69C391 162 515 94 519 56L487 116C537 56 561 66 581 73L567 114C611 67 637 61 650 71C626 113 718 71 692 63C646 49 589 152 724 92L746 60L718 119C763 73 803 54 820 75C790 90 806 120 842 92C876 61 881 58 915 66C852 44 808 164 884 96L922 66Q880 131 1002 75',
    )
    c.lineJoin = 'round'
    c.lineCap = 'round'
    for (const [width, color] of [
      [22, '#c6c9ca'],
      [15, '#15171b'],
    ] as const) {
      c.strokeStyle = color
      c.lineWidth = width
      c.stroke(text)
    }
  })
  lettering.side = script.side = T.DoubleSide
  panel(lettering, 32, 3, (u, v) => back(0.6 * (u - 0.5), 0.717 + 0.034 * (v - 0.5), 0.017))
  panel(script, 24, 2, (u, v) => back(0.322 * (u - 0.5), 0.648 + 0.043 * (v - 0.5), 0.006))
  const vent = (u: number, v: number, h = 0.0): P => {
    const x = (u - 0.5) * (1.064 + 0.046 * v),
      z = 1.545 + 0.446 * v - 0.042 * x * x
    return [x, deck(z) + 0.012 + 0.042 * (1 - v) ** 3 - 0.043 * x * x + h, z]
  }
  panel(black, 26, 10, (u, v) => vent(u, v))
  for (const side of [0, 1])
    panel(silver, 22, 5, (u, v) => {
      const [x, y, z] = vent(side, u, 0.012)
      return [x + (2 * side - 1) * v * 0.071, y - 0.069 * v * v, z]
    })
  // Five raised ribs either side of the central brake light on the 992.2.
  for (const s of both) {
    for (let j = 0; j < 5; j++) {
      const u = 0.5 + s * (0.092 + j * 0.088)
      panel(graphite, 6, 10, (a, b) => vent(u + 0.032 * (a - 0.5), b, 0.004 + 0.021 * sin(PI * a)))
      seam((v) => vent(u - 0.004, v, 0.024), gunmetal, 0.0026, 10)
    }
    panel(brakeLens, 4, 8, (a, b) => vent(0.5 + s * (0.007 + 0.017 * a), b, 0.014 + 0.003 * sin(PI * a)))
    seam((v) => vent(0.5 + s * 0.015, v, 0.018), stop, 0.004, 8)
  }
  for (let j = 1; j < 23; j++) seam((u) => vent(u, j / 23, 0.002), graphite, 0.002, 8)
  // Spoiler and twin support arms. All parts retract into the sloped deck.
  const wing = new T.Group(),
    spoiler = batch(wing)
  body.add(wing)
  const lip = (u: number, v: number): P => {
    const k = 2 * u - 1
    return [
      (0.674 + 0.018 * sin(PI * v)) * k,
      deck(2.004 + 0.181 * v) + 0.006 - 0.023 * k * k - 0.009 * k ** 6 + 0.004 * sin(PI * v) - 0.002 * v,
      2.004 + 0.181 * v - (0.044 + 0.094 * v) * k ** 4,
    ]
  }
  spoiler.panel(silver, 48, 12, lip)
  for (const v of [0, 1])
    spoiler.line(
      black,
      samples(48, (u) => lip(u, v)),
      0.003,
      48,
    )
  for (const v of [0, 1])
    spoiler.panel(silver, 48, 2, (u, t) => {
      const [x, y, z] = lip(u, v)
      return [x, y - t * 0.025, z]
    })
  for (const u of [0, 1])
    spoiler.panel(silver, 12, 2, (v, t) => {
      const [x, y, z] = lip(u, v)
      return [x, y - t * 0.025, z]
    })
  spoiler.panel(black, 32, 3, (u, v) => {
    const [x, y, z] = lip(u, v)
    return [x, y - 0.023, z]
  })
  for (const s of both) {
    spoiler.block(black, [0.069, 0.154, 0.111], [s * 0.363, 0.745, 2.065], 0.012, [-0.22, 0, 0])
    spoiler.block(graphite, [0.113, 0.037, 0.137], [s * 0.363, 0.807, 2.07], 0.014, [-0.08, 0, 0])
  }
  // Recess revealed under the raised lip. It slides through the painted
  // skin as the panel lifts, keeping the closed seam narrow.
  const recess = new T.Mesh(
    surface(48, 8, (u, v) => {
      const k = 2 * u - 1
      const z = 1.991 + 0.183 * v - 0.104 * k ** 4
      return [0.58 * k, deck(z) + 0.008 - 0.017 * k * k, z]
    }),
    black,
  )
  recess.visible = false
  body.add(recess)
  spoiler.finish()
  for (const s of both) seam((u) => vent(0.5 + 0.5 * s, u, 0.009), silver, 0.013)
  seam((u) => vent(u, 1, 0.006), black, 0.006)
  for (const s of both) {
    const apron = (u: number, v: number, d = 0.008): P => {
      const h = 0.408 + 0.014 * u - 0.027 * u ** 6
      return wrap(s, 1, u * (0.817 + 0.056 * v), 0.147 + (h - 0.147) * v, d)
    }
    panel(graphite, 52, 9, (u, v) => apron(u, v))
    seam((u) => apron(u, 1, 0.011), black, 0.005, 62)
    seam((u) => apron(u, 0.14, 0.016), black, 0.012, 62)
    panel(black, 38, 5, (u, v) => apron(0.815 * u, v * (0.869 - 0.148 * u ** 5) - 0.013, 0.015))
    panel(graphite, 12, 4, (u, v) => apron(0.851 + 0.149 * u, 0.176 + 0.581 * v, 0.014))
    seam((u) => apron(0.812 * u, 0.856 - 0.148 * u ** 5, 0.019), graphite, 0.007, 44)
    seam((u) => apron(0.826 - 0.037 * u, 0.732 - 0.627 * u, 0.019), graphite, 0.008, 16)
    // Rolled stainless outer trim, dark inner wall and recessed opening.
    const tip = (a: number, v: number, d: number): P => {
      const x = 0.104 * Math.sign(cos(a)) * abs(cos(a)) ** 0.53 * v
      return back(
        s * (0.483 + x + 0.023 * sin(a)),
        0.272 + 0.062 * Math.sign(sin(a)) * abs(sin(a)) ** 0.62 * v + 0.078 * x,
        d,
      )
    }
    panel(graphite, 44, 4, (u, v) => tip(u * PI * 2, 1.245 - 0.21 * v, 0.017 + v * 0.012))
    panel(chrome, 44, 4, (u, v) => tip(u * PI * 2, 1.034 - 0.081 * v, 0.03 + 0.006 * sin(PI * v)))
    panel(gunmetal, 44, 3, (u, v) => tip(u * PI * 2, 0.955 - 0.134 * v, 0.03 - 0.013 * v))
    panel(black, 44, 3, (u, v) => tip(u * PI * 2, 0.828 * v, 0.017))
    for (let j = 0; j < 3; j++)
      seam((t) => back(s * (0.273 + 0.026 * j + 0.035 * t), 0.158 + 0.177 * t, 0.026), graphite, 0.006, 8)
  }
  const optic = new T.MeshPhysicalMaterial({
    color: 0x172546,
    roughness: 0.084,
    metalness: 0.33,
    transparent: true,
    opacity: 0.16,
    clearcoat: 1,
    side: T.DoubleSide,
  })
  // Polar lens UVs reconstruct the DRL guide on the curved outer glass.
  // The white line, falloff into the reflector bowls and blue edge scatter
  // stay attached to each lamp as the view and environmental reflections move.
  optic.depthWrite = false
  optic.forceSinglePass = true
  optic.onBeforeCompile = (shader) => {
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      float a=panelCoord.x*6.283185;
      vec2 p=abs(vec2(cos(a),sin(a))*panelCoord.y);
      float guide=length(p-vec2(clamp(p.x,.142,.537),.525-p.x*.207));
      float edge=smoothstep(.78,.947,panelCoord.y);
      float bowl=length((p-vec2(.302,.215))*vec2(.78,1.27));
      float rim=exp(-abs(bowl-.154)*46.);
      float core=1.-smoothstep(.026,.06,guide);
      float glow=exp(-10.*guide);
      outgoingLight+=vec3(.64,.853,1.)*(3.25*core+.82*glow+.21*rim);
      outgoingLight+=vec3(.035,.115,.29)*edge;
      diffuseColor.a=max(diffuseColor.a,.2+.65*glow+.23*core);
      #include <opaque_fragment>
    `,
      )
  }
  // A single stepped opening. The outer air channels are deeper than
  // the central number plate and connect to the painted lower chin.
  const nose = (x: number, y: number, d = 0.009) => onSkin(-1, x, y, d)
  const inlet = (s: number, u: number, v: number, d: number): P => {
    const x = 0.292 + 0.462 * u + 0.082 * v * (1 - u) ** 3 - 0.016 * u ** 9 * (2 * v - 1) ** 4
    return nose(s * x, 0.172 + 0.228 * v + 0.023 * u * v + 0.032 * (1 - 2 * v) * u ** 10, d)
  }
  panel(black, 36, 6, (u, v) => nose((u - 0.5) * (0.61 + 0.181 * v), 0.171 + 0.175 * v, 0.006))
  panel(graphite, 36, 3, (u, v) => nose((u - 0.5) * (0.743 + 0.042 * v), 0.342 + 0.062 * v, 0.009))
  for (const s of both) {
    const radar = (u: number, v: number, d: number) =>
      nose(0.091 * s + 0.045 * cos(2 * PI * u) * v, 0.247 + 0.045 * sin(2 * PI * u) * v, d)
    panel(graphite, 24, 3, (u, v) => radar(u, v, 0.011))
    seam((u) => radar(u, 1, 0.014), gunmetal, 0.003, 24)
    panel(black, 24, 3, (u, v) => radar(u, v * 0.77, 0.013 + 0.006 * (1 - v * v)))
  }
  for (const s of both) {
    panel(black, 28, 8, (u, v) => inlet(s, u, v, 0.006))
    for (const i of [0, 1]) {
      panel(graphite, 26, 2, (u, v) => inlet(s, u, i, 0.006 + 0.011 * v))
      panel(graphite, 10, 3, (u, v) => inlet(s, i, u, 0.006 + 0.012 * v))
    }
    for (const t of [0.315, 0.611]) {
      seam((u) => inlet(s, u, t + 0.024, 0.02), graphite, 0.006, 26)
      panel(graphite, 22, 2, (u, v) => inlet(s, u, t + 0.035 * v, 0.017))
      panel(black, 22, 2, (u, v) => inlet(s, u, t + 0.035, 0.017 - 0.011 * v))
    }
    panel(graphite, 8, 6, (u, v) => inlet(s, 0.165 + 0.1 * v, u, 0.01 + 0.007 * sin(v * PI)))
    seam((u) => inlet(s, 0.19, u, 0.015), graphite, 0.006, 12)
    seam((u) => inlet(s, 0.225, u, 0.016), gunmetal, 0.002, 12)
    for (let k = 0; k < 6; k++)
      seam((u) => inlet(s, 0.31 + 0.68 * u, 0.11 + 0.152 * k, 0.008), graphite, 0.002, 20)
    for (let i = 1; i < 5; i++)
      seam((u) => nose(s * (0.155 + 0.143 * u), 0.174 + 0.022 * i, 0.011), graphite, 0.003, 12)
    panel(silver, 36, 3, (u, v) =>
      nose(s * 0.75 * u, 0.147 + v * (0.022 + 0.008 * u), 0.01 + 0.007 * sin(PI * v)),
    )
    panel(black, 36, 4, (u, v) =>
      nose(s * 0.777 * u, 0.122 + 0.026 * v + 0.008 * u ** 6, 0.011 + 0.007 * sin(PI * v)),
    )
    seam((u) => nose(s * 0.789 * u, 0.133 + 0.008 * u ** 6, 0.017), graphite, 0.006)
    // The four diagonal DRL prisms surround a rectangular projector.
    const lens = (x: number, y: number, d: number): P => [
      s * (0.689 + 0.128 * x + 0.009 * y),
      0.701 + 0.117 * y + 0.691 * d,
      -1.769 + 0.136 * y + 0.054 * x - 0.723 * d,
    ]
    const ellipse = (r: number, u: number, d: number) => lens(r * cos(u * 2 * PI), r * sin(u * 2 * PI), d)
    panel(silver, 48, 4, (u, v) => ellipse(1 + 0.055 * v, u, 0.004 - 0.012 * v * v))
    panel(black, 48, 4, (u, v) => ellipse(v, u, 0.008 + 0.012 * (1 - v * v)))
    panel(optic, 48, 9, (u, v) => ellipse(v, u, 0.012 + 0.033 * (1 - v * v)))
    for (const [r, m, h, d] of [
      [1.026, silver, 0.009, 0.001],
      [0.998, black, 0.005, 0.01],
      [0.96, gunmetal, 0.004, 0.012],
      [0.692, graphite, 0.003, 0.02],
    ] as const)
      seam((u) => ellipse(r, u, d), m, h, 56)
    // Four separate rectangular optical chambers and curved light guides.
    for (const i of both)
      for (const j of both) {
        const chamber = (u: number, v: number, d: number): P => {
          const a = PI * 2 * u
          const curve = (q: number) => Math.sign(q) * abs(q) ** 0.58
          return lens(i * (0.302 + 0.222 * v * curve(cos(a))), j * (0.214 + 0.128 * v * curve(sin(a))), d)
        }
        panel(gunmetal, 20, 4, (u, v) => chamber(u, v, 0.023 + 0.009 * (1 - v * v)))
        seam((u) => chamber(u, 1, 0.024), graphite, 0.003, 20)
        seam((u) => chamber(u, 0.76, 0.028), chrome, 0.0014, 20)
        panel(black, 18, 3, (u, v) => chamber(u, v * 0.695, 0.03 + 0.005 * (1 - v * v)))
        const led = (u: number, v: number): P => {
          const t = (v - 0.5) * 0.099 * sqrt(max(0, 1 - (2 * u - 1) ** 4))
          return lens(i * (0.115 + 0.465 * u + t * 0.4), j * (0.5 - 0.097 * u + t), 0.026)
        }
        panel(head, 12, 3, led)
        seam((u) => led(u, 0.5), head, 0.0056, 10)
        seam((u) => led(u, 1), gunmetal, 0.0017, 12)
        seam((u) => lens(i * (0.14 + 0.327 * u), j * 0.214, 0.036), chrome, 0.0028, 10)
      }
    seam(
      (u) => {
        const x = s * (0.385 + 0.126 * u - 0.024 * max(0, 1 - u * 14) ** 2),
          z = -2.077 + 1.166 * u
        return [x, topDepth(x, z) + 0.001, z]
      },
      black,
      0.002,
      54,
    )
    seam(
      (u) => {
        const x = s * 0.361 * u,
          z = -2.077 - 0.021 * (1 - u ** 4)
        return [x, topDepth(x, z) + 0.001, z]
      },
      black,
      0.002,
    )
    seam((u) => wrap(s, -1, u, 0.477 + 0.086 * u ** 4, 0.002), graphite, 0.002, 60)
    panel(gunmetal, 18, 4, (u, v) =>
      wrap(s, -1, 0.883 + 0.117 * u, 0.529 + 0.034 * u + 0.029 * v * sqrt(1 - (2 * u - 1) ** 4), 0.006),
    )
    seam((u) => wrap(s, -1, 0.89 + 0.107 * u, 0.541 + 0.035 * u, 0.009), chrome, 0.0026, 18)
    for (const j of [0.38, 0.73]) {
      seam(
        (u) => nose(j * s + 0.011 * cos(2 * PI * u), 0.438 + 0.011 * sin(2 * PI * u), 0.003),
        graphite,
        0.0017,
        18,
      )
    }
    seam(
      (u) => wrap(s, 1, 0.435 + 0.424 * u, 0.592 - 0.199 * u + 0.062 * sin(PI * u), 0.002),
      graphite,
      0.0017,
      28,
    )
    seam((u) => wrap(s, 1, 0.438 * u, 0.592, 0.002), graphite, 0.0017, 26)
    for (const j of [0.37, 0.68])
      seam(
        (u) => back(j * s + 0.011 * cos(u * 2 * PI), 0.495 + 0.011 * sin(u * 2 * PI), 0.005),
        graphite,
        0.0016,
        18,
      )
  }
  const shoulderDepth = lookup(
    (x, y, z) => [z, y, x],
    (x, y, z) => x > 0.6 && z < -0.64 && z > -1.3 && y > 0.58,
  )
  seam(
    (u) => {
      const z = -0.92 + 0.097 * cos(PI * 2 * u),
        y = 0.746 + 0.045 * sin(PI * 2 * u)
      return [shoulderDepth(z, y) + 0.001, y, z]
    },
    graphite,
    0.0017,
    44,
  )
  // Enamel bonnet shield and recessed wheel centres.
  const shield = paintedLabel(160, 200, (c) => {
    c.beginPath()
    c.moveTo(6, 14)
    c.quadraticCurveTo(80, -4, 154, 14)
    c.lineTo(147, 109)
    c.quadraticCurveTo(139, 174, 80, 195)
    c.quadraticCurveTo(16, 171, 13, 109)
    c.closePath()
    c.strokeStyle = '#261901'
    c.lineWidth = 8
    c.stroke()
    c.clip()
    c.fillStyle = '#dda83a'
    c.fillRect(0, 0, 160, 200)
    c.fillStyle = '#100b08'
    c.font = 'bold 23px Arial'
    c.textAlign = 'center'
    c.fillText('PORSCHE', 80, 35, 131)
    for (let j = 0; j < 4; j++)
      for (const i of [0, 1]) {
        c.fillStyle = j % 2 ? '#a1180b' : '#0e0804'
        c.fillRect(79 * i, 38 + 19 * j + 72 * (1 - i), 81, 19)
        c.fillStyle = '#130b06'
        c.fillRect(79 * (1 - i), 40 + 19 * j + 72 * (1 - i), 81, 6)
      }
    c.fillStyle = '#e4ac3c'
    c.beginPath()
    c.ellipse(80, 111, 35, 46, 0, 0, PI * 2)
    c.fill()
    c.fillStyle = '#080400'
    c.fill(
      new Path2D(
        'M60 123L67 107L64 90L53 91L64 76L76 79L91 106L102 106L109 90L108 117L99 124L102 144L93 142L86 124L79 126L70 141L64 141L77 116Z',
      ),
    )
  })
  shield.side = T.DoubleSide
  panel(shield, 6, 9, (u, v) => {
    const z = -2.051 + 0.085 * v,
      p = section(z, 1, 22)
    return [(0.5 - u) * 0.071, p[1] + 0.004, p[2]]
  })
  for (const s of both) {
    seam((u) => [s * (0.046 + 0.497 * u), 0.799 + 0.033 * (1 - u * u), -0.911 + 0.05 * u], black, 0.006, 12)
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
    ctx.fillText('54 YL 911', 561, 176, 886)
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
    const y = end > 0 ? 0.493 : 0.381,
      z = end > 0 ? 2.301 : -2.241
    block(graphite, [0.541, 0.131, 0.043], [0, y, z - end * 0.023], 0.01)
    add(plate, new T.PlaneGeometry(0.52, 0.11).rotateY(end > 0 ? 0 : PI).translate(0, y, z))
  }
  finish()
  const rotor = mat(0x96999b, 0.78, 0.48)
  const wheels: T.Group[] = [],
    rolling: T.Group[] = []
  for (const axle of both)
    for (const s of both) {
      const rearWheel = axle > 0,
        r = rearWheel ? 0.357 : 0.335,
        width = rearWheel ? 0.147 : 0.117,
        rim = rearWheel ? 0.277 : 0.265
      const group = new T.Group(),
        hubGroup = new T.Group(),
        w = batch(hubGroup)
      // The caliper steers with the upright. The rotor, tyre and rim
      // spin on the hub inside it, including when travelling in reverse.
      const brake = batch(group)
      brake.block(graphite, [0.021, 0.169, 0.058], [s * (width - 0.044), 0, -axle * 0.146], 0.017)
      brake.block(graphite, [0.006, 0.124, 0.042], [s * (width - 0.035), 0, -axle * 0.148], 0.004)
      brake.finish()
      group.add(hubGroup)
      rolling.push(hubGroup)
      const hub = (m: T.Material, r: number, d: number, x: number) =>
        w.add(m, new T.CylinderGeometry(r, r, d, 54).rotateZ(PI / 2).translate(x * s, 0, 0))
      const ring = (m: T.Material, r: number, d: number, x: number) =>
        w.add(m, new T.TorusGeometry(r, d, 4, 44).rotateY(PI / 2).translate(x * s, 0, 0))
      const profile = [
        [-1, rim],
        [-1, r - 0.046],
        [-0.91, r - 0.013],
        [-0.77, r],
        [0.77, r],
        [0.91, r - 0.013],
        [1, r - 0.046],
        [1, rim],
      ]
      w.panel(rubber, 54, 7, (u, v) => {
        const [x, y] = profile[Math.round(v * 7)]
        return [x * s * width, y * cos(PI * 2 * u), y * sin(PI * 2 * u)]
      })
      hub(black, rim, 0.113, width - 0.136)
      hub(rotor, 0.179, 0.011, width - 0.064)
      ring(graphite, 0.098, 0.003, width - 0.058)
      ring(gunmetal, 0.177, 0.002, width - 0.058)
      hub(graphite, 0.094, 0.039, width - 0.047)
      ring(gunmetal, 0.109, 0.001, width - 0.058)
      ring(gunmetal, 0.171, 0.001, width - 0.058)
      for (let j = 0; j < 54; j++) {
        const a = (PI * 2 * j) / 54,
          rad = 0.128 + 0.014 * (j % 3)
        w.add(
          black,
          new T.CircleGeometry(0.0035, 5)
            .rotateY((s * PI) / 2)
            .translate(s * (width - 0.055), rad * cos(a), rad * sin(a)),
        )
      }
      ring(gunmetal, rim, 0.006, width)
      ring(chrome, rim - 0.006, 0.005, width + 0.002)
      ring(black, rim - 0.018, 0.009, width - 0.01)
      ring(graphite, rim - 0.024, 0.007, width - 0.016)
      ring(rubber, r - 0.053, 0.002, width)

      for (let j = 0; j < 5; j++) {
        const a = j * PI * 0.4
        // Five machined blades flare towards the rim. A dark folded
        // shoulder and shallow dish catch separate strips of reflected light.
        const spoke = (u: number, v: number, lip: number): P => {
          const r = mix(0.053 + lip * 0.005, rim - 0.013 - 0.004 * lip, u)
          const widthAt = 0.044 + 0.039 * u - 0.011 * lip - 0.007 * (2 * u - 1) ** 8
          const b = a + ((v - 0.5) * widthAt) / r
          const x =
            width -
            0.022 +
            0.029 * ease((u + 0.037) / 0.925) -
            0.003 * u ** 6 -
            0.001 * (2 * v - 1) ** 4 +
            0.0032 * lip
          return [s * x, r * cos(b), r * sin(b)]
        }
        w.panel(graphite, 10, 5, (u, v) => spoke(u, v, 0))
        w.panel(chrome, 10, 5, (u, v) => spoke(u, v, 1))
        for (const k of [0, 1]) {
          w.panel(graphite, 10, 2, (u, v) => {
            const [x, y, z] = spoke(u, k, 0)
            return [x - s * v * 0.022, y, z]
          })
          w.line(
            gunmetal,
            samples(10, (u) => spoke(u, k, 0)),
            0.0014,
            10,
            4,
          )
        }
        const bolt = a + PI * 0.2
        const boltAt = (radius: number, depth: number, m: T.Material, n: number) =>
          w.add(
            m,
            new T.CylinderGeometry(radius, radius, 0.007, n)
              .rotateZ(PI / 2)
              .translate(s * (width - depth), 0.054 * cos(bolt), 0.054 * sin(bolt)),
          )
        boltAt(0.016, 0.011, black, 16)
        boltAt(0.009, 0.009, gunmetal, 6)
      }
      hub(graphite, 0.068, 0.023, width - 0.027)
      hub(black, 0.034, 0.005, width - 0.003)
      ring(chrome, 0.033, 0.002, width)
      w.add(
        shield,
        new T.PlaneGeometry(0.041, 0.051).rotateY((s * PI) / 2).translate(s * (width + 0.001), 0, 0),
      )
      w.finish()
      group.position.set(s * (rearWheel ? 0.7755 : 0.7985), r, 1.225 * axle)
      wheels.push(group)
      root.add(group)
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
      body.rotation.x = state.longitudinalG * 0.015
      body.rotation.z = state.lateralG * 0.02
      const deploy = ease(((state.speed ?? 0) - 23) / 6)
      wing.rotation.x += (-deploy * 0.221 - wing.rotation.x) * (1 - Math.exp(-4 * _dt))
      // Keep the spoiler pivot near the front edge of the raised panel.
      const h = -wing.rotation.x / 0.221
      recess.visible = h > 0.036
      recess.position.y = 0.014 * h
      wing.position.y = 0.114 * h + 0.84 * (1 - cos(wing.rotation.x)) + 2.062 * sin(wing.rotation.x)
      wing.position.z = 0.041 * h + 2.062 * (1 - cos(wing.rotation.x)) - 0.84 * sin(wing.rotation.x)
      for (const [n, w] of wheels.entries()) {
        rolling[n].rotation.x = -state.travel / w.position.y
        w.rotation.y = w.position.z < 0 ? -state.steering : 0
      }
      const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
      tail.color.setHex(braking ? 0xff423c : 0xf31119)
      glow.opacity = braking ? 0.82 : 0.4
      spill.opacity = braking ? 0.35 : 0.055
      brakingLight.value = braking ? 1 : 0
      brakeLens.color.setHex(braking ? 0xff2723 : 0x560408)
      stop.color.setHex(braking ? 0xff9e58 : 0xff4741)
      reverse.color.setHex(state.gear < 0 ? 0xffffff : 0x767678)
    },
  }
}
