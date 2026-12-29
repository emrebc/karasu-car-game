import * as T from 'three'
import { curbHeight } from '../src/curbs'
type Lamp = {
  x: number
  z: number
  tx: number
  tz: number
  kind: string
  side: number
  road?: string
  twin?: boolean
}
type Building = { points: [number, number][] }
type XYZ = [number, number, number]

// Paint the exposed median edges only. Inside triangle edges cancel, and the
// sign of the opposite vertex chooses the grassy side of each strip.
export function medianPaint(scene: T.Scene, [xy, triangles]: [number[], number[]]) {
  const edges = new Map<number, [number, number, number]>()
  for (let i = 0; i < triangles.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      const a = triangles[i + k],
        b = triangles[i + ((k + 1) % 3)],
        c = triangles[i + ((k + 2) % 3)]
      const key = Math.min(a, b) * xy.length + Math.max(a, b)
      if (edges.has(key)) edges.delete(key)
      else edges.set(key, [2 * a, 2 * b, 2 * c])
    }
  }
  const pos: number[] = [],
    color: number[] = [],
    idx: number[] = []
  for (const [a, b, c] of edges.values()) {
    const x = xy[a],
      z = xy[a + 1],
      dx = xy[b] - x,
      dz = xy[b + 1] - z
    const length = Math.hypot(dx, dz)
    if (length < 0.12) continue
    const side = Math.sign(dx * (xy[c + 1] - z) - dz * (xy[c] - x)) / length
    const n = Math.max(1, Math.round(length / 0.84)),
      h = curbHeight + 0.006
    const point = (t: number, d: number, y: number): XYZ => [
      x + t * dx - d * dz * side,
      y,
      z + t * dz + d * dx * side,
    ]
    for (let i = 0; i < n; i++) {
      const j = pos.length / 3,
        l = i / n,
        r = (i + 1) / n
      const tone = new T.Color((i + a / 2) % 2 === 0 ? 0xdcb246 : 0xdedbd1)
      tone.multiplyScalar(0.75 + 0.23 * Math.abs(Math.sin(i * 23.3 + a)))
      pos.push(
        ...point(l, 0.138, h),
        ...point(r, 0.138, h),
        ...point(r, -0.007, h),
        ...point(l, -0.007, h),
        ...point(l, -0.007, 0.002),
        ...point(r, -0.007, 0.002),
      )
      for (const t of [1, 1, 0.91, 0.91, 0.46, 0.46]) color.push(t * tone.r, t * tone.g, t * tone.b)
      idx.push(j, j + 1, j + 2, j, j + 2, j + 3, j + 3, j + 2, j + 5, j + 3, j + 5, j + 4)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new T.Float32BufferAttribute(color, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const mesh = new T.Mesh(
    g,
    new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.82 }),
  )
  mesh.name = 'Sahil · refüj boyası'
  mesh.receiveShadow = true
  scene.add(mesh)
}

// Use existing roadside poles, maintaining a clear corridor along one side.
// This is estimated visual detail. Never create lamp positions or collisions.
export function lines(scene: T.Scene, tiles: Iterable<{ props: Lamp[] }>, buildings: Building[]) {
  const roads = new Map<string, Lamp[]>()
  for (const tile of tiles)
    for (const p of tile.props) {
      if (p.kind !== 'lamp' || p.twin || !p.road) continue
      const row = roads.get(p.road) ?? []
      row.push(p)
      roads.set(p.road, row)
    }
  const boxes = buildings.map(({ points }) => {
    const x = points.map((p) => p[0]),
      z = points.map((p) => p[1])
    return [Math.min(...x) - 0.45, Math.min(...z) - 0.45, Math.max(...x) + 0.45, Math.max(...z) + 0.45]
  })
  const positions: number[] = []
  const ends = new Set<Lamp>()
  const point = (a: Lamp, b: Lamp, t: number, y: number): XYZ => [
    a.x + (b.x - a.x) * t,
    y,
    a.z + (b.z - a.z) * t,
  ]
  for (const [name, row] of roads) {
    if (!/Caddesi|Sokak/.test(name) || row.length < 3) continue
    for (const a of row) {
      let b: Lamp | undefined,
        best = 52
      for (const p of row) {
        if (a === p || ends.has(p) || p.side !== a.side || p.tx * a.tx + p.tz * a.tz < 0.98) continue
        const x = p.x - a.x,
          z = p.z - a.z,
          len = Math.hypot(x, z)
        if (len < 10 || len >= best || x * a.tx + z * a.tz < 0 || Math.abs(x * a.tz - z * a.tx) > 1.9)
          continue
        best = len
        b = p
      }
      if (!b) continue
      const stop = b
      const blocked = boxes.some(([x, z, X, Z]) => {
        if (
          Math.max(a.x, stop.x) < x ||
          Math.min(a.x, stop.x) > X ||
          Math.max(a.z, stop.z) < z ||
          Math.min(a.z, stop.z) > Z
        )
          return false
        for (let i = 0; i <= 32; i++) {
          const [u, , v] = point(a, stop, i / 32, 0)
          if (u >= x && u <= X && v >= z && v <= Z) return true
        }
        return false
      })
      if (blocked) continue
      ends.add(b)
      for (const h of [6.08, 5.91]) {
        const at = (t: number) => point(a, stop, t, h - 4 * t * (1 - t) * best * (h > 6 ? 0.009 : 0.012))
        for (let j = 0; j < 12; j++) positions.push(...at(j / 12), ...at((j + 1) / 12))
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  const cables = new T.LineSegments(
    geo,
    new T.LineBasicMaterial({ color: 0x282724, transparent: true, opacity: 0.52, depthWrite: false }),
  )
  cables.name = 'Yalı · hatlar'
  cables.userData.spans = ends.size
  scene.add(cables)
}
