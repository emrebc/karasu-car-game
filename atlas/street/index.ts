import * as T from 'three'
import type { Building } from '../../src/world'
import { curbHeight } from '../../src/curbs.ts'
import { crowd, limit } from './pedestrian.ts'
import { streetMesh } from './objects.ts'
import { place, type World, type Root, type Site } from './placement.ts'

const tau = 2 * Math.PI
const cover = [0x283f57, 0x843d34, 0xa28b67, 0x28706c, 0x40404a, 0x48769b]
const ease = (t: number) => t * t * (3 - 2 * t)

// A complete out-and-back cycle has two decelerations, a pause and a
// half-turn at both ends. Distance travelled drives the step phase.
export function walk(s: Site, elapsed: number) {
  const stature = 0.83 + (s.seed % 133) * 0.001
  const speed = 0.96 + ((s.seed >>> 9) % 47) * 0.01
  const stride = 1.185 * stature
  const ramp = 0.42,
    turn = 1.18,
    moving = s.length / speed + ramp
  const leg = moving + turn
  const time = (elapsed + (leg * 2 * ((s.seed >>> 13) % 977)) / 977) % (2 * leg)
  const t = time % leg
  const back = time >= leg
  const travel =
    t < ramp
      ? (speed * t * t) / (2 * ramp)
      : t < moving - ramp
        ? speed * (t - ramp * 0.5)
        : s.length - (speed * Math.max(0, moving - t) ** 2) / (2 * ramp)
  const yaw =
    Math.atan2(s.dx, s.dz) +
    (back ? Math.PI : 0) +
    Math.PI * ease(Math.min(1, Math.max(0, (t - moving) / turn)))
  const u = (back ? -1 : 1) * (travel - s.length * 0.5)
  const phase = 0.25 + (Math.round(s.length / stride) * travel) / s.length
  const effort = ease(Math.max(0, Math.min(1, t / ramp, (moving - t) / ramp)))
  const sway = effort * 0.021 * Math.sin(phase * tau)
  return { x: s.x + u * s.dx + sway * s.dz, z: s.z + u * s.dz - sway * s.dx, yaw, phase, stature, effort }
}

export function addStreet(
  scene: T.Scene,
  world: World,
  obstacles: Building[] = [],
  roots: readonly Root[] = [],
) {
  const all = place(world, obstacles, roots)
  const fixed = new T.Group(),
    people = new T.Group()
  fixed.name = 'Yalı · sokak donatıları'
  people.name = 'Yalı · yaya hareketi'
  scene.add(fixed, people)
  const group = [1, 2, 3].map((k) => streetMesh(k, 24))
  fixed.add(...group)
  const umbrellas = streetMesh(0, limit),
    caps = streetMesh(4, limit)
  const walkers = crowd()
  if (walkers) people.add(walkers.mesh, umbrellas, caps)
  fixed.userData.sites = all.filter((s) => s.k !== 0)
  people.userData.sites = all.filter((s) => s.k === 0)
  const matrix = new T.Matrix4(),
    scale = new T.Vector3(),
    color = new T.Color()
  const nearest: Site[] = []
  let lastX = Infinity,
    lastZ = Infinity
  return (x: number, z: number, elapsed: number, night: boolean, weather: number) => {
    if ((lastX - x) ** 2 + (lastZ - z) ** 2 > 16) {
      nearest.length = 0
      for (const m of group) m.count = 0
      for (const s of all) {
        const d = (s.x - x) ** 2 + (s.z - z) ** 2
        if (d > 105 ** 2) continue
        if (s.k === 0) {
          if (d < 84 ** 2) nearest.push(s)
          continue
        }
        const m = group[s.k - 1]
        if (m.count === m.instanceMatrix.count) continue
        matrix.makeRotationY(-Math.atan2(s.dz, s.dx)).setPosition(s.x, curbHeight, s.z)
        m.setMatrixAt(m.count++, matrix)
      }
      for (const m of group) {
        m.visible = m.count > 0
        m.instanceMatrix.needsUpdate = true
      }
      const d = (s: Site) => (s.x - x) ** 2 + (s.z - z) ** 2
      nearest.sort((a, b) => d(a) - d(b))
      lastX = x
      lastZ = z
    }
    if (!walkers) return
    let n = 0,
      covers = 0
    const rain = weather === 2
    const accessory = rain ? umbrellas : caps
    caps.visible = umbrellas.visible = false
    for (const s of nearest) {
      if (n === limit) break
      if (night && s.seed % 5 < 3) continue
      const open = rain && s.seed % 4 !== 1
      const p = walk(s, elapsed)
      scale.setScalar(p.stature)
      matrix.makeRotationY(p.yaw).scale(scale).setPosition(p.x, curbHeight, p.z)
      const lift = walkers.place(n++, matrix, p.phase, open, s.seed, p.effort)
      if (open || (!rain && s.seed % 3 === 1)) {
        matrix.setPosition(p.x, curbHeight + p.stature * lift, p.z)
        accessory.setMatrixAt(covers, matrix)
        accessory.setColorAt(covers++, color.setHex(cover[(s.seed >>> 4) % cover.length]))
      }
    }
    walkers.flush(n)
    accessory.count = covers
    accessory.visible = covers > 0
    if (covers) {
      accessory.instanceColor!.needsUpdate = true
      accessory.instanceMatrix.needsUpdate = true
    }
  }
}
