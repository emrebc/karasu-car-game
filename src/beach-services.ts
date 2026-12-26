import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { Building } from './world'
import promenade from './promenade.json'

// Local +Z faces the sea. Reuse one pavilion mesh at every beach entrance.
export function beachServices(scene: T.Scene) {
  const parts: T.BufferGeometry[] = []
  function add(g: T.BufferGeometry, tint: number, x: number, y: number, z: number) {
    const color = new T.Color(tint),
      n = g.attributes.position.count
    const colors = new T.BufferAttribute(new Float32Array(n * 3), 3)
    for (let i = 0; i < n; i++) colors.setXYZ(i, color.r, color.g, color.b)
    parts.push(g.setAttribute('color', colors).translate(x, y, z))
  }
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, color: number) =>
    add(new T.BoxGeometry(w, h, d), color, x, y, z)
  const white = 0xeee7d6,
    dark = 0x263942,
    oak = 0xad7547,
    steel = 0xbac6c6,
    blue = 0x12646a
  box(0, 0, 0, 10, 0.062, 5, 0x867e72)
  for (let i = 0; i < 10; i++)
    for (let k = 0; k < 5; k++)
      box(i - 4.5, 0.033, k - 2, 0.984, 0.012, 0.984, [0xcdbfa9, 0xd6c8b6, 0xd8cbb8][(i * 7 + k * 2) % 3])
  // Screened toilets with ventilated doors and an overhanging fascia.
  box(2, 1.315, 0.6, 5.36, 2.55, 2.62, white)
  box(2, 0.13, 0.6, 5.4, 0.18, 2.66, dark)
  box(2, 2.64, 0.29, 5.97, 0.14, 3.79, dark)
  box(2, 2.74, 0.29, 6, 0.08, 3.82, white)
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 1.734
    box(x, 1.3, -0.83, 0.15, 2.55, 0.32, oak)
    box(x, 1.3, 1.97, 0.15, 2.55, 0.14, oak)
    if (i === 3) break
    const a = x + 0.867
    box(a, 1.145, -0.74, 1.28, 2.21, 0.106, dark)
    box(a, 1.13, -0.81, 1.17, 2.12, 0.06, i === 2 ? 0x387c86 : blue)
    for (let j = 0; j < 6; j++) box(a, 0.23 + 0.067 * j, -0.85, 0.9, 0.041, 0.036, dark)
    box(a + 0.4, 1.05, -0.88, 0.047, 0.26, 0.072, steel)
    box(a + 0.4, 1.13, -0.938, 0.19, 0.04, 0.048, white)
    box(a, 1.68, -0.854, 0.38, 0.38, 0.035, white)
    add(new T.SphereGeometry(0.038, 8, 6), blue, a, 1.77, -0.883)
    box(a, 1.66, -0.88, 0.085, 0.1, 0.033, blue)
    for (const side of [-1, 1]) box(a + side * 0.026, 1.58, -0.88, 0.031, 0.089, 0.033, blue)
    for (let j = 0; j < 6; j++)
      box(a - 0.65 + 0.26 * j, 1.31, 1.93, 0.19, 2.35, 0.063, j % 2 ? oak : 0xbe895a)
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 14; j++) box(2 + side * 2.706, 1.34, -0.58 + j * 0.183, 0.067, 2.39, 0.127, oak)
  // Three open sand-rinse bays, individual push taps, drains and slatted screens.
  for (let i = 0; i <= 3; i++) {
    const x = -4.67 + i * 1.25
    box(x, 0.39, 0.02, 0.092, 0.7, 2.41, blue)
    for (const end of [-1.12, 1.16]) box(x, 1.13, end, 0.09, 2.18, 0.09, blue)
    for (let j = 0; j < 8; j++) box(x, 0.82 + j * 0.176, 0.025, 0.115, 0.112, 2.42, j % 2 ? oak : 0xc58d58)
    if (i === 3) break
    const a = x + 0.625
    box(a, 1.205, 1.18, 1.21, 2.33, 0.11, white)
    box(a, 1.25, 1.08, 0.185, 2.42, 0.074, dark)
    add(new T.CylinderGeometry(0.029, 0.029, 2.27, 10), steel, a, 1.334, 0.988)
    add(new T.CylinderGeometry(0.03, 0.03, 0.66, 10).rotateX(Math.PI / 2), steel, a, 2.45, 0.68)
    add(new T.CylinderGeometry(0.052, 0.148, 0.088, 16), steel, a, 2.387, 0.36)
    add(new T.CylinderGeometry(0.138, 0.138, 0.018, 16), dark, a, 2.34, 0.36)
    for (const y of [0.43, 1.17])
      add(new T.CylinderGeometry(0.066, 0.066, 0.145, 10).rotateX(Math.PI / 2), steel, a, y, 0.9)
    box(a, 0.042, 0.18, 0.73, 0.01, 0.21, dark)
    for (let j = 0; j < 10; j++) box(a - 0.32 + j * 0.07, 0.051, 0.18, 0.024, 0.012, 0.202, steel)
    for (let j = 0; j < 5; j++) box(a, 1.38 + j * 0.17, 1.27, 1.21, 0.102, 0.108, oak)
  }
  box(-2.8, 2.55, -1.16, 3.93, 0.51, 0.13, dark)
  for (const x of [-4.67, -0.92]) box(x, 1.337, -1.15, 0.102, 2.59, 0.102, oak)
  box(2, 2.55, -1.52, 5.84, 0.51, 0.14, dark)
  const frame = mergeGeometries(parts)
  const surface = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.72 })
  // Light the sheltered entrances locally without adding dynamic point lights.
  const night = { value: 0 }
  surface.onBeforeCompile = (shader) => {
    shader.uniforms.beachNight = night
    shader.vertexShader =
      'varying vec3 beachLocal;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nbeachLocal=position;')
    shader.fragmentShader =
      'uniform float beachNight; varying vec3 beachLocal;\n' +
      shader.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      float frontage=1.-smoothstep(1.1,2.15,abs(beachLocal.z+.45));
      float under=1.-smoothstep(2.22,2.48,beachLocal.y);
      float pitch=beachLocal.x<-.8?1.25:1.734;
      float dx=mod(beachLocal.x+(beachLocal.x<-.8?4.67:.6),pitch)-pitch*.5;
      float radius=length(vec3(dx,2.36-beachLocal.y,beachLocal.z+1.15));
      totalEmissiveRadiance+=beachNight*diffuseColor.rgb*vec3(1.,.82,.58)*under*frontage*(.12+.68/(.38+radius*radius));
    `,
      )
  }
  const signs: T.MeshStandardMaterial[] = []
  function label(title: string, sub: string, w: number, x: number, z: number) {
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(w * 256)
    canvas.height = 128
    const g = canvas.getContext('2d')!
    g.fillStyle = '#10434c'
    g.fillRect(0, 0, canvas.width, 128)
    g.fillStyle = '#ffc16c'
    g.fillRect(32, 25, 9, 78)
    g.fillStyle = '#fff6da'
    g.font = 'bold 86px system-ui'
    g.fillText(title, 76, 95)
    g.font = 'bold 39px system-ui'
    g.textAlign = 'right'
    g.fillText(sub, canvas.width - 50, 81)
    const map = new T.CanvasTexture(canvas)
    map.colorSpace = T.SRGBColorSpace
    map.anisotropy = 4
    const mat = new T.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff })
    signs.push(mat)
    return new T.Mesh(new T.PlaneGeometry(w, 0.49).rotateY(Math.PI).translate(x, 2.545, z), mat)
  }
  const wc = label('WC', 'TUVALET', 5.79, 2, -1.598),
    shower = label('DUŞ', 'PLAJ', 3.86, -2.8, -1.232)
  const obstacles: Building[] = []
  const groups: T.Group[] = []
  for (const [x, z, t] of promenade.facilities) {
    const group = new T.Group(),
      unit = new T.Mesh(frame, surface)
    unit.castShadow = unit.receiveShadow = true
    group.add(unit, wc.clone(), shower.clone())
    group.position.set(x, 0, z)
    group.rotation.y = -t
    group.name = 'Yalı • duş ve tuvalet'
    groups.push(group)
    scene.add(group)
    const c = Math.cos(t),
      s = Math.sin(t)
    for (const [a, b, r, q, h] of [
      [-0.69, 4.72, -0.93, 2.04, 2.78],
      [-4.74, -0.84, -1.2, 1.26, 2.55],
    ]) {
      obstacles.push({
        kind: 'prop',
        height: h,
        points: [
          [a, r],
          [b, r],
          [b, q],
          [a, q],
        ].map(([i, j]) => [x + i * c - j * s, z + i * s + j * c]),
      })
    }
  }
  function update(x: number, z: number, weather: number) {
    for (const group of groups)
      group.visible = (x - group.position.x) ** 2 + (z - group.position.z) ** 2 < 520 ** 2
    night.value = Number(weather === 3)
    for (const sign of signs) sign.emissiveIntensity = weather === 3 ? 0.84 : 0.09
  }
  return { obstacles, update }
}
