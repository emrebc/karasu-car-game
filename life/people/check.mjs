import assert from 'node:assert/strict'
import * as T from 'three'
import { makePeople, stride } from './index.ts'
import { createMotion, hash, modelIndex, actorWidth } from './motion.ts'
import { library } from './library.ts'

const group = new T.Group()
const { draw } = makePeople(group)
const crowd = group.children[0]
const geometry = crowd.geometry,
  stats = crowd.userData.statistics
const actors = Array.from({ length: 10 }, (_, variant) => {
  for (let seed = 0; ; seed++)
    if (modelIndex(hash(seed), {}) === variant)
      return {
        seed,
        x: 0,
        y: 0.115,
        z: 0,
        yaw: 0,
        stature: 1,
        phase: 0.258,
        effort: 1,
        rain: false,
        action: 'walk',
        look: 0,
        distance: 2,
      }
})
assert.equal(library.clips.length, 2)
assert.equal(library.models.length, 16)
assert.equal(library.rigs.length, 4)
for (const sex of library.clips) {
  assert.equal(sex.length, 12)
  for (const c of sex) assert.equal(c.poses.length, c.frames * library.stride)
}
for (const levels of library.models) {
  assert.equal(levels.length, 3)
  assert.ok(levels[0].count > levels[1].count && levels[1].count > levels[2].count)
  for (const level of levels) {
    assert.ok(level.index.every((n) => n < level.count))
    assert.ok(level.tex.every((n) => n >= 0 && n <= 1))
    assert.ok(level.p.every(Number.isFinite))
  }
}
const motion = createMotion()
const get = (name) => new T.Vector3().setFromMatrixPosition(motion.bones[library.joint.indexOf(name)])
const sky = new T.Vector3(),
  clip = new T.Vector3()
for (const a of actors) {
  let swing = 0,
    min = Infinity,
    max = -Infinity
  assert.ok(stride(a.seed) > 1 && stride(a.seed) < 1.7)
  assert.ok(stride(a.seed, true) > 1.5)
  for (let i = 0; i < 32; i++) {
    const action = { ...a, phase: i / 32 }
    motion.sample(action, i / 32, hash(a.seed))
    const shoe = get('R_Foot')
    min = Math.min(min, shoe.z)
    max = Math.max(max, shoe.z)
    swing = Math.max(swing, shoe.y)
  }
  assert.ok(swing > 0.15 && max - min > 0.36)
  for (const stature of [0.88, 1.07]) {
    for (const action of ['sit', 'wait', 'talk', 'walk', 'phone', 'wave', 'hurry']) {
      const pose = {
        ...a,
        stature,
        action,
        effort: action === 'walk' || action === 'hurry' ? 1 : 0,
        rain: action !== 'sit',
      }
      draw([pose], 3)
      const p = geometry.attributes.position
      let bottom = Infinity,
        top = -Infinity,
        seat = Infinity
      const body = library.models[modelIndex(hash(a.seed), a)][0]
      for (let k = 0; k < stats.vertices; k++) {
        const x = p.getX(k),
          y = p.getY(k) - a.y,
          z = p.getZ(k)
        assert.ok(Number.isFinite(x + y + z))
        assert.ok(Math.abs(x) < 1.15 && Math.abs(z) < 1)
        if (body.p[k * 6 + 1] > 0.74 && body.p[k * 6 + 1] < 1.03 && z < 0.14 && Math.abs(x) < 0.17)
          seat = Math.min(seat, y)
        bottom = Math.min(bottom, y)
        top = Math.max(top, y)
      }
      assert.ok(Math.abs(bottom) < (action === 'hurry' ? 0.15 : 0.005))
      if (action === 'sit') {
        assert.ok(Math.abs(seat - 0.462) < 0.028, 'seat ' + seat)
        assert.ok((top - seat) / stature > 0.9 && (top - seat) / stature < 1.09)
      } else {
        assert.ok(top > 1.32 && top < 2.1)
        const umbrella = group.getObjectByName('Yağmur · şemsiyeler')
        const m = new T.Matrix4()
        umbrella.getMatrixAt(0, m)
        sky.set(0.022, 2.25, 0.015).applyMatrix4(m)
        clip.set(0.212, 1.17, 0.234).applyMatrix4(m)
        assert.ok(sky.y > top + a.y + 0.16, 'umbrella above head')
        assert.ok(clip.y > 0.85)
      }
      assert.equal(group.getObjectByName('Yalı · telefonlar').visible, action === 'phone')
    }
  }
  draw([a], 1)
  const first = geometry.attributes.position.array.slice(0, 3 * stats.vertices)
  draw([{ ...a, x: 12, z: 9, yaw: Math.PI / 2 }], 1)
  const second = geometry.attributes.position.array
  for (let j = 0; j < first.length; j += 3) {
    assert.ok(Math.abs(first[j + 2] + 12 - second[j]) < 0.00001)
    assert.ok(Math.abs(9 - first[j] - second[j + 2]) < 0.00001)
  }
}
const actors60 = Array.from({ length: 60 }, (_, i) => ({
  ...actors[i % 8],
  seed: i,
  x: i * 2,
  distance: i * 1.4,
  rain: i % 3 === 1,
}))
draw(actors60, 0)
assert.equal(stats.people, 60)
assert.ok(stats.triangles < 200000 && stats.vertices < 130000)
const t = performance.now()
for (let j = 0; j < 100; j++) {
  for (const a of actors60) a.phase += 0.015
  draw(actors60, j / 60)
}
console.log('CPU', ((performance.now() - t) / 100).toFixed(2), 'ms', stats)
draw([], 3)
assert.ok(group.children.every((o) => !o.visible))
console.log('16 avatars, 24 clips, 3 LODs, pose, ground, seat, accessory and heading checks passed')

// The local rig uses +Z forward, independent of the car's heading convention.
const widthFor = (p) => actorWidth(hash(p.seed), p.stature)
const scaleModel = (v, p) => v.multiply(new T.Vector3(widthFor(p), p.stature, widthFor(p)))
const world = (v, p) =>
  scaleModel(v, p)
    .applyAxisAngle(new T.Vector3(0, 1, 0), p.yaw)
    .add(new T.Vector3(p.x, p.y, p.z))
const errors = { bar: 0, ground: 0, pedal: 0, saddle: 0 }
for (const [i, a] of actors.slice(0, 8).entries()) {
  const child = { ...a, child: true }
  assert.equal(modelIndex(hash(child.seed), child), 12 + (i & 3))
  assert.ok(stride(a.seed, false, true) / stride(a.seed, false) < 0.84)
  assert.ok(stride(a.seed, false, true) / stride(a.seed, false) > 0.76)
  assert.ok(stride(a.seed, false, false, true) > 2.06)
  draw([child], 1)
  let top = -Infinity,
    base = Infinity
  const positions = geometry.attributes.position
  for (let k = 0; k < stats.vertices; k++) {
    top = Math.max(top, positions.getY(k))
    base = Math.min(base, positions.getY(k))
  }
  assert.ok(top - base > 1.26 && top - base < 1.49)
  assert.ok(Math.abs(base - a.y) < 0.005)
  const jog = { ...a, jog: true, action: 'hurry', rain: true }
  draw([jog], 2)
  assert.ok(!group.getObjectByName('Güneş · şapkalar').visible)
  assert.ok(!group.getObjectByName('Yağmur · şemsiyeler').visible)
  const dog = { ...a, dog: true, x: 136.4, z: -704.5, yaw: -1.22, stature: 0.955 }
  draw([dog], 3)
  motion.sample(dog, 3, hash(dog.seed))
  const palm = world(get('R_Finger2'), dog)
  assert.ok(
    Math.hypot(palm.x - dog.hand[0], palm.z - dog.hand[2]) < 0.0001 && Math.abs(palm.y - dog.hand[1]) < 0.064,
  )
  assert.ok(!group.getObjectByName('Yalı · bez çantalar').visible)
  const id = hash(a.seed)
  for (const stature of [0.965, 1.052]) {
    const ride = { ...a, ride: true, stature }
    const body = library.models[modelIndex(id, ride)][0]
    for (let f = 0; f < 16; f++) {
      ride.phase = f / 16
      draw([ride], 4 + f * 0.03)
      motion.sample(ride, 4 + f * 0.03, id)
      assert.ok(world(get('Head'), ride).distanceTo(new T.Vector3(...ride.head)) < 0.0001)
      for (const d of [1, -1]) {
        const grip = scaleModel(get(d === 1 ? 'L_Finger2' : 'R_Finger2'), ride)
        errors.bar = Math.max(errors.bar, grip.distanceTo(new T.Vector3(d * 0.3, 1.118, 0.56)))
        // Check the sole over the actual pedal surface for the complete turn.
        const crank = 2 * Math.PI * ride.phase
        const z = 0.18 + d * 0.17 * Math.sin(crank)
        let sole = Infinity,
          saddle = Infinity
        for (let k = 0; k < stats.vertices; k++) {
          const px = positions.getX(k),
            py = positions.getY(k) - ride.y,
            pz = positions.getZ(k)
          if (Math.abs(px - d * 0.15) < 0.058 && Math.abs(pz - z) < 0.056) sole = Math.min(sole, py)
          if (
            body.p[6 * k + 1] > 0.765 &&
            body.p[6 * k + 1] < 1.07 &&
            Math.abs(px) < 0.067 &&
            Math.abs(pz) < 0.113
          )
            saddle = Math.min(saddle, py)
        }
        errors.pedal = Math.max(errors.pedal, Math.abs(sole - (0.319 + d * 0.17 * Math.cos(crank))))
        errors.saddle = Math.max(errors.saddle, Math.abs(saddle - 0.903))
      }
    }
    ride.effort = 0
    draw([ride], 5)
    let ground = Infinity
    for (let k = 0; k < stats.vertices; k++)
      if (positions.getX(k) < -0.1) ground = Math.min(ground, positions.getY(k) - ride.y)
    errors.ground = Math.max(errors.ground, Math.abs(ground))
  }
}
console.log('Maximum cycling deviations in metres', errors)
assert.ok(errors.ground < 0.009 && errors.bar < 0.025 && errors.pedal < 0.018 && errors.saddle < 0.031)

// Mixed-role saturation. All candidates report a near camera, exercising the
// rank limits as well as all three levels. Attachments must remain in sync.
const mixed = Array.from({ length: 112 }, (_, i) => ({
  ...actors[i % actors.length],
  seed: i * 14778 + 3,
  x: (i - 78) * 11.7,
  z: (i % 11) * 1.25,
  yaw: i * 0.741,
  stature: 0.965 + 0.004 * (i % 20),
  phase: ((i * 21) % 67) / 67,
  child: i % 7 === 0,
  ride: i % 7 === 1,
  jog: i % 7 === 2,
  bag: i % 7 === 3,
  dog: i % 7 === 4,
  rain: i % 3 === 0,
  look: 0.85 * Math.sin(i),
  distance: 0.05,
}))
for (let n = 0; n < 16; n++) {
  for (const p of mixed) {
    p.phase = (p.phase + 0.16) % 1
    p.effort = 0.5 * (1 + Math.sin(n * 0.43))
  }
  draw(mixed, n / 30)
}
assert.deepEqual([stats.people, stats.near, stats.middle, stats.far], [112, 12, 24, 76])
for (const attr of Object.values(geometry.attributes)) {
  assert.ok(attr.count >= stats.vertices && attr.array.every(Number.isFinite))
}
assert.ok(geometry.drawRange.count <= geometry.index.count)
assert.ok(geometry.index.array.subarray(0, geometry.drawRange.count).every((i) => i < stats.vertices))
for (const p of mixed) {
  if (p.ride) assert.ok(p.head?.every(Number.isFinite))
  if (p.dog) assert.ok(p.hand?.every(Number.isFinite))
}
console.log('Mixed residents', stats.people, 'triangles', stats.triangles)
