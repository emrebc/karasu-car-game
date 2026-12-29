import { trafficFlow } from '../src/traffic/simulation.ts'
import base from '../.local/atlas/world/yali.json' with { type: 'json' }
import { crossingRoutes } from './routes/index.ts'
import { neighborhood } from './simulation.ts'
import { Drive } from '../src/drive.ts'
import { clearance } from './right-of-way.ts'
import assert from 'node:assert/strict'
const spec = { front: 2.23, width: 1.84, length: 4.7 }
let nearest = Infinity,
  pass = 0,
  tracks = 0,
  braking = 0,
  urgency = 0
const issues = []
for (const r of crossingRoutes) {
  const [x, z] = r.center
  // Observer outside the carriageway. No injected traffic or scripted car poses.
  const p = new Drive({ x: x + Math.sin(r.angle) * 24, z: z - Math.cos(r.angle) * 24, yaw: -r.angle }, [])
  const sim = neighborhood([], [r], () => 1.4)
  const traffic = trafficFlow(base)
  const weather = r.id % 2 ? 2 : 1
  let gap = Infinity,
    nearestTime = 0,
    stops = 0,
    when = 0
  for (let i = 0; i < 120 * 60 && (!when || i < 120 * (when + 1)); i++) {
    sim.step(p, spec, traffic.cars, 1 / 120, false, weather)
    traffic.step(p, spec, 1 / 120, 2)
    const [w] = sim.poses(p.x, p.z)
    if (w.action === 'hurry') urgency++
    for (const car of traffic.cars) {
      const room = clearance(car, w.x, w.z)
      if ((car.pedestrianSpeed ?? Infinity) < car.target) stops++
      if (room < gap) {
        gap = room
        nearestTime = i
      }
    }
    if (i % 60 === 0 && sim.inspect().crossings[0].passed > 0 && !when) when = i / 120
  }
  if (stops) braking++
  nearest = Math.min(nearest, gap)
  if (when) pass++
  tracks++
  if (gap < 0.37 || !when) issues.push([r.id, +gap.toFixed(3), +(nearestTime / 120).toFixed(1), when])
}
console.log({ tracks, pass, braking, nearest, urgency, issues })
assert.ok(nearest >= 0.36)
assert.equal(pass, tracks)
