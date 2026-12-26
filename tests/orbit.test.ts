import test from 'node:test'
import assert from 'node:assert/strict'
import { followOrbit } from '../src/orbit.ts'
test('mouse view holds at rest and while coasting, recovers with throttle and speed', () => {
  assert.equal(followOrbit(2, 0, 1, 2), 2)
  assert.equal(followOrbit(2, 32, 0, 3), 2)
  const fast = followOrbit(2, 30, 1, 0.25)
  assert.ok(fast > 0 && fast < followOrbit(2, 3, 1, 0.25))
  assert.ok(followOrbit(6, 10, 1, 0.2) < 0)
  assert.ok(Math.abs(followOrbit(followOrbit(2, 30, 1, 0.125), 30, 1, 0.125) - fast) < 1e-8)
})
