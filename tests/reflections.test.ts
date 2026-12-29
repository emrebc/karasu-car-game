import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { reflections } from '../src/reflections.ts'

test('Yansıma her karede bir yön çizer ve yalnızca tamamlanan küpü gösterir', (t) => {
  const scene = new T.Scene()
  const car = new T.Group()
  const sun = new T.DirectionalLight()
  sun.name = 'Karasu • güneş'
  const road = new T.Mesh(new T.PlaneGeometry(), new T.MeshStandardMaterial())
  road.name = 'Yalı • asfalt'
  scene.add(road, sun, car)
  const camera = new T.PerspectiveCamera(52, 16 / 9)
  const pane = new T.MeshStandardMaterial()

  // Keep real cube cameras and projection math. Count views without a GPU.
  let target: T.WebGLRenderTarget | null = null
  let face = 0
  const faces: number[] = []
  const roads: number[] = []
  const renderer = {
    shadowMap: { autoUpdate: true },
    xr: { enabled: false },
    coordinateSystem: T.WebGLCoordinateSystem,
    getRenderTarget: () => target,
    getActiveCubeFace: () => face,
    getActiveMipmapLevel: () => 0,
    setRenderTarget(next: T.WebGLRenderTarget | null, index = 0) {
      target = next
      face = index
    },
    render() {
      if (target instanceof T.WebGLCubeRenderTarget) {
        assert.equal(target.width, 256)
        assert.equal(car.visible, false)
        faces.push(face)
      } else if (target) roads.push(target.width)
    },
  }
  t.mock.method(T.PMREMGenerator.prototype, 'fromCubemap', () => new T.WebGLRenderTarget())
  const capture = reflections(renderer as unknown as T.WebGLRenderer, scene, camera, car, [pane])
  capture(0, 1, car, true)
  assert.deepEqual(faces.splice(0), [0, 1, 2, 3, 4, 5])
  assert.deepEqual(roads, [1024])
  const first = pane.envMap
  assert.ok(first)

  car.position.z = 6
  for (let i = 1; i <= 6; i++) {
    camera.position.z = i * 1.2
    capture(i / 60, 1, car, true)
    assert.deepEqual(faces.splice(0), [i - 1])
    assert.equal(pane.envMap === first, i < 6)
    assert.equal(car.visible, true)
    assert.equal(road.visible, true)
    assert.equal(renderer.shadowMap.autoUpdate, true)
    assert.equal(target, null)
  }
  assert.deepEqual(roads, [1024, 1024])
  camera.rotateY(0.2)
  capture(0.11, 1, car, true)
  camera.position.z += 5
  capture(0.12, 1, car, true)
  camera.fov += 10
  capture(0.13, 1, car, true)
  assert.deepEqual(roads, [1024, 1024, 1024, 1024, 1024])
  sun.intensity += 1
  capture(0.14, 1, car, false)
  assert.deepEqual(faces, [0, 1, 2, 3, 4, 5])
  assert.equal(roads.length, 5)
})

