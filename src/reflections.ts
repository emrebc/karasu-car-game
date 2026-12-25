import * as T from 'three'

// A second, low-resolution view below the road. Keep opaque city tiles and sky,
// omit ground layers and the player. Project from the previous capture on slow GPUs.
export function reflections(
  renderer: T.WebGLRenderer,
  scene: T.Scene,
  camera: T.PerspectiveCamera,
  car: T.Group,
) {
  const mirror = new T.PerspectiveCamera()
  const target = new T.WebGLRenderTarget(768, 420, { type: T.HalfFloatType })
  const matrix = new T.Matrix4()
  const wet = { value: 1 }
  const asphalt = scene.getObjectByName('Yalı • asfalt') as T.Mesh<T.BufferGeometry, T.MeshStandardMaterial>
  const floor = scene.children.filter((x) => x instanceof T.Mesh)
  const mat = asphalt.material
  mat.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { below: { value: target.texture }, mirrorPV: { value: matrix }, wet })
    shader.vertexShader =
      'varying vec3 streetP;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nstreetP=position;')
    shader.fragmentShader =
      `
   uniform sampler2D below;
   uniform mat4 mirrorPV;
   uniform float wet;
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
   if(wet>.01){
    vec2 p=streetP.xz;
    float grain=texture2D(map,vMapUv).r-.08;
    float n=.55*smoothNoise(p*.37)+.26*smoothNoise(p*1.3)+.13*smoothNoise(p*3.5)+.06*smoothNoise(p*15.);
    float water=smoothstep(.50,.60,n+grain*.58);
    vec4 clip=mirrorPV*vec4(streetP,1.);
    vec2 uv=clip.xy/clip.w*.5+.5;
    uv+=vec2(grain*.07,grain*.36+sin(p.x*10.)*.001)*mix(1.,.21,water);
    vec3 reflection=texture2D(below,uv).rgb;
    float nv=normalize(cameraPosition-streetP).y;
    float r=mix(.046,.46,water)*pow(1.-max(nv,0.),1.65);
    outgoingLight=mix(outgoingLight,mix(outgoingLight*mix(.81,.48,water),min(reflection,vec3(2.2)),r),wet);
   }
   #include <opaque_fragment>
  `,
      )
  }
  const direction = new T.Vector3()
  const probeTarget = new T.WebGLCubeRenderTarget(128, {
    type: T.HalfFloatType,
    generateMipmaps: true,
    minFilter: T.LinearMipmapLinearFilter,
  })
  const probe = new T.CubeCamera(0.2, 165, probeTarget)
  const env = new T.PMREMGenerator(renderer)
  let last = -100,
    pm: ReturnType<typeof env.fromCubemap> | undefined
  function refresh() {
    const shadow = renderer.shadowMap.autoUpdate
    renderer.shadowMap.autoUpdate = false
    car.visible = false
    probe.position.copy(car.position)
    probe.position.y = 1.55
    probe.update(renderer, scene)
    car.visible = true
    renderer.shadowMap.autoUpdate = shadow
    pm = env.fromCubemap(probeTarget.texture, pm)
    car.traverse((o) => {
      if (o instanceof T.Mesh && o.material instanceof T.MeshStandardMaterial) {
        o.material.envMap = pm!.texture
        o.material.envMapIntensity = 0.88
        o.material.needsUpdate = true
      }
    })
  }
  return (t: number, quality: number, slow: boolean) => {
    if (last < 0 || probe.position.distanceToSquared(car.position) > 95 ** 2) refresh()
    wet.value = quality === 2 ? 0 : 1
    if (!wet.value || t - last < (slow ? 0.053 : 0.021)) return
    last = t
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
    car.visible = false
    for (const obj of floor) obj.visible = false
    renderer.shadowMap.autoUpdate = false
    renderer.setRenderTarget(target)
    renderer.render(scene, mirror)
    renderer.setRenderTarget(null)
    renderer.shadowMap.autoUpdate = true
    car.visible = true
    for (const obj of floor) obj.visible = true
  }
}
