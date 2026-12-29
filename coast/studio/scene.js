import * as T from 'three'
import { HDRLoader } from 'three/examples/jsm/loaders/HDRLoader.js'
export async function loadStreet() {
  const data = await (await fetch('scene.json')).json()
  const camera = new T.PerspectiveCamera(data.fov, window.innerWidth / window.innerHeight, 0.04, 510)
  camera.lookAt(...data.forward)
  const scene = new T.Scene()
  const loader = new T.TextureLoader()
  const cache = new Map()
  for (const item of data.entries) {
    const array = new Float32Array(await (await fetch(item.file)).arrayBuffer())
    const count = array.length / 8
    const pos = new Float32Array(count * 3),
      uv = new Float32Array(count * 2),
      color = new Float32Array(count * 3)
    for (let k = 0; k < count; k++) {
      for (let j = 0; j < 3; j++) {
        pos[k * 3 + j] = array[k * 8 + j]
        color[k * 3 + j] = Math.min(1, Math.max(0, array[k * 8 + 5 + j]))
      }
      uv[k * 2] = array[k * 8 + 3]
      uv[k * 2 + 1] = array[k * 8 + 4]
    }
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.BufferAttribute(pos, 3))
    g.setAttribute('uv', new T.BufferAttribute(uv, 2))
    g.setAttribute('color', new T.BufferAttribute(color, 3))
    g.computeVertexNormals()
    if (item.map && !cache.has(item.map)) {
      const tex = await loader.loadAsync(item.map)
      tex.colorSpace = T.SRGBColorSpace
      tex.wrapS = tex.wrapT = T.RepeatWrapping
      tex.flipY = item.flip
      cache.set(item.map, tex)
    }
    const glazing = item.kind === 'glass',
      asphalt = item.kind === 'road'
    const material = new T.MeshStandardMaterial({
      side: T.DoubleSide,
      vertexColors: true,
      map: cache.get(item.map) ?? null,
      roughness: glazing ? 0.119 : asphalt ? 0.27 : Math.max(0.22, item.roughness),
      metalness: glazing ? 0.52 : item.metalness,
      alphaTest: item.alpha,
    })
    if (glazing) material.color.setHex(0x90a8b8)
    if (item.kind === 'grass') material.color.setRGB(0.58, 1.26, 0.67)
    if (item.kind === 'walk') material.color.setRGB(0.82, 1.02, 1.29)
    if (asphalt) {
      material.color.setRGB(0.65, 0.94, 1.28)
      const side = 512,
        bytes = new Uint8Array(side * side * 4)
      for (let y = 0; y < side; y++)
        for (let x = 0; x < side; x++) {
          const a = (x / side) * 2 * Math.PI,
            b = (y / side) * 2 * Math.PI
          const f =
            Math.sin(a + Math.cos(b * 2)) +
            0.65 * Math.cos(3 * b + Math.sin(2 * a)) +
            0.21 * Math.cos(5 * b + 3 * a) +
            0.14 * Math.sin(9 * a + 4 * b)
          const wet = T.MathUtils.smoothstep(f, -0.43, 0.46)
          const value = Math.floor(255 * (0.12 + 0.47 * wet))
          bytes.set([value, value, value, 255], (x + y * side) * 4)
        }
      const film = new T.DataTexture(bytes, side, side)
      film.repeat.set(0.356, 0.356)
      film.wrapS = film.wrapT = T.RepeatWrapping
      film.magFilter = film.minFilter = T.LinearFilter
      film.needsUpdate = true
      material.roughnessMap = film
      material.roughness = 1
    }
    const mesh = new T.Mesh(g, material)
    mesh.name = item.name
    scene.add(mesh)
  }
  const floor = new T.Mesh(new T.PlaneGeometry(680, 680), new T.MeshStandardMaterial({ color: 0x726f56 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -data.origin[1] - data.datum - 0.3
  scene.add(floor)
  const env = await new HDRLoader().loadAsync('sky.hdr')
  env.mapping = T.EquirectangularReflectionMapping
  const pixels = env.image.data
  let max = 0,
    az = 0
  for (let i = 0; i < pixels.length; i += 4) {
    const high = T.DataUtils.fromHalfFloat(Math.max(pixels[i], pixels[i + 1], pixels[i + 2]))
    if (high > max) {
      max = high
      az = ((i / 4) % env.image.width) / env.image.width
    }
    if (high > 3)
      for (let j = 0; j < 3; j++)
        pixels[i + j] = T.DataUtils.toHalfFloat((T.DataUtils.fromHalfFloat(pixels[i + j]) * 3) / high)
  }
  const sun = new T.DirectionalLight(0xffecd1, 3.55)
  sun.position.fromArray(data.light).multiplyScalar(40)
  // In the low-light study move the emitter off the lens axis.
  if (data.light[1] < 0.25) {
    sun.position.set(24, 27, 32)
    sun.color.set(0xffd69c)
  }
  sun.radius = 0.012
  scene.add(sun, sun.target)
  scene.environment = scene.background = env
  scene.backgroundRotation.y = scene.environmentRotation.y =
    2 * Math.PI * (az - 0.5) - Math.atan2(sun.position.z, sun.position.x)
  scene.environmentIntensity = 1.27
  scene.backgroundIntensity = 0.98
  console.log(
    'Yalı',
    data.entries.length,
    'grup',
    data.entries.reduce((s, v) => s + v.triangles, 0),
    'üçgen',
  )
  return { scene, camera }
}
