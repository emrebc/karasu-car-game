import * as T from 'three'

type Head = [number, number, number, number, number]
type Update = (x: number, z: number, on: boolean, car: T.Group, headlights: boolean) => void
const controllers = new WeakMap<T.Scene, Update>()
export function updateNight(
  scene: T.Scene,
  x: number,
  z: number,
  on: boolean,
  car: T.Group,
  headlights: boolean,
) {
  controllers.get(scene)?.(x, z, on, car, headlights)
}

// A projected intensity profile. The last few degrees below horizontal carry
// most of the output, with a wider dimmer fan for the foreground and verge.
function lowBeam() {
  const n = 256
  const pixels = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = ((i % n) + 0.5) / n - 0.5,
      y = (Math.floor(i / n) + 0.5) / n - 0.5
    const top = 0.009 + 0.013 * T.MathUtils.smoothstep(x, 0, 0.12)
    const cutoff = 1 - T.MathUtils.smoothstep(y, top - 0.016, top + 0.011)
    const core = Math.exp(-42 * x * x - 1180 * (y + 0.011) ** 2)
    const fill = Math.exp(-11 * x * x - 155 * (y + 0.035) ** 2)
    const value = (0.88 * core + 0.12 * fill) * cutoff
    pixels.fill(Math.round(value * 255), i * 4, i * 4 + 4)
  }
  const map = new T.DataTexture(pixels, n, n)
  map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

function halos(heads: Head[]) {
  // One depth-tested batch, including tiny distant lamps and their reflected
  // images in the street. Keep the bright centre resolvable beyond 100 m.
  const g = new T.InstancedBufferGeometry()
  const plane = new T.PlaneGeometry(2, 2)
  g.index = plane.index
  g.setAttribute('position', plane.attributes.position)
  const centers = new Float32Array(heads.flatMap(([x, y, z]) => [x, y, z]))
  const directions = new Float32Array(heads.flatMap(([, , , x, z]) => [x, z]))
  g.setAttribute('emitter', new T.InstancedBufferAttribute(centers, 3))
  g.setAttribute('arm', new T.InstancedBufferAttribute(directions, 2))
  g.instanceCount = heads.length
  // Add radiance without overwriting the opaque coverage tags used by TAA.
  const scatterBlend = {
    depthWrite: false,
    transparent: true,
    blending: T.CustomBlending,
    blendSrc: T.OneFactor,
    blendDst: T.OneFactor,
    blendSrcAlpha: T.ZeroFactor,
    blendDstAlpha: T.OneFactor,
  } as const
  const m = new T.ShaderMaterial({
    ...scatterBlend,
    vertexShader: `
      attribute vec3 emitter; attribute vec2 arm;
      varying vec2 offset;
      varying vec2 axis;
      varying float tilt;
      varying float distanceToLamp;
      void main(){
        vec4 mv=viewMatrix*vec4(emitter,1.);
        float d=length(mv.xyz);
        distanceToLamp=d;
        vec3 rod=mat3(viewMatrix)*vec3(arm.x,0.,arm.y);
        axis=rod.xy;
        tilt=clamp((emitter.y-cameraPosition.y)/d,0.,1.);
        offset=position.xy*(1.84+d*.004);
        mv.xy+=offset;
        mv.z+=.07;
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader: `
      varying vec2 offset;
      varying vec2 axis;
      varying float tilt;
      varying float distanceToLamp;
      void main(){
        // Integrate a soft elliptical LED core over the screen-space pixel
        // footprint, then add two continuous, low-energy scattering lobes.
        vec2 fw=fwidth(offset);
        float a=length(axis);
        vec2 dir=a>.001 ? axis/a : vec2(1.,0.);
        vec2 p=vec2(dot(offset,dir),dot(offset,vec2(-dir.y,dir.x)));
        vec2 sigma=vec2(.041+.062*a,.017+.039*tilt);
        vec2 var=sigma*sigma+fw*fw*.30;
        float energy=sigma.x*sigma.y*inversesqrt(var.x*var.y);
        float hot=exp(-.5*dot(p/var,p))*energy;
        float r2=dot(offset,offset);
        float haze=.137*exp(-10.*r2)+.021*exp(-2.1*r2);
        float extinction=exp(-.000034*distanceToLamp*distanceToLamp);
        gl_FragColor=vec4((vec3(1.,.86,.68)*hot*(4.6+4.*tilt)+vec3(1.,.68,.4)*haze)*extinction,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const group = new T.Group()
  group.name = 'Yalı • sokak ışıkları'
  const lamps = new T.Mesh(g, m)
  lamps.frustumCulled = false
  // Integrate a soft cone in cross sections perpendicular to the horizontal
  // sightline. Hardware depth tests each section independently against the
  // road, vehicles and buildings. No screen-space sampling or random steps.
  const slices = 8
  const volume = new T.InstancedBufferGeometry()
  volume.index = plane.index
  volume.setAttribute('position', plane.attributes.position)
  const nearby = new T.InstancedBufferAttribute(new Float32Array(centers.length), 3, false, slices)
  volume.setAttribute('source', nearby)
  volume.instanceCount = 0
  const air = new T.ShaderMaterial({
    ...scatterBlend,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
      attribute vec3 source;
      varying vec4 samplePoint;
      void main(){
        vec2 sight=cameraPosition.xz-source.xz;
        float d=length(sight);
        if(d>150.) { gl_Position=vec4(2.,2.,2.,1.); return; }
        vec2 forward=sight/max(.001,d);
        vec2 right=vec2(forward.y,-forward.x);
        float layer=(float(gl_InstanceID % ${slices})+.5)*(2./${slices}.)-1.;
        float h=(.5-.5*position.y)*source.y;
        float radius=.29+.86*h;
        float across=position.x*radius;
        vec2 world=source.xz+right*across+forward*layer*radius;
        float fade=(1.-smoothstep(65.,150.,d))*exp(-.000084*d*d);
        samplePoint=vec4(across,h,layer,fade);
        gl_Position=projectionMatrix*viewMatrix*vec4(world.x,source.y-h,world.y,1.);
      }`,
    fragmentShader: `
      varying vec4 samplePoint;
      void main(){
        float h=samplePoint.y;
        float x=samplePoint.x/(.29+.86*h);
        float r2=x*x+samplePoint.z*samplePoint.z;
        // Integrating inverse-square falloff over a widening section
        // gives approximately inverse distance after softening the source.
        float profile=exp(-3.9*r2)*(1.-smoothstep(.6,1.,r2));
        float scatter=samplePoint.w*profile*(.36/${slices}.)/(.46+h);
        gl_FragColor=vec4(vec3(1.,.685,.394)*scatter,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const shafts = new T.Mesh(volume, air)
  shafts.frustumCulled = false
  group.add(lamps, shafts)
  group.visible = false
  // Keep the 150 m visibility range plus the maximum diagonal movement
  // of the snapped lighting field and the chase camera offset.
  function move(x: number, z: number) {
    let n = 0
    for (const [a, h, b] of heads) if ((a - x) ** 2 + (b - z) ** 2 < 245 * 245) nearby.setXYZ(n++, a, h, b)
    volume.instanceCount = n * slices
    nearby.needsUpdate = true
  }
  return { group, move }
}

export function installNight(
  scene: T.Scene,
  heads: Head[],
  solid: T.MeshStandardMaterial,
  storefronts: Head[] = [],
) {
  const power = { value: 0 }
  const lights = halos(heads)
  const beam = lowBeam()
  // Use the same physical BRDF as engine lights, but evaluate only in
  // the low beam's bounding cone. Switching lights never recompiles the city.
  const projectors = { value: 0 }
  const beamAxis = { value: new T.Vector4() }
  scene.add(lights.group)

  // Overlapping cosine-weighted inverse-square pools baked in metres.
  // They move in whole texels only beyond the visible extinction distance.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 640
  const ctx = canvas.getContext('2d')!
  const field = new T.CanvasTexture(canvas)
  field.flipY = false
  field.minFilter = T.LinearFilter
  field.generateMipmaps = false
  const anchor = new T.Vector2(Infinity, Infinity)
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 40
  const brush = stamp.getContext('2d')!
  const grad = brush.createRadialGradient(20, 20, 0, 20, 20, 20)
  for (let i = 0; i <= 20; i++) {
    const strength = 0.71 * (1 + (i / 7.4) ** 2) ** -1.5 * (1 - T.MathUtils.smoothstep(i, 12, 20))
    grad.addColorStop(i / 20, 'rgba(255,0,0,' + strength + ')')
  }
  brush.fillStyle = grad
  brush.fillRect(0, 0, 40, 40)
  // Anisotropic footprint on the street. Shop windows share the field,
  // with blue used for the proportion of diffuse, neutral shop light.
  const shop = document.createElement('canvas')
  shop.width = shop.height = 40
  const interior = shop.getContext('2d')!
  const falloff = interior.createRadialGradient(20, 20, 0, 20, 20, 20)
  for (const [r, a] of [
    [0, 0.68],
    [0.23, 0.55],
    [0.5, 0.27],
    [0.78, 0.065],
    [1, 0],
  ])
    falloff.addColorStop(r, 'rgba(0,0,255,' + a + ')')
  interior.fillStyle = falloff
  interior.fillRect(0, 0, 40, 40)
  const materials = new Set([solid])
  for (const object of scene.children)
    if (object instanceof T.Mesh && object.material instanceof T.MeshStandardMaterial)
      materials.add(object.material)
  function illuminate(material: T.MeshStandardMaterial, vehicle = false) {
    const before = material.onBeforeCompile.bind(material)
    const key = material.customProgramCacheKey()
    material.customProgramCacheKey = () => key + (vehicle ? '-car-lanterns' : '-lanterns')
    material.onBeforeCompile = (shader, r) => {
      before(shader, r)
      Object.assign(shader.uniforms, {
        lampPower: power,
        beamPower: projectors,
        beamAxis,
        beamMask: { value: beam },
        lampField: { value: field },
        lampAnchor: { value: anchor },
      })
      shader.fragmentShader =
        'uniform sampler2D lampField,beamMask; uniform float lampPower,beamPower; uniform vec2 lampAnchor; uniform vec4 beamAxis;\n' +
        shader.fragmentShader.replace(
          '#include <lights_fragment_end>',
          `
       #include <lights_fragment_end>
       vec3 lampP=cameraPosition-vViewPosition*mat3(viewMatrix);
       if(lampPower>.5){
         vec2 lampUV=(lampP.xz-lampAnchor)/640.;
         vec4 incident=texture2D(lampField,lampUV+.5);
         float pool=incident.a;
         float shopMix=incident.b/max(.001,incident.r+incident.b);
         float visibleField=1.-smoothstep(.40,.49,max(abs(lampUV.x),abs(lampUV.y)));
         float wall=mix(.34,1.,max(0.,dot(normal,viewMatrix[1].xyz)))*(1.-smoothstep(4.,10.,lampP.y));
         vec3 spectrum=mix(vec3(1.,.59,.26),vec3(1.,.81,.61)*(1.-smoothstep(1.2,3.6,lampP.y)),shopMix);
         reflectedLight.directDiffuse+=material.diffuseColor*spectrum*pool*visibleField*wall*${vehicle ? '.62' : '1.'};
         ${
           vehicle
             ? `
         // Light reflected from the road onto lower paintwork and trim.
         reflectedLight.indirectDiffuse+=diffuseColor.rgb*(vec3(.035,.047,.068)+pool*vec3(.139,.085,.048));
         `
             : ''
         }
       }
       ${
         vehicle
           ? ''
           : `
       if(beamPower>.5){
         vec2 forward=beamAxis.zw;
         vec2 right=vec2(-forward.y,forward.x);
         vec2 rel=lampP.xz-beamAxis.xy;
         float depth=dot(rel,forward)-2.13;
         float lateral=dot(rel,right);
         if(depth>.26 && depth<75. && abs(lateral)<.85+depth*.62){
           float height=lampP.y-.66;
           float rangeFade=1.-smoothstep(42.,75.,depth);
           for(int k=0;k<2;k++){
             float side=float(k)*2.-1.;
             float across=lateral-.69*side;
             vec2 uv=.5+(vec2(across,height)/depth+vec2(-side*.044,.017))*.894;
             float profile=texture2D(beamMask,uv).r;
             if(profile>.0001){
               vec2 path=forward*depth+right*across;
               vec3 delta=vec3(path.x,height,path.y);
               IncidentLight head;
               head.visible=true;
               head.direction=mat3(viewMatrix)*normalize(-delta);
               head.color=vec3(.754,.847,1.)*(8980.*profile*rangeFade/max(9.,dot(delta,delta)));
               RE_Direct(head,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
             }
           }
         }
       }`
       }`,
        )
    }
  }
  for (const material of materials) illuminate(material)
  let active: T.Group | undefined
  const fitted = new WeakSet<T.MeshStandardMaterial>()
  controllers.set(scene, (x, z, on, car, headlights) => {
    if (active !== car) {
      active = car
      car.traverse((o) => {
        if (!(o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) || fitted.has(o.material))
          return
        fitted.add(o.material)
        illuminate(o.material, true)
      })
    }
    projectors.value = Number(headlights)
    if (headlights) beamAxis.value.set(x, z, -Math.sin(car.rotation.y), -Math.cos(car.rotation.y))
    lights.group.visible = on
    power.value = Number(on)
    if (!on) return
    if (Math.abs(anchor.x - x) < 54 && Math.abs(anchor.y - z) < 54) return
    anchor.set(Math.round(x), Math.round(z))
    lights.move(anchor.x, anchor.y)
    ctx.clearRect(0, 0, 640, 640)
    ctx.globalCompositeOperation = 'lighter'
    for (const [a, h, b, tx, tz] of heads) {
      const u = a - anchor.x,
        v = b - anchor.y
      if (Math.abs(u) < 345 && Math.abs(v) < 345) {
        ctx.setTransform(tx, tz, -tz, tx, u + 320, v + 320)
        const radius = (20 * h) / 7.4
        ctx.drawImage(stamp, -radius * 0.84, -radius * 1.21, radius * 1.68, radius * 2.42)
      }
    }
    for (const [a, width, b, tx, tz] of storefronts) {
      const x = a - anchor.x + 320,
        z = b - anchor.y + 320
      if (x < -30 || x > 670 || z < -30 || z > 670) continue
      ctx.setTransform(tx, tz, -tz, tx, x, z)
      ctx.drawImage(shop, -width * 0.5 - 1.5, -3.6, width + 3, 9)
    }
    ctx.resetTransform()
    field.needsUpdate = true
  })
  return power
}
