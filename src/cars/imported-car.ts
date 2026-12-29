import { runningGear } from './running-gear.ts'
import { addDetails } from './details.ts'
import { bodyFinish } from './finish.ts'
import { seatDriver } from './driver.ts'
import { mountPlates } from '../plates.ts'
import { vehicleOptics } from './optics.ts'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { asset } from '../asset.ts'
import type { Drive, Controls } from '../drive.ts'

const { PI } = Math

// Resolve once for synchronous garage swaps. Node tools only need the spec.
// The GLB already batches the surfaces by material within each moving part.
export const loadModel = async (file: string) =>
  typeof window === 'undefined'
    ? undefined
    : (await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(asset(file))).scene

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

function finishes(bmw: boolean) {
  const metal = (color: number, metalness: number, roughness: number) =>
    new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
  const glass = (color: number, opacity: number) =>
    new T.MeshPhysicalMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
      roughness: 0.08,
      metalness: 0.18,
      clearcoat: 1,
      side: T.DoubleSide,
    })
  const surfaces: Record<string, T.Material> = {
    tail: metal(0x65050c, 0.04, 0.31),
    brake: metal(0x480207, 0.03, 0.32),
    reverse: metal(0x49464a, 0.15, 0.33),
    lens: glass(0x740007, 0.43),
    windows: glass(0x0c1c23, 0.52),
    clearLens: glass(0xcedce5, 0.14),
    bodyPaint: new T.MeshPhysicalMaterial({
      name: 'bodyPaint',
      color: bmw ? 0x2462ab : 0x858a91,
      metalness: 0.19,
      roughness: 0.34,
      clearcoat: 1,
      clearcoatRoughness: 0.19,
      side: T.DoubleSide,
    }),
    badge: metal(0xffce09, 0.14, 0.32),
    metal: metal(0xd6d8da, 0.93, 0.2),
    dark: metal(0x212227, 0.23, 0.42),
    rubber: metal(0x191a1d, 0, 0.79),
    blackTrim: metal(0x111217, 0.37, 0.22),
    plasticTrim: metal(0x1a1a1b, 0.1, 0.55),
    carbon: metal(0x222328, 0.45, 0.31),
    seat: metal(0x511a1b, 0, 0.58),
    calipers: metal(bmw ? 0xd6a127 : 0xcb1512, 0.35, 0.26),
    rotor: metal(0x686866, 0.65, 0.48),
    alloy: metal(0x85878b, 0.85, 0.25),
    led: metal(0x767a81, 0.32, 0.27),
  }

  const cabin = surfaces.windows as T.MeshPhysicalMaterial
  cabin.name = 'cabinGlass'
  cabin.metalness = 0.025
  cabin.clearcoat = 0.43
  cabin.clearcoatRoughness = 0.09
  return surfaces
}

// Mirror glass shares a primitive with the trim in the source GLBs.
// Isolate both side lenses and the cabin mirror in body coordinates.
const lenses: Record<string, number[][]> = {
  juniper: [
    [0.87, 1.07, 1.08, 1.24, -0.64, -0.55],
    [0, 0.13, 1.353, 1.432, -0.321, -0.318],
  ],
  mercedes: [
    [0.804, 1.005, 0.93, 1.09, -0.435, -0.33],
    [0, 0.13, 1.19, 1.255, -0.04, -0.031],
  ],
  bmw: [
    [0.81, 1.03, 0.93, 1.06, -0.38, -0.315],
    [0, 0.12, 1.15, 1.22, -0.271, -0.267],
  ],
  scirocco: [
    [0.86, 1.05, 0.9, 1.03, -0.63, -0.54],
    [0, 0.105, 1.14, 1.21, -0.514, -0.509],
  ],
  ferrari: [
    [0.89, 1.06, 0.85, 0.98, -0.69, -0.6],
    [0, 0.11, 0.96, 1, -0.534, -0.51],
  ],
  porsche: [
    [0.77, 0.96, 0.88, 1.015, -0.35, -0.22],
    [0, 0.12, 1.15, 1.22, -0.18, -0.104],
  ],
  aventador: [
    [0.92, 1.14, 0.8, 0.92, -0.79, -0.67],
    [0, 0.1, 0.965, 1.024, -0.65, -0.575],
  ],
}
function separateMirrors(body: T.Group, id: string) {
  const bounds = lenses[id]
  if (!bounds) return
  const patches: T.Vector3[][] = [[], [], []]
  const normal = new T.Vector3()
  const tri = new T.Triangle()
  body.updateMatrixWorld(true)
  body.traverse((mesh) => {
    if (!(mesh instanceof T.Mesh) || mesh.userData.finishKey !== (id === 'mercedes' ? 'dark' : 'metal'))
      return
    const g = mesh.geometry as T.BufferGeometry
    const index = g.index
    if (!index) return
    const position = g.getAttribute('position')
    const read = (p: T.Vector3, i: number) =>
      p.fromBufferAttribute(position, index.getX(i)).applyMatrix4(mesh.matrixWorld)
    const trim: number[] = []
    for (let i = 0; i < index.count; i += 3) {
      const { a, b, c } = tri
      read(a, i)
      read(b, i + 1)
      read(c, i + 2)
      const x = (a.x + b.x + c.x) / 3,
        y = (a.y + b.y + c.y) / 3,
        z = (a.z + b.z + c.z) / 3
      const side = Math.abs(x) > 0.5 ? Math.sign(x) : 0
      const [lo, hi, min, max, near, far] = bounds[side ? 0 : 1]
      tri.getNormal(normal)
      if (normal.z < 0) normal.negate()
      if (
        Math.abs(x) >= lo &&
        Math.abs(x) <= hi &&
        y >= min &&
        y <= max &&
        z >= near &&
        z <= far &&
        normal.z > 0.72 &&
        Math.abs(normal.y) < 0.31 &&
        (side ? normal.x * side < -0.18 : Math.abs(normal.x) < 0.4) &&
        !(id === 'mercedes' && side && Math.abs(0.892 * z - 0.449 * Math.abs(x) - 0.046 * y + 0.7986) > 0.002)
      ) {
        patches[side + 1].push(a.clone(), b.clone(), c.clone())
      } else trim.push(index.getX(i), index.getX(i + 1), index.getX(i + 2))
    }
    if (trim.length !== index.count) g.setIndex(trim)
  })
  const pos: number[] = [],
    norm: number[] = [],
    uv: number[] = []
  patches.forEach((points, i) => {
    const side = i - 1
    const box = new T.Box3().setFromPoints(points)
    const center = box.getCenter(new T.Vector3()),
      size = box.getSize(new T.Vector3())
    for (const p of points) {
      pos.push(p.x, p.y, p.z)
      normal.set(-side * 0.46 + p.x - center.x, 0.035 + p.y - center.y, 1).normalize()
      norm.push(...normal.toArray())
      // The rear-facing camera sees car-right on its left.
      const width = side ? 0.36 : 0.68
      uv.push(
        0.5 - side * 0.31 - (width * (p.x - center.x)) / size.x,
        0.47 + (2.5 * width * (p.y - center.y)) / size.x,
      )
    }
  })
  const glass = new T.BufferGeometry()
  glass.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  glass.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  glass.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  const material = new T.MeshStandardMaterial({
    name: 'sideMirror',
    metalness: 1,
    roughness: 0.055,
    side: T.DoubleSide,
  })
  const feed = { value: null as T.Texture | null }
  material.customProgramCacheKey = () => 'rearGlass'
  material.onBeforeCompile = (s) => {
    if (!feed.value) return
    s.uniforms.rearFeed = feed
    s.vertexShader =
      'varying vec2 rearUV;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nrearUV=uv;')
    s.fragmentShader =
      'varying vec2 rearUV; uniform sampler2D rearFeed;\n' +
      s.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
      outgoingLight=texture2D(rearFeed,rearUV).rgb*vec3(.81,.9,.96);
      #include <opaque_fragment>`,
      )
  }
  const mirror = new T.Mesh(glass, material)
  mirror.name = 'Dikiz aynaları'
  mirror.userData.feed = feed
  mirror.userData.lenses = patches.map((p) => p.length / 3)
  body.add(mirror)
}
// In the Scirocco GLB the cap is an opaque four-triangle logo-atlas
// decal above a complete painted quarter panel. Keep the enamel and
// its reflections continuous, outlining only the 154 mm round door.
function sciroccoFuelDoor(paint: T.Material) {
  const compile = paint.onBeforeCompile.bind(paint)
  const key = paint.customProgramCacheKey()
  paint.customProgramCacheKey = () => key + '-fuel-door'
  paint.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer)
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      vec3 flap=panel-vec3(.843,.862,1.203);
      vec2 uvDoor=vec2(flap.z,dot(flap.xy,vec2(-.57,.822)));
      float seam=length(uvDoor)-.077;
      float aa=max(.00035,fwidth(seam)*.55);
      float groove=1.-smoothstep(max(0.,.0014-aa),.0014+aa,abs(seam));
      float edge=1.-smoothstep(.0,.0015+aa,abs(seam+.0026));
      float coverage=min(1.,.0016/aa)*step(.735,panel.x);
      outgoingLight*=1.+coverage*(.16*edge-.82*groove);
      #include <opaque_fragment>
    `,
    )
  }
}
export function createImportedCar(
  scene: T.Scene,
  template: T.Group | undefined,
  spec: import('../car.ts').VehicleSpec,
  trackRadius: number,
  wheelRadius: number | [number, number],
) {
  if (!template) throw new Error(spec.name + ' modeli yüklenemedi')
  const root = new T.Group()
  root.name = spec.name + ' • ' + spec.generation
  const surfaces = finishes(spec.id === 'bmw')
  ;(surfaces.bodyPaint as T.MeshPhysicalMaterial).color.set(spec.colors[0][2])
  const buffers = new Map<T.BufferGeometry, T.BufferGeometry>()
  function part(name: string) {
    const source = template?.getObjectByName(name)
    if (!source) throw new Error(spec.name + ' parçası bulunamadı • ' + name)
    const node = source.clone()
    node.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return
      const geometry = mesh.geometry
      if (!buffers.has(geometry)) buffers.set(geometry, geometry.clone())
      mesh.geometry = buffers.get(geometry)!
      const key = mesh.material.name.replace(/^(amg|bmw)_/, '')
      mesh.userData.finishKey = key
      if (spec.id === 'scirocco' && key === 'a_85a5c9fa011_0_46') {
        mesh.visible = false
        mesh.material = surfaces.bodyPaint
        return
      }
      mesh.material = surfaces[key] ?? mesh.material.clone()
      if (key === 'tailTexture') {
        mesh.material.color.multiplyScalar(0.38)
        mesh.material.emissive.setHex(0)
      }
      if (
        ['brake', 'clearLens', 'lens', 'reverse'].includes(key) ||
        (key === 'windows' && ['mercedes', 'bmw', 'porsche'].includes(spec.id)) ||
        (key === 'tailTexture' && spec.id === 'porsche')
      )
        mesh.userData.optic = key
      if (key === 'plate' || key === 'frontPlate') mesh.userData.plate = key
      mesh.castShadow = !mesh.material.transparent
      mesh.receiveShadow = true
    })
    return node
  }
  // Meshopt stores a local offset on each compressed mesh. Preserve it inside the pivot.
  const body = new T.Group()
  body.name = 'Gövde ve süspansiyon'
  body.add(part('Body'))
  if (spec.id === 'juniper') body.add(part('Rim'))
  separateMirrors(body, spec.id)
  const steer = seatDriver(body, spec.id)
  const optics = vehicleOptics(body, spec.id)
  bodyFinish(body, surfaces.bodyPaint, surfaces.windows, spec.height, spec.wheelbase * 0.5)
  if (spec.id === 'scirocco') sciroccoFuelDoor(surfaces.bodyPaint)
  mountPlates(body, spec.id)
  root.add(body)
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((corner) => {
    const wheel = new T.Group()
    const rim = part('Wheel' + corner)
    const caliper = spec.id === 'scirocco' ? new T.Group() : part('Caliper' + corner)
    const knuckle = new T.Group()
    knuckle.name = 'Knuckle' + corner
    knuckle.position.set(
      corner[1] === 'L' ? -trackRadius : trackRadius,
      typeof wheelRadius === 'number' ? wheelRadius : wheelRadius[corner[0] === 'F' ? 0 : 1],
      (corner[0] === 'F' ? -1 : 1) * spec.wheelbase * 0.5,
    )
    knuckle.userData.radius = knuckle.position.y
    caliper.position.sub(knuckle.position)
    rim.position.sub(knuckle.position)
    wheel.add(rim)
    knuckle.add(wheel, caliper)
    root.add(knuckle)
    return knuckle
  })
  addDetails(body, root, spec.id)
  root.updateMatrixWorld(true)
  const roll = wheels.map((hub) => runningGear(hub, spec.id))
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
  spill.opacity = 0.018
  const splash = new T.Mesh(new T.PlaneGeometry(2.7, 2).rotateX(-PI / 2), spill)
  splash.position.set(0, 0.035, 2.66)
  root.add(splash)
  // Ambient occlusion on the road beneath the chassis and wheel contacts.
  function contact(tire: boolean) {
    const width = tire ? 96 : 160,
      height = tire ? 128 : 320
    const map = paintedMap(width, height, (ctx) => {
      const image = ctx.createImageData(width, height)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const a = Math.abs(((x + 0.5) / width) * 2 - 1),
            b = Math.abs(((y + 0.5) / height) * 2 - 1)
          // Rounded hull and broad penumbra; darken each contact patch
          // independently so the shadow follows the wheels on split kerbs.
          const d = (a ** 4 + b ** 4) ** 0.25
          const ambient = tire
            ? 0.67 * Math.exp(-3.9 * (a * a + b * b))
            : 0.57 * (1 - T.MathUtils.smoothstep(d, 0.35, 0.97))
          const core = tire
            ? 0.6 * (1 - T.MathUtils.smoothstep(d, 0.18, 0.46))
            : 0.35 * (1 - T.MathUtils.smoothstep(d, 0.52, 0.73))
          image.data[(x + y * width) * 4 + 3] = Math.round(255 * Math.min(0.97, ambient + core))
        }
      ctx.putImageData(image, 0, 0)
    })
    return new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      blending: T.CustomBlending,
      blendSrc: T.SrcAlphaFactor,
      blendDst: T.OneMinusSrcAlphaFactor,
      blendSrcAlpha: T.ZeroFactor,
      blendDstAlpha: T.OneFactor,
    })
  }
  const chassis = contact(false),
    occlusion = contact(true)
  const shade = (x: number, z: number, w: number, d: number) => {
    const mesh = new T.Mesh(new T.PlaneGeometry(w, d).rotateX(-PI / 2), x === 0 ? chassis : occlusion)
    mesh.position.set(x, 0.026, z)
    root.add(mesh)
    return mesh
  }
  shade(0, spec.length * 0.5 - spec.front, spec.width * 1.53, spec.length * 1.36)
  const contacts = wheels.map((w) => shade(w.position.x, w.position.z, 0.68, 0.84))
  // Independently damp wheel load transfer and body movement. Keep road
  // bumps additive: curbRide supplies the four suspension displacements.
  const sports = ['ferrari', 'porsche', 'aventador'].includes(spec.id)
  const stiffness = sports ? 245 : 173
  const damping = sports ? 22 : 17.8
  let pitch = 0,
    rollAngle = 0,
    pitchRate = 0,
    rollRate = 0
  return {
    root, body,
    update(state: Drive, input: Controls, _dt: number) {
      root.position.set(state.x, 0, state.z)
      root.rotation.y = state.yaw
      if ((state.travel === 0 && !state.speed) || _dt > 0.2) pitch = pitchRate = rollAngle = rollRate = 0
      const aero = T.MathUtils.smoothstep(Math.abs(state.speed), 15, 56)
      const pitchTarget =
        T.MathUtils.clamp(state.longitudinalG, -1.1, 0.86) * (sports ? 0.024 : 0.034) - 0.0022 * aero
      const rollTarget = T.MathUtils.clamp(state.lateralG, -1.2, 1.2) * (sports ? 0.025 : 0.037)
      const steps = Math.max(1, Math.ceil(Math.min(0.1, _dt) * 120))
      const h = Math.min(0.1, _dt) / steps
      for (let j = 0; j < steps; j++) {
        pitchRate += ((pitchTarget - pitch) * stiffness - pitchRate * damping) * h
        rollRate += ((rollTarget - rollAngle) * stiffness - rollRate * damping) * h
        pitch += pitchRate * h
        rollAngle += rollRate * h
      }
      body.rotation.x = pitch
      body.rotation.z = rollAngle
      chassis.opacity = 0.94 + 0.06 * aero
      for (let i = 0; i < wheels.length; i++) {
        const w = wheels[i]
        w.rotation.y = w.position.z < 0 ? -state.steering : 0
        contacts[i].rotation.y = w.rotation.y
        roll[i](state.speed, _dt, i >= 2 && input.handbrake)
      }
      steer(state.steering)
      const braking = (state.gear < 0 ? input.throttle : input.brake) > 0.05
      optics(braking, state.gear < 0, !!input.leftLamp, !!input.rightLamp, !!input.headlights)
      spill.opacity = braking ? 0.19 : 0.018
    },
  }
}
