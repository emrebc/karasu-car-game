import * as T from 'three'
import { library } from './library.ts'
import type { Pose } from './index.ts'

const { joint, rigs } = library
const xAxis = new T.Vector3(1, 0, 0),
  yAxis = new T.Vector3(0, 1, 0)
const one = new T.Vector3(1, 1, 1)
const shaft = new T.Vector3(0, -0.37, 0.93).normalize()
const pitch = (q: T.Quaternion, a: number) => q.setFromAxisAngle(xAxis, a)
const tmp = new T.Vector3(),
  across = new T.Vector3(),
  along = new T.Vector3(),
  normal = new T.Vector3()
const basis = new T.Matrix4()
function orientation(dst: T.Quaternion, a: T.Vector3, b: T.Vector3) {
  along.copy(a).normalize()
  normal.crossVectors(b, along).normalize()
  across.crossVectors(along, normal)
  return dst.setFromRotationMatrix(basis.makeBasis(across, along, normal))
}
function bindRig(rig: (typeof rigs)[number]) {
  const rest = rig.map((b) => new T.Vector3().setFromMatrixPosition(b.bind.clone().invert()))
  const limbs = [1, -1].map((sign) => {
    const side = sign === 1 ? 'L_' : 'R_'
    const index = (key: string) => joint.indexOf(side + key)
    const thigh = index('Thigh'),
      calf = index('Calf'),
      foot = index('Foot'),
      toe = index('Toe0')
    const shoulder = index('UpperArm'),
      elbow = index('Forearm'),
      hand = index('Hand')
    const finger = index('Finger2')
    const handDir = rest[finger].clone().sub(rest[hand])
    const handAcross = rest[index('Finger1')].clone().sub(rest[index('Finger4')])
    const palm = orientation(new T.Quaternion(), shaft, new T.Vector3(-sign, 0, 0)).multiply(
      orientation(new T.Quaternion(), handDir, handAcross).invert(),
    )
    const wrist = handDir.clone().applyQuaternion(palm)
    const fingers = Array.from({ length: 5 }, (_, j) => index('Finger' + j))
    return {
      sign,
      thigh,
      calf,
      foot,
      toe,
      shoulder,
      elbow,
      hand,
      finger,
      fingers,
      palm,
      wrist,
      kneePole: new T.Vector3(0.15 * sign, 0.33, 1),
      elbowPole: new T.Vector3(0.59 * sign, -0.62, -0.92),
    }
  })
  return { rest, limbs }
}

// The bicycle is metric, regardless of the rider's scale. Solve in undistorted
// avatar space so grip and pedal contacts survive a non-uniform body width.
export function createBicyclePose(bones: T.Matrix4[], palette: Float32Array) {
  const data = rigs.slice(0, 2).map(bindRig)
  const restMatrices = rigs.slice(0, 2).map((r) => r.map((b) => b.bind.clone().invert()))
  const transform = joint.map(() => new T.Matrix4())
  const a = new T.Vector3(),
    b = new T.Vector3(),
    c = new T.Vector3(),
    knee = new T.Vector3()
  const target = new T.Vector3(),
    anchor = new T.Vector3(),
    axis = new T.Vector3(),
    pole = new T.Vector3()
  const trunk = new T.Quaternion(),
    turn = new T.Quaternion(),
    ankle = new T.Quaternion()
  const rotation = new T.Quaternion(),
    digit = new T.Quaternion()
  function around(i: number, q: T.Quaternion, origin: T.Vector3, destination: T.Vector3) {
    tmp.copy(origin).applyQuaternion(q).negate().add(destination)
    transform[i].compose(tmp, q, one)
  }
  function solve(
    rest: T.Vector3[],
    upper: number,
    lower: number,
    end: number,
    start: T.Vector3,
    goal: T.Vector3,
    guide: T.Vector3,
  ) {
    axis.subVectors(goal, start)
    const distance = Math.max(0.00001, axis.length())
    axis.divideScalar(distance)
    const upperL = rest[upper].distanceTo(rest[lower]),
      lowerL = rest[lower].distanceTo(rest[end])
    const reach = Math.min(distance, upperL + lowerL - 0.0005)
    const run = (upperL * upperL + reach * reach - lowerL * lowerL) / (2 * reach)
    pole.copy(guide).addScaledVector(axis, -guide.dot(axis)).normalize()
    knee
      .copy(start)
      .addScaledVector(axis, run)
      .addScaledVector(pole, Math.sqrt(Math.max(0, upperL * upperL - run * run)))
    rotation.setFromUnitVectors(
      a.subVectors(rest[lower], rest[upper]).normalize(),
      b.subVectors(knee, start).normalize(),
    )
    around(upper, rotation, rest[upper], start)
    rotation.setFromUnitVectors(
      a.subVectors(rest[end], rest[lower]).normalize(),
      b.subVectors(goal, knee).normalize(),
    )
    around(lower, rotation, rest[lower], knee)
  }
  return (pose: Pose, id: number, width: number) => {
    const size = pose.stature,
      gender = id & 1
    const { rest, limbs } = data[gender],
      rig = rigs[gender]
    const theta = pose.phase * 2 * Math.PI
    const braced = 1 - T.MathUtils.smoothstep(pose.effort, 0, 0.2)
    const lean = 0.535 + 0.016 * Math.cos(2 * theta) - 0.15 * braced
    pitch(trunk, lean)
    // Pelvis pivots sit above the load-bearing surface. Account for the
    // different offsets of the two rigs and the thickness of sports shoes.
    const seatOffset = gender ? 0.111 : 0.145
    target.set(0.008 * Math.sin(theta), 0.91 / size + seatOffset + 0.003 * Math.cos(2 * theta), -0.022)
    // To stop, slide off the front of the saddle before planting the right
    // foot. The left shoe stays on the moving pedal as the crank slows.
    target.lerp(c.set(-0.055, 0.847, 0.128), braced)
    around(0, trunk, rest[0], target)
    for (let i = 1; i < 5; i++) transform[i].copy(transform[0])
    const head = 5
    turn.setFromAxisAngle(yAxis, 0.72 * (pose.look || 0)).multiply(pitch(rotation, 0.074))
    anchor.copy(rest[head]).applyMatrix4(transform[0])
    around(head, turn, rest[head], anchor)
    transform[6].copy(transform[head])
    for (const leg of limbs) {
      const { sign, thigh, calf, foot, toe, shoulder, elbow, hand, finger, palm, wrist } = leg
      // Set the ball of the foot over the axle and let the heel follow the crank.
      const crank = theta + (sign > 0 ? 0 : Math.PI)
      const f = Math.cos(crank),
        s = Math.sin(crank)
      ankle.setFromAxisAngle(yAxis, -sign * 0.155).multiply(pitch(rotation, 0.088 * f - 0.034))
      if (sign < 0) ankle.slerp(rotation.identity(), braced)
      const heel = c.set(sign * 0.02, -rest[foot].y, 0.106).applyQuaternion(ankle)
      target
        .set(
          (sign * 0.15) / width,
          (0.31 + f * 0.17 + (gender ? 0.009 : 0.014)) / size,
          (0.18 + s * 0.17) / width,
        )
        .sub(heel)
      if (sign < 0)
        target.lerp(c.set(-0.228 / width, rest[foot].y + (gender ? -0.001 : 0.003), -0.069 / width), braced)
      around(foot, ankle, rest[foot], target)
      transform[toe].copy(transform[foot])
      anchor.copy(rest[thigh]).applyMatrix4(transform[0])
      solve(rest, thigh, calf, foot, anchor, target, leg.kneePole)

      transform[shoulder - 1].copy(transform[0])
      // The second knuckle sits just over the bar. Fingers curl around its
      // front edge, while the thumb stays underneath the rubber grip.
      target.set((sign * 0.3) / width, 1.135 / size, 0.574 / width).sub(wrist)
      around(hand, palm, rest[hand], target)
      anchor.copy(rest[shoulder]).applyMatrix4(transform[0])
      solve(rest, shoulder, elbow, hand, anchor, target, leg.elbowPole)
      for (let j = 0; j < 5; j++) {
        for (let depth = 0; depth < 3; depth++) {
          const i = leg.fingers[j] + depth
          const parent = depth === 0 ? hand : i - 1
          anchor.copy(rest[i]).applyMatrix4(transform[parent])
          pitch(digit, j === 0 ? 0.19 : 0.92 + 0.55 * depth).multiply(palm)
          around(i, digit, rest[i], anchor)
        }
      }
    }
    for (let i = 0; i < rig.length; i++) {
      const m = transform[i]
      m.toArray(palette, 16 * i)
      bones[i].multiplyMatrices(m, restMatrices[gender][i])
    }
  }
}
