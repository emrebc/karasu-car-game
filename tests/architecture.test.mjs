import test from 'node:test'
import assert from 'node:assert/strict'
import { distributeDesigns, hasBalcony, curvedBalcony } from '../src/architecture.ts'

function block() {
  return Array.from({ length: 120 }, (_, id) => {
    const x = ((id % 12) - 6) * 17,
      z = (Math.floor(id / 12) - 5) * 19
    return {
      house: {
        id,
        height: id % 3 === 1 ? 6.2 : 12.4,
        points: [
          [x, z],
          [x + 11, z],
          [x + 11, z + 11],
          [x, z + 11],
        ],
      },
    }
  })
}

test('Architectural styles stay attached to properties across loading orders and avoid adjacent copies', () => {
  const a = block(),
    b = block().reverse(),
    source = structuredClone(a)
  distributeDesigns(a)
  distributeDesigns(b)
  assert.deepEqual(a, b.reverse())
  assert.deepEqual(
    a.map((s) => s.house),
    source.map((s) => s.house),
  )
  assert.equal(new Set(a.map((s) => s.design.kind)).size, 8)
  const neighbours = a.filter((s, i) => i % 12 !== 0 && s.design.kind === a[i - 1].design.kind)
  assert.ok(neighbours.length <= 4)
  for (const { design } of a) {
    for (let bays = 3; bays <= 10; bays++) {
      const lobby = Math.floor((bays - 1) * 0.5)
      assert.equal(hasBalcony(design, lobby, bays, lobby), false)
    }
  }
})
test('Rounded balconies fit the same frontage and projection at both detail levels', () => {
  for (const close of [true, false]) {
    const verts = []
    const material = { quad: (...v) => verts.push(...v.slice(0, 4)) }
    curvedBalcony(
      { solid: material, glass: material },
      { at: (...xyz) => xyz },
      1,
      3.2,
      3.3,
      1.15,
      0x786554,
      close,
    )
    assert.ok(verts.length > 50)
    for (const [x, y, z] of verts) {
      assert.ok(x >= 1 && x <= 4.3 && y > 2.9 && y < 4.2 && z >= 0 && z <= 1.151)
    }
  }
})
