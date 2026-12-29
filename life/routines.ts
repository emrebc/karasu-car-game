// Travel on measured, reserved pavement only. All speeds in metres per second.
// The centre samples and the wheels use the same arc-length coordinate.
import type { Pose } from './people/index.ts'
import type { Corridor } from './coastal/index.ts'
import type { Site } from '../atlas/street/placement.ts'
import type { WalkPoint } from './routes/index.ts'
import { clearance, type Vehicle } from './right-of-way.ts'
import { hash, companion } from './identity.ts'

export type Role = 'family' | 'pet' | 'ride' | 'jog' | 'errand'
export type Gait = (seed: number, hurry: boolean, child?: boolean, jog?: boolean) => number
export type Pet = {
  breed: number
  scale: number
  x: number
  z: number
  yaw: number
  phase: number
  effort: number
  run: number
  sniff: number
}
export type Resident = Pose & {
  child?: boolean
  ride?: boolean
  jog?: boolean
  dog?: boolean
  pet?: Pet
  head?: [number, number, number]
  hand?: [number, number, number]
  wheel?: number
  speed: number
  role?: Role
  routine?: string
  step: number
  fast: number
}
const { cos, sin, hypot, atan2, min, max, sqrt, abs, PI } = Math
const cap = (x: number, a: number, b: number) => min(b, max(a, x))
const angle = (x: number) => atan2(sin(x), cos(x))
type At = { x: number; z: number }
// Daytime and night are controlled by the player's current sky setting.
// The accelerated local clock never changes the chosen sun or weather.
export function localHour(t: number, night: boolean) {
  return ((night ? 20 : 8) + ((t / 90) % (night ? 10 : 11))) % 24
}
export function schedule(role: Role, hour: number, seed: number) {
  const late = hour < 6 || hour >= 20,
    am = hour >= 6 && hour < 11,
    noon = hour >= 11 && hour < 15
  if (role === 'family') return late ? 'eve dönüş' : am ? 'okul yolu' : noon ? 'öğle gezisi' : 'park gezisi'
  if (role === 'pet') return late ? 'son tur' : am ? 'sabah yürüyüşü' : noon ? 'kısa tur' : 'akşam yürüyüşü'
  if (role === 'ride') return late ? 'gece dönüşü' : am ? 'işe gidiş' : noon ? 'sahil turu' : 'eve dönüş'
  if (role === 'jog')
    return late ? 'hafif koşu' : am ? 'sabah antrenmanı' : noon ? 'dinlenme koşusu' : 'akşam antrenmanı'
  return late
    ? 'eve dönüş'
    : am
      ? 'alışverişe gidiş'
      : noon
        ? 'çarşı dönüşü'
        : seed % 2
          ? 'arkadaş ziyareti'
          : 'alışveriş dönüşü'
}
export function dayOff(role: Role | undefined, night: boolean, hour: number, seed: number) {
  const r = hash(seed ^ 71) % 10
  if (night) {
    if (hour < 6 || hour >= 23) return role === 'family' || r > 1
    return role === 'family' ? r > 2 : role === 'pet' ? r > 6 : r > 4
  }
  if (hour >= 11 && hour < 15) return (role === 'jog' || role === 'pet') && r > 5
  return false
}
export function chooseRole(site: Site): Role | undefined {
  if (site.k !== 0) return
  if (site.outing) return site.outing
  const h = hash(site.seed ^ 0x16738d)
  if (site.beside) return (site.household ?? h % 3 === 0) ? 'family' : undefined
  if (site.length < 10.8) return
  const n = h % 15
  if (n < 2) return 'family'
  if (n < 4) return 'pet'
  if (n === 4 || n === 5) return 'errand'
}
export function localPath(site: Site) {
  const offset = (n: number): WalkPoint => [site.x + site.dx * n, site.z + site.dz * n]
  return site.path ?? [offset(-site.length / 2), offset(site.length / 2)]
}
function course(points: WalkPoint[]) {
  const ends = [0]
  for (let i = 1; i < points.length; i++)
    ends.push(ends[i - 1] + hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]))
  const length = ends.at(-1)!
  const a = { x: 0, z: 0 },
    b = { x: 0, z: 0 }
  function at(s: number, p: At) {
    s = cap(s, 0, length)
    let j = 1
    while (ends[j] < s && j < points.length - 1) j++
    const t = (s - ends[j - 1]) / max(1e-8, ends[j] - ends[j - 1])
    p.x = points[j - 1][0] + t * (points[j][0] - points[j - 1][0])
    p.z = points[j - 1][1] + t * (points[j][1] - points[j - 1][1])
  }
  function yaw(s: number, dir: number, reach: number) {
    at(s - reach, a)
    at(s + reach, b)
    return atan2(dir * (b.x - a.x), dir * (b.z - a.z))
  }
  return { length, at, yaw }
}
function actor(seed: number, y: number, gait: Gait, role: Role, child = false): Resident {
  const ride = role === 'ride',
    jog = role === 'jog',
    dog = role === 'pet'
  const stature = (ride ? 0.965 : child ? 0.903 : 0.927) + ((seed >>> 7) % 88) * 0.001
  return {
    seed,
    x: 0,
    y,
    z: 0,
    yaw: 0,
    stature,
    speed: 0,
    look: 0,
    phase: (seed % 919) / 919,
    effort: 0,
    step: gait(seed, false, child, jog) * stature,
    fast: gait(seed, true, child, jog) * stature,
    action: 'wait',
    rain: false,
    child,
    ride,
    jog,
    dog,
    role,
    wheel: 0,
  }
}
function avoid(v: Vehicle, p: At, q: At, margin: number) {
  if (abs(v.x - q.x) > 7 || abs(v.z - q.z) > 7) return false
  const d = clearance(v, q.x, q.z)
  return d < margin && d < clearance(v, p.x, p.z) - 1e-8
}
function face(p: { yaw: number }, target: number, dt: number, rate = 3.85) {
  p.yaw += cap(angle(target - p.yaw), -rate * dt, rate * dt)
}
function advance(p: Resident, q: At, speed: number, dt: number, run: boolean) {
  const ds = hypot(q.x - p.x, q.z - p.z)
  p.x = q.x
  p.z = q.z
  p.speed = ds / dt
  const effort = min(1, p.speed / max(0.1, speed))
  p.effort += min(1, dt * 10) * (effort - p.effort)
  p.phase = (p.phase + ds / (p.ride ? 4.18 : run ? p.fast : p.step)) % 1
  if (p.ride) p.wheel = ((p.wheel ?? 0) + ds / 0.345) % (2 * PI)
  p.action = p.speed < 0.05 ? 'wait' : run ? 'hurry' : 'walk'
}
export function outing(
  role: Role,
  seed: number,
  points: WalkPoint[],
  gait: Gait,
  level = 0.115,
  beside?: WalkPoint,
) {
  const route = course(points),
    L = route.length
  const lead = actor(seed, level, gait, role),
    ride = !!lead.ride,
    jog = !!lead.jog
  const child = role === 'family' ? actor(companion(seed, 0x67ac9043), level, gait, role, true) : undefined
  const people = child ? [lead, child] : [lead]
  const side = child && beside ? beside : undefined
  const breed = hash(seed + 1) % 2
  const pet: Pet | undefined =
    role === 'pet'
      ? {
          breed,
          scale: (breed ? 0.216 : 0.169) * (0.94 + ((seed >>> 9) % 14) / 100),
          x: 0,
          z: 0,
          yaw: 0,
          phase: 0,
          effort: 0,
          sniff: 0,
          run: 0,
        }
      : undefined
  lead.pet = pet
  const edge = ride ? 1.54 : pet ? 1.97 : child ? 1.88 : 0.59
  const h = hash(seed)
  let u = edge + (L - 2 * edge) * (0.15 + (0.68 * ((h >>> 7) % 199)) / 199)
  let dir = h % 2 ? 1 : -1
  let v = 0,
    elapsed = 0,
    round = 0,
    hold = 0,
    nextPause = 4 + (h % 9),
    hour = 8
  let childPos = u + (side ? 0 : 1.19),
    dogPos = u + 1.13
  const q = { x: 0, z: 0 },
    next = { x: 0, z: 0 },
    petNext = { x: 0, z: 0 }
  route.at(u, lead)
  lead.yaw = route.yaw(u, dir, 1)
  if (child) {
    route.at(childPos, child)
    child.yaw = lead.yaw
    if (side) {
      child.x += side[0]
      child.z += side[1]
    }
  }
  if (pet) {
    route.at(dogPos, pet)
    pet.yaw = lead.yaw
  }
  const center = { x: 0, z: 0 }
  route.at(L * 0.5, center)
  let destination = dir === 1 ? L - edge : edge
  let stage = '',
    blocked = 0,
    turn = false,
    stop = false
  function tick(dt: number, wet: boolean, player: Vehicle, cars: Vehicle[], time = 8) {
    elapsed += dt
    if (hour !== Math.floor(time) || !stage) {
      hour = Math.floor(time)
      stage = schedule(role, hour, seed)
      for (const p of people) p.routine = stage
    }
    const late = hour < 6 || hour >= 19,
      noon = hour >= 11 && hour < 15
    const pace = ride
      ? wet
        ? 3.3
        : late
          ? 3.75
          : noon
            ? 3.9
            : 4.63
      : jog
        ? noon || late
          ? 2.22
          : 2.84
        : pet
          ? 1.14
          : child
            ? noon
              ? 1.03
              : 1.23
            : wet
              ? 1.48
              : 1.16
    const speed = pace * (0.92 + (h % 17) * 0.01)
    lead.rain = wet && !jog && !ride && !side && !child
    lead.bag =
      role === 'errand' && (stage === 'çarşı dönüşü' || stage === 'alışveriş dönüşü' || round % 2 === 1)
    if (child) child.rain = false
    if (hold > 0) {
      hold -= dt
      if (hold <= 0 && turn) {
        dir = -dir
        destination = dir === 1 ? L - edge : edge
        round++
        turn = false
      }
    }
    // The dog pauses to sniff. Its owner waits instead of stretching the lead.
    if (!stop && !turn && hold <= 0 && abs(destination - u) > 3 && elapsed >= nextPause && !ride) {
      stop = true
      nextPause = elapsed + (noon ? 9 : 14) + (h % 8)
    }
    if (stop && v < 0.01) {
      hold = pet ? 2.8 : child ? 1.9 : jog ? 1.4 : 2.5
      stop = false
    }
    const targetYaw = route.yaw(u, dir, ride ? 1.4 : 0.5)
    const turning = abs(angle(targetYaw - lead.yaw)) > 0.52
    let target =
      turning || turn || hold > 0 || stop
        ? 0
        : min(speed, sqrt(max(0, 2 * (ride ? 2.8 : 2.1) * abs(destination - u))))
    // Slow down ahead of a stopped vehicle. Only brake when the next
    // half metre of this path comes closer to its actual footprint.
    if (target > 0 && (ride || jog)) {
      route.at(u + dir * 0.5, q)
      for (const car of cars) {
        if (abs(car.x - lead.x) > 10 || abs(car.z - lead.z) > 10) continue
        const d = clearance(car, lead.x, lead.z)
        if (clearance(car, q.x, q.z) < d - 1e-5)
          target = min(target, sqrt(max(0.04, 2 * (ride ? 2.72 : 2.05) * (d - (ride ? 1.04 : 0.63)))))
      }
    }
    v += cap(target - v, -(ride ? 3.7 : 2.9) * dt, (ride ? 1.74 : 2.32) * dt)
    const pos = u + dir * min(v * dt, abs(destination - u))
    route.at(pos, q)
    let newChild = childPos,
      newDog = dogPos
    if (child) {
      // On a narrow path the adult and child keep their order when turning.
      const goal = pos + (side ? 0.46 * sin(elapsed * 1.13) : 1.19 + 0.19 * sin(elapsed * 1.23))
      if (hold <= 0 && !turning) newChild += cap(goal - childPos, -1.71 * dt, 1.71 * dt)
      route.at(newChild, next)
      if (side) {
        next.x += side[0]
        next.z += side[1]
      }
    }
    if (pet) {
      const goal = pos + 1.13 + 0.17 * sin(elapsed * 1.82)
      if (hold <= 0) newDog += cap(goal - dogPos, -1.73 * dt, 1.73 * dt)
      route.at(newDog, petNext)
      const offset = 0.1 * sin(0.93 * elapsed)
      petNext.x += offset * cos(targetYaw)
      petNext.z -= offset * sin(targetYaw)
    }
    const stopping = ride ? 1.02 : pet ? 0.68 : 0.6
    let waiting = false
    for (const car of cars) {
      if (
        avoid(car, lead, q, stopping) ||
        (child && avoid(car, child, next, 0.65)) ||
        (pet && avoid(car, pet, petNext, 0.73))
      ) {
        waiting = true
        break
      }
    }
    if (waiting) {
      blocked += dt
      v = 0
      q.x = lead.x
      q.z = lead.z
      if (child) {
        next.x = child.x
        next.z = child.z
      }
      if (pet) {
        petNext.x = pet.x
        petNext.z = pet.z
      }
      if (blocked > 2 && !turn) {
        turn = true
        hold = 0.58
        blocked = 0
      }
    } else {
      u = pos
      childPos = newChild
      dogPos = newDog
      blocked = 0
      if (abs(u - destination) < 0.0005 && !turn && hold <= 0) {
        v = 0
        turn = true
        hold = ride ? 1.9 : jog ? (noon ? 4 : 1.8) : pet ? 3.6 : 2.9
      }
    }
    const chatting = child && (hold > 0 || waiting) && !wet
    face(lead, chatting ? atan2(child!.x - lead.x, child!.z - lead.z) : targetYaw, dt, ride ? 1.49 : 3.82)
    const near = abs(lead.x - player.x) + abs(lead.z - player.z) < 8
    const look =
      near && player.speed > 1.6
        ? angle(atan2(player.x - lead.x, player.z - lead.z) - lead.yaw)
        : (pet || child) && hold > 0
          ? angle(atan2((child ?? pet)!.x - lead.x, (child ?? pet)!.z - lead.z) - lead.yaw)
          : 0.22 * sin(elapsed * 0.94)
    lead.look += (cap(look, -0.85, 0.85) - lead.look) * dt * 5
    advance(lead, q, speed, dt, jog)
    if (lead.action === 'wait' && !wet && hold > 0 && role === 'errand' && !lead.bag) lead.action = 'phone'
    if (child) {
      const idle = hold > 0 || waiting

      const toward = atan2(lead.x - child.x, lead.z - child.z)
      face(child, idle ? toward : route.yaw(childPos, dir, 0.58), dt)
      if (chatting) lead.action = 'talk'
      child.look += (cap(angle(toward - child.yaw), -0.6, 0.6) - child.look) * dt * 4
      advance(child, next, speed, dt, false)
      if (hold > 1.2 && !wet && round % 2) child.action = 'wave'
    }
    if (pet) {
      const ds = hypot(petNext.x - pet.x, petNext.z - pet.z)
      const ratio = ds / dt
      pet.phase = (pet.phase + ds / (pet.scale * 4.18)) % 1
      pet.effort += dt * 10 * (min(1, ratio / 0.9) - pet.effort)
      pet.run += dt * 6 * (cap((ratio - 1.2) * 4, 0, 1) - pet.run)
      pet.sniff += dt * 4 * ((hold > 0 && !waiting ? 1 : 0) - pet.sniff)
      pet.x = petNext.x
      pet.z = petNext.z
      face(pet, route.yaw(dogPos, dir, 0.49) + (hold > 0 ? 0.44 * sin(elapsed * 2) : 0), dt, 4.5)
    }
  }
  return { ...center, seed, seated: false, role, reach: L / 2, people, tick }
}
export function sport(c: Corridor, stride: Gait) {
  const seed = hash(c.id + 9287)
  return outing(c.width >= 1.7 ? 'ride' : 'jog', seed, c.points, stride, c.y)
}
