import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MobileResolution } from '../src/mobile-render.ts'

test('an isolated hitch or alternating frame times never lower mobile resolution', () => {
  const scale = new MobileResolution()
  for (const ms of [40, 17, 26, 22, 30, 24]) assert.equal(scale.sample(1, ms), 1)
})

test('mobile resolution falls in two steps under load and recovers after sustained smooth driving', () => {
  const scale = new MobileResolution()
  let ratio = 1
  for (const expected of [1, 0.85, 0.85, 0.7, 0.7, 0.7]) {
    ratio = scale.sample(ratio, 33)
    assert.equal(ratio, expected)
  }
  for (let i = 0; i < 14; i++) assert.equal(scale.sample(ratio, 16.7), ratio)
  assert.equal(scale.sample(ratio, 16.7), 0.85)
  for (let i = 0; i < 40; i++) ratio = scale.sample(ratio, 16.7)
  assert.equal(ratio, 1)
})
