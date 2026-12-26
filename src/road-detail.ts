import * as T from 'three'
import type { Road } from './world'
import { ramps } from './crosswalks'
import { curbHeight } from './curbs'

export function roadDetail(scene: T.Scene, roads: Road[]) {
  // Combine road repairs, cracks, cast iron covers and tactile tiles in one atlas.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 1024
  const g = canvas.getContext('2d')!
  let seed = 9021
  const r = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
  g.save()
  g.translate(256, 256)
  for (const [rad, col] of [
    [244, '#514e48'],
    [234, '#1f2224'],
    [222, '#56585a'],
    [208, '#242727'],
    [200, '#404141'],
  ] as const) {
    g.beginPath()
    g.arc(0, 0, rad, 0, Math.PI * 2)
    g.fillStyle = col
    g.fill()
  }
  g.rotate(0.68)
  for (let i = -180; i <= 180; i += 24)
    for (let j = -180; j <= 180; j += 24) {
      if (Math.hypot(i, j) > 186) continue
      g.fillStyle = '#696967'
      g.fillRect(i - 8, j - 8, 14, 14)
      g.fillStyle = '#282928'
      g.fillRect(i - 7, j - 6, 13, 12)
    }
  for (const x of [-154, 154]) {
    g.fillStyle = '#191b1c'
    g.fillRect(x - 14, -25, 28, 50)
  }
  g.restore()
  for (let n = 0; n < 7; n++) {
    g.beginPath()
    let x = 590 + r() * 200
    for (let y = 18 + r() * 180; y < 482; y += 6 + r() * 12) {
      x = Math.max(530, Math.min(1000, x + r() * 28 - 10))
      g.lineTo(x, y)
    }
    g.lineWidth = n ? 1.8 : 5
    g.strokeStyle = n ? '#14151699' : '#1d191bcd'
    g.stroke()
  }
  g.fillStyle = '#20212772'
  g.fillRect(16, 528, 480, 480)
  g.strokeStyle = '#14181b88'
  g.lineWidth = 3
  g.strokeRect(17, 529, 478, 478)
  for (let i = 0; i < 14500; i++) {
    g.fillStyle = r() > 0.5 ? '#bbbbbb36' : '#0000003b'
    g.fillRect(13 + r() * 482, 526 + r() * 482, r() * 4, r() * 5)
  }
  g.fillStyle = '#d99c36'
  g.fillRect(521, 521, 494, 494)
  for (let i = 0; i < 18; i++)
    for (let j = 0; j < 12; j++) {
      const x = 534 + i * 27.4,
        y = 541 + j * 41
      g.fillStyle = '#96642b'
      g.fillRect(x - 6, y - 8, 12, 20)
      g.fillStyle = '#f2c15c'
      g.fillRect(x - 6, y - 10, 12, 17)
    }
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  function stamp(x: number, z: number, c: number, d: number, w: number, h: number, tile: number, y = 0.004) {
    const k = vertices.length / 3
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]) {
      vertices.push(x + c * w * (u - 0.5) - d * h * (v - 0.5), y, z + d * w * (u - 0.5) + c * h * (v - 0.5))
      uv.push(((tile % 2) + 0.02 + u * 0.96) / 2, 1 - (Math.floor(tile / 2) + 0.02 + v * 0.96) / 2)
    }
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  for (const road of roads) {
    if (road.width < 4) continue
    let next = 12 + 40 * r()
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [u, v] = road.points[i]
      const length = Math.hypot(u - x, v - z)
      if (!length) continue
      const c = (u - x) / length,
        d = (v - z) / length
      for (; next < length; next += 32 + 55 * r()) {
        const tile = Math.floor(r() * 3),
          side = (r() < 0.5 ? -1 : 1) * road.width * 0.24
        const w = tile === 0 ? 0.78 : 1.1 + r() * 2.3,
          h = tile === 0 ? 0.78 : Math.min(road.width * 0.39, 1.25 + r())
        if (tile && Math.min(next, length - next) < w * 0.5) continue
        stamp(x + c * next - d * side, z + d * next + c * side, c, d, w, h, tile)
      }
      next -= length
    }
  }
  const concrete: number[] = [],
    faces: number[] = []
  for (const { x, z, c, d } of ramps) {
    const k = concrete.length / 3
    for (const [a, b, y] of [
      [-1.28, -0.86, 0],
      [-1.28, 0.13, 0],
      [-0.94, 0.13, curbHeight],
      [-0.94, -0.02, curbHeight],
      [0.94, -0.02, curbHeight],
      [0.94, 0.13, curbHeight],
      [1.28, 0.13, 0],
      [1.28, -0.86, 0],
    ]) {
      concrete.push(x + c * a - d * b, 0.004 + y, z + d * a + c * b)
    }
    for (const i of [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 7, 4, 5, 6, 4, 6, 7, 3, 2, 5, 3, 5, 4])
      faces.push(i + k)
    stamp(x - d * 0.57, z + c * 0.57, c, d, 1.78, 0.76, 3, curbHeight + 0.007)
  }
  function batch(v: number[], idx: number[], material: T.Material, name: string, tex?: number[]) {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(v, 3))
    if (tex) geo.setAttribute('uv', new T.Float32BufferAttribute(tex, 2))
    geo.setIndex(idx)
    geo.computeVertexNormals()
    const mesh = new T.Mesh(geo, material)
    mesh.name = name
    mesh.receiveShadow = true
    scene.add(mesh)
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  batch(
    vertices,
    indices,
    new T.MeshStandardMaterial({
      map,
      roughness: 0.78,
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    'Yalı • rögar ve aşınma',
    uv,
  )
  batch(
    concrete,
    faces,
    new T.MeshStandardMaterial({ color: 0x999487, roughness: 0.91 }),
    'Yalı • geçiş rampası',
  )
}
