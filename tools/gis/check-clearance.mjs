// Independent of the Python baker. Test the actual rounded WebGL triangles
// and the full widths of roads and markings against every nearby footprint.
import assert from 'node:assert/strict'
import { shellFor } from '../../src/drive.ts'
import { inside } from '../../src/navigation.ts'

function distanceToEdge([x, z], [x1, z1], [x2, z2]) {
  const dx = x2 - x1,
    dz = z2 - z1
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (z - z1) * dz) / (dx * dx + dz * dz || 1)))
  return Math.hypot(x - x1 - t * dx, z - z1 - t * dz)
}
function side([x, z], [u, v], [a, b]) {
  return (u - x) * (b - z) - (v - z) * (a - x)
}
// Segment distance in the horizontal plane. Include proper intersections,
// endpoint contacts and collinear overlap.
function distance(a, b, c, d) {
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0
  return Math.min(
    distanceToEdge(a, c, d),
    distanceToEdge(b, c, d),
    distanceToEdge(c, a, b),
    distanceToEdge(d, a, b),
  )
}

export function verifyClearance(roads, buildings, surface, models) {
  const grid = new Map()
  let minDistance = Infinity,
    minMargin = Infinity
  const counts = {}
  function cells(points, margin, visit) {
    let x0 = Infinity,
      z0 = Infinity,
      x1 = -Infinity,
      z1 = -Infinity
    for (const [x, z] of points) {
      x0 = Math.min(x0, x)
      z0 = Math.min(z0, z)
      x1 = Math.max(x1, x)
      z1 = Math.max(z1, z)
    }
    for (let i = Math.floor((x0 - margin) / 32); i <= Math.floor((x1 + margin) / 32); i++)
      for (let j = Math.floor((z0 - margin) / 32); j <= Math.floor((z1 + margin) / 32); j++)
        visit(i * 4096 + j)
  }
  for (const b of buildings)
    cells(b.points, 0, (key) => {
      if (!grid.has(key)) grid.set(key, [])
      grid.get(key).push(b)
    })
  function check(label, p, margin = 0) {
    const road = label === 'carriageway'
    const nearby = new Set()
    cells(p, road ? margin + 2 : margin, (key) => {
      for (const b of grid.get(key) ?? []) nearby.add(b)
    })
    counts[label] = (counts[label] ?? 0) + 1
    for (const { id, points: q } of nearby) {
      let gap = Infinity
      if (inside(...p[0], q) || (p.length > 2 && inside(...q[0], p))) gap = 0
      for (let i = 0; i < (p.length === 2 ? 1 : p.length); i++)
        for (let j = 0; j < q.length; j++)
          gap = Math.min(gap, distance(p[i], p[(i + 1) % p.length], q[j], q[(j + 1) % q.length]))
      if (gap <= margin) assert.fail(label + ' at ' + p[0] + ' intersects ' + id)
      if (road) {
        minDistance = Math.min(minDistance, gap)
        minMargin = Math.min(minMargin, gap - margin)
      }
    }
  }
  const path = (name, p, width) => {
    for (let i = 1; i < p.length; i++) check(name, [p[i - 1], p[i]], width / 2)
  }
  for (const r of roads) {
    assert.ok(r.width >= 3.5, 'Too narrow for one vehicle on way ' + r.id)
    path('carriageway', r.points, r.width)
  }
  if (!surface) return { objects: buildings.length, roadToObject: minMargin }
  // Sweep the longer bumper in both directions along the road, including
  // the extra overhang past each endpoint. The closest wall may be sideways.
  for (const { spec } of models) {
    const shell = shellFor(spec)
    const overhang = Math.max(shell.front, shell.rear) - shell.radius
    for (const road of roads) {
      const line = road.points
      for (let i = 1; i < line.length; i++) {
        const [x, z] = line[i - 1],
          [u, v] = line[i]
        const factor = overhang / Math.hypot(u - x, v - z)
        const dx = (u - x) * factor,
          dz = (v - z) * factor
        check(
          spec.id,
          [
            [x - dx, z - dz],
            [u + dx, v + dz],
          ],
          shell.radius,
        )
      }
    }
  }
  assert.ok(minMargin >= 0.5, 'Tight clearance on the road edge')
  for (const kind of [
    'road',
    'outside',
    'walk',
    'curb',
    'median',
    'pool',
    'channel',
    'parking',
    'paths',
    'pitch',
    'yard',
    'gravel',
    'plaza',
  ]) {
    const [xy, index] = surface[kind]
    const vertex = (i) => [Math.fround(xy[2 * i]), Math.fround(xy[2 * i + 1])]
    for (let i = 0; i < index.length; i += 3)
      check(kind, [vertex(index[i]), vertex(index[i + 1]), vertex(index[i + 2])])
  }
  // Same transverse extents as src/world.ts. Test the swept envelope of
  // dashed lines, zebra stripes and grilles, including gaps in the paint.
  for (const [name, width] of [
    ['rims', 0.78],
    ['edge', 0.12],
    ['dash', 0.135],
  ])
    for (const points of surface[name]) path(name, points, width)
  for (const name of ['crossings', 'drains', 'arrows']) {
    for (const [x, z, angle, w] of surface[name]) {
      const c = Math.cos(angle),
        s = Math.sin(angle)
      const box = (a, b, l, r) =>
        check(
          name,
          [
            [a, l],
            [b, l],
            [b, r],
            [a, r],
          ].map(([u, v]) => [x + c * u - s * v, z + s * u + c * v]),
        )
      if (name === 'crossings') {
        const h = Math.floor((w - 0.6) / 0.81) * 0.81 + 0.2
        box(-1.45, 1.45, -h, h)
      } else if (name === 'drains') box(0, 0.688, w - 0.38, w - 0.065)
      else for (const lane of [-w / 2, w / 2]) box(-2.15, 2.15, lane - 0.6, lane + 0.6)
    }
  }
  return {
    checked: counts,
    minWidth: Math.min(...roads.map((r) => r.width)),
    axisToWall: minDistance,
    roadToWall: minMargin,
  }
}
