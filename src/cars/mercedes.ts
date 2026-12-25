import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { asset } from '../asset.ts'
import type { Drive, Controls } from '../drive.ts'

const { PI } = Math

// Resolve once for synchronous garage swaps. Node tools only need the spec.
// Blender already batches the surfaces by material within each moving part.
const template =
  typeof window === 'undefined' ? undefined : (await new GLTFLoader().loadAsync(asset('w205.glb'))).scene

function paintedMap(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const map = new T.CanvasTexture(c)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

function registration() {
  // Turkish 520 × 110 mm registration, drawn locally for both bumpers.
  const plate = paintedMap(1040, 220, (ctx) => {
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
  plate.flipY = false
  return plate
}

function finishes() {
  const silver = new T.MeshPhysicalMaterial({
    name: 'bodyPaint',
    vertexColors: true,
    color: 0x858a91,
    roughness: 0.225,
    metalness: 0.645,
    clearcoat: 1,
    clearcoatRoughness: 0.109,
    side: T.DoubleSide,
  })
  const glass = new T.MeshPhysicalMaterial({
    color: 0x101921,
    metalness: 0.22,
    roughness: 0.098,
    clearcoat: 0.95,
    opacity: 0.765,
    depthWrite: false,
    transparent: true,
    side: T.DoubleSide,
  })
  // Paint flakes and fine road spray use body coordinates to stay anchored
  // across the separate UV islands of the fenders, bonnet and tailgate.
  const carVaryings = 'varying vec3 carP;\n'
  const carVertex = (source: string) =>
    carVaryings + source.replace('#include <begin_vertex>', '#include <begin_vertex>\ncarP=position;')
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
      roughnessFactor+=flake*.015+.31*film;
      diffuseColor.rgb=mix(diffuseColor.rgb*(.988+flake*.022),vec3(.107,.078,.062),film);
    `,
      )
  }

  // Keep the demister filaments subpixel at driving distance. They run
  // across the sloping rear glass in body coordinates, independent of UVs.
  // Soft spill onto the adjacent glass, tied to the actual stop lamp mesh.
  const stopLamp = { value: new T.Vector4(0, 0, 0, 0) }
  const stopPower = { value: 0 }
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.stopLamp = stopLamp
    shader.uniforms.stopPower = stopPower
    shader.vertexShader = carVertex(shader.vertexShader)
    shader.fragmentShader =
      carVaryings +
      'uniform vec4 stopLamp; uniform float stopPower;\n' +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
        float track = dot(carP.yz, vec2(-.42, .91)) / .056;
        float pixel = max(fwidth(track), .015);
        float wire = (1.-smoothstep(0., pixel*.6, abs(fract(track)-.5))) * .006/pixel;
        float mask = smoothstep(.97,1.09,carP.z)*(1.-smoothstep(.56,.63,abs(carP.x)));
        outgoingLight = mix(outgoingLight,vec3(.19,.074,.028),mask*wire*(1.-smoothstep(.4,1.,pixel)));
        vec3 offsetToLamp = carP-stopLamp.xyz;
        offsetToLamp.x=max(abs(offsetToLamp.x)-stopLamp.w,0.);
        float bleed = exp(-31.*length(offsetToLamp));
        outgoingLight += vec3(.85,.008,.003)*bleed*stopPower;
        #include <opaque_fragment>
      `,
      )
  }
  const lens = (color: number, opacity: number) =>
    new T.MeshPhysicalMaterial({
      color,
      roughness: 0.11,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity,
      depthWrite: false,
      side: T.DoubleSide,
    })
  const led = (color: number) => new T.MeshBasicMaterial({ color, toneMapped: false, side: T.DoubleSide })
  const tail = led(0xd10916)
  const brake = led(0x58080c)
  const reverse = led(0x83878b)
  const tailGlass = lens(0x7d0509, 0.22)
  tailGlass.emissive.setHex(0xfc0504)
  tailGlass.emissiveIntensity = 0.055
  const special = new Map<string, T.Material>([
    ['bodyPaint', silver],
    ['glass', glass],
    ['headGlass', lens(0x647780, 0.12)],
    ['tailGlass', tailGlass],
    ['drl', led(0xe2f6ff)],
    ['brake', brake],
    ['tail', tail],
    ['reverse', reverse],
  ])
  for (const [name, finish] of special) finish.name = name
  // Source materials, textures and buffers must survive retire() when the
  // player leaves the garage or swaps cars. Only share within one instance.
  const copies = new Map<T.Material, T.Material>()
  function material(source: T.MeshStandardMaterial) {
    const name = source.name.replace(/\.\d{3}$/, '')
    const existing = special.get(name) ?? copies.get(source)
    if (existing) return existing
    const copy = source.clone()
    copy.name = name
    for (const key of [
      'map',
      'alphaMap',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'bumpMap',
      'emissiveMap',
      'aoMap',
    ] as const) {
      if (source[key]) copy[key] = source[key].clone()
    }
    if (name === 'plate') {
      copy.map ??= registration()
      copy.map.anisotropy = 8
    }
    copies.set(source, copy)
    return copy
  }
  return { material, tail, brake, tailGlass, reverse, stopLamp, stopPower }
}

export function createCar(scene: T.Scene) {
  if (!template) throw new Error('W205 modeli yüklenemedi')
  const root = new T.Group()
  root.name = 'Mercedes-Benz C 200 • W205'
  const { material, tail, brake, tailGlass, reverse, stopLamp, stopPower } = finishes()
  const buffers = new Map<T.BufferGeometry, T.BufferGeometry>()
  function part(name: string) {
    const source = template?.getObjectByName(name)
    if (!source) throw new Error('W205 parçası bulunamadı • ' + name)
    const node = source.clone()
    node.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return
      const geometry = mesh.geometry
      if (!buffers.has(geometry)) buffers.set(geometry, geometry.clone())
      mesh.geometry = buffers.get(geometry)!
      mesh.material = material(mesh.material)
      if (mesh.material === brake) {
        mesh.updateWorldMatrix(true, false)
        const lamp = new T.Box3().setFromObject(mesh)
        const c = lamp.getCenter(new T.Vector3())
        stopLamp.value.set(c.x, c.y, c.z, (lamp.max.x - lamp.min.x) * 0.5)
      }
      mesh.castShadow = !mesh.material.transparent
      mesh.receiveShadow = true
    })
    return node
  }
  const body = new T.Group()
  body.add(part('Body'))
  root.add(body)
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((corner) => {
    const wheel = part('Wheel' + corner)
    const caliper = part('Caliper' + corner)
    const knuckle = new T.Group()
    knuckle.name = 'Knuckle' + corner
    knuckle.position.copy(wheel.position)
    // Remove float32 export noise from the 2840 mm axle spacing.
    knuckle.position.z = (corner[0] === 'F' ? -1 : 1) * spec.wheelbase * 0.5
    caliper.position.sub(wheel.position)
    wheel.position.set(0, 0, 0)
    knuckle.add(wheel, caliper)
    root.add(knuckle)
    return knuckle
  })
  scene.add(root)
  const decal = (draw: (ctx: CanvasRenderingContext2D) => void) =>
    new T.MeshBasicMaterial({ map: paintedMap(128, 128, draw), transparent: true, depthWrite: false })
  const spill = decal((ctx) => {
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
  // Ambient occlusion on the road beneath the chassis and wheel contacts.
  const occlusion = decal((ctx) => {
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
        w.children[0].rotation.x = -state.travel / w.position.y
      }
      const braking = input.handbrake || (state.gear < 0 ? input.throttle : input.brake) > 0.05
      tail.color.setHex(braking ? 0xff4932 : 0xd10916)
      brake.color.setHex(braking ? 0xff3528 : 0x58080c)
      stopPower.value = braking && stopLamp.value.w > 0 ? 1 : 0
      tailGlass.emissiveIntensity = braking ? 0.87 : 0.055
      spill.opacity = braking ? 0.35 : 0.055
      reverse.color.setHex(state.gear < 0 ? 0xf8ffff : 0x83878b)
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
