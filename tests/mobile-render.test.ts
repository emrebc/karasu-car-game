import { test } from 'node:test'
import assert from 'node:assert/strict'
import { renderDensity } from '../src/mobile-render.ts'

test('Otomatik mod cihaz için tanımlı tam piksel bütçesini korur', () => {
  assert.equal(renderDensity(1280, 720, 1, 0, false), 1)
  assert.equal(Math.floor(1440 * renderDensity(1440, 810, 2, 0, false)), 2022)
  assert.equal(Math.floor(844 * renderDensity(844, 390, 2, 0, true)), 1507)
})

test('Yüksek ve Ekonomik modların piksel sınırları yalnızca seçilen ayara bağlı', () => {
  assert.equal(renderDensity(1280, 720, 1, 1, false), 1.25)
  for (const touch of [true, false]) {
    assert.equal(renderDensity(2000, 2000, 2, 1, touch), 1)
    assert.equal(renderDensity(2000, 2000, 2, 2, touch), 0.5)
  }
})
