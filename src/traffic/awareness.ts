import type { Drive } from '../drive.ts'
import type { Agent } from './simulation.ts'
import type { Turn } from './network.ts'

// X points right and -Z forward. The cross product is positive on a right turn.
export function intention(a: Agent) {
  const from = a.lane,
    to = a.turn.lane
  if (from.ring) return to.ring ? 0 : 1
  if (to.ring || from.dx * to.dx + from.dz * to.dz > 0.85) return 0
  return Math.sign(from.dx * to.dz - from.dz * to.dx)
}

export function trafficAwareness() {
  const horn = { sequence: 0, gain: 0, pan: 0, model: 0 }
  const announced = new WeakMap<Agent, { turn: Turn; at: number; side: number }>()
  const sounded = new WeakMap<Agent, number>()
  let clock = 0,
    check = 0,
    quietUntil = 0
  function signal(a: Agent) {
    let flash = announced.get(a)
    if (flash?.turn !== a.turn) {
      const ahead = a.lane.length - a.distance
      if (ahead > Math.max(11, Math.min(31, a.speed * 2.6))) return 0
      const side = intention(a)
      if (!side) return 0
      flash = { turn: a.turn, at: clock, side }
      announced.set(a, flash)
    }
    return (clock - flash.at) % 0.8 < 0.4 ? flash.side : 0
  }
  function step(cars: Agent[], player: Drive, dt: number) {
    clock += dt
    if (clock < check || clock < quietUntil) return
    check = clock + 0.12
    let source: Agent | undefined,
      gain = 0
    for (const a of cars) {
      const dx = a.x - player.x,
        dz = a.z - player.z,
        d2 = dx * dx + dz * dz
      if (d2 > 92 * 92 || clock < (sounded.get(a) ?? 0)) continue
      const impatient = a.waiting > 2.1 + (a.id % 9) * 0.19
      const sudden = a.speed > 3 && a.target < a.speed - 2.5
      if (!impatient && !sudden) continue
      // Respond to a vehicle obstructing the immediate path, never to the
      // clock alone. A normal nose-to-tail stop receives a longer grace time.
      for (const b of cars) {
        if (a === b) continue
        const x = b.x - a.x,
          z = b.z - a.z
        const ahead = x * a.dx + z * a.dz
        if (ahead < 1.3 || ahead > (sudden ? 11 : 8.3) || Math.abs(x * a.dz - z * a.dx) > 2.45) continue
        const facing = b.dx * a.dx + b.dz * a.dz
        if (sudden && (facing > 0.78 || ahead > a.speed * 0.85 + 2)) continue
        if (!sudden && (b.speed > 1.3 || (facing > 0.78 && a.waiting < 4.5))) continue
        const volume = (1.25 * (1 - d2 / (92 * 92))) / (1 + Math.sqrt(d2) * 0.075)
        if (volume > gain) {
          source = a
          gain = volume
        }
        break
      }
    }
    if (!source) return
    const x = source.x - player.x,
      z = source.z - player.z
    horn.sequence++
    horn.model = source.model
    horn.gain = gain
    horn.pan = (0.85 * (x * Math.cos(player.yaw) - z * Math.sin(player.yaw))) / Math.max(4, Math.hypot(x, z))
    quietUntil = clock + 5.5
    sounded.set(source, clock + 21)
  }
  return { horn, step, signal }
}
