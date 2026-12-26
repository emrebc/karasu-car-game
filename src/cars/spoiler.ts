// Custom single-stage animation. The dead band prevents hunting in traffic.
export function createSpoiler() {
  let deployed = false,
    travel = 0
  return (metresPerSecond: number, dt: number) => {
    const speed = metresPerSecond * 3.6
    if (speed >= 72) deployed = true
    else if (speed <= 64) deployed = false
    travel = Math.max(0, Math.min(1, travel + ((deployed ? 1 : -1) * dt) / 0.7))
    // Keep the original intermediate panel angle and lift at any speed.
    return 0.5 * travel * travel * (3 - 2 * travel)
  }
}
