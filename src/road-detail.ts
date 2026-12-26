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
  // Bolt recesses in the worn cast-iron rim.
  g.save()
  for (let k = 0; k < 8; k++) {
    g.rotate(Math.PI / 4)
    for (const [dy, rad, col] of [
      [0, 7, '#191919'],
      [-1, 4.3, '#817d74'],
      [1, 3.2, '#464644'],
    ] as const) {
      g.beginPath()
      g.arc(215, dy, rad, 0, Math.PI * 2)
      g.fillStyle = col
      g.fill()
    }
  }
  g.restore()
  g.rotate(0.68)
  for (let i = -180; i <= 180; i += 24)
    for (let j = -180; j <= 180; j += 24) {
      if (Math.hypot(i, j) > 186) continue
      g.fillStyle = '#1e2224'
      g.fillRect(i - 8, j - 8, 14, 14)
      g.fillStyle = '#989790'
      g.fillRect(i - 7, j - 9, 13, 12)
      g.fillStyle = '#565856'
      g.fillRect(i - 7, j - 7, 13, 11)
    }
  for (const x of [-154, 154]) {
    g.fillStyle = '#191b1c'
    g.fillRect(x - 14, -25, 28, 50)
  }
  g.restore()
  // A fractured longitudinal joint. Vary the width along its length and
  // let shorter hairlines die out beside the tar seal.
  g.lineJoin = g.lineCap = 'round'
  function seal(path: Path2D, width: number) {
    g.save()
    g.lineWidth = width * 3
    g.strokeStyle = '#423f3d53'
    g.stroke(path)
    g.translate(0, width * 0.65)
    g.lineWidth = width * 0.8
    g.strokeStyle = '#b0a99e77'
    g.stroke(path)
    g.translate(0, -width * 0.65)
    g.lineWidth = width
    g.strokeStyle = '#18181beb'
    g.stroke(path)
    g.restore()
  }
  let seamY = 281
  for (let i = 0; i < 8; i++) {
    const path = new Path2D()
    let x = 536 + i * 58
    path.moveTo(x, seamY)
    for (let j = 0; j < 8; j++) {
      x += 7.25
      seamY += r() * 24 - 12 + (0.5 - r()) * 8 + (256 - seamY) * 0.033
      path.lineTo(x, seamY)
    }
    seal(path, i === 0 || i === 7 ? 2 : 3 + r() * 4)
    if (i === 7) continue
    const branch = new Path2D()
    branch.moveTo(x, seamY)
    const direction = r() > 0.5 ? 1 : -1
    let y = seamY
    for (let j = 0; j < 9; j++) {
      y += direction * r() * 22
      if (y < 23 || y > 489) break
      x += r() * 10 - 4
      branch.lineTo(x, y)
    }
    seal(branch, 1 + r())
  }
  // Saw-cut repair, with a ragged aggregate border and bitumen joints.
  const patch = new Path2D()
  for (const [x, y, dx, dy] of [
    [35, 549, 1, 0],
    [477, 549, 0, 1],
    [477, 991, -1, 0],
    [35, 991, 0, -1],
  ]) {
    for (let a = 0; a < 442; a += 3 + r() * 8) {
      const chip = (r() - 0.5) * 8 + (r() < 0.07 ? 11 : 0)
      patch.lineTo(x + a * dx + dy * chip, y + a * dy - dx * chip)
    }
  }
  patch.closePath()
  g.save()
  g.clip(patch)
  g.fillStyle = '#292a2cbc'
  g.fillRect(16, 528, 480, 480)
  for (let i = 0; i < 31000; i++) {
    g.fillStyle = r() > 0.5 ? '#bfbdb533' : '#08080945'
    g.fillRect(13 + r() * 482, 526 + r() * 482, 1 + r() * 3, 1 + r() * 3)
  }
  g.restore()
  seal(patch, 5)
  // The tactile strip is 1.78 × .76 m. Draw in metres so the raised studs
  // stay circular when the square atlas cell is laid onto the crossing.
  g.save()
  g.translate(522, 522)
  g.scale(492 / 1.78, 492 / 0.76)
  g.fillStyle = '#65533b'
  g.fillRect(0, 0, 1.78, 0.76)
  const tileWidth = 1.78 / 6
  for (let i = 0; i < 6; i++) {
    for (let j = 0; j < 2; j++) {
      g.fillStyle = (i + 2 * j) % 3 === 0 ? '#cb9337' : '#d99c36'
      g.fillRect(i * tileWidth + 0.004, j * 0.38 + 0.005, tileWidth - 0.008, 0.37)
    }
  }
  for (let i = 0; i < 30; i++) {
    for (let j = 0; j < 12; j++) {
      const x = ((i + 0.5) * 1.78) / 30,
        y = ((j + 0.5) * 0.76) / 12
      g.beginPath()
      g.arc(x, y + 0.0035, 0.017, 0, Math.PI * 2)
      g.fillStyle = '#925b27'
      g.fill()
      g.beginPath()
      g.arc(x, y - 0.002, 0.015, 0, Math.PI * 2)
      g.fillStyle = '#efbc53'
      g.fill()
    }
  }
  g.restore()
  const vertices: number[] = [],
    uv: number[] = [],
    indices: number[] = []
  function stamp(x: number, z: number, c: number, d: number, w: number, h: number, tile: number, y = 0.004) {
    const k = vertices.length / 3
    const flipX = tile === 1 && r() < 0.5
    const flipY = tile === 1 && r() < 0.5
    for (const [u, v] of [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 0],
    ]) {
      vertices.push(x + c * w * (u - 0.5) - d * h * (v - 0.5), y, z + d * w * (u - 0.5) + c * h * (v - 0.5))
      uv.push(
        ((tile % 2) + 0.02 + (flipX ? 1 - u : u) * 0.96) / 2,
        1 - (Math.floor(tile / 2) + 0.02 + (flipY ? 1 - v : v) * 0.96) / 2,
      )
    }
    indices.push(k, k + 1, k + 2, k, k + 2, k + 3)
  }
  for (const road of roads) {
    if (road.width < 4) continue
    let next = 9 + 26 * r()
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [u, v] = road.points[i]
      const length = Math.hypot(u - x, v - z)
      if (!length) continue
      const c = (u - x) / length,
        d = (v - z) / length
      for (; next < length; next += 20 + 31 * r()) {
        const tile = Math.floor(r() * 3),
          side = (r() < 0.5 ? -1 : 1) * road.width * (0.13 + 0.15 * r())
        const w = tile === 0 ? 0.78 : tile === 1 ? 3.1 + r() * 3.5 : 0.61 + r() * 2.4,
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
