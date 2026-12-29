import { mobileRender } from './mobile-render'
import { trafficAwareness } from './traffic/awareness'
import { rearGuides } from './traffic/lamps'
import { trafficJitter } from './plates'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'meshoptimizer/decoder'
import { asset } from './asset'
import { capacity, fleet, trafficFlow, visibility, type Agent, type Dimensions } from './traffic/simulation'
import type { Network } from './traffic/network'
import type { Drive } from './drive'

const paints = [
  0xdce0dc, 0x283a53, 0xb3b5b7, 0x94262a, 0x191d22, 0x7a828c, 0xf0efe7, 0x344746, 0x31547d, 0x9a9084,
].map((x) => new T.Color(x))
// Linear albedo, perceptual roughness, metallic response, lamp / tint selector.
const surfaces: Record<string, [number, number, number, number]> = {
  paint: [0xffffff, 0.29, 0.39, 1],
  glass: [0x23303b, 0.119, 0.17, 4],
  head: [0xcad3da, 0.13, 0.56, 2],
  tail: [0x76040a, 0.21, 0.23, 3],
  trim: [0x1b1d20, 0.46, 0.12, 0],
  metal: [0xbec4c6, 0.29, 0.78, 0],
  tyre: [0x19191a, 0.83, 0.01, 0],
  rim: [0x93999e, 0.39, 0.61, 0],
  red: [0x9d1b18, 0.32, 0.21, 0],
  orange: [0xef7114, 0.24, 0.26, 0],
}

// Front and rear mounting points measured on the near meshes (y, signed z,
// rake). Both sides use the same atlas row, keyed by persistent vehicle ID.
const mounts: Record<string, number[][]> = {
  Civic: [
    [0.46, -2.324, 0.1],
    [0.741, 2.148, -0.61],
  ],
  Tucson: [
    [0.462, -2.277, 0],
    [0.749, 2.238, -0.13],
  ],
  Octavia: [
    [0.483, -2.345, 0.025],
    [0.818, 2.252, -0.37],
  ],
  Astra: [
    [0.509, -2.226, 0],
    [0.507, 2.177, -0.08],
  ],
}

function plateAtlas() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = capacity * 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#1b1c20'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  for (let i = 0; i < capacity; i++) {
    ctx.fillStyle = '#e6e6e0'
    ctx.fillRect(5, 8, 246, 48)
    ctx.fillStyle = '#1246a4'
    ctx.fillRect(5, 8, 23, 48)
    ctx.fillStyle = '#ffffff'
    ctx.font = 'bold 13px Arial'
    ctx.fillText('TR', 8, 51)
    ctx.fillStyle = '#0c0e12'
    ctx.font = 'bold 42px Arial'
    const series = ['YL', 'KS', 'TC', 'AD', 'FK', 'NA'][i % 6]
    ctx.fillText('54 ' + series + ' ' + (100 + ((i * 173 + 267) % 900)), 36, 47, 206)
    ctx.translate(0, 64)
  }
  const atlas = new T.CanvasTexture(canvas)
  atlas.anisotropy = 8
  atlas.colorSpace = T.SRGBColorSpace
  return atlas
}

// A single indexed draw per model and distance band. Keep the original
// material boundaries, but pack the finishes and axle pivots per vertex.
function batch(root: T.Object3D, model: (typeof fleet)[number], far: boolean, material: T.Material) {
  const points: number[] = [],
    normals: number[] = [],
    colors: number[] = [],
    attrs: number[] = [],
    indices: number[] = []
  const v = new T.Vector3(),
    flip = new T.Matrix4().makeRotationY(Math.PI)
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    const geometry = m.geometry as T.BufferGeometry
    const position = geometry.getAttribute('position'),
      normal = geometry.getAttribute('normal')
    const transform = new T.Matrix4().multiplyMatrices(flip, m.matrixWorld)
    const key = m.material.name.split('.')[0]
    const [value, rough, metal, code] = surfaces[key]
    const rgb = new T.Color(value)
    const packed = code === 3 || code === 2 ? fleet.indexOf(model) : model.radius
    const base = points.length / 3
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i).applyMatrix4(transform)
      points.push(v.x, v.y, v.z)
      const pivot = key === 'tyre' || key === 'rim' ? (v.z < 0 ? -model.front : model.rear) : 0
      attrs.push(rough, metal, code === 2 && v.z > 0 ? 0 : code, pivot)
      colors.push(rgb.r, rgb.g, rgb.b, packed)
      v.fromBufferAttribute(normal, i).transformDirection(transform)
      normals.push(v.x, v.y, v.z)
    }
    for (let i = 0; i < geometry.index!.count; i++) indices.push(base + geometry.index!.getX(i))
    geometry.dispose()
    m.material.dispose()
  })
  {
    for (const [y, z, rake] of mounts[model.name]) {
      const sign = Math.sign(z)
      const plate = new T.BoxGeometry(0.524, 0.116, 0.045)
      const { position, normal, uv } = plate.attributes
      const base = points.length / 3
      for (let i = 0; i < position.count; i++) {
        const dy = position.getY(i)
        points.push(position.getX(i), y + dy, z + rake * dy + position.getZ(i) - sign * 0.0225)
        const face = normal.getZ(i) === sign
        v.fromBufferAttribute(normal, i)
        v.y -= rake * v.z
        v.normalize()
        normals.push(v.x, v.y, v.z)
        attrs.push(0.4, 0.06, face ? -1 : 0, 0)
        if (face) colors.push(uv.getX(i), uv.getY(i), 0, 0)
        else colors.push(0.014, 0.014, 0.016, 0)
      }
      for (let i = 0; i < plate.index!.count; i++) indices.push(base + plate.index!.getX(i))
      plate.dispose()
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normals, 3))
  g.setAttribute('finish', new T.Float32BufferAttribute(attrs, 4))
  g.setAttribute('pigment', new T.Float32BufferAttribute(colors, 4))
  g.setIndex(indices)
  const paint = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  const motion = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4)
  g.setAttribute('carColor', paint)
  g.setAttribute('rolling', motion)
  const mesh = new T.InstancedMesh(g, material, capacity)
  mesh.name = model.name + (far ? ' • uzak' : ' • yakın')
  mesh.castShadow = !far
  mesh.receiveShadow = !far
  mesh.count = 0
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  return { mesh, paint, motion }
}
function trafficMaterial() {
  const lamps = { value: 0 }
  // The scene-wide micro-normal profile must be enamel for this whole
  // batch. The actual PBR values of each panel come from finish.xy.
  const material = new T.MeshStandardMaterial({
    name: 'bodyPaint',
    side: T.DoubleSide,
    roughness: 0.29,
    metalness: 0.39,
  })
  const plates = plateAtlas()
  const guides = rearGuides(fleet)
  material.onBeforeCompile = (shader) => {
    shader.uniforms.trafficJitter = trafficJitter
    shader.uniforms.trafficPlates = { value: plates }
    shader.uniforms.trafficLights = lamps
    shader.uniforms.trafficGuides = { value: guides }
    const vars =
      'varying vec3 trafficColor,glassPoint,glassRay; varying vec4 trafficPBR; varying float trafficOpacity,trafficRow,turnLamp;\n'
    shader.vertexShader =
      vars +
      '#define YALI_TRAFFIC\nuniform vec2 trafficJitter; attribute vec4 finish,pigment; attribute vec4 carColor; attribute vec4 rolling;\n' +
      shader.vertexShader
        .replace(
          '#include <beginnormal_vertex>',
          `
    #include <beginnormal_vertex>
    trafficColor=finish.z==1.?carColor.rgb:pigment.rgb;
    turnLamp=carColor.w;
    if(finish.z<0.)trafficColor.y=1.-(rolling.z+1.-pigment.y)/${capacity}.;
    trafficPBR=vec4(finish.xyz,rolling.y);
    trafficOpacity=rolling.w;
    trafficRow=pigment.w;
    // Instances have rigid transforms. Trace the driver's silhouette
    // through the tinted window in the same coordinates as the shell.
    glassPoint=position;
    glassRay=position-(cameraPosition-instanceMatrix[3].xyz)*mat3(instanceMatrix);
    float a=rolling.x;
    mat2 spin=mat2(cos(a),-sin(a),sin(a),cos(a));
    if(finish.w!=0.)objectNormal.yz=spin*objectNormal.yz;
   `,
        )
        .replace(
          '#include <begin_vertex>',
          `
    #include <begin_vertex>
    if(finish.w!=0.){
      vec2 axle=vec2(pigment.w,finish.w);
      transformed.yz=axle+spin*(transformed.yz-axle);
    }
   `,
        )
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\ngl_Position.xy-=2.*trafficJitter*gl_Position.w;',
        )
    shader.fragmentShader =
      vars +
      'uniform sampler2D trafficPlates,trafficGuides; uniform float trafficLights;\n' +
      shader.fragmentShader
        .replace(
          '#include <color_fragment>',
          `
        // Complementary coverage for the two LOD meshes during a transition.
        if(abs(trafficOpacity)<1.){
          float d=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715))));
          if(trafficOpacity<0.?d<1.+trafficOpacity:d>=trafficOpacity)discard;
        }
        #include <color_fragment>
        diffuseColor.rgb*=trafficPBR.z<0.?texture2D(trafficPlates,trafficColor.xy,-.25).rgb:trafficColor;
        if(trafficPBR.z>3.5){
          vec3 ray=normalize(glassRay);
          vec3 head=vec3(-.36,1.12,-.12)-glassPoint;
          vec3 chest=head-vec3(0.,.32,-.035);
          float headR=length((head-ray*max(0.,dot(head,ray)))/vec3(.103,.135,.116));
          float bodyR=length((chest-ray*max(0.,dot(chest,ray)))/vec3(.244,.258,.15));
          float cabin=smoothstep(.48,1.52,min(headR,bodyR));
          diffuseColor.rgb*=mix(.53,1.,cabin);
        }
        `,
        )
        .replace(
          '#include <opaque_fragment>',
          `
          if(trafficPBR.z<0.) outgoingLight=diffuseColor.rgb*(.24+.76*clamp(dot(outgoingLight,vec3(.2,.7,.1)),0.,1.));
          if(trafficPBR.z==3.) outgoingLight=mix(outgoingLight,totalEmissiveRadiance+diffuseColor.rgb*.38,.53);
          if(amber>0.) outgoingLight=mix(outgoingLight,totalEmissiveRadiance,amber*.95);
          #include <opaque_fragment>
          gl_FragColor.a=trafficPBR.z<0.?.5:.75;`,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          '#include <roughnessmap_fragment>\nroughnessFactor=trafficPBR.x;',
        )
        .replace(
          '#include <metalnessmap_fragment>',
          '#include <metalnessmap_fragment>\nmetalnessFactor=trafficPBR.y;',
        )
        .replace(
          '#include <emissivemap_fragment>',
          `
    #include <emissivemap_fragment>
    float amber=0.;
    bool signaling=turnLamp*glassPoint.x>0.;
    if(trafficPBR.z==2.){
      if(signaling)amber=smoothstep(.66,.715,abs(glassPoint.x))*smoothstep(.5,.54,glassPoint.y);
      totalEmissiveRadiance+=vec3(3.1,3.0,2.76)*trafficLights*(1.-amber);
    }
    if(trafficPBR.z==3.){
      vec2 uv=vec2(abs(glassPoint.x)*400.,630.-glassPoint.y*400.+trafficRow*512.)/vec2(384.,${fleet.length * 512}.);
      vec3 leds=texture2D(trafficGuides,uv).rgb;
      if(signaling)amber=leds.b;
      float energy=leds.r*(.36+.44*trafficLights)+leds.g*trafficPBR.w*1.42;
      totalEmissiveRadiance+=vec3(1.,.001,.002)*energy*(1.-amber);
    }
    totalEmissiveRadiance+=vec3(3.5,.42,.001)*amber;
   `,
        )
  }
  return { material, lamps }
}
// Project contact and dipped-beam pools in two batched quads rather than
// compiling one additional scene-wide spotlight per headlamp.
function pool(beam: boolean) {
  const canvas = document.createElement('canvas')
  canvas.width = 128
  canvas.height = 256
  const context = canvas.getContext('2d')!
  context.scale(1, beam ? 2.62 : 2)
  for (const x of beam ? [48, 80] : [64]) {
    const g = context.createRadialGradient(x, beam ? 49 : 64, 3, x, beam ? 49 : 64, beam ? 45 : 61)
    g.addColorStop(0, beam ? '#fff3dbee' : '#000f')
    g.addColorStop(0.54, beam ? '#fff1d37a' : '#000c')
    g.addColorStop(1, beam ? '#fff4df00' : '#0000')
    context.fillStyle = g
    context.fillRect(0, 0, 128, 128)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const material = new T.MeshBasicMaterial({
    map,
    transparent: true,
    depthWrite: false,
    opacity: beam ? 0.81 : 0.89,
    // Multiply local road radiance, preserving its grain and reflectance.
    blending: beam ? T.CustomBlending : T.NormalBlending,
    blendSrc: T.DstColorFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
    premultipliedAlpha: beam,
  })
  if (beam) {
    material.color.setRGB(3.1, 3.05, 3)
    material.toneMapped = false
    material.fog = false
  }
  const g = new T.PlaneGeometry(beam ? 6.6 : 3.14, beam ? 12 : 6.45).rotateX(-Math.PI / 2)
  g.translate(0, beam ? 0.033 : 0.027, beam ? -7 : 0)
  const mesh = new T.InstancedMesh(g, material, capacity)
  mesh.name = beam ? 'Trafik • kısa far' : 'Trafik • temas'
  mesh.frustumCulled = false
  mesh.count = 0
  return mesh
}
export async function createTraffic(scene: T.Scene, world: Network) {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const loading = loader.loadAsync(asset('traffic/fleet.glb'))
  const flow = trafficFlow(world)
  const awareness = trafficAwareness()
  const root = (await loading).scene
  root.updateMatrixWorld(true)
  const { material, lamps } = trafficMaterial()
  const batches = [false, true].flatMap((far) =>
    fleet.map((model) => batch(root.getObjectByName(model.name + (far ? 'Far' : ''))!, model, far, material)),
  )
  const shadow = pool(false),
    lights = pool(true)
  const group = new T.Group()
  group.name = 'Yalı • akan trafik'
  group.add(shadow, lights, ...batches.map((b) => b.mesh))
  scene.add(group)
  const matrix = new T.Matrix4()
  let x = 0,
    z = 0
  function body(a: Agent, far: boolean, coverage: number) {
    const { mesh, motion, paint } = batches[a.model + (far ? fleet.length : 0)]
    const color = paints[a.paint]
    const i = mesh.count++
    paint.setXYZW(i, color.r, color.g, color.b, awareness.signal(a))
    motion.setXYZW(i, a.travel / fleet[a.model].radius, Number(a.brake > 0), a.id % capacity, coverage)
    mesh.setMatrixAt(i, matrix)
  }
  // Pools are transparent, so fade their intensity continuously with the
  // car. Use one per-instance attribute for both the headlight and contact.
  function poolWeight(mesh: typeof shadow) {
    const weight = new T.InstancedBufferAttribute(new Float32Array(capacity), 1)
    mesh.geometry.setAttribute('poolWeight', weight)
    mesh.material.onBeforeCompile = (s) => {
      s.vertexShader =
        'attribute float poolWeight; varying float poolAmount;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npoolAmount=poolWeight;')
      s.fragmentShader =
        'varying float poolAmount;\n' +
        s.fragmentShader.replace(
          '#include <map_fragment>',
          '#include <map_fragment>\ndiffuseColor.a*=poolAmount;',
        )
    }
    return weight
  }
  const shadeWeight = poolWeight(shadow),
    lightWeight = poolWeight(lights)
  function add(a: Agent) {
    const distance = Math.hypot(a.x - x, a.z - z)
    const coverage = mobileRender ? 1 - T.MathUtils.smoothstep(distance, 135, 195) : visibility(distance)
    if (coverage <= 0) return
    matrix.set(-a.dz, 0, -a.dx, a.x, 0, 1, 0, 0.007, a.dx, 0, -a.dz, a.z, 0, 0, 0, 1)
    const blend = mobileRender
      ? T.MathUtils.smoothstep(distance, 27, 44)
      : T.MathUtils.smoothstep(distance, 72, 114)
    if (blend < 1) body(a, false, 1 - blend)
    // Complementary screen-door patterns prevent double coverage.
    if (blend > 0) body(a, true, blend < 1 ? -blend : coverage)
    shadeWeight.setX(shadow.count, coverage)
    shadow.setMatrixAt(shadow.count++, matrix)
    if (lights.visible && distance < 150) {
      lightWeight.setX(lights.count, 1 - T.MathUtils.smoothstep(distance, 92, 150))
      lights.setMatrixAt(lights.count++, matrix)
    }
  }
  return {
    agents: flow.cars,
    stats: flow.stats,
    horn: awareness.horn,
    reset: flow.reset,
    step(player: Drive, spec: Dimensions, dt: number, density: number) {
      flow.step(player, spec, dt, density)
      awareness.step(flow.cars, player, dt)
      x = player.x
      z = player.z
    },
    render(weather: number, night: boolean) {
      lamps.value = night ? 1 : weather === 2 ? 0.55 : 0
      lights.visible = night
      shadow.count = lights.count = 0
      for (const b of batches) b.mesh.count = 0
      for (const a of flow.cars) add(a)
      for (const { mesh, motion, paint } of batches) {
        mesh.visible = mesh.count > 0
        if (mesh.visible) {
          mesh.instanceMatrix.needsUpdate = motion.needsUpdate = paint.needsUpdate = true
          // Use current instance transforms for every view, including cube
          // faces. Leave room for wheel travel and the local terrain offset.
          mesh.computeBoundingSphere()
          mesh.boundingSphere!.radius += 3
        }
      }
      shadeWeight.needsUpdate = lightWeight.needsUpdate = true
      shadow.instanceMatrix.needsUpdate = lights.instanceMatrix.needsUpdate = true
    },
  }
}
