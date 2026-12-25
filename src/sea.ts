import { shoreline, windField, seaFragment, tidalSand, dunes } from './surf'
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
    uniforms: {
      clockSea: { value: 0 },
      sunDir: { value: sky.axis },
      storm: { value: 0 },
      panorama: { value: hdr },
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
    material.uniforms.storm.value = rain.visible ? 1 : 0
    if (rain.visible) {
      // Keep falling streaks in world space. Only wrap particles leaving
      // the 36 m window; crossing a grid boundary must not move the rain.
      const wrap = (p: number) => p - 36 * Math.floor(p / 36 + 0.5)
      for (let i = 0; i < drops.length; i += 6) {
        const h = 14 - ((i * 5.148 + t * (11 + (i % 7))) % 14)
        const u = x + wrap(i * 3.9031 - x + h * 0.14),
          v = z + wrap(i * 3.12931 - z)
        drops[i] = u
        drops[i + 1] = h
        drops[i + 2] = v
        drops[i + 3] = u - 0.05
        drops[i + 4] = h - 0.36
        drops[i + 5] = v
      }
      lines.needsUpdate = true
    }
    material.uniforms.clockSea.value = t
    boats.forEach((b, i) => {
      b.rotation.z = 0.06 * Math.sin(t + i)
      b.position.y = 0.09 * Math.sin(t * 1.3 + i) - 0.13
    })
  }
}
