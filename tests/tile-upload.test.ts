import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { tileBytes, tileUploader } from '../src/tile-upload.ts'

test('Ön yükleme özgün geometriyi kullanır ve hata halinde de görünümü geri getirir', () => {
  const tile = new T.Group()
  const geo = new T.PlaneGeometry(3, 4)
  const wall = new T.Mesh(geo)
  const plants = new T.Group()
  plants.add(new T.Mesh(new T.BoxGeometry()))
  tile.add(wall, plants)
  geo.setDrawRange(3, 3)
  assert.equal(tileBytes(tile), 4 * (3 + 3 + 2) * 4 + 6 * 2)
  let count = 0,
    fail = false
  const original = new T.WebGLRenderTarget(32, 32)
  let target = original
  const renderer = {
    shadowMap: { autoUpdate: true },
    getRenderTarget: () => target,
    setRenderTarget: (value: T.WebGLRenderTarget) => (target = value),
    render(scene: T.Scene) {
      count++
      assert.equal(target.width, 2)
      assert.equal(renderer.shadowMap.autoUpdate, false)
      assert.equal(scene.children.length, 1)
      assert.equal((scene.children[0] as T.Mesh).geometry, geo)
      assert.deepEqual(geo.drawRange, { start: 0, count: 3 })
      if (fail) throw new Error('kesinti')
    },
  }
  const stage = tileUploader(renderer as unknown as T.WebGLRenderer)
  for (fail of [false, true]) {
    if (fail) assert.throws(() => stage.upload(tile), /kesinti/)
    else stage.upload(tile)
    assert.equal(target, original)
    assert.equal(wall.parent, tile)
    assert.equal(renderer.shadowMap.autoUpdate, true)
    assert.deepEqual(geo.drawRange, { start: 3, count: 3 })
    assert.equal(geo.boundingSphere?.radius, 2.5)
  }
  assert.equal(count, 2)
  stage.dispose()
  original.dispose()
})
