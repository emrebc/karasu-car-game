import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { Group, Mesh, BoxGeometry } from 'three'
import { curbHeight, curbRide, paving } from '../src/curbs.ts'

const raised: [number[], number[]] = [
  [0, 0, 8, 0, 8, 8, 0, 8],
  [0, 1, 2, 0, 3, 2],
]
function near(actual: number, expected: number) {
  assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' != ' + expected)
}
function mockCar() {
  const root = new Group(),
    body = new Group()
  root.add(body)
  const hubs = ['FL', 'FR', 'RL', 'RR'].map((corner) => {
    const hub = new Group()
    hub.name = 'Knuckle' + corner
    hub.position.set(corner[1] === 'L' ? -0.8 : 0.8, 0.33, corner[0] === 'F' ? -1.3 : 1.3)
    hub.add(new Mesh(new BoxGeometry(0.24, 0.66, 0.66)))
    root.add(hub)
    return hub
  })
  return { root, hubs, body }
}

test('a rolling tyre climbs the lip before the hub crosses it, accounting for steering and tread width', () => {
  const h = paving([[raised, curbHeight]])
  near(h(4, -0.26, 0, 0.33, 0.24), 0)
  near(h(4, -0.2, 0, 0.33, 0.24), curbHeight + Math.sqrt(0.33 ** 2 - 0.2 ** 2) - 0.33)
  near(h(4, -0.2, Math.PI / 2, 0.33, 0.24), 0)
  near(h(-0.08, 4, 0, 0.33, 0.24), curbHeight)
  near(h(8.2, 4, Math.PI / 2, 0.33, 0.24), h(4, -0.2, 0, 0.33, 0.24))
  near(h(4, 4, 0, 0.33, 0.24), curbHeight)
  near(h(1, 7, 0, 0.33, 0.24), curbHeight)
})

test('single wheel bump, suspension settling, base lean and teleport back to asphalt', () => {
  const ride = curbRide([[raised, curbHeight]])
  const { root, body, hubs } = mockCar()
  root.position.set(-2, 0, 0)
  ride(root, 1 / 60)
  root.position.x = 0
  function frame() {
    body.rotation.set(0.01, 0, -0.02)
    ride(root, 1 / 60)
  }
  frame()
  hubs.forEach((hub, i) => near(hub.position.y, 0.33 + (i === 3 ? curbHeight : 0)))
  assert.ok(body.position.y > 0 && body.position.y < curbHeight / 4)
  for (let i = 0; i < 100; i++) frame()
  near(body.position.y, curbHeight / 4)
  near(body.rotation.x, 0.01 - Math.atan2(curbHeight / 2, 2.6))
  near(body.rotation.z, -0.02 + Math.atan2(curbHeight, 3.2))
  root.position.z = -40
  frame()
  near(body.position.y, 0)
  near(body.rotation.x, 0.01)
  near(body.rotation.z, -0.02)
})

test('actual Yalı median and sidewalk support opposite wheels without altering the road pose', () => {
  const s = JSON.parse(readFileSync(new URL('../public/world/surfaces.json', import.meta.url), 'utf8'))
  const ride = curbRide([
    [s.walk, curbHeight],
    [s.curb, curbHeight],
    [s.median, curbHeight],
  ])
  const yaw = 1.118139
  for (const offset of [-1.9, 0, 5.5, 6.8]) {
    const { root, body, hubs } = mockCar()
    root.position.set(729.15 + Math.cos(yaw) * offset, 0, 196.75 - Math.sin(yaw) * offset)
    const initial = root.position.clone()
    root.rotation.y = yaw
    ride(root, 1 / 60)
    assert.deepEqual(root.position, initial)
    near(root.rotation.y, yaw)
    hubs.forEach((hub, i) => {
      const lifted = offset === 6.8 || (offset === -1.9 && i % 2 === 0) || (offset === 5.5 && i % 2 === 1)
      near(hub.position.y, 0.33 + (lifted ? curbHeight : 0))
    })
    near(body.position.y, offset === 6.8 ? curbHeight : offset === 0 ? 0 : curbHeight / 2)
  }
})
