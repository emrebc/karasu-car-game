import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'

const root = 'public/materials/'
const scans = JSON.parse(readFileSync('art/materials/scans.json', 'utf8'))
const tiles = Object.keys(scans).flatMap((key) =>
  key === 'leaves' ? [key] : key === 'plaster' ? [key + '-surface'] : [key, key + '-surface'],
)

test('The offline library matches the pinned scans and has no missing surface channels', () => {
  assert.deepEqual(
    readdirSync(root)
      .filter((n) => n.endsWith('.ktx2'))
      .sort(),
    tiles.map((k) => k + '.ktx2').sort(),
  )
  for (const asset of Object.values(scans))
    for (const { url, sha256 } of Object.values(asset)) {
      assert.equal(new URL(url).origin, 'https://dl.polyhaven.org')
      assert.match(sha256, /^[a-f0-9]{64}$/)
    }
})
for (const name of tiles)
  test(name + ' has the expected KTX2 transfer, format and full mip chain', () => {
    const file = readFileSync(root + name + '.ktx2')
    assert.equal(file.subarray(0, 12).toString('hex'), 'ab4b5458203230bb0d0a1a0a')
    const linear = name.endsWith('-surface')
    const side = ['asphalt', 'paving', 'sand'].includes(name) ? 4096 : 2048
    assert.equal(file.readUInt32LE(20), side)
    assert.equal(file.readUInt32LE(24), side)
    assert.equal(file.readUInt32LE(40), 1 + Math.log2(side))
    assert.equal(file.readUInt32LE(44), linear || name === 'asphalt' ? 2 : 1)
    const dfd = file.readUInt32LE(48)
    assert.equal(file[dfd + 14], linear ? 1 : 2)
    let before = BigInt(file.length)
    for (let i = 0; i <= Math.log2(side); i++) {
      const start = file.readBigUInt64LE(80 + i * 24)
      const bytes = file.readBigUInt64LE(88 + i * 24)
      assert.ok(bytes > 0n && start + bytes <= before && start >= BigInt(dfd + file.readUInt32LE(52)))
      before = start
    }
  })
