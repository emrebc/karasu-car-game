// Planar, single-track vehicle dynamics. The browser advances this in fixed
// 1/120 s increments. SI units except crank rpm. Positive steering turns right.
export type Controls = {
  throttle: number
  brake: number
  steer: number
  handbrake: boolean
}
type Pose = { x: number; z: number; yaw: number }
type Building = { points: [number, number][]; height: number }
type Wall = { x: number; z: number; dx: number; dz: number; inverse: number }

const { sin, cos, abs, atan2, tanh, sqrt, min, max, exp, floor } = Math
const clamp = (x: number, lo: number, hi: number) => min(hi, max(lo, x))
const gears = [16, 26, 37, 50, 64, 79] // m/s at redline
// The origin bisects the axles. The tyre/body clearance excludes mirrors.
export function shellFor(spec: { front: number; length: number; width: number }) {
  return { front: spec.front, rear: spec.length - spec.front, radius: spec.width / 2 + 0.025 }
}
export const shell = shellFor({ front: 2.21, length: 4.686, width: 1.81 })

const grid = 24
const key = (x: number, z: number) => x * 65536 + z

export class Drive {
  x = 0
  z = 0
  yaw = 0
  speed = 0
  rpm = 850
  gear = 1
  steering = 0
  lateralSpeed = 0
  turnRate = 0
  lateralG = 0
  longitudinalG = 0
  slip = 0
  travel = 0
  impact = 0
  private brakeHold = 0
  private throttle = 0
  private shift = 0
  private walls = new Map<number, Wall[]>()

  private wheelbase = 2.84
  private body = shell
  setDimensions(spec: { front: number; length: number; wheelbase: number; width: number }) {
    this.wheelbase = spec.wheelbase
    this.body = shellFor(spec)
  }
  constructor(spawn: Pose, buildings: Building[]) {
    this.reset(spawn)
    // Static grid populated once. Expand by the hull length so each step can
    // query just the bucket containing the car's centre.
    for (const { points } of buildings) {
      for (let i = 0; i < points.length; i++) {
        const [x, z] = points[i]
        const [u, v] = points[(i + 1) % points.length]
        const dx = u - x,
          dz = v - z
        if (dx * dx + dz * dz < 1e-6) continue
        const wall = { x, z, dx, dz, inverse: 1 / (dx * dx + dz * dz) }
        for (let a = floor((min(x, u) - 3) / grid); a <= floor((max(x, u) + 3) / grid); a++)
          for (let b = floor((min(z, v) - 3) / grid); b <= floor((max(z, v) + 3) / grid); b++) {
            const id = key(a, b)
            let cell = this.walls.get(id)
            if (!cell) this.walls.set(id, (cell = []))
            cell.push(wall)
          }
      }
    }
  }

  reset(spawn: Pose) {
    this.x = spawn.x
    this.z = spawn.z
    this.yaw = spawn.yaw
    this.speed = this.lateralSpeed = this.turnRate = this.steering = 0
    this.lateralG = this.longitudinalG = this.throttle = this.brakeHold = 0
    this.shift = this.slip = this.travel = this.impact = 0
    this.rpm = 850
    this.gear = 1
  }

  step(input: Controls, dt: number, onRoad: boolean) {
    const wheelbase = this.wheelbase,
      front = wheelbase / 2,
      rear = wheelbase - front
    const v = this.speed,
      s = abs(v),
      grip = onRoad ? 1 : 0.57
    const strength = clamp(input.steer, -1, 1)
    // Progressive steering and a variable rack ratio for keyboard driving.
    const limit = 0.015 + 0.585 / (1 + (s * s) / 134)
    this.steering += (strength * limit - this.steering) * (1 - exp(-(strength ? 7 : 12) * dt))
    if (input.brake > 0.1 && input.throttle < 0.1 && !input.handbrake && s < 0.25) {
      this.brakeHold += dt
      if (this.brakeHold > 0.2) this.gear = -1
    } else this.brakeHold = 0
    if (this.gear < 0 && input.throttle > 0.1 && v > -0.25) this.gear = 1
    const reverse = this.gear < 0
    const pedal = clamp(reverse ? input.brake : input.throttle, 0, 1)
    const brake = clamp(reverse ? input.throttle : input.brake, 0, 1)
    this.throttle += (pedal - this.throttle) * (1 - exp(-(pedal ? 9 : 20) * dt))
    this.shift = max(0, this.shift - dt)
    if (!reverse && !this.shift) {
      const old = this.gear
      if (s > gears[old - 1] * 0.97 && old < 6) this.gear++
      else if (old > 1 && s < gears[old - 2] * 0.77) this.gear--
      if (this.gear !== old) this.shift = 0.13
    }
    const ratio = s / (reverse ? 13 : gears[this.gear - 1])
    const crank = max(850 + this.throttle * 1450, ratio * 7500)
    this.rpm += (min(7750, crank) - this.rpm) * (1 - exp(-16 * dt))
    const torque =
      (reverse ? -4.4 : 8.5 / (1 + 0.28 * (this.gear - 1))) *
      (0.88 + 0.12 * sin(ratio * Math.PI)) *
      clamp((1.04 - ratio) * 17, 0, 1)
    const motor = input.handbrake || brake > 0.1 || this.shift > 0 ? 0 : this.throttle * torque
    const drag = 0.00115 * s * s + 0.18 + (1 - this.throttle) * 0.62 + (onRoad ? 0 : 2 + 0.006 * s * s)
    const decel = drag + grip * (brake * 11 + (input.handbrake ? 5.8 : 0))
    const pushed = v + clamp(motor, -8 * grip, 8 * grip) * dt
    const next = Math.sign(pushed) * max(0, abs(pushed) - decel * dt)
    const accel = (next - v) / dt

    // Lateral slip at each axle. Saturate tyre forces smoothly and reserve
    // traction for the driven rear wheels under acceleration.
    const dir = v < 0 ? -1 : 1,
      side = this.lateralSpeed,
      r = this.turnRate
    const alphaF = dir * this.steering * min(1, s) - atan2(side + front * r, max(s, 2.8))
    const alphaR = -atan2(side - rear * r, max(s, 2.8))
    const g = grip * (10.7 + 0.00045 * s * s)
    const load = clamp(rear / wheelbase - accel * 0.011, 0.39, 0.6)
    const f = g * load * tanh(alphaF * 10.5)
    const b = g * (1 - load) * tanh(alphaR * 13.5) * (input.handbrake ? 0.24 : 1 - (0.16 * abs(motor)) / 8.5)
    const yawAcc = (front * f - rear * b) / 1.64
    const low = clamp((4.2 - sqrt(v * v + side * side)) / 3, 0, 1)
    const spin = (v * Math.tan(this.steering)) / wheelbase
    this.turnRate += yawAcc * (1 - low) * dt
    this.turnRate += (spin - this.turnRate) * low * (1 - exp(-22 * dt))

    if (!input.handbrake && s > 3) {
      // Simple stability control when the rear starts to slide.
      this.turnRate *= exp(-dt * max(0, abs(alphaR) - 0.055) * 20)
    }
    const ease = 1 - exp(-9 * dt)
    this.lateralG += (((f + b) * (1 - low)) / 9.81 - this.lateralG) * ease
    // Sprung mass responds more slowly in pitch than the tyre loads.
    // Do not send a one-step transmission cut straight into the shell.
    this.longitudinalG += (accel / 9.81 - this.longitudinalG) * (1 - exp(-4.75 * dt))
    this.slip += (clamp((max(abs(alphaF), abs(alphaR)) - 0.1) * 4, 0, 1) * (1 - low) - this.slip) * ease
    // Rotate momentum into the new chassis frame. This preserves kinetic
    // energy even in a high-speed slide with a locked rear axle.
    const angle = this.turnRate * dt,
      cs = cos(angle),
      sn = sin(angle)
    const u = next - f * sin(this.steering) * dt * (1 - low)
    const w = side + (f * cos(this.steering) + b) * dt
    this.speed = (u * cs + w * sn) * (1 - low) + next * low
    this.lateralSpeed = w * cs - u * sn
    this.lateralSpeed += (spin * rear - this.lateralSpeed) * low * (1 - exp(-22 * dt))
    this.travel += this.speed * dt
    this.yaw -= angle
    const c = cos(this.yaw),
      a = sin(this.yaw)
    this.x += (-a * this.speed + c * this.lateralSpeed) * dt
    this.z += (-c * this.speed - a * this.lateralSpeed) * dt
    this.impact *= exp(-12 * dt)
    const cell = this.walls.get(key(floor(this.x / grid), floor(this.z / grid)))
    if (cell) this.resolve(cell, c, a)
  }

  private resolve(walls: Wall[], c: number, a: number) {
    const shell = this.body
    // Five overlapping disks approximate the shell. Resolve impulses at
    // their contact points so a glancing strike can rotate the vehicle.
    for (let pass = 0; pass < 2; pass++)
      for (const w of walls) {
        for (let k = 0; k < 5; k++) {
          const offset = shell.radius - shell.rear + (k / 4) * (shell.front + shell.rear - 2 * shell.radius)
          const x = this.x - w.x - a * offset,
            z = this.z - w.z - c * offset
          const t = clamp((x * w.dx + z * w.dz) * w.inverse, 0, 1)
          const dx = x - w.dx * t,
            dz = z - w.dz * t,
            dd = dx * dx + dz * dz
          if (dd >= shell.radius * shell.radius || dd < 1e-12) continue
          const d = sqrt(dd),
            nx = dx / d,
            nz = dz / d
          this.x += nx * (shell.radius - d)
          this.z += nz * (shell.radius - d)
          const longitudinal = -a * nx - c * nz,
            lateral = c * nx - a * nz,
            lever = lateral * offset
          const closing = this.speed * longitudinal + this.lateralSpeed * lateral + this.turnRate * lever
          if (closing >= 0) continue
          const impulse = (-1.12 * closing) / (1 + (lever * lever) / 1.64)
          this.speed += longitudinal * impulse
          this.lateralSpeed += lateral * impulse
          this.turnRate = clamp(this.turnRate + (impulse * lever) / 1.64, -2, 2)
          this.impact = max(this.impact, -closing)
        }
      }
  }
}
