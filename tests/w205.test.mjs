import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { Vector3 } from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Check the game asset without requiring Blender. An overall bounding box
// can pass even when just one end flares out above the wheel arches.
test('W205 gövdesi iki aksta da camlara doğru daralır ve alt paneller genişliğini korur', async () => {
  const file = await readFile(new URL('../public/w205.glb', import.meta.url))
  const glb = file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  const { scene } = await new GLTFLoader().parseAsync(glb, '')
  scene.updateMatrixWorld(true)
  const edges = []
  scene.traverse((node) => {
    if (!node.isMesh || node.material.name !== 'bodyPaint') return
    const { index, attributes } = node.geometry
    const vertices = Array.from({ length: attributes.position.count }, (_, i) =>
      new Vector3().fromBufferAttribute(attributes.position, i).applyMatrix4(node.matrixWorld),
    )
    for (let i = 0; i < index.count; i += 3) {
      const a = vertices[index.getX(i)]
      const b = vertices[index.getX(i + 1)]
      const c = vertices[index.getX(i + 2)]
      edges.push([a, b], [b, c], [c, a])
    }
  })

  function widthAt(height, end) {
    let left = Infinity
    let right = -Infinity
    for (const [a, b] of edges) {
      const aBelow = a.y < height
      const bBelow = b.y < height
      if (aBelow === bBelow) continue
      const t = (height - a.y) / (b.y - a.y)
      // Exclude the central door panels. Negative Z is forward.
      if (end * (a.z + (b.z - a.z) * t) < 0.85) continue
      const x = a.x + (b.x - a.x) * t
      left = Math.min(left, x)
      right = Math.max(right, x)
    }
    assert.ok(Math.abs(left + right) < 0.001, `Asymmetric or missing panel at ${height} m`)
    return right - left
  }

  // Approximate limits from the W205 elevations. See art/car/mercedes-references.md.
  for (const end of [-1, 1]) {
    const lower = widthAt(0.4, end)
    const arch = widthAt(0.68, end)
    const shoulder = widthAt(0.825, end)
    assert.ok(Math.abs(arch - 1.81) < 0.02, `Arch width ${arch}`)
    assert.ok(lower < arch && arch - lower < 0.06, `Lower panel width ${lower}`)
    assert.ok(arch - shoulder > 0.035 && arch - shoulder < 0.085, `Shoulder width ${shoulder}`)
  }
})
