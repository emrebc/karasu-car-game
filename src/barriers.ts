import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Building, Road } from './world'

type Point = [number, number]
type District = { roads: Pick<Road, 'points' | 'width'>[]; boundary: Point[] }
type Run = { x: number; z: number; dx: number; dz: number; length: number; signs: number[] }
const depth = 0.56

// Gameplay closures, not surveyed signs. Roads extend outside the district
// and some leave then re-enter it. Clip every boundary edge against every
// nearby road ribbon, including a shoulder, then union overlapping spans.
export function barrierRuns({ roads, boundary }: District) {
  const runs: Run[] = []
  const segments = roads.flatMap(({ points, width }) =>
    points
      .slice(1)
      .map(([u, v], i) => {
        const [x, z] = points[i],
          dx = u - x,
          dz = v - z,
          length = Math.hypot(dx, dz)
        return { x, z, u, v, length, dx: dx / length, dz: dz / length, r: width / 2 + 1.15 }
      })
      .filter((s) => s.length > 0),
  )
  // Orient local +Z (the printed face) inward for either polygon winding.
  const reversed =
    boundary.reduce((sum, [x, z], i) => sum + x * boundary.at(i - 1)![1] - z * boundary.at(i - 1)![0], 0) > 0
  const ring = reversed ? [...boundary].reverse() : boundary
  for (const [i, [u, v]] of ring.entries()) {
    const [x, z] = ring.at(i - 1)!,
      len = Math.hypot(u - x, v - z)
    if (len < 1e-5) continue
    const dx = (u - x) / len,
      dz = (v - z) / len
    const spans: { start: number; end: number; signs: number[] }[] = []
    for (const s of segments) {
      const pad = s.r + 1
      if (
        Math.max(s.x, s.u) + pad < Math.min(x, u) ||
        Math.min(s.x, s.u) - pad > Math.max(x, u) ||
        Math.max(s.z, s.v) + pad < Math.min(z, v) ||
        Math.min(s.z, s.v) - pad > Math.max(z, v)
      )
        continue
      let start = 0,
        end = len
      const clip = (offset: number, rate: number, lo: number, hi: number) => {
        if (Math.abs(rate) < 1e-8) return offset >= lo && offset <= hi
        const a = (lo - offset) / rate,
          b = (hi - offset) / rate
        start = Math.max(start, Math.min(a, b))
        end = Math.min(end, Math.max(a, b))
        return end > start
      }
      const a = x - s.x,
        b = z - s.z,
        side = b * s.dx - a * s.dz,
        rate = dz * s.dx - dx * s.dz
      if (!clip(side, rate, -s.r, s.r) || !clip(a * s.dx + b * s.dz, dx * s.dx + dz * s.dz, -1, s.length + 1))
        continue
      const center = -side / rate
      spans.push({ start, end, signs: center >= start && center <= end ? [center] : [] })
    }
    spans.sort((a, b) => a.start - b.start)
    for (let k = 0; k < spans.length; k++) {
      const span = spans[k]
      while (k + 1 < spans.length && spans[k + 1].start <= span.end + 1.6) {
        const next = spans[++k]
        span.end = Math.max(span.end, next.end)
        span.signs.push(...next.signs)
      }
      const length = span.end - span.start
      if (length < 0.01) continue
      const signs = span.signs.map((t) => t - span.start)
      if (!signs.length && length > 5) signs.push(length / 2)
      runs.push({ x: x + dx * span.start, z: z + dz * span.start, dx, dz, length, signs })
    }
  }
  return runs
}

export function barrierWalls(runs: Run[]): Building[] {
  return runs.map(({ x, z, dx, dz, length }) => {
    const corner = (a: number, b: number): Point => [x + a * dx - b * dz, z + a * dz + b * dx]
    const h = depth / 2
    return { points: [corner(0, -h), corner(length, -h), corner(length, h), corner(0, h)], height: 1.04 }
  })
}

// One atlas for the zinc frame, weighted feet, striped rails, reflective
// amber studs and lettering. Only the reflective areas emit in low light.
function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 512
  const g = canvas.getContext('2d')!
  g.fillStyle = '#eef1ec'
  g.fillRect(0, 0, 512, 512)
  g.fillStyle = '#cc2116'
  for (let x = -128; x < 512; x += 128) {
    g.beginPath()
    g.moveTo(x, 0)
    g.lineTo(x + 64, 0)
    g.lineTo(x + 134, 110)
    g.lineTo(x + 70, 110)
    g.fill()
  }
  g.fillStyle = '#cc2317'
  g.fillRect(0, 128, 512, 192)
  g.fillStyle = '#fffbec'
  g.fillRect(12, 140, 488, 168)
  g.fillStyle = '#161923'
  g.font = 'bold 71px sans-serif'
  g.textAlign = 'center'
  g.fillText('YOL KAPALI', 256, 249, 448)
  g.fillStyle = '#ffaa18'
  g.fillRect(0, 352, 128, 160)
  g.fillStyle = '#8f918d'
  g.fillRect(128, 352, 192, 160)
  g.fillStyle = '#242326'
  g.fillRect(320, 352, 192, 160)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const mask = document.createElement('canvas')
  mask.width = mask.height = 512
  const c = mask.getContext('2d')!
  c.fillStyle = 'black'
  c.fillRect(0, 0, 512, 512)
  c.globalAlpha = 0.26
  c.drawImage(canvas, 0, 0, 512, 320, 0, 0, 512, 320)
  c.globalAlpha = 1
  c.drawImage(canvas, 0, 352, 128, 160, 0, 352, 128, 160)
  const emissiveMap = new T.CanvasTexture(mask)
  emissiveMap.colorSpace = T.SRGBColorSpace
  return new T.MeshStandardMaterial({ map, emissiveMap, emissive: 0xffffff, roughness: 0.56 })
}

export function createBarriers(scene: T.Scene, world: District) {
  const runs = barrierRuns(world)
  if (!runs.length) return []
  const mat = atlas()
  const box = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    swatch = 224,
    panel?: [number, number],
  ) => {
    const geo = new T.BoxGeometry(w, h, d).translate(x, y, z)
    const uv = geo.attributes.uv
    for (let i = 0; i < uv.count; i++) {
      if (panel && Math.abs(geo.attributes.normal.getZ(i)) > 0.9)
        uv.setXY(i, (4 + uv.getX(i) * 504) / 512, 1 - (panel[0] + (1 - uv.getY(i)) * panel[1]) / 512)
      else uv.setXY(i, swatch / 512, 0.16)
    }
    return geo
  }
  const rails = [
    box(0.99, 0.32, 0.09, 0, 0.79, 0.088, 224, [4, 102]),
    box(0.99, 0.19, 0.09, 0, 0.36, 0.088, 224, [4, 102]),
  ]
  for (const u of [-0.4, 0.4]) {
    rails.push(
      box(0.105, 0.16, depth, u, 0.07, 0, 416),
      box(0.04, 1, 0.09, u, 0.52, 0),
      box(0.057, 0.12, 0.13, u, 1.06, 0, 64),
    )
  }
  const panels = [box(0.075, 1.9, 0.075, 0, 0.95, 0), box(1.72, 0.645, 0.07, 0, 1.65, 0.08, 224, [130, 188])]
  const blocks: T.Matrix4[] = [],
    signs: T.Matrix4[] = []
  for (const { x, z, dx, dz, length, signs: centers } of runs) {
    const count = Math.max(1, Math.round(length / 2.45)),
      width = length / count
    const pose = (t: number, w: number) =>
      new T.Matrix4().set(dx * w, 0, -dz, x + t * dx, 0, 1, 0, 0, dz * w, 0, dx, z + t * dz, 0, 0, 0, 1)
    for (let i = 0; i < count; i++) blocks.push(pose((i + 0.5) * width, width))
    for (const t of centers) {
      const m = pose(t, 1)
      if (
        !signs.some((s) => Math.hypot(s.elements[12] - m.elements[12], s.elements[14] - m.elements[14]) < 5)
      )
        signs.push(m)
    }
  }
  const batch = (parts: T.BufferGeometry[], poses: T.Matrix4[], name: string) => {
    if (!poses.length) return
    // The district is ~5 km wide. Cull whole cells beyond the clear-weather
    // fog range instead of drawing every barrier in every reflection pass.
    const geometry = mergeGeometries(parts)
    const cells = new Map<string, T.Matrix4[]>()
    for (const m of poses) {
      const key = Math.floor(m.elements[12] / 360) + ',' + Math.floor(m.elements[14] / 360)
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push(m)
    }
    for (const cell of cells.values()) {
      const mesh = new T.InstancedMesh(geometry, mat, cell.length)
      cell.forEach((m, i) => mesh.setMatrixAt(i, m))
      mesh.name = name
      mesh.castShadow = mesh.receiveShadow = true
      mesh.computeBoundingSphere()
      const lod = new T.LOD()
      const { center, radius } = mesh.boundingSphere!
      lod.position.copy(center)
      mesh.position.copy(center).negate()
      lod.addLevel(mesh, 0)
      lod.addLevel(new T.Group(), 680 + radius)
      scene.add(lod)
    }
  }
  batch(rails, blocks, 'Karasu • yol çalışması bariyerleri')
  batch(panels, signs, 'Karasu • yol kapalı')
  return barrierWalls(runs)
}
