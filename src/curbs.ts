import { Box3, Mesh, PlaneGeometry, type Group } from 'three'

type Surface = [number[], number[]]
export const curbHeight = 0.115
type Triangle = { x: number; z: number; u: number; v: number; a: number; b: number; height: number }
const cell = (x: number, z: number) => x + z * 65536

// Squared distance from an edge to the flat strip across the tyre tread.
// The tyre shoulders are rounded, with a tighter radius than the rolling arc.
function treadDistance(x: number, z: number, u: number, v: number, half: number) {
  const dx = u - x,
    dz = v - z
  if (z * v <= 0 && dz !== 0 && Math.abs(x - (z * dx) / dz) <= half) return 0
  const side = Math.max(0, Math.abs(x) - half)
  let d = side * side + z * z
  const len = dx * dx + dz * dz
  for (let end = -half; end <= half; end += 2 * half) {
    const t = ((end - x) * dx - z * dz) / len
    if (t > 0 && t < 1) d = Math.min(d, (x + dx * t - end) ** 2 + (z + dz * t) ** 2)
  }
  return d
}

// Index the very same triangles used by the renderer. Expand bin coverage
// once so a wheel near the edge never has to search adjacent bins.
export function paving(layers: [Surface, number][]) {
  const grid = new Map<number, Triangle[]>()
  for (const [[p, indices], height] of layers) {
    for (let i = 0; i < indices.length; i += 3) {
      const j = indices[i] * 2,
        k = indices[i + 1] * 2,
        l = indices[i + 2] * 2
      const x = p[j],
        z = p[j + 1],
        u = p[k],
        v = p[k + 1],
        a = p[l],
        b = p[l + 1]
      if (Math.abs((u - x) * (b - z) - (v - z) * (a - x)) < 1e-10) continue
      const triangle = { x, z, u, v, a, b, height }
      const east = Math.floor((Math.max(x, u, a) + 0.5) / 8)
      const south = Math.floor((Math.max(z, v, b) + 0.5) / 8)
      for (let cx = Math.floor((Math.min(x, u, a) - 0.5) / 8); cx <= east; cx++)
        for (let cz = Math.floor((Math.min(z, v, b) - 0.5) / 8); cz <= south; cz++) {
          const key = cell(cx, cz)
          const list = grid.get(key)
          if (list) list.push(triangle)
          else grid.set(key, [triangle])
        }
    }
  }
  return (x: number, z: number, yaw: number, radius: number, width: number) => {
    const list = grid.get(cell(Math.floor(x / 8), Math.floor(z / 8)))
    if (!list) return 0
    const c = Math.cos(yaw),
      s = Math.sin(yaw)
    const half = Math.max(0.01, width / 2 - 0.034) * 7
    let lift = 0
    for (const t of list) {
      if (t.height <= lift) continue
      const ax = t.x - x,
        az = t.z - z,
        bx = t.u - x,
        bz = t.v - z,
        cx = t.a - x,
        cz = t.b - z
      const ab = ax * bz - az * bx,
        bc = bx * cz - bz * cx,
        ca = cx * az - cz * ax
      if ((ab >= 0 && bc >= 0 && ca >= 0) || (ab <= 0 && bc <= 0 && ca <= 0)) {
        lift = t.height
        continue
      }
      const a = (ax * c - az * s) * 7,
        b = ax * s + az * c
      const d = (bx * c - bz * s) * 7,
        e = bx * s + bz * c
      const f = (cx * c - cz * s) * 7,
        g = cx * s + cz * c
      const distance2 = Math.min(
        treadDistance(a, b, d, e, half),
        treadDistance(d, e, f, g, half),
        treadDistance(f, g, a, b, half),
      )
      if (distance2 < radius * radius)
        lift = Math.max(lift, t.height + Math.sqrt(radius * radius - distance2) - radius)
    }
    return lift
  }
}

function suspension(root: Group) {
  const wheels = ['FL', 'FR', 'RL', 'RR'].map((corner) => {
    const hub = root.getObjectByName('Knuckle' + corner)!
    const { x, y: radius, z } = hub.position
    const shade = root.children.find((o) => o !== hub && o.position.x === x && o.position.z === z)
    // Measure the unsteered local assembly once, independent of world yaw.
    const box = new Box3().setFromObject(hub.children[0].clone())
    const width = Math.min(0.36, Math.max(0.18, box.max.x - box.min.x))
    return { hub, x, z, radius, width, shade, shadeY: shade?.position.y ?? 0, spring: 0, speed: 0 }
  })
  const decals = root.children
    .filter((o) => o instanceof Mesh && o.geometry instanceof PlaneGeometry && o.position.x === 0)
    .map((mesh) => ({ mesh, y: mesh.position.y }))
  return { wheels, decals, x: Infinity, z: Infinity, remainder: 0 }
}

export function curbRide(layers: [Surface, number][], ramp: (x: number, z: number) => number = () => 0) {
  const contact = paving(layers)
  const cars = new WeakMap<Group, ReturnType<typeof suspension>>()
  return (root: Group, dt: number) => {
    let car = cars.get(root)
    if (!car) {
      car = suspension(root)
      cars.set(root, car)
    }
    const { x, z } = root.position
    const reset = (x - car.x) ** 2 + (z - car.z) ** 2 > 100 || dt > 0.2
    car.x = x
    car.z = z
    car.remainder = reset ? 0 : car.remainder + Math.max(0, dt) * 120
    const steps = Math.floor(car.remainder)
    car.remainder -= steps
    const c = Math.cos(root.rotation.y),
      s = Math.sin(root.rotation.y)
    let lowest = Infinity
    for (const w of car.wheels) {
      const height = Math.max(
        ramp(x + c * w.x + s * w.z, z + c * w.z - s * w.x),
        contact(
          x + c * w.x + s * w.z,
          z + c * w.z - s * w.x,
          root.rotation.y + w.hub.rotation.y,
          w.radius,
          w.width,
        ),
      )
      lowest = Math.min(lowest, height)
      w.hub.position.y = w.radius + height
      if (w.shade) w.shade.position.y = w.shadeY + height
      if (reset) {
        w.spring = height
        w.speed = 0
      }
      // Damped sprung mass at 120 Hz. Limit compression on a sharp step
      // to keep the tyre clear of the arch even on low-slung sports cars.
      for (let i = 0; i < steps; i++) {
        w.speed += (225 * (height - w.spring) - 21 * w.speed) / 120
        w.spring += w.speed / 120
      }
      w.spring = Math.max(height - 0.065, Math.min(height + 0.075, w.spring))
    }
    // Keep the large shadow grounded on split surfaces.
    for (const decal of car.decals) decal.mesh.position.y = decal.y + lowest
    const [fl, fr, rl, rr] = car.wheels
    const front = (fl.spring + fr.spring) / 2,
      rear = (rl.spring + rr.spring) / 2
    const body = root.children[0]
    body.position.y = (front + rear) / 2
    // car.update has already supplied acceleration and cornering lean.
    body.rotation.x += Math.atan2(front - rear, rl.z - fl.z)
    body.rotation.z += Math.atan2(fr.spring + rr.spring - fl.spring - rl.spring, 2 * (fr.x - fl.x))
  }
}
