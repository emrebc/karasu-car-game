export type PathAhead = { dx: number; dz: number; length: number }
export const stopped: PathAhead = { dx: 0, dz: 0, length: 0 }

// Match the 120 Hz physics axes, including reverse and tyre slip. Do not move
// the centre of the original near circle. This matters when turning around.
export function pathAhead(
  s: { yaw: number; speed: number; lateralSpeed: number },
  mobile = false,
): PathAhead {
  const v = Math.hypot(s.speed, s.lateralSpeed)
  if (v <= 3) return stopped
  const sin = Math.sin(s.yaw), cos = Math.cos(s.yaw)
  const length = Math.min(mobile ? 42 : 90, (v - 3) * (mobile ? 1.25 : 2.25))
  return {
    dx: (-sin * s.speed + cos * s.lateralSpeed) * length / v,
    dz: (-cos * s.speed - sin * s.lateralSpeed) * length / v,
    length,
  }
}

// Minimum distance from a tile centre to the predicted segment (metres).
export function pathDistance(x: number, z: number, path: PathAhead) {
  if (!path.length) return Math.hypot(x, z)
  const u = Math.max(0, Math.min(1, (x * path.dx + z * path.dz) / (path.length * path.length)))
  return Math.hypot(x - path.dx * u, z - path.dz * u)
}
