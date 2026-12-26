// Keep the selected bearing while coasting. Use the shortest arc back behind
// the car, with progressively faster damping as road speed builds.
export function followOrbit(angle: number, speed: number, throttle: number, dt: number) {
  if (throttle <= 0.04 || speed <= 0.12) return angle
  const arc = Math.atan2(Math.sin(angle), Math.cos(angle))
  const rate = Math.min(5.4, 0.36 + 0.205 * speed) * Math.min(1, throttle * 2)
  const next = arc * Math.exp(-dt * rate)
  return Math.abs(next) < 0.001 ? 0 : next
}
