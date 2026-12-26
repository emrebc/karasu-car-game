import { mobileRender } from './mobile-render'
import * as T from 'three'

// sky.hdr contains the solar disc at ~65,504 radiance. The directional
// light already accounts for it (including its shadow). Keep the chroma of
// the cloud highlights but remove that duplicate emitter before PMREM.
function separateSun(hdr: T.DataTexture) {
  const { data, width, height } = hdr.image
  if (!(data instanceof Uint16Array) || hdr.type !== T.HalfFloatType) return 0
  const threshold = T.DataUtils.toHalfFloat(3)
  let peak = 0,
    solarColumn = 0
  for (let i = 0; i < width * height * 2; i += 4) {
    const max = Math.max(data[i], data[i + 1], data[i + 2])
    if (max <= threshold) continue
    if (max > peak) {
      peak = max
      solarColumn = (i / 4) % width
    }
    const scale = 3 / T.DataUtils.fromHalfFloat(max)
    for (let j = i; j < i + 3; j++)
      data[j] = T.DataUtils.toHalfFloat(T.DataUtils.fromHalfFloat(data[j]) * scale)
  }
  hdr.needsUpdate = true
  return ((solarColumn + 0.5) / width - 0.5) * 2 * Math.PI
}

// A single panorama and horizon shared by the visible sky, local probes
// and the sea. Directional light is added separately to the water shader.
export const skyRadiance = `
  uniform sampler2D panorama;
  uniform vec3 sunDir;
  uniform vec3 skyTone;
  uniform vec3 horizonTint;
  uniform float cloudCover;
  uniform float skyYaw;
  uniform float nightSky;
  vec3 skyColour(vec3 d){
    vec2 coord = vec2(fract(.5+(atan(d.z,d.x)+skyYaw)*.15915494),
                      .5+.31830989*asin(clamp(d.y,0.,1.)));
    vec3 cloud=texture2D(panorama,coord).rgb;
    float lum=dot(cloud,vec3(.2126,.7152,.0722));
    cloud=mix(cloud,vec3(lum)*vec3(.946,.993,1.065),cloudCover);
    // Exponential air path length, with extra mist over the water in rain.
    float path=mix(.006,.033,cloudCover*cloudCover);
    float transmit=exp(-path/(max(d.y,0.)+.003));
    vec3 base=mix(horizonTint,cloud*skyTone,transmit);
    float mu=clamp(dot(d,sunDir),0.,1.);
    float forwardLobe=.016/pow(1.46-1.36*mu,1.5);
    if(nightSky>.5){
      float glow=pow(mu,64.)*.055+pow(mu,768.)*.31;
      return base+vec3(.5,.69,1.)*glow*(1.-cloudCover);
    }
    return base+vec3(1.,.795,.557)*forwardLobe*(1.-.95*cloudCover);
  }
`
export function atmosphere(scene: T.Scene, hdr: T.DataTexture) {
  const axis = new T.Vector3()
  const fog = new T.FogExp2(0xdecdb8, 0.005)
  scene.fog = fog
  const solarAzimuth = separateSun(hdr)
  const skyUniforms = {
    panorama: { value: hdr },
    sunDir: { value: axis },
    nightSky: { value: 0 },
    skyTone: { value: new T.Vector3() },
    cloudCover: { value: 0 },
    skyYaw: { value: 0 },
    horizonTint: { value: fog.color },
  }
  const sky = new T.ShaderMaterial({
    depthWrite: false,
    side: T.BackSide,
    uniforms: skyUniforms,
    vertexShader: `
    varying vec3 direction;
    void main(){
      direction=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
    fragmentShader:
      skyRadiance +
      `
    varying vec3 direction;
    void main() {
      vec3 d=normalize(direction);
      float cosine=clamp(dot(d,sunDir),0.,1.);
      float glare=pow(cosine,65.);
      float shine=pow(cosine,780.);
      vec3 sunlight=mix(vec3(1.,.945,.84),vec3(1.,.69,.412),smoothstep(.15,.62,cloudCover));
      float windowThroughClouds=1.-smoothstep(.63,.97,cloudCover);
      float disc=smoothstep(.99997,.999997,cosine);
      vec3 base=skyColour(d)+sunlight*windowThroughClouds*(glare*.85+shine*1.85+disc*12.);
      if(nightSky>.5){
        float moon=smoothstep(.99990,.99994,cosine);
        base=skyColour(d)+moon*windowThroughClouds*vec3(4.4,5.1,6.2);
      }
      gl_FragColor=vec4(base,1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`,
  })
  const dome = new T.Mesh(new T.BoxGeometry(2, 2, 2), sky)
  dome.name = 'Karasu • gök'
  dome.renderOrder = 1000
  dome.frustumCulled = false
  scene.add(dome)
  const sun = new T.DirectionalLight()
  sun.name = 'Karasu • güneş'
  sun.castShadow = true
  const size = mobileRender ? 1024 : 2048
  sun.shadow.mapSize.set(size, size)
  // A fixed basis anchored in light space. Translating by whole texels
  // prevents shimmering as lane markings and tree shadows pass the camera.
  const extent = mobileRender ? 32 : 44
  const step = (extent * 2) / size
  Object.assign(sun.shadow.camera, {
    left: -extent,
    right: extent,
    bottom: -extent,
    top: extent,
    near: 1,
    far: 300,
  })
  sun.shadow.normalBias = 0.019
  sun.shadow.bias = -0.000062
  sun.shadow.radius = 1.45
  const hemisphere = new T.HemisphereLight(0xd7e8ff, 0xd3b694, 0.66)
  scene.add(sun, sun.target, hemisphere)
  const across = new T.Vector3(),
    vertical = new T.Vector3()
  let lastWeather = -1
  function update(x: number, z: number, weather: number, night: boolean) {
    const preset = weather + (night ? 3 : 0)
    if (preset !== lastWeather) {
      lastWeather = preset
      const rain = weather === 2,
        clear = weather === 1
      skyUniforms.nightSky.value = Number(night)
      axis.set(-95, clear ? 75 : 25, night || clear ? -56 : -65).normalize()
      scene.environmentRotation.y = solarAzimuth - Math.atan2(axis.z, axis.x)
      skyUniforms.skyYaw.value = scene.environmentRotation.y
      across.set(axis.z, 0, -axis.x).normalize()
      vertical.crossVectors(axis, across)
      sun.color.setHex(clear ? 0xfff0d8 : rain ? 0xe7f0ff : 0xffdfaa)
      sun.intensity = rain ? 0.56 : clear ? 3.65 : 3.85
      sun.shadow.radius = clear ? 1.26 : rain ? 2.8 : 1.7
      scene.environmentIntensity = clear ? 0.88 : rain ? 0.51 : 0.73
      hemisphere.intensity = clear ? 0.44 : rain ? 0.49 : 0.4
      fog.color.setHex(clear ? 0xadc6de : rain ? 0x96a9ba : 0xd8cfbd)
      fog.density = clear ? 0.00105 : rain ? 0.00385 : 0.00165
      skyUniforms.skyTone.value.set(
        clear ? 0.98 : rain ? 0.46 : 0.96,
        clear ? 1.05 : rain ? 0.52 : 0.877,
        clear ? 1.16 : rain ? 0.59 : 0.79,
      )
      skyUniforms.cloudCover.value = clear ? 0.11 : rain ? 0.99 : 0.54
      if (night) {
        sun.color.setHex(0x97bfff)
        sun.intensity = rain ? 0.052 : 0.136
        sun.shadow.radius = 2.1
        scene.environmentIntensity = 0.074
        hemisphere.intensity = 0.087
        fog.color.setHex(0x1b2b40)
        fog.density = rain ? 0.0048 : clear ? 0.0019 : 0.00275
        skyUniforms.skyTone.value.set(0.007, 0.016, 0.045)
      }
    }
    const target = sun.target.position.set(x, 0, z)
    const u = target.dot(across),
      v = target.dot(vertical)
    target.addScaledVector(across, Math.round(u / step) * step - u)
    target.addScaledVector(vertical, Math.round(v / step) * step - v)
    sun.position.copy(target).addScaledVector(axis, 147)
  }
  return { update, skyUniforms }
}
