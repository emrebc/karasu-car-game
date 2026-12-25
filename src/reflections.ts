import * as T from 'three'

// A second, low-resolution view below the road. Keep opaque city tiles and sky,
// omit the ground layers. Project from the previous capture on slow GPUs.
export function reflections(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  car: T.Group,
) {
  const mirror = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(768, 420, { type: T.HalfFloatType })
  const matrix = new T.Matrix4()
  const wet = { value: 0 }
  const rain = { value: 0 }
  const time = { value: 0 }
  const sun = scene.getObjectByName('Karasu • güneş') as T.DirectionalLight
  const sunDir = { value: new T.Vector3() }
  const asphalt = scene.getObjectByName('Yalı • asfalt') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const floor = scene.children.filter((x) => x instanceof T.Mesh && x.name !== 'Karasu • gök')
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
      sunDir,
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
   uniform vec3 sunDir;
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
    float ground=.063*grit+.038*(tint-.5)+.086*contact.g-.083*contact.b;
    float water=smoothstep(.51,.57,n-ground+.04*rain);
    float film=smoothstep(.23,.62,n+rain*.15);
    float normalRipple=sin(p.x*6.2+p.y*2.2)*.0019;
    if(rain>.01) normalRipple+=.005*sin(length(fract(p*2.)-.5)*48.-time*22.);
    vec4 clip=mirrorPV*vec4(streetP,1.);
    vec2 uv=clip.xy/clip.w*.5+.5;
    vec2 dist=vec2(grit*.006,grit*.062+normalRipple)*mix(1.,.095,water);
    vec2 blur=vec2(.0009,.009)*mix(1.,.089,water);
    vec3 reflection=texture2D(below,uv+dist).rgb*.5+
      .25*(texture2D(below,uv+dist+blur).rgb+texture2D(below,uv+dist-blur).rgb);
    float grazing=pow(clamp(1.-view.y,0.,1.),3.);
    float strength=(.074+.14*film+.48*water)*(.12+.88*grazing);
    vec3 dry=outgoingLight*(.83-.225*film-.21*water);
    // Sun glint follows the reflected view vector, attenuated by occlusion
    // from the same low-resolution mirror used for the scenery.
    vec3 reflected=vec3(-view.x,view.y,-view.z);
    float sunAngle=max(0.,dot(reflected,sunDir));
    float glare=pow(sunAngle,mix(100.,560.,water));
    float visibility=smoothstep(.29,.80,reflection.r)*(1.-.98*rain);
    vec3 glint=vec3(1.,.71,.4)*glare*visibility*(.23+water*1.35);
    outgoingLight=mix(dry,min(reflection,vec3(3.8)),strength)+glint;
   }
   #include <opaque_fragment>
  `,
      )
  }
  const direction = new T.Vector3()
  const probeTarget = new T.WebGLCubeRenderTarget(256, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.2, 165, probeTarget)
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
  function refresh(t: number, cut: boolean) {
    const shadow = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    car.visible = false
    probe.position.copy(car.position)
    probe.position.y = 1.55
    const film = wet.value
    wet.value = 0
    probe.update(renderer, scene)
    wet.value = film
    car.visible = true
    renderer.shadowMap.autoUpdate = shadow
    const old = pm
    pm = env.fromCubemap(probeTarget.texture, spare)
    spare = old
    previous.value = (spare ?? pm).texture
    sampleTime = cut ? -1 : t
    car.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
        if (o.material.envMap === pm!.texture) return
        o.material.envMap = pm!.texture
        o.material.envMapIntensity = o.material.transparent
          ? 1.26
          : o.material.name === 'bodyPaint'
            ? 1.32
            : 1.12
        if (!o.material.userData.probeBlend) {
          const m = o.material
          const compile = m.onBeforeCompile.bind(m)
          const key = m.customProgramCacheKey()
          m.customProgramCacheKey = () => key + '-probe-blend'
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
  return (t: number, quality: number, slow: boolean, active: T.Group) => {
    if (active !== car) {
      car = active
      lastWeather = -1
    }
    time.value = t
    rain.value = sun.intensity < 1 ? 1 : 0
    const changed = sun.intensity !== lastWeather
    lastWeather = sun.intensity
    if (
      changed ||
      probe.position.distanceToSquared(car.position) >
        (quality === 1 ? 6 : quality === 2 || slow ? 28 : 12) ** 2
    ) {
      sunDir.value.copy(sun.position).sub(sun.target.position).normalize()
      refresh(t, changed || probe.position.distanceToSquared(car.position) > 35 ** 2)
    }
    amount.value = T.MathUtils.smoothstep(t - sampleTime, 0, quality === 1 ? 0.125 : 0.19)
    wet.value = quality === 2 ? 0 : 1
    const parked =
      camera.position.distanceToSquared(mirrorOrigin) < 0.00016 &&
      orientation.angleTo(camera.quaternion) < 0.001
    if (!wet.value || (!changed && t - last < (parked ? 0.24 : slow ? 0.048 : 0.021))) return
    last = t
    mirrorOrigin.copy(camera.position)
    orientation.copy(camera.quaternion)
    camera.getWorldDirection(direction)
    direction.y *= -1
    mirror.position.copy(camera.position)
    mirror.position.y *= -1
    mirror.up.set(0, 1, 0)
    mirror.lookAt(direction.add(mirror.position))
    mirror.rotateZ(-camera.rotation.z)
    mirror.aspect = camera.aspect
    mirror.fov = camera.fov + 4
    mirror.far = 160
    mirror.updateProjectionMatrix()
    mirror.updateMatrixWorld()
    matrix.multiplyMatrices(mirror.projectionMatrix, mirror.matrixWorldInverse)
    for (const obj of floor) obj.visible = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
    for (const obj of floor) obj.visible = true
  }
}
