import assert from 'node:assert/strict'
import test from 'node:test'
import { opening, wall, casement, portal } from '../src/facades/openings.ts'
import { leafAngle } from '../src/facades/casements.ts'
import { buildSite66, east66, west66 } from '../src/site66.ts'

// Collect façade-local quads without creating a WebGL context.
function surface() {
  const uv = [],
    colors = [],
    faces = []
  function quad(a, b, c, d, tint, tile = 24, gain = 1) {
    faces.push({ points: [a, b, c, d], tile })
    uv.push(0.125, 0.25, 0.25, 0.25, 0.25, 0.375, 0.125, 0.375)
    colors.push(...Array(12).fill(gain))
  }
  return { uv, colors, faces, quad }
}
function scene() {
  const l = { solid: surface(), glass: surface(), leaves: surface(), cutout: surface() }
  const boxes = []
  const at = (x, y, z) => [x, y, z]
  function panel(x, y, z, w, h, tint, tile, batch = l.solid, gain) {
    batch.quad(at(x, y, z), at(x + w, y, z), at(x + w, y + h, z), at(x, y + h, z), tint, tile, gain)
  }
  return { l, f: { at, panel, box: (...args) => boxes.push(args) }, boxes }
}
function near(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-8, actual + ' ≠ ' + expected)
}

test('Openings cut overlapping and clipped holes once and keep the original stone coordinates', () => {
  const { l, f } = scene()
  const cuts = [opening(1, -1, 2, 3), opening(2, 1, 2, 2), opening(7, 1, 2, 1)]
  wall(l, f, opening(0, 0, 8, 3), cuts, 0, 0xffffff, 57)
  let area = 0
  for (const [i, { points, tile }] of l.solid.faces.entries()) {
    assert.equal(tile, 57)
    const [[a, b], , [c, d]] = points
    assert.ok(a < c && b < d)
    area += (c - a) * (d - b)
    for (const q of cuts) assert.ok(c <= q.x || a >= q.x + q.w || d <= q.y || b >= q.y + q.h)
    for (const [j, [x, y]] of points.entries()) {
      near(l.solid.uv[8 * i + j * 2], 0.125 + (0.125 * x) / 8)
      near(l.solid.uv[8 * i + j * 2 + 1], 0.25 + (0.125 * y) / 3)
    }
  }
  near(area, 24 - (4 + 4 - 1 + 1))
})

test('Glass sits behind four continuous returns and door hardware clears the threshold', () => {
  const p = opening(1, 0.22, 1.8, 2.26)
  for (const door of [false, true]) {
    const { l, f, boxes } = scene()
    const d = door ? portal(l, f, p, 41, 0.19) : casement(l, f, p, 41, 7, 43, 2, 0xffffff, true, false)
    assert.ok(door ? d >= 0.39 && d <= 0.59 : d >= 0.155 && d <= 0.228)
    assert.equal(l.glass.faces.length, 1)
    for (const v of l.glass.faces[0].points) near(v[2], -d)
    for (const { points } of l.solid.faces.slice(0, 4)) {
      near(points[0][2], door ? 0.19 : 0)
      near(points[2][2], -d + 0.054)
    }
    assert.ok(l.solid.colors.every(Number.isFinite))
    if (door) {
      const grips = boxes.filter((b) => b[4] === 0.53)
      assert.equal(grips.length, 2)
      for (const [, y, z, , , thick] of grips) assert.ok(y > p.y && z > -d && z + thick < 0)
      assert.ok(boxes.some((b) => b[2] === -d && b[2] + b[5] > 0.19))
    } else assert.ok(boxes.some((b) => b[1] < p.y && b[2] + b[5] > 0.14))
  }
})

test('Reloading a block preserves the hinge side and the open leaf stays behind the wall', () => {
  const angles = new Set()
  for (const width of [0.31, 0.36, 0.58, 1.1])
    for (const depth of [0.155, 0.228])
      for (let i = 0; i < 256; i++) {
        const a = leafAngle(i, 5809, width, depth)
        assert.equal(a, leafAngle(i, 5809, width, depth))
        if (width < 0.32) assert.equal(a, 0)
        angles.add(Math.sign(a))
        assert.ok(0.061 + Math.abs(Math.sin(a)) * width + 0.029 < depth)
      }
  assert.deepEqual([...angles].sort(), [-1, 0, 1])
})

test('66 Evler keeps five and six recessed entrances, with simpler distant geometry', () => {
  for (const [id, n] of [
    [west66, 5],
    [east66, 6],
  ]) {
    const house = {
      id,
      points: [
        [0, 0],
        [12, 0],
        [12, 35],
        [0, 35],
      ],
    }
    const front = { house, clearance: [5, 5, 5, 5], labels: [] }
    for (const detail of [1, 2]) {
      const { l, f } = scene()
      assert.ok(
        buildSite66(
          l,
          front,
          detail,
          () => f,
          () => {},
        ),
      )
      const doors = l.glass.faces.filter((q) => q.tile === 22)
      assert.equal(doors.length, detail === 2 ? n : 0)
      if (detail === 2) {
        const centres = doors.map((q) => (q.points[0][0] + q.points[1][0]) / 2)
        for (const [i, mid] of centres.entries()) near(mid, ((i + 0.5) * 35) / n)
        for (const q of doors) assert.ok(q.points.every((v) => v[2] < -0.38))
        assert.ok(l.glass.faces.filter((q) => q.tile === 16 && q.points[0][2] < 0).length >= 2 * n)
      }
    }
  }
})
