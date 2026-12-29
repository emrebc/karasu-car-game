import * as T from 'three'
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js'
import data from './probes.json'
import { mobileRender } from '../../src/mobile-render'
import project from './project.glsl?raw'
import gather from './gather.glsl?raw'
import diffuse from './diffuse.glsl?raw'

const { nx, nz, ox, oz, step } = data
const probes = { value: new T.DataTexture() }
const obstacles = { value: new T.DataTexture() }
const mode = { value: new T.Vector3(0, 1, 0) }
const headlights = { value: new T.Vector4() }
const volume = { value: new T.Vector4(ox, oz, 1 / (nx * step), 1 / (nz * step)) }
const illumination = { value: null as T.Texture | null }
const shared = { kGrid: probes, kRegion: volume, kLight: mode, kOrigin: headlights, kBeam: illumination }
const fixed = new URLSearchParams(location.search).has('fixedLight')

async function read(bytes: string, width: number, height: number, linear: boolean) {
  const input = Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0))
  const stream = new Blob([input]).stream().pipeThrough(new DecompressionStream('deflate'))
  const texels = new Uint8Array(await new Response(stream).arrayBuffer())
  if (texels.length !== width * height * 4) throw Error('Kıyı ışık haritası eksik')
  const map = new T.DataTexture(texels, width, height)
  if (linear) map.minFilter = map.magFilter = T.LinearFilter
  map.needsUpdate = true
  return map
}

export function applyLight(s: T.WebGLProgramParametersWithUniforms, vs: string) {
  if (
    !vs.includes('float liftYali=') ||
    !s.fragmentShader.includes('#include <aomap_fragment>') ||
    !s.fragmentShader.includes('#include <lights_fragment_end>')
  )
    return vs
  Object.assign(s.uniforms, shared)
  const at = '#include <aomap_fragment>'
  // The terrain already uses up to 16 fragment samplers for surf, wear,
  // swash and lighting. Sample its diffuse field on the draped grid instead.
  const terrain = s.fragmentShader.includes('uniform sampler2D beachEdge')
  const varying = 'varying vec4 kTransfer;\n'
  const term = terrain ? '' : 'vec4 kTransfer=kiyiDiffuse(normal);'
  s.fragmentShader = (terrain ? varying : diffuse) + '\n' + s.fragmentShader.replace(at,at + '\n' + term +
      'reflectedLight.indirectDiffuse=reflectedLight.indirectDiffuse*kTransfer.a+diffuseColor.rgb*kTransfer.rgb;')
  return (terrain ? diffuse+'\n'+varying : 'varying vec3 kPosition;\n') +
     vs.replace('float liftYali=', 'kPosition=(modelMatrix*mvPosition).xyz;'+
      (terrain?'kTransfer=kiyiDiffuse(viewMatrix[1].xyz);':'')+'float liftYali=')
}
export async function illuminationGrid(renderer: T.WebGLRenderer) {
  const [map, near] = await Promise.all([
    read(data.maps, nx, 6 * nz, true),
    read(data.near, 2 * nx, 2 * nz, false),
  ])
  probes.value = map
  obstacles.value = near
  const source = new T.WebGLRenderTarget(48, 64, { depthBuffer: false })
  const bounce = new T.WebGLRenderTarget(48, 64, { depthBuffer: false })
  illumination.value = bounce.texture
  const uniforms = {
    kRegion: volume,
    kOrigin: headlights,
    terrain: obstacles,
    patches: { value: source.texture },
  }
  const quad = (fragmentShader: string) =>
    new FullScreenQuad(
      new T.ShaderMaterial({
        vertexShader: 'varying vec2 tc; void main(){tc=uv;gl_Position=vec4(position.xy,0.,1.);}',
        fragmentShader,
        uniforms,
        depthTest: false,
        depthWrite: false,
        toneMapped: false,
      }),
    )
  const view = quad(project)
  const indirect = quad(gather)
  const box = document.getElementById('bounced') as HTMLInputElement
  box.checked = true
  let last = -1,
    forced = true
  function update(
    x: number,
    z: number,
    yaw: number,
    on: boolean,
    weather: number,
    night: boolean,
    time: number,
  ) {
    mode.value.set(weather, box.checked ? (night ? 0.045 : 1) : 0, 0)
    const active = on && box.checked && !mobileRender
    if (!forced && (!active || (time >= last && time - last < 0.033))) {
      mode.value.z = Number(active)
      return
    }
    // A vehicle-relative light-space view and a visibility-aware gather.
    // Prewarm both passes before the first drive, including daytime starts.
    const old = renderer.getRenderTarget()
    try {
      headlights.value.set(x, z, -Math.sin(yaw), -Math.cos(yaw))
      renderer.setRenderTarget(source)
      view.render(renderer)
      renderer.setRenderTarget(bounce)
      indirect.render(renderer)
    } finally {
      renderer.setRenderTarget(old)
    }
    mode.value.z = Number(active)
    forced = false
    last = time
  }
  return {
    update,
    toggle() {
      box.checked = !box.checked
      return box.checked
    },
    inspect: () => ({ bounce: box.checked, beam: mode.value.z > 0, fixed, gridWidth: nx, gridHeight: nz }),
  }
}
