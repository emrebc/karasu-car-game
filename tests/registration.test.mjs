import test from 'node:test'
import assert from 'node:assert/strict'
import { defaultPlate, plateInput, plateText, plateLayout } from '../src/registration.ts'

test('Plaka girişinde Türkçe karakterler, ayraçlar ve yapıştırma', () => {
  assert.equal(plateInput('  34  çığ  '), '34 CIG ')
  assert.equal(plateText('İşÖü!🚘'), 'ISOU')
  assert.equal(plateText('54 emr 12345'), '54 EMR 123')
  assert.equal(plateText('a b c d e'), 'A B CDE')
  for (const value of [undefined, {}, '   ', '!?🚘']) assert.equal(plateText(value), defaultPlate)
})

test('En geniş karakterler vidalara ve birbirlerine değmez', () => {
  for (const text of ['W', defaultPlate, 'WWWWWWWW', 'WW WWW WWW']) {
    const { letters, scale } = plateLayout(text)
    const half = 54 * scale
    assert.ok(letters[0].center - half >= 136)
    assert.ok(letters.at(-1).center + half <= 984)
    assert.equal(letters[0].center + letters.at(-1).center, 1120)
    for (let i = 1; i < letters.length; i++)
      assert.ok(letters[i].center - letters[i-1].center > 2 * half)
  }
})
