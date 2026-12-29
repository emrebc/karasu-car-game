import * as T from 'three'
import { PrecomputedTexturesLoader, SkyMaterial } from '@takram/three-atmosphere'
import settings from '../light.json'
window.bake = async () => {
  const r = new T.WebGLRenderer()
  const lut = await new PrecomputedTexturesLoader({
    format: 'binary',
    higherOrderScattering: false,
  }).loadAsync('/atm')
  const mat = new SkyMaterial({ ...lut, sun: false, moon: false, ground: false, depthTest: false })
  // The medium is spherical. At the equator +X is zenith. Sample only one
  // half of the hemisphere about the solar meridian by symmetry.
  mat.vertexShader = mat.vertexShader.replace(
    'getCameraRay(origin, direction);',
    `
    origin=cameraPosition;
    float elevation=vUv.y*vUv.y*1.570796327;
    float az=vUv.x*3.141592654;
    direction=vec3(sin(elevation),cos(elevation)*cos(az),cos(elevation)*sin(az));`,
  )
  const cam = new T.PerspectiveCamera()
  cam.position.set(6378141, 0, 0)
  const scene = new T.Scene(),
    plane = new T.Mesh(new T.PlaneGeometry(2, 2, 96, 64), mat)
  plane.frustumCulled = false
  scene.add(plane)
  const w = 128,
    h = 64
  const target = new T.WebGLRenderTarget(w, h, { type: T.FloatType })
  const raw = new Float32Array(w * h * 4)
  const result = []
  for (const light of settings.slice(0, 3)) {
    const e = (light.sunElevationDeg * Math.PI) / 180
    mat.sunDirection.set(Math.sin(e), Math.cos(e), 0)
    r.setRenderTarget(target)
    r.render(scene, cam)
    r.readRenderTargetPixels(target, 0, 0, w, h, raw)
    const rgb = raw.filter((v, i) => i % 4 !== 3)
    const zenith = rgb.slice(-3)
    if (!(zenith[2] > 0) || rgb.some((v) => !isFinite(v))) throw Error('Atmosfer hesaplanamadı')
    console.log(light.nameEn, JSON.stringify([Array.from(zenith), Math.max(...rgb)]))
    // Encode the linear spectral result in sqrt space, with headroom for Mie peaks.
    const gain = (light === settings[0] ? 0.29 : 0.73) / zenith[2]
    result.push(
      Uint8Array.from(raw, (v, i) =>
        i % 4 === 3 ? 255 : Math.min(255, Math.round(Math.sqrt(Math.max(v * gain, 0)) * 96)),
      ).toBase64(),
    )
  }
  return result
}
