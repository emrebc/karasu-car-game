import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Building } from './world'

// Court-local X runs along the 16 m playing area. The existing strand is
// the playing surface. Use the same rotations for the posts and net barrier.
export function beachCourts(scene: T.Scene, sites: number[][]) {
  const pieces: T.BufferGeometry[] = []
  function piece(geometry: T.BufferGeometry, color: number, x: number, y: number, z: number) {
    const tint = new T.Color(color)
    const attribute = new T.Float32BufferAttribute(
      new Float32Array(geometry.attributes.position.count * 3),
      3,
    )
    for (let i = 0; i < attribute.count; i++) attribute.setXYZ(i, tint.r, tint.g, tint.b)
    geometry.setAttribute('color', attribute)
    pieces.push(geometry.translate(x, y, z))
  }
  const bar = (w: number, h: number, d: number, x: number, y: number, z: number, color: number) =>
    piece(new T.BoxGeometry(w, h, d), color, x, y, z)
  const chalk = 0xfff4da,
    navy = 0x13457a,
    gold = 0xffb123
  for (const side of [-1, 1]) {
    // Edge tapes are slightly raised to stay legible on oblique views.
    bar(16.04, 0.014, 0.055, 0, 0.009, 4 * side, navy)
    bar(0.055, 0.014, 7.95, 8 * side, 0.009, 0, navy)
    const z = 4.7 * side
    piece(new T.CylinderGeometry(0.052, 0.065, 2.62, 12), 0x707674, 0, 1.31, z)
    piece(new T.CylinderGeometry(0.124, 0.126, 1.95, 16), navy, 0, 0.975, z)
    for (const y of [0.14, 1.72, 1.88]) piece(new T.CylinderGeometry(0.128, 0.128, 0.07, 16), gold, 0, y, z)
    piece(new T.SphereGeometry(0.065, 10, 6), chalk, 0, 2.62, z)
    for (let i = 0; i < 9; i++)
      piece(
        new T.CylinderGeometry(0.016, 0.016, 0.101, 6),
        i % 2 ? chalk : 0xce2825,
        0,
        2.39 + i * 0.1,
        4 * side,
      )
    bar(0.03, 1, 0.055, 0, 1.93, side * 4, chalk)
    for (const y of [1.44, 2.4]) bar(0.017, 0.017, 0.48, 0, y, 4.49 * side, 0x594a36)
  }
  bar(0.037, 0.073, 8.5, 0, 2.394, 0, gold)
  bar(0.029, 0.055, 8.5, 0, 1.457, 0, gold)
  // A striped ball left outside the sideline, not a moving obstacle.
  const ball = new T.SphereGeometry(0.105, 24, 18)
  const colors = new T.Float32BufferAttribute(new Float32Array(ball.attributes.position.count * 3), 3)
  for (let i = 0; i < colors.count; i++) {
    const uv = ball.attributes.uv
    const u = uv.getX(i),
      v = uv.getY(i)
    const c = new T.Color([navy, gold, chalk][Math.floor(9 * u + 0.53 * Math.sin(6.28 * v) + 3) % 3])
    colors.setXYZ(i, c.r, c.g, c.b)
  }
  pieces.push(ball.setAttribute('color', colors).translate(1.01, 0.102, 4.54))
  const frame = mergeGeometries(pieces)
  for (const g of pieces) g.dispose()
  const equipment = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.81,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  })
  // A mipmapped lattice avoids aliasing across long views down the beach.
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#1b2129'
  ctx.fillRect(0, 0, 3, 64)
  ctx.fillRect(0, 0, 64, 3)
  const twine = new T.CanvasTexture(canvas)
  twine.colorSpace = T.SRGBColorSpace
  twine.wrapS = twine.wrapT = T.RepeatWrapping
  twine.repeat.set(85, 10)
  twine.anisotropy = 4
  const mesh = new T.MeshStandardMaterial({
    map: twine,
    transparent: true,
    depthWrite: false,
    roughness: 0.88,
    side: T.DoubleSide,
    forceSinglePass: true,
  })
  const net = new T.PlaneGeometry(8.5, 0.94).rotateY(Math.PI / 2).translate(0, 1.93, 0)
  // Soft marks beneath the sleeves and ball remain visible beyond the
  // dynamic sun shadow map. A single small transparent batch per court.
  const stamp = document.createElement('canvas')
  stamp.width = stamp.height = 64
  const ink = stamp.getContext('2d')!
  const shade = ink.createRadialGradient(32, 32, 2, 32, 32, 32)
  shade.addColorStop(0, '#271407ca')
  shade.addColorStop(0.42, '#58361c72')
  shade.addColorStop(1, '#61371900')
  ink.fillStyle = shade
  ink.fillRect(0, 0, 64, 64)
  const contact = new T.MeshBasicMaterial({
    map: new T.CanvasTexture(stamp),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  })
  const stains = mergeGeometries(
    [
      [-4.7, 0.99, 0],
      [4.7, 0.99, 0],
      [4.54, 0.46, 1.01],
    ].map(([z, width, x]) => new T.PlaneGeometry(width, width).rotateX(-Math.PI / 2).translate(x, 0.006, z)),
  )
  const obstacles: Building[] = []
  for (const [x, z, angle] of sites) {
    const group = new T.Group()
    group.position.set(x, -0.015, z)
    group.rotation.y = -angle
    const posts = new T.Mesh(frame, equipment)
    posts.name = 'Kumsal • plaj voleybolu'
    posts.castShadow = posts.receiveShadow = true
    group.add(posts, new T.Mesh(net, mesh), new T.Mesh(stains, contact))
    scene.add(group)
    const c = Math.cos(angle),
      s = Math.sin(angle)
    const points: [number, number][] = [
      [-0.13, -4.82],
      [0.13, -4.82],
      [0.13, 4.82],
      [-0.13, 4.82],
    ].map(([u, v]) => [x + c * u - s * v, z + s * u + c * v])
    obstacles.push({ kind: 'prop', height: 2.43, points })
  }
  return obstacles
}
