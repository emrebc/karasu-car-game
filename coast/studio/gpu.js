import * as T from 'three/webgpu'
import { WebGPUPathTracer } from 'three-gpu-pathtracer/webgpu'
import { loadStreet } from './scene.js'

window.trace = async (samples) => {
  const renderer = new T.WebGPURenderer()
  renderer.setSize(innerWidth, innerHeight)
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.03
  await renderer.init()
  if (!renderer.backend.isWebGPUBackend) throw Error('WebGPU gerekli')
  document.body.appendChild(renderer.domElement)
  const { scene, camera } = await loadStreet()
  const tracer = new WebGPUPathTracer(renderer)
  tracer.dynamicLowRes = false
  tracer.renderDelay = 0
  tracer.fadeDuration = 1
  tracer.maxBounces = 3
  tracer.maxSamples = samples
  tracer.minSamples = 1
  tracer.adaptiveFrameBudget = false
  tracer.frameBudget = Math.min(2600000, innerWidth * innerHeight * 2)
  await tracer.setScene(scene, camera)
  console.log('WebGPU hazır')
  let i = 0
  while (!tracer.complete) {
    await new Promise(requestAnimationFrame)
    tracer.renderSample()
    if (++i % 8 === 0) {
      const { min, max, avg } = await tracer.getSampleCountsAsync()
      if (i % 40 === 0) console.log('Örnekler', min, max, avg)
    }
  }
  tracer.renderSample()
  await renderer.backend.device.queue.onSubmittedWorkDone()
  return await tracer.getSampleCountsAsync()
}
