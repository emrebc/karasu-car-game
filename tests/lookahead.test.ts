import test from 'node:test'
import assert from 'node:assert/strict'
import { pathAhead, pathDistance, stopped } from '../src/lookahead.ts'

test('yükleme koridoru dururken değişmez, hızlandıkça ileriye uzar ve sınırda durur', () => {
  const ahead = (speed: number, mobile = false) => pathAhead({speed, yaw: 0, lateralSpeed: 0}, mobile)
  assert.equal(ahead(0), stopped)
  assert.equal(pathDistance(-3, 4, stopped), 5)
  assert(ahead(30).length > ahead(15).length)
  assert.equal(ahead(75).length, 90)
  assert.equal(ahead(75, true).length, 42)
  assert(pathDistance(0,-220,ahead(38)) < 154)
  assert.equal(pathDistance(0, 220, ahead(38)),220)
})

test('yakın alan geri viteste, virajda ve yan kaymada korunur', () => {
  const reverse = pathAhead({speed:-14, yaw:0, lateralSpeed:0})
  assert(reverse.dz > 0)
  assert.equal(pathDistance(8,12,reverse),8)
  const skid = pathAhead({speed:18, yaw:Math.PI / 2, lateralSpeed:7})
  assert(skid.dx < 0 && skid.dz < 0)
  assert(Math.abs(skid.dx/skid.dz - 18/7) < 1e-6)
  for (let yaw = 0; yaw < Math.PI * 2; yaw += 0.1) {
    const path = pathAhead({speed:42, yaw, lateralSpeed:2})
    for (let x = -150; x <= 150; x += 30)
      for (let z = -150; z <= 150; z += 30)
        assert(pathDistance(x,z,path) <= Math.hypot(x,z)+1e-6)
  }
})
