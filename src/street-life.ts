import { fadeAtDistance } from './stream-fade.ts'
import { mobileRender } from './mobile-render'
import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Building } from './world'
import data from './street-details.json'
import beach from './promenade.json'
type Site = number[]
const stone = 0xb2a892,
  navy = 0x264853,
  white = 0xf4efe0,
  red = 0xbf3327,
  wood = 0xba8750
// Reuse the same vertex-coloured kit at each site. Local +Z faces away from the street.
function kit() {
  const pieces: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, tint: number, x: number, y: number, z: number) {
    const color = new T.Color(tint),
      n = g.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) colors.setXYZ(i, color.r, color.g, color.b)
    pieces.push(g.setAttribute('color', colors).translate(x, y, z))
  }
  function box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, tilt = 0) {
    add(new T.BoxGeometry(w, h, d).rotateX(tilt), color, x, y, z)
  }
  function rod(x: number, y: number, z: number, r: number, h: number, color: number) {
    add(new T.CylinderGeometry(r, r, h, 10), color, x, y, z)
  }
  return { add, box, rod, finish: () => mergeGeometries(pieces) }
}
function tower() {
  const { box, rod, add, finish } = kit()
  for (const i of [-1, 1]) {
    for (const j of [-1, 1]) {
      box(i * 0.98, 2.15, j * 0.8, 0.115, 4.42, 0.115, white)
      box(i * 0.98, 0.25, j * 0.8, 0.145, 0.66, 0.145, red)
    }
    box(i, 2.72, 0, 0.1, 0.72, 1.72, white)
    box(i, 2.8, 0, 0.112, 0.146, 1.76, red)
    for (let n = 0; n < 3; n++) box(i, 0.6 + n * 0.65, 0, 0.097, 0.09, 1.71, wood)
    box(i * 0.49, 1.22, -1.57, 0.078, 3.23, 0.09, white, 0.56)
  }
  for (let i = 0; i < 8; i++) box(0, 0.145 + i * 0.288, -2.25 + i * 0.18, 0.99, 0.082, 0.225, wood)
  box(0, 2.31, 0, 2.25, 0.16, 2.03, wood)
  box(0, 2.72, 0.84, 2, 0.65, 0.067, red)
  for (const w of [0.13, 0.46]) box(0, 2.72, 0.895, w, 0.59 - w, 0.038, white)
  box(0, 4.3, 0, 2.64, 0.13, 2.48, red)
  box(0, 4.38, 0, 2.55, 0.05, 2.41, white)
  rod(0.83, 4.79, 0.5, 0.022, 1.17, navy)
  box(1.16, 5.08, 0.5, 0.65, 0.39, 0.02, 0xffc73a)
  box(1.16, 5.19, 0.5, 0.65, 0.18, 0.025, red)
  add(new T.TorusGeometry(0.305, 0.089, 8, 28).rotateY(Math.PI / 2), 0xed5829, 1.14, 2.7, 0)
  box(0.15, 2.66, 0, 0.55, 0.52, 0.42, navy)
  box(0.15, 2.98, -0.2, 0.55, 0.48, 0.08, white)
  return finish()
}
function container(type: number) {
  const { box, rod, finish } = kit()
  if (type === 0) {
    rod(0, 0.43, 0, 0.232, 0.78, navy)
    rod(0, 0.85, 0, 0.254, 0.079, stone)
    rod(0, 0.89, 0, 0.174, 0.016, 0x171f22)
    for (let i = 0; i < 12; i++)
      box(Math.sin(i * 0.524) * 0.23, 0.44, Math.cos(i * 0.524) * 0.23, 0.064, 0.62, 0.061, wood)
  } else {
    const n = type === 1 ? 2 : 1
    for (let i = 0; i < n; i++) {
      const x = n === 1 ? 0 : i * 0.58 - 0.29,
        w = n === 1 ? 1.06 : 0.535
      for (const sign of [-1, 1])
        for (const side of [-1, 1]) rod(x + sign * w * 0.39, 0.088, side * 0.22, 0.062, 0.174, 0x272c2c)
      box(x, 0.56, 0, w, 0.81, 0.65, n === 1 ? 0x778481 : 0x364e57)
      box(x, 0.92, 0, w + 0.018, 0.064, 0.7, navy)
      box(x, 1.017, 0, w + 0.022, 0.118, 0.718, n === 1 ? 0x546463 : i ? 0x1764af : 0x318361)
      box(x, 1.07, 0, w * 0.52, 0.024, 0.225, 0x232a30)
      box(x, 0.71, -0.332, 0.22, 0.18, 0.018, white)
      for (const sign of [-1, 1]) box(x + sign * w * 0.39, 0.532, -0.327, 0.027, 0.644, 0.037, 0x53636c)
    }
  }
  return finish()
}
function lot(type: number) {
  const { box, rod, finish, add } = kit()
  const soil = new T.PlaneGeometry(10.46, 7.97, 36, 27).rotateX(-Math.PI / 2)
  const coords = soil.attributes.position
  for (let i = 0; i < coords.count; i++) {
    const x = coords.getX(i),
      z = coords.getZ(i)
    const edge = Math.max(Math.abs(x) / 5.23, Math.abs(z) / 3.985)
    const ripple = 0.5 + 0.5 * Math.sin(i * 325.133)
    coords.setY(i, edge > 0.93 ? -0.042 : 0.009 * ripple - 0.02)
  }
  add(soil, type ? 0x896748 : 0x776042, 0, 0, 0)
  const grains = soil.attributes.color
  for (let i = 0; i < grains.count; i++) {
    const k = 0.84 + 0.35 * Math.sin(i * 997.67) + 0.17 * Math.cos(coords.getX(i) * 3 + coords.getZ(i))
    grains.setXYZ(i, k * grains.getX(i), k * grains.getY(i), k * grains.getZ(i))
  }
  for (let i = 0; i < 150; i++) {
    const x = Math.sin(i * 42.37) * 5,
      z = Math.cos(i * 4.91) * 3.77
    if (type && Math.abs(x) < 3 && Math.abs(z) < 2) continue
    const h = 0.12 + 0.26 * (0.5 + 0.5 * Math.sin(i * 6.99))
    for (const sign of [-1, 1])
      add(
        new T.ConeGeometry(0.054, h, 4).rotateZ(sign * 0.39).rotateY(i),
        i % 2 ? 0x807636 : 0x63602d,
        x,
        h * 0.38,
        z,
      )
  }
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) rod(s * 5, 0.685, -4 + i * 2, 0.041, 1.57, 0x5e5e53)
    for (let i = 0; i < 9; i++) box(s * 5, 0.18 + i * 0.148, 0, 0.012, 0.012, 8, 0x655f52)
    for (let i = 0; i < 43; i++) box(s * 5, 0.75, -4 + i * 0.19, 0.013, 1.35, 0.013, 0x655f52)
  }
  if (type) {
    for (let j = 0; j < 5; j++)
      for (let i = 0; i < 5; i++)
        box(0.8 + i * 0.34, 0.116 + j * 0.244, -0.4, 0.33, 0.234, 1.14, j % 2 ? 0xa85b38 : 0xb67355)
    for (let i = 0; i < 6; i++) box(-1, 0.045 + i * 0.115, 1.32, 3.6, 0.098, 0.69, i % 2 ? wood : 0x9a6334)
    for (let i = 0; i < 4; i++) rod(-2 + i * 0.54, 0.26, -1.1, 0.235, 0.54, stone)
  }
  return finish()
}
export function streetLife(scene: T.Scene, existing: Building[], roots: readonly { x: number; z: number }[]) {
  const obstacles: Building[] = []
  const material = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.81 })
  fadeAtDistance(material, 155, 197)
  const blocked = (x: number, z: number, r: number) =>
    roots.some((p) => (p.x - x) ** 2 + (p.z - z) ** 2 < r * r) ||
    existing.some((o) => o.points.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < r * r))
  const batches: T.InstancedMesh[] = []
  function put(geo: T.BufferGeometry, sites: Site[], y: number, rects: number[][]) {
    if (!sites.length) return
    // Keep obstacle order independent of the render batches. A single batch
    // spanning the whole district intersects almost every camera and shadow.
    const cells = new Map<string, Site[]>()
    for (const site of sites) {
      const key = mobileRender ? Math.floor(site[0] / 96) + '/' + Math.floor(site[1] / 96) : ''
      if (!cells.has(key)) cells.set(key, [])
      cells.get(key)!.push(site)
    }
    for (const cell of cells.values()) {
      const m = new T.InstancedMesh(geo, material, cell.length)
      m.castShadow = m.receiveShadow = true
      cell.forEach(([x, z, a], i) => {
        m.setMatrixAt(i, new T.Matrix4().makeRotationY(-a).setPosition(x, y, z))
      })
      scene.add(m)
      if (mobileRender) {
        m.computeBoundingSphere()
        batches.push(m)
      }
    }
    sites.forEach(([x, z, a]) => {
      const c = Math.cos(a),
        d = Math.sin(a)
      for (const [u, v, w, h, height] of rects) {
        const points: [number, number][] = [
          [-w, -h],
          [w, -h],
          [w, h],
          [-w, h],
        ].map(([i, j]) => [x + (u + i) * c - (v + j) * d, z + (u + i) * d + (v + j) * c])
        obstacles.push({ kind: 'prop', points, height })
      }
    })
  }
  put(tower(), data.guards, -0.015, [
    [0, 0, 1.1, 1, 4.4],
    [0, -1.65, 0.5, 0.7, 1.9],
  ])
  for (let i = 0; i < 3; i++)
    put(
      container(i),
      data.bins.filter(([x, z], j) => j % 3 === i && !blocked(x, z, 1.7)),
      0.115,
      [[0, 0, i ? 0.57 : 0.25, i ? 0.36 : 0.25, 1]],
    )
  for (let i = 0; i < 2; i++)
    put(
      lot(i),
      data.lots.filter(([x, z], j) => j % 5 === i && !blocked(x, z, 6.5)),
      0,
      [
        [-5, 0, 0.04, 4, 1.48],
        [5, 0, 0.04, 4, 1.48],
        ...(i
          ? [
              [1.48, -0.4, 0.86, 0.58, 1.19],
              [-1, 1.32, 1.8, 0.36, 0.68],
              [-1.2, -1.1, 1.08, 0.24, 0.55],
            ]
          : []),
      ],
    )
  // Recessed warm LED markers with a diffuse pool at pavement level.
  const sites = beach.benches.flatMap(([x, z, t]) =>
    [-1, 1].map((i) => [x + i * 1.85 * Math.cos(t), z + i * 1.85 * Math.sin(t)]),
  )
  const lens = new T.MeshStandardMaterial({ color: 0x695c49, emissive: 0xffcd80 })
  const dots = new T.InstancedMesh(new T.CylinderGeometry(0.095, 0.11, 0.015, 10), lens, sites.length)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const g = canvas.getContext('2d')!,
    gradient = g.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, '#ffd994ea')
  gradient.addColorStop(0.3, '#ffbe6155')
  gradient.addColorStop(1, '#ffa84900')
  g.fillStyle = gradient
  g.fillRect(0, 0, 64, 64)
  const pool = new T.InstancedMesh(
    new T.PlaneGeometry(2.6, 2.6).rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(canvas),
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      opacity: 0.58,
    }),
    sites.length,
  )
  sites.forEach(([x, z], i) => {
    dots.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.12, z))
    pool.setMatrixAt(i, new T.Matrix4().makeTranslation(x, 0.125, z))
  })
  scene.add(dots, pool)
  return {
    obstacles,
    update(x: number, z: number, night: boolean) {
      for (const batch of batches) {
        const { center, radius } = batch.boundingSphere!
        batch.visible = (center.x - x) ** 2 + (center.z - z) ** 2 < (radius + 209) ** 2
      }
      pool.visible = night
      lens.emissiveIntensity = night ? 3 : 0
    },
  }
}
