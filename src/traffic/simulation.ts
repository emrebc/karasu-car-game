import type { Drive } from '../drive.ts'
import { makeNetwork, type Lane, type Network, type Start, type Turn } from './network.ts'
const { min, max, abs, cos, sin, hypot, sqrt } = Math
export const fleet = [
  { name: 'Civic', length: 4.638, width: 1.81, front: 1.38, rear: 1.285, radius: 0.325 },
  { name: 'Tucson', length: 4.532, width: 1.86, front: 1.285, rear: 1.389, radius: 0.357 },
  { name: 'Octavia', length: 4.686, width: 1.814, front: 1.442, rear: 1.236, radius: 0.303 },
  { name: 'Astra', length: 4.466, width: 1.97, front: 1.262, rear: 1.428, radius: 0.348 },
]
export type Dimensions = { front: number; length: number; width: number }
type Body = { x: number; z: number; dx: number; dz: number; speed: number; length: number; width: number }
export type Agent = Body & {
  id: number
  model: number
  paint: number
  lane: Lane
  turn: Turn
  distance: number
  pace: number
  target: number
  travel: number
  brake: number
  hold: number
  waiting: number
  pedestrianRoom?: number
  pedestrianSpeed?: number
  pedestrianBehind?: boolean
  yieldFor: number
  previous?: { lane: Lane; turn: Turn }
}
const densities = [10, 22, 38]
// Reserve a second ring of agents on the road network beyond the visible
// bubble. A vehicle crossing either recycling boundary contributes no pixels.
const reserves = [7, 15, 26]
export const capacity = densities[2] + reserves[2]
export const visibilityLimit = 344
export function visibility(distance: number) {
  const t = max(0, min(1, (visibilityLimit - distance) / 98))
  return t * t * (3 - 2 * t)
}
function sqrDist(a: { x: number; z: number }, b: { x: number; z: number }) {
  return (a.x - b.x) ** 2 + (a.z - b.z) ** 2
}
function pose(a: Agent) {
  const lane = a.lane
  if (a.distance <= lane.length) {
    a.x = lane.x + lane.dx * a.distance
    a.z = lane.z + lane.dz * a.distance
    a.dx = lane.dx
    a.dz = lane.dz
    return
  }
  const d = a.distance - lane.length,
    { points, lengths } = a.turn
  let i = 1
  while (i < lengths.length - 1 && lengths[i] < d) i++
  const [x, z] = points[i - 1],
    [u, v] = points[i]
  const t = (d - lengths[i - 1]) / max(0.00001, lengths[i] - lengths[i - 1])
  a.x = x + (u - x) * t
  a.z = z + (v - z) * t
  const before = points[max(0, i - 2)],
    after = points[min(points.length - 1, i + 1)]
  const bx = i === 1 ? lane.dx : u - before[0]
  const bz = i === 1 ? lane.dz : v - before[1]
  const ex = i === points.length - 1 ? a.turn.lane.dx : after[0] - x
  const ez = i === points.length - 1 ? a.turn.lane.dz : after[1] - z
  const p = (1 - t) / max(0.001, hypot(bx, bz)),
    q = t / max(0.001, hypot(ex, ez))
  const vx = bx * p + ex * q,
    vz = bz * p + ez * q,
    n = max(0.001, hypot(vx, vz))
  a.dx = vx / n
  a.dz = vz / n
}
// The player can leave the lane network. Only their intended route is unknown.
function limit(a: Agent, b: Body, player: boolean) {
  const x = b.x - a.x,
    z = b.z - a.z
  if (abs(x) > 40 || abs(z) > 40) return
  const along = x * a.dx + z * a.dz
  if (along < 0) return
  const side = x * a.dz - z * a.dx,
    parallel = a.dx * b.dx + a.dz * b.dz
  const gap = along - (a.length + b.length) * 0.5
  const lateral = (a.width + b.width) * 0.5
  if (abs(side) < lateral + 0.27) {
    const speed = max(0, b.speed * parallel)
    const room = max(0, gap - 2.1)
    a.target = min(
      a.target,
      sqrt(speed * speed + 8 * room),
      speed + room * 0.67,
      room < 0.1 ? 0 : max(speed, room),
    )
  }
  if (!player) return
  const cross = a.dx * b.dz - a.dz * b.dx
  if (abs(cross) < 0.26 || abs(side) < lateral) return
  const at = (x * b.dz - z * b.dx) / cross,
    bt = side / cross
  if (at < 0 || bt < 0 || at > 30 || bt > 30) return
  const ta = at / max(a.speed, 2),
    tb = bt / max(b.speed, 0.1)
  if (abs(ta - tb) < 1.6 && tb < 3.4) a.target = min(a.target, sqrt(8 * max(0, at - 5)))
}
// Capsule contacts use the same steering and velocity conventions as Drive.
// A lane constrains the other car laterally, but its longitudinal momentum
// changes in the collision. A glancing blow also applies a yaw impulse.
export function contact(player: Drive, spec: Dimensions, a: Agent) {
  if (sqrDist(player, a) > 36) return false
  const dx = -sin(player.yaw),
    dz = -cos(player.yaw),
    r = spec.width * 0.5 + 0.025
  const half = (a.length - a.width) * 0.5,
    radius = r + a.width * 0.5
  let depth = 0,
    nx = 0,
    nz = 0,
    lever = 0
  for (let i = 0; i < 5; i++) {
    const offset = spec.front - r - i * 0.25 * (spec.length - 2 * r)
    const x = player.x + dx * offset - a.x,
      z = player.z + dz * offset - a.z
    const t = min(half, max(-half, x * a.dx + z * a.dz))
    const vx = x - t * a.dx,
      vz = z - t * a.dz
    const len = hypot(vx, vz)
    if (len < 0.0001 || len >= radius - depth) continue
    depth = radius - len
    nx = vx / len
    nz = vz / len
    lever = offset
  }
  if (!depth) return false
  player.x += nx * depth
  player.z += nz * depth
  const front = nx * dx + nz * dz,
    right = nz * dx - nx * dz,
    arm = lever * right
  const normal = nx * a.dx + nz * a.dz
  const closing =
    front * player.speed + right * player.lateralSpeed + arm * player.turnRate - normal * a.speed
  const relativeFront = player.speed - a.speed * (dx * a.dx + dz * a.dz)
  const relativeSide = player.lateralSpeed + player.turnRate * lever - a.speed * (dx * a.dz - dz * a.dx)
  player.contacts.collect(-closing, Math.abs(front * relativeSide - right * relativeFront), -right, -front, true)
  if (closing < 0) {
    const impulse = (-1.1 * closing) / (1 + (arm * arm) / 1.64 + normal * normal)
    player.speed += impulse * front
    player.lateralSpeed += impulse * right
    player.turnRate = min(2, max(-2, player.turnRate + (arm * impulse) / 1.64))
    player.impact = max(player.impact, -closing)
    a.speed = min(24, max(0, a.speed - impulse * normal))
    a.brake = 0.6
    if (closing < -3) a.hold = 0.75
  }
  return true
}
// Emergency stop if two entries reach the same physical space between
// driver decisions. Compare both oriented boxes at the proposed pose.
function overlaps(a: Body, b: Body) {
  const x = b.x - a.x,
    z = b.z - a.z
  if (abs(x) > 5.5 || abs(z) > 5.5) return false
  const parallel = abs(a.dx * b.dx + a.dz * b.dz),
    cross = abs(a.dx * b.dz - a.dz * b.dx)
  return (
    2 * abs(x * a.dx + z * a.dz) < a.length + b.length * parallel + b.width * cross &&
    2 * abs(z * a.dx - x * a.dz) < a.width + b.width * parallel + b.length * cross &&
    2 * abs(x * b.dx + z * b.dz) < b.length + a.length * parallel + a.width * cross &&
    2 * abs(z * b.dx - x * b.dz) < b.width + a.width * parallel + a.length * cross
  )
}
// Sample the actual lane connector, not a tangent through the junction.
// Reuse poses across all neighbours for one decision, including short links.
const stride = 1.25
function forecast(a: Agent, route: Agent[]) {
  route[0] = a
  for (let i = 1; i <= 20; i++) {
    const sample = route[i] ?? (route[i] = { ...a })
    const prev = route[i - 1]
    sample.lane = prev.lane
    sample.turn = prev.turn
    sample.distance = prev.distance + stride
    while (sample.distance >= sample.lane.length + sample.turn.lengths.at(-1)!) {
      sample.distance -= sample.lane.length + sample.turn.lengths.at(-1)!
      sample.lane = sample.turn.lane
      if (sample.lane.exits.length !== 1) {
        sample.distance = min(sample.distance, sample.lane.length)
        pose(sample)
        return i
      }
      sample.turn = sample.lane.exits[0]
    }
    pose(sample)
  }
  return 20
}
function slow(a: Agent, room: number) {
  a.target = min(a.target, sqrt(8 * max(0, room)), max(0, room))
}
export function trafficFlow(world: Network) {
  const starts = makeNetwork(world)
  const cars: Agent[] = []
  let seed = 71973,
    next = 0,
    timer = 0,
    spawnTimer = 0,
    density = -1
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  const stats = { count: 0, density: 0, impacts: 0 }
  function choose(lane: Lane) {
    let best = lane.exits[0],
      score = -Infinity
    for (const exit of lane.exits) {
      const straight = lane.dx * exit.lane.dx + lane.dz * exit.lane.dz
      const preference = lane.ring
        ? exit.lane.ring
          ? 0
          : 0.09
        : lane.road.name === exit.lane.road.name
          ? 0.13
          : 0
      const value = straight * (lane.ring ? 0.12 : 0.65) + random() + preference
      if (value > score) {
        score = value
        best = exit
      }
    }
    return best
  }
  function place(start: Start) {
    const { lane, x, z, distance } = start
    const model = next++ % fleet.length,
      speed = lane.speed * (0.68 + random() * 0.24)
    const a: Agent = {
      x,
      z,
      lane,
      distance,
      model,
      id: next,
      paint: Math.floor(random() * 10),
      dx: lane.dx,
      dz: lane.dz,
      speed,
      length: fleet[model].length,
      width: fleet[model].width,
      turn: choose(lane),
      pace: 0.79 + random() * 0.23,
      target: speed,
      travel: 0,
      brake: 0,
      hold: 0,
      waiting: 0,
      yieldFor: 0,
    }
    cars.push(a)
  }
  function populate(p: Drive, initial: boolean, changed: boolean) {
    const count = densities[density] + (changed ? 0 : reserves[density])
    for (let i = cars.length - 1; i >= 0; i--) if (sqrDist(cars[i], p) > 426 ** 2) cars.splice(i, 1)
    if (cars.length > count) {
      cars.sort((a, b) => sqrDist(a, p) - sqrDist(b, p))
      // Density reductions drain the reserve first. Keep visible vehicles
      // under simulation until they leave the player's sight naturally.
      while (cars.length > count && sqrDist(cars[cars.length - 1], p) > visibilityLimit ** 2) cars.pop()
    }
    if (cars.length >= count) return
    const candidates: { start: Start; score: number }[] = []
    for (const start of starts) {
      const d = sqrDist(start, p)
      if (d < (initial ? 32 : visibilityLimit + 5) ** 2 || d > (initial ? 236 : 402) ** 2) continue
      const ahead = -(start.x - p.x) * sin(p.yaw) - (start.z - p.z) * cos(p.yaw)
      const road = start.lane.road
      const weight = road.kind === 'primary' || road.kind === 'trunk' ? 2.4 : 1
      const score = ((0.65 + random()) * weight * (ahead > 0 ? 1.4 : 1)) / sqrt(d)
      candidates.push({ start, score })
    }
    candidates.sort((a, b) => b.score - a.score)
    for (const { start } of candidates) {
      if (cars.some((b) => sqrDist(start, b) < (density === 2 ? 17 : 26) ** 2)) continue
      place(start)
      if (cars.length >= count) break
    }
  }
  const routes = new WeakMap<Agent, Agent[]>()
  const priority = new WeakMap<Agent, WeakMap<Agent, Agent>>()
  const counts = new WeakMap<Agent, number>()
  function path(a: Agent) {
    let route = routes.get(a)
    if (!route) {
      route = []
      routes.set(a, route)
    }
    if (!counts.get(a)) counts.set(a, forecast(a, route))
    return route
  }
  // A four-way stop may form a cycle even with consistent pairwise decisions.
  // Track only vehicles that are actually keeping another car stationary.
  const blockedBy = new WeakMap<Agent, Agent>()
  function yieldTo(a: Agent, b: Agent) {
    if (a.target < 0.15 && a.waiting > 1.5 && b.waiting > 1.5 && !a.yieldFor && !b.yieldFor)
      blockedBy.set(a, b)
  }
  function unjam() {
    for (const a of cars) {
      let b = blockedBy.get(a)
      if (!b || a.yieldFor) continue
      let first = a
      for (let i = 0; b && i < cars.length; i++) {
        if (b.yieldFor) break
        if (b === a) {
          const blocker = blockedBy.get(first)!
          const owner = first.id < blocker.id ? first : blocker
          priority.get(owner)?.set(owner === first ? blocker : first, first)
          blocker.yieldFor = 2.4
          blocker.waiting = 0
          break
        }
        if (b.id < first.id) first = b
        b = blockedBy.get(b)
      }
    }
  }
  function resolve(a: Agent, b: Agent) {
    const x = b.x - a.x,
      z = b.z - a.z
    if (x * x + z * z > 33 * 33) return
    const along = x * a.dx + z * a.dz,
      parallel = a.dx * b.dx + a.dz * b.dz
    if (parallel > 0.95 && abs(x * a.dz - z * a.dx) < (a.width + b.width) * 0.5 + 0.18) {
      priority.get(a)?.delete(b)
      if (along > 0) {
        limit(a, b, false)
        yieldTo(a, b)
      } else {
        limit(b, a, false)
        yieldTo(b, a)
      }
      return
    }
    const left = path(a),
      right = path(b)
    const na = counts.get(a)!,
      nb = counts.get(b)!
    // Find the first distance at which each path enters the shared area.
    // Distances are independent: one vehicle may already be inside it.
    let ia = Infinity,
      ib = Infinity
    for (let i = 0; i <= na; i++) {
      for (let j = 0; j <= nb && j <= ib; j++) {
        if (!overlaps(left[i], right[j])) continue
        ia = min(ia, i)
        ib = min(ib, j)
        break
      }
    }
    let locks = priority.get(a)
    if (!Number.isFinite(ia)) {
      locks?.delete(b)
      return
    }
    const da = ia * stride,
      db = ib * stride
    const ta = da / max(2, a.speed),
      tb = db / max(2, b.speed)
    // Keep the decision while the paths intersect, even as braking changes
    // arrival estimates. This avoids symmetric stops and repeated retries.
    let winner = locks?.get(b)
    // A vehicle already occupying the conflict zone must be allowed to leave.
    if (ia === 0 && ib > 0 && !a.yieldFor) winner = a
    if (ib === 0 && ia > 0 && !b.yieldFor) winner = b
    if (ia <= 2 && ib >= 5 && b.speed < 2) winner = a
    if (ib <= 2 && ia >= 5 && a.speed < 2) winner = b
    // Avoid starvation on a busy crossing. Keep priority for circulating
    // traffic and anyone who lacks enough distance for a comfortable stop.
    if (a.waiting > 6 && !b.lane.ring && db > 3 + (b.speed * b.speed) / 8 && da < 3 && b.waiting < 1)
      winner = a
    if (b.waiting > 6 && !a.lane.ring && da > 3 + (a.speed * a.speed) / 8 && db < 3 && a.waiting < 1)
      winner = b
    if (!winner) {
      if (a.lane.ring !== b.lane.ring) winner = a.lane.ring ? a : b
      else if (abs(ta - tb) > 1.15) winner = ta < tb ? a : b
      else {
        const straightA = a.lane.dx * a.turn.lane.dx + a.lane.dz * a.turn.lane.dz > 0.9
        const straightB = b.lane.dx * b.turn.lane.dx + b.lane.dz * b.turn.lane.dz > 0.9
        if (straightA !== straightB) winner = straightA ? a : b
        else if (straightA && abs(parallel) < 0.65) {
          // Resolve opposing straight approaches as a road, not as four
          // independent arrival-time ties that can lock the junction.
          if (a.lane.speed !== b.lane.speed) winner = a.lane.speed > b.lane.speed ? a : b
          else winner = abs(a.lane.dx) > abs(b.lane.dx) ? a : b
        } else if (abs(ta - tb) > 0.25) winner = ta < tb ? a : b
        else winner = a.id < b.id ? a : b
      }
    }
    if (!locks) {
      locks = new WeakMap()
      priority.set(a, locks)
    }
    locks.set(b, winner)
    if (ia === 0 && ib === 0 && a.waiting > 1.2 && b.waiting > 1.2 && !a.yieldFor && !b.yieldFor) {
      const give = winner === a ? b : a
      give.yieldFor = 2.4
      give.waiting = 0
    }
    if (winner === a) {
      slow(b, db - 2.1)
      if (db < 2.25) yieldTo(b, a)
    } else {
      slow(a, da - 2.1)
      if (da < 2.25) yieldTo(a, b)
    }
  }
  function plan(p: Drive, spec: Dimensions) {
    const human = {
      x: p.x,
      z: p.z,
      dx: -sin(p.yaw),
      dz: -cos(p.yaw),
      speed: p.speed,
      width: spec.width,
      length: spec.length,
    }
    for (const a of cars) {
      const approach = max(0, a.lane.length - a.distance)
      a.target = min(a.lane.speed * a.pace, sqrt(a.turn.speed ** 2 + 6 * approach))
      limit(a, human, true)
      counts.set(a, 0)
      blockedBy.delete(a)
      if (!a.lane.ring && a.turn.lane.ring) a.target = min(a.target, sqrt(17 + 5 * approach))
    }
    for (let i = 0; i < cars.length; i++) {
      const a = cars[i]
      for (let j = i + 1; j < cars.length; j++) {
        const b = cars[j]
        if (a.id < b.id) resolve(a, b)
        else resolve(b, a)
      }
    }
    unjam()
  }
  function step(p: Drive, spec: Dimensions, dt: number, level: number) {
    timer -= dt
    spawnTimer -= dt
    if (spawnTimer <= 0 || density !== level) {
      const initial = density < 0,
        changed = density !== level
      density = level
      populate(p, initial, changed)
      spawnTimer = 0.6
      timer = 0
      stats.count = cars.length
      stats.density = level
    }
    if (timer <= 0) {
      plan(p, spec)
      timer = 0.08
    }
    for (const a of cars) {
      const delta = (a.hold > 0 ? 0 : min(a.target, a.pedestrianSpeed ?? Infinity)) - a.speed
      a.speed += min(2.2 * dt, max(-7.8 * dt, delta))
      a.brake = delta < -0.8 || a.speed < 0.3 ? 0.26 : max(0, a.brake - dt)
      a.hold = max(0, a.hold - dt)
      a.waiting = a.speed < 0.3 ? a.waiting + dt : 0
      a.yieldFor = max(0, a.yieldFor - dt)
      let advance = a.speed * dt
      // A late turn into an occupied crossing must still leave a walkable gap.
      if (a.pedestrianRoom !== undefined && advance > a.pedestrianRoom) {
        advance = a.pedestrianRoom
        a.speed = 0
        a.brake = 0.35
      }
      if (a.yieldFor > 0) {
        a.speed = 0
        advance = !a.pedestrianBehind && a.yieldFor > 0.7 ? -min(dt * 1.15, a.previous ? 2 : a.distance) : 0
      }
      if (
        advance < 0 &&
        sqrDist(a, p) < (spec.length + a.length) ** 2 &&
        (p.x - a.x) * a.dx + (p.z - a.z) * a.dz < 0
      )
        advance = 0
      const oldLane = a.lane,
        oldTurn = a.turn,
        oldPrevious = a.previous,
        oldDistance = a.distance
      a.travel += advance
      a.distance += advance
      if (a.distance < 0 && a.previous) {
        a.lane = a.previous.lane
        a.turn = a.previous.turn
        a.previous = undefined
        a.distance += a.lane.length + a.turn.lengths.at(-1)!
      }
      while (a.distance >= a.lane.length + a.turn.lengths.at(-1)!) {
        a.distance -= a.lane.length + a.turn.lengths.at(-1)!
        a.previous = { lane: a.lane, turn: a.turn }
        a.lane = a.turn.lane
        a.turn = choose(a.lane)
      }
      pose(a)
      for (const b of cars) {
        if (a === b || !overlaps(a, b)) continue
        a.distance = oldDistance
        a.turn = oldTurn
        a.previous = oldPrevious
        a.lane = oldLane
        a.travel -= advance
        pose(a)
        a.speed = 0
        a.brake = 0.35
        // If a late arrival crossed its stop line, back that vehicle out.
        // Reversing the priority car would re-create the same blocked turn.
        if (a.waiting > 1.2 && b.waiting > 0.65 && !b.yieldFor && !a.yieldFor && b.target < 0.3) {
          b.yieldFor = 2.4
          b.waiting = 0
        }
        break
      }
      if (contact(p, spec, a) && p.impact > 1 && a.hold === 0.75) stats.impacts++
    }
  }
  function reset() {
    cars.length = 0
    timer = spawnTimer = 0
    density = -1
    stats.count = 0
  }
  return { cars, stats, reset, step }
}
