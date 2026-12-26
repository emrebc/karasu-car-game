import { shoreline, windField, seaFragment, tidalSand, dunes } from './surf'
import { updateNight } from './night'
import { atmosphere } from './atmosphere'
import { asset } from './asset'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js'
export async function skyAndSea(scene: T.Scene, coast: [number, number][]) {
  const [hdr, boat] = await Promise.all([
    new HDRLoader().loadAsync(asset('sky.hdr')),
    new GLTFLoader().loadAsync(asset('sail.glb')),
  ])
  hdr.mapping = T.EquirectangularReflectionMapping
  scene.environment = hdr
  hdr.wrapS = T.RepeatWrapping
  const sky = atmosphere(scene, hdr)
  const shape = new T.Shape(coast.map(([x, z]) => new T.Vector2(x, -z)))
  shape.lineTo(4400, 4400)
  shape.lineTo(-4400, 4400)
  shape.closePath()
  const material = new T.ShaderMaterial({
    uniforms: {
      clockSea: { value: 0 },
      ...sky.skyUniforms,
      nightSurf: sky.skyUniforms.nightSky,
      storm: { value: 0 },
      shoreline: { value: shoreline(coast) },
      wind: { value: windField() },
    },
    side: T.DoubleSide,
    vertexShader: `varying vec3 p;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: seaFragment,
  })
  tidalSand(scene, material)
  dunes(scene, material)
  const sea = new T.Mesh(new T.ShapeGeometry(shape), material)
  sea.rotation.x = -Math.PI / 2
  sea.position.y = -0.008
  scene.add(sea)
  const boats: T.Object3D[] = []
  for (let i = 1; i < coast.length - 1; i += 3) {
    const [x, z] = coast[i]
    if (boats.some((b) => Math.abs(x - b.position.x) < 375)) continue
    const b = boat.scene.clone()
    b.position.set(x, -0.1, z - 196 - 85 * Math.cos(i))
    b.rotation.y = i * 3.7
    scene.add(b)
    boats.push(b)
  }
  // Seed pairs stay resident on the GPU. Both endpoints wrap together in a
  // camera-centred volume, so advancing along the road never tears a streak.
  const drops = new Float32Array(9500 * 6)
  let seed = 19721
  const sample = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  for (let i = 0; i < drops.length; i += 6) {
    drops[i] = drops[i + 3] = sample()
    drops[i + 1] = drops[i + 4] = sample()
    drops[i + 2] = drops[i + 5] = sample()
  }
  const rainGeometry = new T.BufferGeometry()
  rainGeometry.setAttribute('position', new T.BufferAttribute(drops, 3))
  const rain = new T.LineSegments(
    rainGeometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { elapsed: material.uniforms.clockSea, horizonTint: sky.skyUniforms.horizonTint },
      vertexShader: `
        uniform float elapsed;
        varying float opacity;
        void main() {
          float tip=float(gl_VertexID%2);
          float size=fract(dot(position,vec3(13.87,37.29,29.07)));
          float speed=mix(6.3,11.7,size);
          float y=14.*fract(position.y-elapsed*speed/14.);
          float dy=min(y,tip*speed*.042);
          vec2 gust=vec2(-1.65,.42)+vec2(.74,.65)*sin(elapsed*.72);
          vec2 base=position.xz*42.+vec2(-1.65,.42)*elapsed;
          vec2 offset=mod(base-cameraPosition.xz+21.,42.)-21.;
          vec3 point=vec3(offset.x,y-dy,offset.y);
          point.xz+=cameraPosition.xz+gust*(dy-.14*(y-7.))/speed;
          vec4 mv=viewMatrix*vec4(point,1.);
          float fade=smoothstep(.55,2.2,-mv.z)*(1.-smoothstep(13.,20.4,length(offset)));
          opacity=fade*mix(.23,.56,size)*mix(.35,1.,tip);
          gl_Position=projectionMatrix*mv;
        }`,
      fragmentShader: `
        varying float opacity;
        uniform vec3 horizonTint;
        void main(){
          gl_FragColor=vec4(max(horizonTint*2.2,vec3(.38,.49,.63)),opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  )
  rain.name = 'Karasu • yağmur'
  rain.frustumCulled = false
  scene.add(rain)

  return (x: number, z: number, t: number, weather: number, car: T.Group, headlights: boolean, night: boolean) => {
    updateNight(scene, x, z, night, car, headlights)
    rain.visible = weather === 2
    sky.update(x, z, weather, night)
    material.uniforms.storm.value = rain.visible ? 1 : 0
    material.uniforms.clockSea.value = t
    boats.forEach((b, i) => {
      b.rotation.z = 0.06 * Math.sin(t + i)
      b.position.y = 0.09 * Math.sin(t * 1.3 + i) - 0.13
    })
  }
}
