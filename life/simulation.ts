import { hash, companion } from './identity.ts'
import type { Drive } from '../src/drive.ts'
import type { Dimensions, Agent } from '../src/traffic/simulation.ts'
import type { Site } from '../atlas/street/placement.ts'
import {
  chooseRole,
  dayOff,
  localHour,
  localPath,
  outing,
  sport,
  type Resident,
  type Gait,
} from './routines.ts'
import type { Corridor } from './coastal/index.ts'
import type { Pose } from './people/index.ts'
import type { CrossingRoute, WalkPoint } from './routes/index.ts'
import { crossingRisk, clearance, driver, negotiate, protect, type Vehicle } from './right-of-way.ts'

const { atan2, sin, cos, min, max, hypot, abs, PI } = Math
const clamp = (v: number, lo: number, hi: number) => min(hi, max(lo, v))
const angle = (v: number) => atan2(sin(v), cos(v))
type Person = Resident
function person(seed: number, at: WalkPoint, yaw: number, stride: Gait): Person {
  const stature = 0.89 + ((seed >>> 7) % 162) * 0.001
  return {
    seed,
    stature,
    x: at[0],
    z: at[1],
    y: 0.115,
    yaw,
    phase: (seed % 647) / 647,
    effort: 0,
    speed: 0,
    look: 0,
    rain: false,
    action: 'wait',
    step: stride(seed, false) * stature,
    fast: stride(seed, true) * stature,
  }
}
function orient(p: Person, yaw: number, look: number, dt: number) {
  p.yaw += clamp(angle(yaw - p.yaw), -3.9 * dt, 3.9 * dt)
  p.look += min(1, dt * 6.3) * (clamp(look, -1, 1) - p.look)
}
function pause(p: Person, action: Pose['action'], dt: number) {
  p.action = action
  p.speed = 0
  p.effort = max(0, p.effort - 4 * dt)
}
function move(p: Person, distance: number, pace: number, dt: number, acceleration = 2.65) {
  const target = min(pace, Math.sqrt(max(0, 2 * acceleration * distance)))
  p.speed += clamp(target - p.speed, -max(3.1, acceleration) * dt, acceleration * dt)
  return min(distance, p.speed * dt)
}
function walk(p: Person, x: number, z: number, pace: number, dt: number, hurry = false) {
  const distance = hypot(x - p.x, z - p.z)
  p.x = x
  p.z = z
  p.phase = (p.phase + distance / (hurry ? p.fast : p.step)) % 1
  p.effort += min(1, dt * 12) * (min(1, distance / (dt * pace)) - p.effort)
  p.action = hurry ? 'hurry' : 'walk'
}
function blocked(x: number, z: number, p: Person, cars: Vehicle[]) {
  for (const v of cars) {
    if (abs(x - v.x) > 5 || abs(z - v.z) > 5) continue
    const room = clearance(v, x, z)
    if (room < 0.57 && room < clearance(v, p.x, p.z) - 1e-8) return true
  }
  return false
}
const distance = (a: WalkPoint, b: WalkPoint) => hypot(a[0] - b[0], a[1] - b[1])
const heading = (a: WalkPoint, b: WalkPoint) => atan2(b[0] - a[0], b[1] - a[1])

// A meeting uses separate halves of a reserved path. Both people stop
// within conversational distance and leave only once both have arrived.
export function sidewalk(s: Site, stride: Gait) {
  const point = (f: number): WalkPoint => [s.x + f * s.dx, s.z + f * s.dz]
  const path = s.path ?? [point(-s.length / 2), point(s.length / 2)]
  const cumulative = [0]
  for (let i = 1; i < path.length; i++) cumulative.push(cumulative[i - 1] + distance(path[i - 1], path[i]))
  const end = cumulative.at(-1)!
  const seated = s.k === 2,
    pair = !seated && !s.beside && s.seed % 5 < 2
  const pace = 0.94 + ((s.seed >>> 11) % 52) * 0.01
  const members = Array.from({ length: pair ? 2 : 1 }, (_, i) => {
    const seed = i ? companion(s.seed, 0x7ebf3d4d) : s.seed
    const start = i ? end : 0,
      goal = pair ? end * 0.5 + (i ? 0.71 : -0.71) : end
    const pos = seated
      ? end * 0.5
      : pair && s.seed % 3 === 0
        ? goal
        : start + ((goal - start) * ((s.seed >>> 5) % 999)) / 999
    let j = 1
    while (cumulative[j] < pos) j++
    const yaw = seated ? atan2(-s.dz, s.dx) : heading(path[j - 1], path[j]) + i * PI
    const p = person(seed, point(0), yaw, stride)
    const t = (pos - cumulative[j - 1]) / (cumulative[j] - cumulative[j - 1])
    p.x = path[j - 1][0] * (1 - t) + path[j][0] * t
    p.z = path[j - 1][1] * (1 - t) + path[j][1] * t
    return { p, start, goal, pos, part: j }
  })
  const lead = members[0].p
  const beside = s.beside
  lead.bag = !beside && !pair && !seated && (hash(s.seed) >>> 12) % 3 === 1
  const peer = beside
    ? person(companion(s.seed, 0x3b314b1a), [lead.x + beside[0], lead.z + beside[1]], lead.yaw, stride)
    : undefined
  let meetingTime = 0
  let meet = true,
    rest = 0,
    round = 0,
    wasBlocked = 0
  // Deterministic variety when a new block of streets comes into view.
  if (pair && s.seed % 3 === 0) {
    rest = 4.6
  }
  function tick(dt: number, wet: boolean, player: Vehicle, cars: Vehicle[]) {
    let arrived = true
    const waiting = rest > 0
    meetingTime += dt
    if (waiting) {
      rest -= dt
      if (rest <= 0) {
        meet = !meet
        round++
      }
    }
    for (let i = 0; i < members.length; i++) {
      const m = members[i],
        p = m.p
      const dx = player.x - p.x,
        dz = player.z - p.z
      const gaze = angle(atan2(dx, dz) - p.yaw)
      const watch = player.speed > 1.8 && dx * dx + dz * dz < 8 ** 2 && abs(gaze) < 1.7 ? 0.75 * gaze : 0
      p.rain = wet && !seated && (!beside || Math.hypot(...beside) > 1.3) && p.seed % 6 !== 0
      if (seated) {
        pause(p, 'sit', dt)
        orient(p, p.yaw, watch || 0.28 * sin((round += dt * 0.7)), dt)
        continue
      }
      const target = meet ? m.goal : m.start
      const left = abs(target - m.pos),
        dir = target >= m.pos ? 1 : -1
      const hurry = wet && !p.rain,
        speed = hurry ? 1.94 : pace + (wet ? 0.15 : 0)
      const proposed = m.pos + dir * move(p, left, speed, dt)
      let j = m.part
      while (j < cumulative.length - 1 && proposed > cumulative[j]) j++
      while (j > 1 && proposed < cumulative[j - 1]) j--
      const a = path[j - 1],
        b = path[j],
        t = (proposed - cumulative[j - 1]) / (cumulative[j] - cumulative[j - 1])
      const x = a[0] + (b[0] - a[0]) * t,
        z = a[1] + (b[1] - a[1]) * t
      const yaw = heading(a, b) + (dir < 0 ? PI : 0)
      if (left > 0.0001) arrived = false
      if (left <= 0.0001) {
        const friend = pair && meet
        const talking = friend && waiting && (Math.floor(rest / 1.65) + i) % 2 === 0
        const greeting = friend && rest > 5.7 && i === 0 && !wet
        pause(
          p,
          greeting
            ? 'wave'
            : talking
              ? 'talk'
              : !peer && !pair && !wet && !p.bag && (round + p.seed) % 3 === 0
                ? 'phone'
                : 'wait',
          dt,
        )
        const at = friend ? members[1 - i].p : null
        orient(p, at ? atan2(at.x - p.x, at.z - p.z) : p.yaw, at ? 0.08 : watch, dt)
      } else if (
        abs(angle(yaw - p.yaw)) > 1.05 ||
        blocked(x, z, p, cars) ||
        (peer && beside && blocked(x + beside[0], z + beside[1], peer, cars))
      ) {
        pause(p, 'wait', dt)
        orient(p, yaw, watch, dt)
        wasBlocked += dt
      } else {
        orient(p, yaw, watch, dt)
        walk(p, x, z, speed, dt, hurry)
        m.pos = proposed
        m.part = j
      }
    }
    if (peer && beside) {
      // Equal distance travelled, independent gait phase and stride length.
      peer.rain = lead.rain
      const toward = atan2(beside[0], beside[1])
      const chat = sin(meetingTime * 1.14)
      if (lead.action === 'walk' || lead.action === 'hurry') {
        const hurry = lead.action === 'hurry'
        walk(peer, lead.x + beside[0], lead.z + beside[1], hurry ? 1.94 : pace + (wet ? 0.15 : 0), dt, hurry)
        orient(peer, lead.yaw, chat > 0.36 ? angle(toward + PI - lead.yaw) * 0.53 : 0, dt)
        if (!wet && chat < -0.2) lead.look += (-0.6 * sin(lead.yaw - toward) - lead.look) * dt * 12
      } else {
        pause(peer, arrived && chat > 0 ? 'talk' : 'wait', dt)
        orient(peer, arrived ? toward + PI : lead.yaw, 0.06, dt)
        if (arrived) {
          orient(lead, toward, 0, dt)
          if (chat <= 0) lead.action = 'talk'
        }
      }
    }
    if (!seated && arrived && rest <= 0)
      rest = pair && meet ? (wet ? 2.5 : 6.7) : 1.5 + ((s.seed + round * 41) % 36) * 0.1
    if (wasBlocked > 4.8) {
      meet = !meet
      rest = 0
      wasBlocked = 0
    } else if (arrived) wasBlocked = 0
  }
  return { x: s.x, z: s.z, seed: s.seed, seated, people: peer ? [lead, peer] : members.map((m) => m.p), tick }
}

export function crossing(route: CrossingRoute, stride: Gait) {
  const seed = Math.imul(route.id + 158, 19840127) >>> 0
  const path =
    route.refugeSide === -1 || (!route.refuge && seed % 2) ? [...route.points].reverse() : [...route.points]
  const p = person(seed, path[0], heading(path[0], path[1]), stride)
  const pace = 1.15 + ((seed >>> 11) % 29) * 0.01
  let leg = 0,
    wait = 0,
    rest = route.id === 103 ? 0 : (seed % 97) * 0.05,
    thanks = 0,
    passed = 0,
    obstructed = 0,
    evading = false,
    returning = false,
    requested = false,
    fast = false
  function tick(dt: number, wet: boolean, player: Vehicle, cars: Vehicle[]) {
    p.rain = wet && (seed >>> 7) % 5 !== 1
    if (rest > 0) {
      rest -= dt
      pause(p, !wet && rest > 2.6 && seed % 3 === 0 ? 'phone' : 'wait', dt)
      orient(p, rest < 1.1 ? heading(path[0], path[1]) : p.yaw, 0.25 * sin(rest), dt)
      return
    }
    if (leg === 1) {
      wait += dt
      const info = negotiate(route, cars, player, false, wet)
      requested ||= info.stopped
      const look = wait < 0.62 ? -0.95 : wait < 1.17 ? 0.98 : info.glance || 0.75 * sin(wait * 2.2)
      orient(p, heading(path[1], path[2]), look, dt)
      pause(p, 'wait', dt)
      if (wait > 1.35 && info.safe && !crossingRisk(player, p, path[2], pace)) {
        leg = 2
        thanks = requested && !p.rain ? 1.05 : 0
        fast = wet && !p.rain
      } else if (wait > 13.5) {
        // The crossing is blocked. Return to this side, never through the car.
        leg = 3
        path.reverse()
      }
      return
    }
    const onPaint = leg === 2
    if (onPaint) {
      const info = negotiate(route, cars, player, true, wet)
      fast ||= info.hurry
      const risk = crossingRisk(player, p, path[2], pace)
      if (risk) {
        // Commit to one exit. No oscillation as the bumper passes.
        if (risk === 'retreat' && !returning && !evading) {
          path.reverse()
          returning = true
        }
        evading = fast = true
        thanks = 0
      }
    }
    const target = path[onPaint ? 2 : leg === 0 ? 1 : 3]
    const dx = target[0] - p.x,
      dz = target[1] - p.z,
      remaining = hypot(dx, dz)
    const headingTo = atan2(dx, dz)
    orient(p, headingTo, thanks > 0 ? p.look : 0, evading ? dt * 2.8 : dt)
    if (!evading && abs(angle(headingTo - p.yaw)) > 1.03) {
      pause(p, 'wait', dt)
      return
    }
    const speed = evading ? 3.65 : onPaint && fast ? 2.12 : pace + (wet ? 0.17 : 0)
    const portion = move(p, remaining, speed, dt, evading ? 9.5 : 2.65) / max(1e-6, remaining)
    const x = p.x + dx * portion,
      z = p.z + dz * portion
    if (blocked(x, z, p, cars)) {
      // If a sideways vehicle has occupied our path, retrace the same
      // protected segment. Do not count an aborted attempt as a crossing.
      obstructed += dt
      if (onPaint && !returning && obstructed > 1.4) {
        path.reverse()
        returning = true
        thanks = 0
        fast = true
      }
      pause(p, 'wait', dt)
      return
    }
    obstructed = 0
    walk(p, x, z, speed, dt, fast && onPaint)
    if (thanks > 0) {
      p.action = 'wave'
      thanks -= dt
    }
    if (onPaint) {
      const offset = (x - route.center[0]) * -sin(route.angle) + (z - route.center[1]) * cos(route.angle)
      const side = offset < 0 ? 0 : 1
      const t = clamp((abs(offset) - route.edges[side] + 0.24) / (route.ramps[side] ? 0.94 : 0.47), 0, 1)
      p.y = 0.007 + 0.108 * t * t * (3 - 2 * t)
    } else p.y = 0.115
    if (remaining > 0.001) return
    p.speed = 0
    if (leg === 0) {
      leg = 1
      wait = 0
      requested = false
    } else if (onPaint) {
      leg = 3
      if (!returning) passed++
      evading = false
      returning = false
    } else {
      path.reverse()
      leg = 0
      rest = 18 + (seed % 73) * 0.15
      fast = false
    }
  }
  return {
    x: route.center[0],
    z: route.center[1],
    seed,
    seated: false,
    people: [p],
    tick,
    id: route.id,
    state: () => ({ id: route.id, leg, wait, passed, requested, evading, returning }),
  }
}

type Party = ReturnType<typeof sidewalk> | ReturnType<typeof crossing> | ReturnType<typeof outing>
export function neighborhood(sites: Site[], routes: CrossingRoute[], stride: Gait, coast: Corridor[] = []) {
  let groups: Party[] = [],
    active: Party[] = [],
    visible: Person[] = [],
    vehicles: Vehicle[] = []
  let clock = 0,
    hour = 8,
    priorHour = -1,
    retained = new Set<Party>()
  let lastX = Infinity,
    lastZ = Infinity,
    mode = -1,
    yields = 0
  const reset = () => {
    groups = [
      ...sites
        .filter((s) => s.k === 0 || (s.k === 2 && s.seed % 5 < 3))
        .map((s) => {
          const role = chooseRole(s)
          return role ? outing(role, s.seed, localPath(s), stride, 0.115, s.beside) : sidewalk(s, stride)
        }),
      ...coast.map((r) => sport(r, stride)),
      ...routes.map((r) => crossing(r, stride)),
    ]
    retained.clear()
    active = []
    visible = []
    mode = -1
    yields = 0
  }
  reset()
  function step(
    p: Readonly<Drive>,
    spec: Dimensions,
    cars: Agent[],
    dt: number,
    night: boolean,
    weather: number,
  ) {
    clock += dt
    hour = localHour(clock, night)
    const wet = weather === 2,
      conditions = Number(night) + Number(wet) * 2
    if (
      (lastX - p.x) ** 2 + (lastZ - p.z) ** 2 > 7 ** 2 ||
      mode !== conditions ||
      priorHour !== Math.floor(hour)
    ) {
      lastX = p.x
      lastZ = p.z
      const skyChanged = mode !== conditions
      mode = conditions
      priorHour = Math.floor(hour)
      active = groups.filter((g) => {
        const reach = 'reach' in g ? g.reach : 31
        const d2 = (g.x - lastX) ** 2 + (g.z - lastZ) ** 2
        if (d2 > (148 + reach) ** 2) return false
        if ('id' in g) return true
        if (g.seated && (wet || night)) return false
        if (!skyChanged && d2 < (140 + reach) ** 2 && retained.has(g)) return true
        return !dayOff('role' in g ? g.role : undefined, night, hour, g.seed)
      })
      retained = new Set(active)
    }
    const player = driver(p, spec)
    vehicles.length = 0
    vehicles.push(player)
    yields = 0
    for (const v of cars) {
      v.pedestrianRoom = Infinity
      v.pedestrianSpeed = Infinity
      v.pedestrianBehind = false
      if ((v.x - p.x) ** 2 + (v.z - p.z) ** 2 < 215 ** 2) vehicles.push(v)
    }
    for (const g of active) {
      g.tick(dt, wet, player, vehicles, hour)
      for (const w of g.people) {
        if ('id' in g || 'role' in g)
          for (let i = 1; i < vehicles.length; i++) {
            const v = vehicles[i]
            if ('id' in g || (w.x - v.x) ** 2 + (w.z - v.z) ** 2 < 36) protect(v, w)
            if (w.pet && (w.pet.x - v.x) ** 2 + (w.pet.z - v.z) ** 2 < 36) protect(v, w.pet)
          }
      }
    }
    for (const a of cars) if ((a.pedestrianSpeed ?? Infinity) < a.target) yields++
  }
  function poses(x: number, z: number) {
    visible.length = 0
    for (const g of active)
      for (const p of g.people) {
        p.distance = hypot(p.x - x, p.z - z)
        if (p.distance < 134) visible.push(p)
      }
    visible.sort((a, b) => a.distance! - b.distance!)
    visible.length = Math.min(112, visible.length)
    return visible
  }
  return {
    reset,
    step,
    poses,
    inspect: () => ({
      passages: routes.map((r) => r.id),
      hour,
      routines: groups.reduce(
        (n, g) => {
          if ('role' in g) n[g.role] = (n[g.role] ?? 0) + 1
          return n
        },
        {} as Record<string, number>,
      ),
      longer: sites.filter((s) => s.path).length,
      companions: sites.filter((s) => s.beside).length,
      pedestrians: visible.map((p) => ({ ...p })),
      crossings: active.flatMap((g) => ('state' in g ? [g.state()] : [])),
      yields,
    }),
  }
}
