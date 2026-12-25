import * as T from 'three'

// A low autumn sun just breaking through the clouds. Preserve the HDR source
// for IBL, but use a lower contrast panorama and a weather-dependent solar
// disc for the visible sky. This renders at far depth in each camera.
export function atmosphere(scene: T.Scene, hdr: T.DataTexture) {
  const axis = new T.Vector3()
  const fog = new T.FogExp2(0xdecdb8, 0.005)
  scene.fog = fog
  const sky = new T.ShaderMaterial({
    depthWrite: false,
    side: T.BackSide,
    uniforms: {
      panorama: { value: hdr },
      sunDir: { value: axis },
      skyTone: { value: new T.Vector3() },
      cloudCover: { value: 0 },
    },
    vertexShader: `
    varying vec3 direction;
    void main(){
      direction=position;
      gl_Position=(projectionMatrix*vec4(mat3(viewMatrix)*position,1.)).xyww;
    }`,
    fragmentShader: `
    uniform sampler2D panorama;
    uniform vec3 sunDir;
    uniform vec3 skyTone;
    uniform float cloudCover;
    varying vec3 direction;
    void main() {
      vec3 d=normalize(direction);
      float cosine=dot(d,sunDir);
      // Raise distant cloud banks and hide the land in the environment map.
      vec2 coord=vec2(fract(.50+atan(d.z,d.x)*.15915494+.22282), .51+.33*asin(clamp(d.y+.06,0.,1.)));
      vec3 hdr=min(vec3(1.38),texture2D(panorama,coord).rgb);
      float lum=dot(hdr,vec3(.2126,.7152,.0722));
      vec3 cloud=mix(hdr,vec3(lum)*vec3(.99,1.,1.025),cloudCover);
      float halo=pow(max(cosine,0.),8.);
      float glare=pow(max(cosine,0.),65.);
      float shine=pow(max(cosine,0.),780.);
      vec3 sunlight=vec3(1.,.71,.439)*(1.-cloudCover*.91);
      vec3 base=cloud*skyTone;
      base=mix(base,vec3(.74,.76,.78)*skyTone,(1.-smoothstep(-.02,.17,d.y))*.8);
      float windowThroughClouds=1.-smoothstep(.64,.94,cloudCover);
      base+=sunlight*(halo*.57+glare*.95+windowThroughClouds*(shine*2.1+smoothstep(.99990,.999986,cosine)*9.));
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
  sun.shadow.mapSize.set(2048, 2048)
  // A fixed basis anchored in light space. Translating by whole texels
  // prevents shimmering as lane markings and tree shadows pass the camera.
  const extent = 46
  const step = (extent * 2) / 2048
  Object.assign(sun.shadow.camera, {
    left: -extent,
    right: extent,
    bottom: -extent,
    top: extent,
    near: 1,
    far: 300,
  })
  sun.shadow.normalBias = 0.024
  sun.shadow.bias = -0.0001
  sun.shadow.radius = 1.45
  const hemisphere = new T.HemisphereLight(0xd7e8ff, 0xd3b694, 0.66)
  scene.add(sun, sun.target, hemisphere)
  const across = new T.Vector3(),
    vertical = new T.Vector3()
  let lastWeather = -1
  function update(x: number, z: number, weather: number) {
    if (weather !== lastWeather) {
      lastWeather = weather
      const rain = weather === 2,
        clear = weather === 1
      axis.set(-95, clear ? 75 : 25, clear ? -56 : -65).normalize()
      across.set(axis.z, 0, -axis.x).normalize()
      vertical.crossVectors(axis, across)
      sun.color.setHex(clear ? 0xfff0d8 : rain ? 0xe7f0ff : 0xffdfaa)
      sun.intensity = rain ? 0.56 : clear ? 3.65 : 3.85
      scene.environmentIntensity = clear ? 0.42 : rain ? 0.33 : 0.38
      hemisphere.intensity = clear ? 0.74 : rain ? 0.76 : 0.68
      fog.color.setHex(clear ? 0xb8cbd9 : rain ? 0xa4b0b7 : 0xe1d7c8)
      fog.density = clear ? 0.0038 : rain ? 0.0082 : 0.00585
      sky.uniforms.skyTone.value.setScalar(clear ? 0.92 : rain ? 0.49 : 0.74)
      sky.uniforms.cloudCover.value = clear ? 0.11 : rain ? 0.99 : 0.54
    }
    const target = sun.target.position.set(x, 0, z)
    const u = target.dot(across),
      v = target.dot(vertical)
    target.addScaledVector(across, Math.round(u / step) * step - u)
    target.addScaledVector(vertical, Math.round(v / step) * step - v)
    sun.position.copy(target).addScaledVector(axis, 147)
  }
  return { update, axis }
}
