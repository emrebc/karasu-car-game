import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createSpoiler } from '../src/cars/spoiler.ts'
test('992 wing holds its low angle up to top speed and retracts below the dead band', () => {
  const lift = createSpoiler()
  for (const [speed, expected] of [
    [70, 0],
    [72, 0.5],
    [68, 0.5],
    [150, 0.5],
    [330, 0.5],
    [65, 0.5],
    [64, 0],
    [160, 0.5],
    [-15, 0],
  ])
    assert.equal(lift(speed / 3.6, 1), expected)
})
test('992 reverses smoothly mid-stroke and takes 700 ms each way', () => {
  const lift = createSpoiler()
  assert.equal(lift(22, 0.35), 0.25)
  assert.equal(lift(0, 0.35), 0)
  assert.equal(lift(30, 0.7), 0.5)
  assert.equal(lift(0, 0.7), 0)
})
test('992 spoiler travel is smooth and independent of display refresh', () => {
  const sample = (fps: number) => {
    const lift = createSpoiler()
    let last = 0
    for (let i = 0; i < fps / 2; i++) {
      const next = lift(45, 1 / fps)
      assert.ok(next > last && next < 1)
      last = next
    }
    return last
  }
  assert.ok(Math.abs(sample(30) - sample(120)) < 1e-6)
})
