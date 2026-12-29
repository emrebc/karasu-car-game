import * as T from 'three'
import { N8AOPostPass } from 'n8ao'
import data from './data.json'
import { finishGround } from './surfaces'
import type { Building, Road } from '../src/world'
import { addArchitecture } from './architecture'
export { gardenLights } from './garden'
import { addGarden } from './garden'
export { finishWalls } from './surfaces'
export { finishGlass } from './windows'

function metric<T extends { points: number[][] }>(record: T) {
  return {
    ...record,
    points: record.points.map((p) => {
      if (p.length !== 2 || !p.every(Number.isFinite)) throw Error('Geçersiz harita köşesi')
      return [p[0], p[1]] as [number, number]
    }),
  }
}
const structures: Building[] = data.buildings.map(metric)
export const pilotIds = new Set(data.buildings.map((b) => b.id))
let roads: Road[]
export function joinPilot(world: { buildings: Building[]; roads: Road[] }) {
  // Only the joined and anchored OpenCities rows may enter this study.
  for (const [current, records, expected] of [
    [world.buildings, structures, 31],
    [world.roads, data.roads.map(metric), 2],
  ] as const) {
    if (records.length !== expected) throw Error('Eksik OpenCities kaydı')
    for (const row of records) {
      const index = current.findIndex((a) => a.id === row.id)
      if (index < 0 || JSON.stringify(current[index].points) !== JSON.stringify(row.points))
        throw new Error('Konumsal eşleşme değişmiş ' + row.id)
      Object.assign(current[index], row)
    }
  }
  roads = world.roads
}
const target = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, depthBuffer: false })
let ao: N8AOPostPass, gpu: T.WebGLRenderer, scene: T.Scene, sky: T.DirectionalLight
let illuminate: (night: boolean) => void
export function install(s: T.Scene, c: T.PerspectiveCamera, r: T.WebGLRenderer, district = false) {
  scene = s
  gpu = r
  r.debug.onShaderError = (gl, p, v, f) => {
    const fs = gl.getShaderSource(f) || ''
    console.error(
      gl.getProgramInfoLog(p),
      gl.getShaderInfoLog(v),
      gl.getShaderInfoLog(f),
      fs.match(/uniform [^;]*sampler[^;]*;/g)?.join('/'),
    )
  }
  const details = new T.Group()
  details.name = district ? '66 Evler • ortak bahçe' : '184. Sokak • mimari önizleme'
  s.add(details)
  if (!district) addArchitecture(details, structures, roads)
  illuminate = addGarden(details)
  finishGround(s, district)
  sky = s.getObjectByName('Karasu • güneş') as T.DirectionalLight
  sky.shadow.mapSize.setScalar(Math.min(4096, r.capabilities.maxTextureSize))
  sky.shadow.normalBias = 0.012
  ao = new N8AOPostPass(s, c, 1, 1)
  Object.assign(ao.configuration, {
    aoSamples: district ? 14 : 24,
    aoRadius: 1.36,
    distanceFalloff: 0.82,
    intensity: 3.25,
    denoiseSamples: 12,
    denoiseRadius: 6,
    halfRes: district,
    gammaCorrection: false,
    color: new T.Color(0x1d1820),
  })
  if (!district) console.log('184: OpenCities', data.revision, pilotIds.size, 'yapı')
  return details
}
export function contact184(input: T.WebGLRenderTarget) {
  if (target.width !== input.width || target.height !== input.height) {
    target.setSize(input.width, input.height)
    ao.setSize(input.width, input.height)
  }
  ao.setDepthTexture(input.depthTexture!)
  ao.render(gpu, input, target)
  return target.texture
}
let active = -1
export function relight(weather: number, night: boolean) {
  const next = weather + (night ? 3 : 0)
  if (active === next) return
  active = next
  const clear = weather === 1,
    rain = weather === 2
  gpu.toneMapping = T.ACESFilmicToneMapping
  gpu.toneMappingExposure = night ? 1.18 : rain ? 0.99 : 0.915
  sky.shadow.radius = clear ? 1.94 : rain ? 3.2 : 2.45
  if (night) {
    scene.environmentIntensity = 0.17
    sky.intensity = 0.275
    const dome = scene.getObjectByName('Karasu • gök') as T.Mesh<T.BufferGeometry, T.ShaderMaterial>
    dome.material.uniforms.skyTone.value.set(0.017, 0.038, 0.104)
    const hemisphere = scene.children.find((m) => m instanceof T.HemisphereLight) as T.HemisphereLight
    hemisphere.intensity = 0.169
  } else {
    sky.intensity = clear ? 4.95 : rain ? 0.78 : 4.78
    sky.color.setHex(clear ? 0xffecd1 : rain ? 0xe3eeff : 0xffbf82)
    scene.environmentIntensity = clear ? 0.7 : rain ? 0.56 : 0.62
  }
  if (scene.fog instanceof T.FogExp2)
    scene.fog.density = night ? 0.0026 : rain ? 0.0046 : clear ? 0.00185 : 0.0028
  illuminate(night)
}
