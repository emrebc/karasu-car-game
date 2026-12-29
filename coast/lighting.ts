import * as T from 'three'
import data from './maps/sky.json'
import moods from './light.json'

// Half-sky scattering, indexed by angular separation from the sun and square
// root of altitude. One small texture shared by the dome and reflected rays.
export const scattering = data.map((bytes) => {
  const texture = new T.DataTexture(
    Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0)),
    128,
    64,
  )
  texture.minFilter = texture.magFilter = T.LinearFilter
  texture.needsUpdate = true
  return texture
})

export function lightCoast(
  preset: number,
  axis: T.Vector3,
  sun: T.DirectionalLight,
  hemi: T.HemisphereLight,
  fog: T.FogExp2,
  sky: { cloudCover: { value: number }; air: { value: T.DataTexture } },
) {
  const mood = moods[preset],
    night = preset >= 3,
    weather = preset % 3
  // Keep west over the sea. Recalibrate the miniature scene densities to metres.
  axis.y = Math.hypot(axis.x, axis.z) * Math.tan((mood.sunElevationDeg * Math.PI) / 180)
  axis.normalize()
  sky.air.value = scattering[weather]
  sky.cloudCover.value = weather === 1 ? mood.cloudCover * 0.48 : mood.cloudCover
  sun.color.lerp(new T.Color(mood.sunColor), night ? 0.38 : weather === 0 ? 0.38 : 0.77)
  sun.intensity = night
    ? sun.intensity * 0.75 + mood.sunIntensity * 0.029
    : mood.sunIntensity * [0.84, 0.81, 0.82][weather]
  hemi.color.set(mood.ambientColor)
  hemi.groundColor.set(mood.groundColor)
  hemi.intensity = mood.ambientIntensity * (night ? 0.103 : weather === 2 ? 0.257 : 0.35)
  fog.density = mood.fogDensity * (weather === 2 ? 0.099 : 0.071)
  fog.color.lerp(new T.Color(mood.fogColor), night ? 0.12 : 0.26)
  if (!night) fog.color.lerp(new T.Color(mood.skyHorizon), 0.11)
}
