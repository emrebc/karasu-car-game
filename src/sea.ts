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
  scene.environmentRotation.y = 1.4
  const sky = atmosphere(scene, hdr)
  const shape = new T.Shape(coast.map(([x, z]) => new T.Vector2(x, -z)))
  shape.lineTo(4400, 4400)
  shape.lineTo(-4400, 4400)
  shape.closePath()
  const material = new T.ShaderMaterial({
    uniforms: { t: { value: 0 }, sunDir: { value: sky.axis }, rain: { value: 0 } },
    side: T.DoubleSide,
    vertexShader: `varying vec3 p;
 void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
    fragmentShader: `varying vec3 p;uniform float t;uniform vec3 sunDir;uniform float rain;
 float wave(vec2 p){
 float f=0.;mat2 m=mat2(.82,.57,-.57,.82);
 for(int i=1;i<6;i++){f+=sin(p.x+sin(p.y-t*.6)+t*float(i)*.68)*cos(p.y*.57+t*.74)/float(i);p=m*p*1.81;}return f;
 }
 void main(){
 vec3 e=normalize(cameraPosition-p);float d=distance(p,cameraPosition);
 vec2 q=p.xz*vec2(1.7,3.);
 float h=wave(q);vec3 n=normalize(vec3(.11*wave(q+2.),1.,.18*h));
 float fresnel=pow(1.-clamp(dot(e,n),0.,1.),4.);
 vec3 r=reflect(-e,n);
 vec3 c=mix(vec3(.018,.133,.127),vec3(.21,.38,.455),fresnel*.81)+h*.011;
 c+=vec3(4.,2.7,1.6)*pow(max(0.,dot(r,sunDir)),208.)*(1.-.92*rain);
 c=mix(c,vec3(.556,.637,.68),smoothstep(160.,910.,d)*.9);
 gl_FragColor=vec4(c,1.);
 #include <tonemapping_fragment>
 #include <colorspace_fragment>
 }`,
  })
  const sea = new T.Mesh(new T.ShapeGeometry(shape), material)
  sea.rotation.x = -Math.PI / 2
  sea.position.y = -0.008
  scene.add(sea)
  const boats: T.Object3D[] = []
  for (let i = 1; i < coast.length - 1; i += 3) {
    const [x, z] = coast[i]
    if (boats.some((b) => Math.abs(x - b.position.x) < 142)) continue
    const b = boat.scene.clone()
    b.position.set(x, -0.1, z - 130 - 50 * Math.cos(i))
    b.rotation.y = i * 3.7
    scene.add(b)
    boats.push(b)
  }
  const drops = new Float32Array(1300 * 6)
  const rainGeometry = new T.BufferGeometry()
  const lines = new T.BufferAttribute(drops, 3).setUsage(T.DynamicDrawUsage)
  rainGeometry.setAttribute('position', lines)
  const rain = new T.LineSegments(
    rainGeometry,
    new T.LineBasicMaterial({ color: 0xc5d9e9, transparent: true, opacity: 0.23, depthWrite: false }),
  )
  rain.frustumCulled = false
  scene.add(rain)

  return (x: number, z: number, t: number, weather: number) => {
    rain.visible = weather === 2
    sky.update(x, z, weather)
    material.uniforms.rain.value = rain.visible ? 1 : 0
    if (rain.visible) {
      const ox = Math.floor(x / 5) * 5,
        oz = Math.floor(z / 5) * 5
      for (let i = 0; i < drops.length; i += 6) {
        const h = 14 - ((i * 5.148 + t * (11 + (i % 7))) % 14)
        const u = ox + ((i * 3.9031) % 36) - 18 + h * 0.14,
          v = oz + ((i * 3.12931) % 36) - 18
        drops[i] = u
        drops[i + 1] = h
        drops[i + 2] = v
        drops[i + 3] = u - 0.05
        drops[i + 4] = h - 0.36
        drops[i + 5] = v
      }
      lines.needsUpdate = true
    }
    material.uniforms.t.value = t
    boats.forEach((b, i) => {
      b.rotation.z = 0.06 * Math.sin(t + i)
      b.position.y = 0.09 * Math.sin(t * 1.3 + i) - 0.13
    })
  }
}
