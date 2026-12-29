import { hash } from '../identity.ts'
export { hash } from '../identity.ts'
import * as T from 'three'
import { library } from './library.ts'
import { createBicyclePose } from './bicycle.ts'
import type { Pose } from './index.ts'
const { rigs, clips, joint } = library
const up = new T.Vector3(0, 1, 0),
  one = new T.Vector3(1, 1, 1)
const axes = joint.map((name) =>
  name.match(/^[LR]_(Clavicle|UpperArm|Forearm|Hand|Finger)/) ? (name[0] === 'L' ? 1 : 2) : 0,
)
// Distinct low three bits remain distinct for adult pairs selected by
// companion(). A slot has one wardrobe alternate, always of the same rig.
const athletic = [10, 11, 10, 1, 10, 7, 0, 11]
export function modelIndex(id: number, person: Pick<Pose, 'child' | 'ride' | 'jog'>) {
  if (person.child) return 12 + (id & 3)
  if (person.ride || person.jog) return athletic[id & 7]
  const slot = id & 7
  if ((id >>> 9) & 1) {
    if (slot === 0) return 8
    if (slot === 7) return 9
  }
  return slot
}
export const actorWidth = (id: number, size: number) => (0.957 + ((id >>> 18) & 31) * 0.0033) * size
const legRatio = (id: number) => (id & 1 ? 0.79 : 0.82)
function choose(id: number, hurry: boolean, jog = false) {
  if (jog) return 10
  if (hurry) return (id & 0x30) === 0 ? 3 : 1
  if ((id & 7) === 3 || (id & 7) === 2 || ((id >>> 7) & 7) === 0) return 2
  return ((id >>> 7) & 7) === 1 ? 3 : 0
}
export function stride(seed: number, hurry = false, child = false, jog = false) {
  const id = hash(seed)
  return clips[id & 1][choose(id, hurry, jog)].step * (child ? legRatio(id) : 1)
}
type Clip = (typeof clips)[number][number]
// The root trajectory has been removed from each source clip offline.
// Interpolate across the final frame too, with hemisphere-correct quaternions.
class Sample {
  root = new T.Vector3()
  poses = new Float32Array(0)
  i = 0
  j = 0
  mix = 0
  set(clip: Clip, t: number) {
    const x = (t - Math.floor(t)) * clip.frames,
      f = Math.floor(x)
    this.mix = x - f
    const p = (this.poses = clip.poses),
      a = f * library.stride,
      b = ((f + 1) % clip.frames) * library.stride
    this.i = a + 3
    this.j = b + 3
    this.root.set(
      p[a] + (p[b] - p[a]) * this.mix,
      p[a + 1] + (p[b + 1] - p[a + 1]) * this.mix,
      p[a + 2] + (p[b + 2] - p[a + 2]) * this.mix,
    )
  }
  q(i: number, out: T.Quaternion) {
    const a = this.i + 4 * i,
      b = this.j + 4 * i,
      p = this.poses
    const s = 1 - this.mix,
      t =
        p[a] * p[b] + p[a + 1] * p[b + 1] + p[a + 2] * p[b + 2] + p[a + 3] * p[b + 3] < 0
          ? -this.mix
          : this.mix
    return out
      .set(
        p[a] * s + p[b] * t,
        p[a + 1] * s + p[b + 1] * t,
        p[a + 2] * s + p[b + 2] * t,
        p[a + 3] * s + p[b + 3] * t,
      )
      .normalize()
  }
}
export function createMotion() {
  const palette = new Float32Array(16 * joint.length)
  const bones = joint.map(() => new T.Matrix4())
  const cycle = createBicyclePose(bones, palette)
  const rotations = joint.map(() => new T.Quaternion())
  const idle = new Sample(),
    step = new Sample(),
    rain = new Sample(),
    load = new Sample()
  const q = new T.Quaternion(),
    tmp = new T.Quaternion(),
    delta = new T.Quaternion(),
    mat = new T.Matrix4()
  const point = new T.Vector3(),
    pelvis = new T.Vector3()
  // Freeze the outgoing local pose only at a change of action. Ordinary
  // gait changes within the same action follow the supplied effort directly.
  const history = new Map<
    number,
    {
      action: Pose['action']
      last: number
      transition: number
      current: T.Quaternion[]
      previous: T.Quaternion[]
      seen: number
    }
  >()
  let frame = 0
  function begin() {
    frame++
    if (frame % 30 === 0 || history.size > 300)
      for (const [id, state] of history) if (state.seen < frame - 2) history.delete(id)
  }
  function sample(pose: Pose, time: number, id: number) {
    if (pose.ride && !pose.child) {
      cycle(pose, id, actorWidth(id, pose.stature))
      return
    }
    const gender = id & 1,
      rig = rigs[gender + (pose.child ? 2 : 0)],
      set = clips[gender],
      action = pose.action
    const gesturing = action === 'talk' || action === 'phone' || action === 'wave'
    const moving = action === 'hurry' || action === 'walk'
    const effort = pose.action === 'sit' ? 0 : T.MathUtils.clamp(pose.effort, 0, 1)
    let state = history.get(id)
    if (!state) {
      state = {
        action,
        last: time,
        transition: -1,
        current: joint.map(() => new T.Quaternion()),
        previous: joint.map(() => new T.Quaternion()),
        seen: frame,
      }
      history.set(id, state)
    }
    if (state.action !== action) {
      state.transition = time - state.last > 0.33 || action === 'sit' || state.action === 'sit' ? -1 : time
      for (let i = 0; i < joint.length; i++) state.previous[i].copy(state.current[i])
      state.action = action
    }
    if (time <= state.last || state.seen < frame - 1) state.transition = -1
    state.last = time
    state.seen = frame
    const fade = state.transition < 0 ? 1 : T.MathUtils.smoothstep(time - state.transition, 0, 0.24)
    const rhythm = 0.93 + ((id >>> 10) & 31) * 0.004
    const sec = time * rhythm + ((id >>> 8) % 347) * 0.181
    const stationary =
      set[action === 'sit' ? 8 : action === 'wave' ? 4 : action === 'talk' ? 7 : action === 'phone' ? 6 : 5]
    let phase = sec / stationary.duration
    // Texting includes taking the phone from a pocket. Keep the screen in
    // hand for this state, looping through the central part of the clip.
    if (action === 'phone') phase = 0.5 + 0.273 * Math.sin(sec * 0.38)
    if (action === 'wave')
      phase = gender ? 0.39 + 0.27 * Math.sin(sec * 2.25) : 0.324 + 0.118 * Math.sin(sec * 2.55)
    idle.set(stationary, phase)
    step.set(set[choose(id, action === 'hurry', pose.jog)], pose.phase)
    const shelter = pose.rain && !pose.jog
    if (shelter) rain.set(set[9], sec / set[9].duration)
    const carrying = pose.bag || pose.dog
    if (carrying) load.set(set[11], sec / set[11].duration)
    pelvis.copy(idle.root).lerp(step.root, effort)
    if (pose.child) pelvis.multiplyScalar(legRatio(id))
    if (action === 'sit') pelvis.y += 0.46 / pose.stature - 0.46 * (pose.child ? legRatio(id) : 1)
    const headTurn = (pose.look || 0) * 0.91 + 0.048 * Math.sin(sec * 1.27)
    for (let i = 0; i < rig.length; i++) {
      const b = rig[i]
      const arm = axes[i]
      if (arm === 1 && shelter) rain.q(i, q)
      else {
        const walk = gesturing ? (arm || i === 5 ? 0 : i === 2 || i === 3 || i === 4 ? 0.23 : effort) : effort
        if (walk > 0.999) step.q(i, q)
        else {
          idle.q(i, q)
          if (walk > 0) q.slerp(step.q(i, tmp), walk)
        }
      }
      if (arm === 2 && carrying) {
        // Relaxed walking with a load. Retain some of the gait at the
        // shoulder and keep a closed grasp around a handle or leash.
        const finger = joint[i].includes('Finger')
        q.slerp(load.q(i, tmp), finger ? 1 : pose.dog ? 0.51 : 0.75)
      }
      if (i === 6 && action === 'talk') {
        q.multiply(delta.setFromAxisAngle(up, 0.023 * (1 + Math.sin(23 * sec))))
      }
      if (fade < 1 && (arm || i < 7) && !(arm === 1 && pose.rain)) q.slerp(state.previous[i], 1 - fade)
      state.current[i].copy(q)
      if (b.parent < 0) {
        point.copy(pelvis)
        rotations[i].copy(q)
      } else {
        point.copy(b.local).applyMatrix4(bones[b.parent])
        rotations[i].multiplyQuaternions(rotations[b.parent], q)
      }
      if (i === 5) {
        rotations[i].premultiply(delta.setFromAxisAngle(up, headTurn))
        if (action === 'talk' || action === 'sit' || moving) {
          tmp.setFromAxisAngle(up, 0.018 * Math.sin(sec * (moving ? 1.8 : 3.4)))
          rotations[i].multiply(tmp)
        }
      }
      bones[i].compose(point, rotations[i], one)
      mat.multiplyMatrices(bones[i], b.bind).toArray(palette, i * 16)
    }
  }
  return { palette, bones, sample, begin }
}
