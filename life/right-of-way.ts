import type { Drive } from '../src/drive.ts'
import type { Agent, Dimensions } from '../src/traffic/simulation.ts'
import type { CrossingRoute, WalkPoint } from './routes/index.ts'
import type { Pose } from './people/index.ts'

const { abs, min, max, sqrt, sin, cos } = Math
export type Vehicle = Pick<
  Agent,
  | 'x'
  | 'z'
  | 'dx'
  | 'dz'
  | 'speed'
  | 'length'
  | 'width'
  | 'pedestrianSpeed'
  | 'pedestrianBehind'
  | 'pedestrianRoom'
> & { lateral?: number }
export function driver(p: Readonly<Drive>, spec: Dimensions): Vehicle {
  const sign = p.speed < -0.03 || (abs(p.speed) <= 0.03 && p.gear < 0) ? -1 : 1
  const dx = -sin(p.yaw),
    dz = -cos(p.yaw),
    offset = spec.front - spec.length * 0.5
  return {
    x: p.x + dx * offset,
    z: p.z + dz * offset,
    dx: dx * sign,
    dz: dz * sign,
    speed: abs(p.speed),
    lateral: sign * p.lateralSpeed,
    length: spec.length,
    width: spec.width,
  }
}
function limit(v: Vehicle, room: number, braking: number) {
  const free = max(0, room)
  v.pedestrianSpeed = min(v.pedestrianSpeed ?? Infinity, sqrt(2 * braking * free), 1.8 * free)
}
// Project the vehicle's swept width onto the actual crossing segment.
// A parked vehicle on the paint must be able to leave. An approaching car
// already inside its stopping distance goes first while the walker waits.
export function negotiate(
  route: CrossingRoute,
  cars: Vehicle[],
  player: Vehicle,
  committed: boolean,
  wet: boolean,
) {
  const [cx, cz] = route.center,
    tx = cos(route.angle),
    tz = sin(route.angle)
  let safe = true,
    stopped = false,
    hurry = false,
    glance = 0,
    nearest = Infinity
  const queue: { line: number; direction: number; gap: number; moving: boolean }[] = []
  for (const v of cars) {
    const x = cx + tx * route.offset - v.x,
      z = cz + tz * route.offset - v.z
    if (abs(x) > 85 || abs(z) > 85) continue
    // A fast car can still be on the curved connector into the street.
    // Delay stepping off the kerb while it is closing within a narrow cone,
    // even if its current tangent would just miss the end of the paint.
    const ahead = x * v.dx + z * v.dz
    const side = abs(x * v.dz - z * v.dx)
    if (
      !committed &&
      v.speed > 3 &&
      ahead > 0 &&
      ahead < v.speed * 1.7 + 2 &&
      side < min(0.55 * ahead, route.halfWidth + 3.8)
    )
      safe = false
    const parallel = v.dx * tx + v.dz * tz
    if (abs(parallel) < 0.42) continue
    const along = (x * tx + z * tz) / parallel
    const lateral = (x * v.dz - z * v.dx) / parallel
    const gap = along - v.length * 0.5
    if (
      lateral < -route.edges[0] - 0.25 ||
      lateral > route.edges[1] + 0.25 ||
      gap > 72 ||
      along < -v.length * 0.5 - 0.5
    )
      continue
    if (abs(gap) < nearest) {
      nearest = abs(gap)
      glance = Math.sign(parallel)
    }
    const human = v === player
    if (gap < 0.75 && !committed) {
      safe = false
      continue
    }
    const tooLate = gap < 1.55 + (v.speed * v.speed) / (wet ? 10 : 13)
    if (!committed && tooLate && v.speed > 0.45) {
      safe = false
      continue
    }
    const eta = gap / max(0.1, v.speed)
    if ((gap < 12 && v.speed < 0.55) || (v.speed > 0.55 && eta < 6.6))
      queue.push({ line: lateral, direction: parallel, gap, moving: v.speed > 0.55 })
    if (gap < 12 && v.speed < 0.55) stopped = true
    if (committed && eta < 2.3 && v.speed > 3) hurry = true
    // Only computer-controlled drivers can be asked to yield.
    if (!human) limit(v, gap - 2.1, wet ? 3 : 3.8)
    if (committed && !human && gap >= 0)
      v.pedestrianRoom = min(v.pedestrianRoom ?? Infinity, max(0, gap - 1.05))
  }
  // A queue behind a stopped car does not occupy the adjacent lane.
  // Check both directions and each lane separately, independent of array order.
  if (!committed)
    for (const q of queue) {
      if (
        q.moving &&
        !queue.some(
          (o) => !o.moving && o.gap < q.gap && o.direction * q.direction > 0 && abs(o.line - q.line) < 1.65,
        )
      )
        safe = false
    }
  return { safe, stopped, hurry, glance }
}
// Exact rectangular vehicle clearance in the local frame, including reverse.
export function clearance(v: Vehicle, x: number, z: number) {
  const dx = x - v.x,
    dz = z - v.z
  return max(abs(dx * v.dx + dz * v.dz) - v.length * 0.5, abs(dx * v.dz - dz * v.dx) - v.width * 0.5)
}
export function protect(v: Vehicle, p: Pick<Pose, 'x' | 'z' | 'ride'>) {
  const x = p.x - v.x,
    z = p.z - v.z
  if (abs(x) > 65 || abs(z) > 65) return
  const along = x * v.dx + z * v.dz
  if (abs(x * v.dz - z * v.dx) > v.width * 0.5 + (p.ride ? 0.88 : 0.44)) return
  const gap = abs(along) - v.length * 0.5 - (p.ride ? 0.78 : 0)
  if (along < 0) {
    if (gap < 1.6) v.pedestrianBehind = true
  } else if (gap < max(3, (v.speed * v.speed) / 10 + 3)) limit(v, gap - 0.9, 4.6)
}

// Predict intersection of the car's swept rectangle with the remaining
// stripe. The walker's escape stays on the validated kerb-to-kerb segment.
export function crossingRisk(v: Vehicle, p: Pick<Pose, 'x' | 'z'>, end: WalkPoint, pace: number) {
  const drift = v.lateral ?? 0
  const speed = Math.hypot(v.speed, drift)
  if (speed < 0.45) return
  const x = p.x - v.x,
    z = p.z - v.z
  const dx = (v.dx * v.speed - v.dz * drift) / speed
  const dz = (v.dz * v.speed + v.dx * drift) / speed
  const reach = (v.length * v.speed + v.width * abs(drift)) / (2 * speed) + 0.48
  const margin = (v.width * v.speed + v.length * abs(drift)) / (2 * speed) + 0.72
  const ahead = x * dx + z * dz
  const side = x * dz - z * dx
  const across = (end[0] - p.x) * dz - (end[1] - p.z) * dx
  // A car leaving the crossing or travelling alongside it is harmless.
  if (ahead < -reach || (abs(side) > margin && side * (side + across) > 0 && abs(side + across) > margin))
    return
  const length = Math.hypot(end[0] - p.x, end[1] - p.z)
  if (length < 0.05) return
  const t = abs(across) > 0.001 ? min(1, max(0, -side / across)) : 0
  const projected = ahead + t * ((end[0] - p.x) * dx + (end[1] - p.z) * dz)
  if (projected < -reach) return
  const eta = (projected - reach) / speed
  const progress = side * Math.sign(across)
  const exit = ((margin - progress) * length) / max(0.01, abs(across))
  if (eta > min(9, exit / pace + 1.05)) return
  // Never turn back across a lane already cleared. Allow a short burst
  // forward when that clears the lane comfortably before the bumper arrives.
  if (progress >= 0 || (progress > -0.45 && eta > exit / 3.45 + 0.46)) return 'hurry'
  return 'retreat'
}
