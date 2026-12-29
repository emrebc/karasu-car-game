import * as T from 'three'

// Warm the actual buffers without putting distant buildings in the driving
// scene. Three uploads whole attributes and indices even for a one-triangle
// draw. The same geometries are used again when the normal LOD is reached.
export function tileUploader(renderer: T.WebGLRenderer) {
  const target = new T.WebGLRenderTarget(2, 2, { depthBuffer: false })
  const camera = new T.PerspectiveCamera()
  const staging = new T.Scene()
  const material = new T.MeshBasicMaterial({ colorWrite: false, depthWrite: false })
  function upload(group: T.Group) {
    const saved = new Map<T.BufferGeometry, { start: number; count: number }>()
    const previous = renderer.getRenderTarget()
    const shadow = renderer.shadowMap.autoUpdate
    try {
      // Shared plant geometry is already resident. Only stage owned geometry.
      for (const child of group.children) {
        if (!(child instanceof T.Mesh)) continue
        const g: T.BufferGeometry = child.geometry
        if (!g.boundingSphere) g.computeBoundingSphere()
        saved.set(g, { ...g.drawRange })
        g.setDrawRange(0, 3)
        const proxy = new T.Mesh(g, material)
        proxy.frustumCulled = false
        staging.add(proxy)
      }
      renderer.shadowMap.autoUpdate = false
      renderer.setRenderTarget(target)
      renderer.render(staging, camera)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.shadowMap.autoUpdate = shadow
      for (const [g, range] of saved) g.setDrawRange(range.start, range.count)
      staging.clear()
    }
  }
  function dispose() {
    material.dispose()
    target.dispose()
  }
  return { upload, dispose }
}

export function tileBytes(group: T.Group) {
  let bytes = 0
  for (const child of group.children) {
    if (!(child instanceof T.Mesh)) continue
    const g: T.BufferGeometry = child.geometry
    bytes += g.index?.array.byteLength ?? 0
    for (const attr of Object.values(g.attributes)) bytes += attr.array.byteLength
  }
  return bytes
}
