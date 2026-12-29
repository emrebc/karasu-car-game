import { mobileRender } from './mobile-render.ts'
import * as T from 'three'

// A second, low-resolution view below the road. Keep opaque city tiles and sky,
// omit the ground layers. Project from the previous capture on slow GPUs.
export function reflections(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  car: T.Group,
  windows: T.MeshStandardMaterial[] = [],
) {
  const mirror = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(768, 432, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  target.texture.name = 'Yalı • ıslak asfalt yansıması'
  const matrix = new T.Matrix4()
  const wet = { value: 0 }
  const rain = { value: 0 }
  const time = { value: 0 }
  const sun = scene.getObjectByName('Karasu • güneş') as T.DirectionalLight
  const rainLines = scene.getObjectByName('Karasu • yağmur')
  const hidden: T.Object3D[] = []
  const asphalt = scene.getObjectByName('Yalı • asfalt') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const floor = scene.children.filter(
    (x) => (x instanceof T.Mesh && x.name !== 'Karasu • gök') || x === rainLines,
  )
  const mat = asphalt.material
  const contactShadow = mat.onBeforeCompile.bind(mat)
  mat.onBeforeCompile = (shader, r) => {
    contactShadow(shader, r)
    Object.assign(shader.uniforms, {
      below: { value: target.texture },
      mirrorPV: { value: matrix },
      wet,
      time,
      rain,
    })
    shader.vertexShader =
      'varying vec3 streetP;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstreetP=position;')
    shader.fragmentShader =
      `
   uniform sampler2D below;
   uniform mat4 mirrorPV;
   uniform float wet;
   uniform float time;
   uniform float rain;

   varying vec3 streetP;
   float hash2(vec2 q){
     vec3 r=fract(q.xyx*vec3(.1031,.103,.0973));
     r+=dot(r,r.yzx+33.33);
     return fract((r.x+r.y)*r.z);
   }
   float smoothNoise(vec2 p){
     vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
     return mix(mix(hash2(i),hash2(i+vec2(1,0)),f.x),mix(hash2(i+vec2(0,1)),hash2(i+1.),f.x),f.y);
   }
  ` +
      shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        `
   vec2 p=streetP.xz;
   float grit=clamp((diffuseColor.r-.066)*7.,-.45,.5);
   float areaNoise=smoothNoise(p*.365+smoothNoise(p*.46)*.16);
   float tint=smoothNoise(p*.079);
   vec3 view=normalize(cameraPosition-streetP);
   outgoingLight*=mix(vec3(1.03,.996,.96),vec3(.87,.88,.87),.68*tint+.32*areaNoise);
   if(wet>.01){
    // Broken surface film, rain-darkened aggregate and standing water. The
    // same world-space basin controls both reflection strength and blur.
    float n=.54*areaNoise+.30*smoothNoise(p*1.16)+.115*smoothNoise(p*3.52)+.045*smoothNoise(p*12.);
    float ground=.063*grit+.038*(tint-.5)+.086*contact.g-.06*contact.b+.052*gritEdge;
    float water=smoothstep(.51,.57,n-ground+.04*rain);
    float film=smoothstep(.23,.62,n+rain*.15);
    // Project the view-space normal into the mirror. Texture gradients of
    // the wet asphalt break up the image, while puddles level the surface.
    vec4 clip=mirrorPV*vec4(streetP,1.);
    vec2 uv=clip.xy/max(clip.w,.001)*.5+.5;
    vec3 worldN=normalize(normal*mat3(viewMatrix));
    vec2 slope=worldN.xz*mix(.34,.018,water);
    if(rain>.01 && water>.01){
      // World-anchored impacts with different centres and phases.
      vec2 cell=floor(p*2.4);
      float seed=hash2(cell);
      vec2 ring=fract(p*2.4)-.5-(vec2(seed,hash2(cell+13.))-.5)*.33;
      float age=fract(seed*73.+time*1.86);
      float delta=length(ring)-age*.32;
      slope+=ring*.13*cos(delta*106.)*(1.-smoothstep(.015,.104,abs(delta)))
             *water*(1.-age)*smoothstep(.12,.47,view.y);
    }
    vec3 N=normalize(vec3(slope.x,1.,slope.y));
    vec2 perturb=(mirrorPV*vec4(reflect(-view,N)-vec3(-view.x,view.y,-view.z),0.)).xy;
    uv+=perturb*vec2(.16,.29);
    // A stale capture can project outside the mirror just after a camera
    // cut. Fall back to the underlying PBR lobe instead of stretching edges.
    vec2 margin=min(uv,1.-uv);
    float valid=step(.01,clip.w)*smoothstep(.002,.042,min(margin.x,margin.y));
    float rough=mix(clamp(roughnessFactor,.28,.89),.068+.036*rain,water);
    float mip=clamp(rough*6.2+1.15*(1.-view.y)-.87,0.,5.);
    vec3 reflection=textureLod(below,uv,mip).rgb;
    // Schlick air-water Fresnel (IOR 1.333). The HDR mirror already
    // contains the occluded sun, so no second painted highlight is added.
    float cosV=clamp(dot(N,view),0.,1.);
    float F=.02037+.97963*pow(1.-cosV,5.);
    float strength=F*mix(.11+.33*film,.96,water)*(1.-rough*.4);
    vec3 base=outgoingLight*(.90-.25*film-.23*water);
    outgoingLight=mix(base,reflection,strength*valid);
   }
   float glare=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);
   float knee=max(0.,glare-.66);
   outgoingLight*=1.-knee/max(.001,glare)*(1.-1./(1.+.45*knee));
   #include <opaque_fragment>
  `,
      )
  }
  // The raised paving is porous. Reproject the existing road mirror
  // with a rough, broken response. No extra render or depth pass.
  for (const object of floor) {
    if (
      !(object instanceof T.Mesh) ||
      !/^Yalı • (kaldırımlar|patikalar|bordür|sahil yürüyüş yolu|yürüyüş yolu kenarı|sahil meydanı)$/.test(
        object.name,
      )
    )
      continue
    const paving = object.material as T.MeshStandardMaterial
    const before = paving.onBeforeCompile.bind(paving),
      key = paving.customProgramCacheKey()
    paving.customProgramCacheKey = () => key + '-damp-paving'
    paving.onBeforeCompile = (s, r) => {
      before(s, r)
      Object.assign(s.uniforms, {
        pavingImage: { value: target.texture },
        pavingPV: { value: matrix },
        pavingReflection: wet,
        pavingRain: rain,
      })
      s.vertexShader =
        'varying vec3 pavingPoint;\n' +
        s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npavingPoint=position;')
      s.fragmentShader =
        `
        varying vec3 pavingPoint;
        uniform float pavingReflection,pavingRain;
        uniform sampler2D pavingImage;
        uniform mat4 pavingPV;
      ` +
        s.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `
        #include <roughnessmap_fragment>
        // Water collects in low spots between the stone joints.
        float joints=1.-smoothstep(.11,.34,dot(diffuseColor.rgb,vec3(.23,.64,.13)));
        float patchWet=smoothstep(.442,.655,grains.g*.33+deposits*.33+wearMask.g*.34);
        float moisture=surfaceConditions.x*clamp(.31+.62*patchWet+.17*joints,0.,1.);
        diffuseColor.rgb*=1.-moisture*.23;
        // The substrate already receives wet microsurface roughness. Retain
        // the broken stone texture under thin films instead of polishing twice.
        roughnessFactor=mix(roughnessFactor,.66,moisture*.48);
      `,
          )
          .replace(
            '#include <opaque_fragment>',
            `
        if(pavingReflection>.0&&moisture>.01){
          vec3 eye=normalize(cameraPosition-pavingPoint);
          vec3 n=normalize(normal*mat3(viewMatrix));
          vec4 clip=pavingPV*vec4(pavingPoint,1.);
          vec2 uv=clip.xy/max(clip.w,.001)*.5+.5;
          uv+=n.xz*.021+vec2(grains.g-.5,wearMask.b-.5)*.008;
          vec2 margin=min(uv,1.-uv);
          float valid=step(.01,clip.w)*smoothstep(.003,.055,min(margin.x,margin.y));
          float fresnel=.02037+.97963*pow(1.-clamp(dot(eye,n),0.,1.),5.);
          float weight=valid*moisture*fresnel*(.22+.10*pavingRain)*(1.-.52*joints-.36*contact.r);
          vec3 blurred=textureLod(pavingImage,uv,4.42-1.37*moisture).rgb;
          outgoingLight=mix(outgoingLight,blurred,weight);
        }
        #include <opaque_fragment>
      `,
          )
    }
  }
  const direction = new T.Vector3()
  const probeTarget = new T.WebGLCubeRenderTarget(mobileRender ? 128 : 256, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.2, mobileRender ? 90 : 165, probeTarget)
  const env = new T.PMREMGenerator(renderer)
  const mirrorOrigin = new T.Vector3()
  const orientation = new T.Quaternion()
  let lastWeather = -1
  let last = -100,
    pm: ReturnType<typeof env.fromCubemap> | undefined
  // Keep the preceding prefiltered probe for a short dissolve. A sharp
  // swap is especially conspicuous in the chase camera's rear window.
  let spare: typeof pm,
    sampleTime = -1
  const previous = { value: null as T.CubeTexture | null },
    amount = { value: 1 }
  // Fill a cube from a fixed point over several frames. The car keeps the previous
  // filtered texture until the complete cube is ready, including mipmaps.
  let face = 0
  function captureFace() {
    const old = renderer.getRenderTarget()
    const oldFace = renderer.getActiveCubeFace()
    const oldLevel = renderer.getActiveMipmapLevel()
    const texture = probeTarget.texture
    const auto = texture.mipmapsAutoUpdate
    try {
      probe.updateMatrixWorld()
      texture.mipmapsAutoUpdate = face === 5
      renderer.setRenderTarget(probeTarget, face)
      renderer.render(scene, probe.children[face] as T.PerspectiveCamera)
      face = (face + 1) % 6
    } finally {
      texture.mipmapsAutoUpdate = auto
      renderer.setRenderTarget(old, oldFace, oldLevel)
    }
  }
  function refresh(t: number, cut: boolean) {
    const shadow = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    const wasVisible = car.visible
    const wasRaining = rainLines?.visible
    if (rainLines) rainLines.visible = false
    car.visible = false
    if (cut) face = 0
    if (!face) {
      probe.position.copy(car.position)
      probe.position.y = 1.23
    }
    const film = wet.value
    wet.value = 0
    try {
      // The first full capture also configures Three's cube face orientations.
      if (cut || !pm) probe.update(renderer, scene)
      // A moving car needs all six directions, but each one is a full
      // city draw. Publish only the finished cube, never a partial update.
      else captureFace()
    } finally {
      wet.value = film
      car.visible = wasVisible
      if (rainLines) rainLines.visible = !!wasRaining
      renderer.shadowMap.autoUpdate = shadow
    }
    if (face) return
    const old = pm
    pm = env.fromCubemap(probeTarget.texture, spare)
    // Reuse the last completed street capture. No extra views or network requests.
    for (const pane of windows) {
      if (!pane.envMap) pane.needsUpdate = true
      pane.envMap = pm.texture
    }
    spare = old
    previous.value = (spare ?? pm).texture
    sampleTime = cut ? -1 : t
    car.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
        if (o.material.envMap === pm!.texture) return
        o.material.envMap = pm!.texture
        o.material.envMapIntensity = o.material.transparent
          ? o.material.name === 'cabinGlass'
            ? 1.08
            : 1.26
          : o.material.name === 'bodyPaint'
            ? 1.02
            : 1.12
        if (!o.material.userData.probeBlend) {
          const m = o.material
          const compile = m.onBeforeCompile.bind(m)
          const key = m.customProgramCacheKey()
          m.customProgramCacheKey = () =>
            key + '-probe-blend' + (m.name === 'cabinGlass' || m.name === 'bodyPaint' ? '-polished' : '')
          m.onBeforeCompile = (shader, renderer) => {
            compile(shader, renderer)
            shader.uniforms.prevProbe = previous
            shader.uniforms.probeMix = amount
            const ibl = T.ShaderChunk.envmap_physical_pars_fragment.replaceAll(
              'textureLod( envMap,',
              'probeLod(',
            )
            shader.fragmentShader = shader.fragmentShader.replace(
              '#include <envmap_physical_pars_fragment>',
              `
              #ifdef USE_ENVMAP
                uniform samplerCube prevProbe;
                uniform float probeMix;
                vec4 probeLod(vec3 d,float mip){
                  ${m.name === 'cabinGlass' || m.name === 'bodyPaint' ? 'mip*=mix(.67,1.,smoothstep(1.,3.,mip));' : ''}
                  vec4 next=textureLod(envMap,d,mip);
                  if(probeMix>=1.)return next;
                  return mix(textureLod(prevProbe,d,mip),next,probeMix);
                }
              #endif
            ` + ibl,
            )
          }
          m.userData.probeBlend = true
        }
        if (o.material.name === 'bodyPaint' && !o.material.userData.shadowOffset) {
          // On mirrored panels with two-sided materials the normal can
          // point into the shell. Always bias the receiver toward the sun.
          const material = o.material
          const before = material.onBeforeCompile.bind(material)
          const key = material.customProgramCacheKey()
          material.customProgramCacheKey = () => key + '-car-receiver'
          material.onBeforeCompile = (shader, renderer) => {
            before(shader, renderer)
            shader.vertexShader = shader.vertexShader.replace(
              '#include <shadowmap_vertex>',
              T.ShaderChunk.shadowmap_vertex.replace(
                'vec4 shadowWorldPosition;',
                `
              #if defined(USE_SHADOWMAP) && NUM_DIR_LIGHT_SHADOWS > 0
                vec3 biasAxis=vec3(directionalShadowMatrix[0][0].z,directionalShadowMatrix[0][1].z,directionalShadowMatrix[0][2].z);
                if(dot(shadowWorldNormal,biasAxis)>0.)shadowWorldNormal*=-1.;
                // Compensate for the shadow filter footprint on sloping paint.
                float facing=dot(shadowWorldNormal,normalize(biasAxis));
                shadowWorldNormal*=1.+2.5*sqrt(max(0.,1.-facing*facing));
              #endif
              vec4 shadowWorldPosition;`,
              ),
            )
          }
          material.userData.shadowOffset = true
        }
        if (!spare) o.material.needsUpdate = true
      }
    })
  }
  let lastQuality = -1
  return (
    t: number,
    quality: number,
    active: T.Group,
    wetWeather = quality !== 2,
    rear?: () => void,
  ) => {
    if (active !== car) {
      car = active
      lastWeather = -1
    }
    time.value = t
    rain.value = rainLines?.visible ? 1 : 0
    const changed = sun.intensity !== lastWeather
    const mirrored = wetWeather && quality !== 2
    const levelChange = lastQuality !== quality
    lastQuality = quality
    lastWeather = sun.intensity
    const dx = probe.position.x - car.position.x,
      dz = probe.position.z - car.position.z
    const distance2 = dx * dx + dz * dz
    const spacing = mobileRender ? 21 : quality === 2 ? 24 : quality === 1 ? 5 : 10
    const cutProbe = changed || distance2 > (mobileRender ? 65 : 35) ** 2
    const capturing = cutProbe || face !== 0 || distance2 > spacing ** 2
    if (capturing) refresh(t, cutProbe)
    amount.value = T.MathUtils.smoothstep(t - sampleTime, 0, quality === 1 ? 0.125 : 0.19)
    // The wet-road projector is calibrated to the main camera only.
    wet.value = 0
    rear?.()
    wet.value = mirrored ? 1 : 0
    const parked =
      camera.position.distanceToSquared(mirrorOrigin) < 0.00016 &&
      orientation.angleTo(camera.quaternion) < 0.001
    if (!mirrored) return
    // The road shader projects world positions using the saved camera.
    // Reuse it briefly on straight runs. Always refresh on cuts and turns.
    const cut =
      orientation.angleTo(camera.quaternion) > 0.075 ||
      mirrorOrigin.distanceToSquared(camera.position) > (mobileRender ? 4 : 16) ||
      Math.abs(mirror.aspect - camera.aspect) > 0.001 ||
      Math.abs(mirror.fov - camera.fov - 4) > 1
    const interval = mobileRender ? 0.075 : 0.05
    if (!cut && !changed && !levelChange) {
      if (t - last < (parked ? 0.24 : interval)) return
      if (mobileRender && capturing && t - last < 0.16) return
      // Do not put the planar pass on the PMREM convolution frame.
      if (capturing && !face && t - last < 0.065) return
    }
    if (cut || levelChange) {
      const longEdge = mobileRender ? 448 : quality === 1 ? 1024 : 704
      const width = Math.round(longEdge * Math.min(1, camera.aspect))
      target.setSize(Math.max(1, width), Math.max(1, Math.round(width / camera.aspect)))
    }
    last = t
    mirrorOrigin.copy(camera.position)
    orientation.copy(camera.quaternion)
    camera.getWorldDirection(direction)
    direction.y *= -1
    mirror.position.copy(camera.position)
    mirror.position.y *= -1
    mirror.up.set(0, 1, 0).applyQuaternion(camera.quaternion)
    mirror.up.x *= -1
    mirror.up.z *= -1
    mirror.lookAt(direction.add(mirror.position))
    mirror.aspect = camera.aspect
    mirror.fov = camera.fov + 4
    mirror.far = mobileRender ? 100 : 160
    mirror.updateProjectionMatrix()
    mirror.updateMatrixWorld()
    matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    const previousTarget = renderer.getRenderTarget()
    const shadowUpdate = renderer.shadowMap.autoUpdate
    for (const obj of floor)
      if (obj.visible) {
        hidden.push(obj)
        obj.visible = false
      }
    renderer.shadowMap.autoUpdate = false
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene, mirror)
    } finally {
      renderer.setRenderTarget(previousTarget)
      renderer.shadowMap.autoUpdate = shadowUpdate
      for (const obj of hidden) obj.visible = true
      hidden.length = 0
    }
  }
}
