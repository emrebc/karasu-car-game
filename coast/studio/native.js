import * as T from 'three'
import { PathTracedRenderer } from '@threert/three/path'
import { loadStreet } from './scene.js'
async function main() {
  const renderer = new PathTracedRenderer({
    canvas: globalThis.__threertGpuCanvas,
    antialias: true,
    preset: 'cinematic',
  })
  renderer.setSize(window.innerWidth, window.innerHeight, false)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.02
  await renderer.init()
  const { scene, camera } = await loadStreet()
  renderer.setAnimationLoop(() => renderer.render(scene, camera))
}
main().catch((e) => {
  console.error(String(e), e.stack)
  globalThis.__native.sys.exit(1)
})
