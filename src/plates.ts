import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Seat = [y: number, z: number, tilt: number, bracket?: number]
type End = 'plate' | 'frontPlate'
// Unmarked bumpers: face centres fitted to the metre-scale body geometry.
// Tilt is in the bumper's own frame (+Z points out of the vehicle).
const seats: Record<string, Partial<Record<End, Seat>>> = {
  mercedes: { frontPlate: [0.425, -2.247, 0] },
  scirocco: { plate: [0.54, 2.01, -0.25], frontPlate: [0.483, -2.206, 0] },
  aventador: { plate: [0.63, 2.164, -0.23] },
  ferrari: { plate: [0.47, 2.195, -0.38, 0.054] },
  porsche: { plate: [0.594, 2.173, 0] },
}

// Fit the actual tint patch after Meshopt transforms. The source can be
// curved or have a raised edge, so sit just beyond its outermost point.
function socket(mesh: T.Mesh, toBody: T.Matrix4, sign: number): Seat {
  const matrix = toBody.clone().multiply(mesh.matrixWorld)
  const pos = mesh.geometry.getAttribute('position')
  const points = Array.from({ length: pos.count }, (_, i) =>
    new T.Vector3().fromBufferAttribute(pos, i).applyMatrix4(matrix),
  )
  const c = new T.Box3().setFromPoints(points).getCenter(new T.Vector3())
  let covariance = 0,
    variance = 0
  for (const p of points) {
    covariance += (p.y - c.y) * (p.z - c.z)
    variance += (p.y - c.y) ** 2
  }
  const slope = variance > 1e-9 ? covariance / variance : 0
  const outside = points.reduce((peak, p) => Math.max(peak, sign * (p.z - c.z - slope * (p.y - c.y))), 0)
  return [c.y, c.z + sign * (outside + 0.0018), Math.atan(sign * slope)]
}

// Only the beauty pass supplies a projection offset. Plates have no history
// and must never inherit subpixel shifts from the surrounding TAA samples.
export const plateJitter = { value: new T.Vector2() }

function registration() {
  const canvas = document.createElement('canvas')
  canvas.width = 1040
  canvas.height = 220
  const g = canvas.getContext('2d')!
  g.fillStyle = '#f2f3ed'
  g.fillRect(0, 0, 1040, 220)
  g.fillStyle = '#073993'
  g.fillRect(4, 4, 86, 212)
  g.fillStyle = 'white'
  g.font = 'bold 44px Arial, sans-serif'
  g.textAlign = 'center'
  g.fillText('TR', 48, 179)
  g.strokeStyle = '#13151b'
  g.lineWidth = 7
  g.beginPath()
  g.roundRect(6, 6, 1028, 208, 11)
  g.stroke()
  // Condensed stamped letters, identical metrics on WebKit and Chromium.
  const dies: Record<string, string> = {
    '5': 'M82 0H6L3 65Q18 55 42 55Q82 55 82 89V109Q82 144 42 144Q2 144 2 114',
    '4': 'M66 145V0H60L0 98H89',
    '0': 'M3 36Q3 0 43 0Q82 0 82 36V108Q82 144 43 144Q3 144 3 108Z',
    Y: 'M0 0L41 76L82 0M41 76V144',
    L: 'M5 0V144H82',
  }
  g.lineCap = 'square'
  g.lineJoin = 'round'
  g.lineWidth = 28
  for (const [i, x] of [151, 264, 423, 534, 690, 801, 912].entries()) {
    g.save()
    g.translate(x, 42)
    g.scale(0.86, 0.94)
    const path = new Path2D(dies['54YL054'[i]])
    g.strokeStyle = '#a6a8a4'
    g.translate(0, 3)
    g.stroke(path)
    g.translate(0, -3)
    g.strokeStyle = '#0d1216'
    g.stroke(path)
    g.restore()
  }
  // Registration seal in the space between province and series.
  g.strokeStyle = '#737d83'
  g.lineWidth = 2
  for (const radius of [20, 16, 5]) {
    g.beginPath()
    g.arc(381, 111, radius, 0, 2 * Math.PI)
    g.stroke()
  }
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 8
  return map
}

export function mountPlates(body: T.Group, id: string) {
  const mounts = { ...seats[id] }
  body.updateWorldMatrix(true, true)
  const inverse = body.matrixWorld.clone().invert()
  body.traverse((mesh) => {
    const end = mesh.userData.plate as End
    if (!(mesh instanceof T.Mesh) || (end !== 'plate' && end !== 'frontPlate')) return
    mounts[end] = socket(mesh, inverse, end === 'plate' ? 1 : -1)
    mesh.visible = false
  })
  const fittings: T.BufferGeometry[] = [],
    faces: T.BufferGeometry[] = []
  for (const end of ['plate', 'frontPlate'] as const) {
    const mount = mounts[end]
    if (!mount || (end === 'frontPlate' && ['aventador', 'ferrari', 'porsche'].includes(id))) continue
    const [y, z, tilt, bracket] = mount
    const place = (g: T.BufferGeometry) =>
      g
        .rotateX(tilt)
        .rotateY(end === 'plate' ? 0 : Math.PI)
        .translate(0, y, z)
    const solid = (geo: T.BufferGeometry, color: number) => {
      const g = geo.index ? geo.toNonIndexed() : geo
      const tint = new T.Color(color)
      const attr = new T.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
      for (let i = 0; i < attr.count; i++) attr.setXYZ(i, tint.r, tint.g, tint.b)
      g.setAttribute('color', attr)
      fittings.push(place(g))
    }
    solid(new RoundedBoxGeometry(0.53, 0.121, 0.023, 2, 0.005).translate(0, 0, -0.013), 0x17191c)
    solid(new RoundedBoxGeometry(0.521, 0.111, 0.003, 1, 0.001).translate(0, 0, -0.0018), 0x222326)
    // Stand-offs reach the recessed grille on cars without a factory pad.
    if (bracket)
      for (const x of [-0.087, 0.087])
        solid(new T.BoxGeometry(0.032, 0.022, bracket).translate(x, 0, -bracket / 2 - 0.008), 0x1a1b20)
    faces.push(place(new T.PlaneGeometry(0.52, 0.11)))
    for (const x of [-0.202, 0.064]) {
      solid(
        new T.CylinderGeometry(0.0057, 0.0057, 0.0015, 12).rotateX(Math.PI / 2).translate(x, 0, 0.0008),
        0x282a2b,
      )
      solid(
        new T.CylinderGeometry(0.0036, 0.0046, 0.002, 12).rotateX(Math.PI / 2).translate(x, 0, 0.0024),
        0x49494a,
      )
      for (const angle of [0, Math.PI / 2])
        solid(new T.BoxGeometry(0.005, 0.001, 0.0004).rotateZ(angle + x).translate(x, 0, 0.0034), 0x161819)
    }
  }
  if (!faces.length) return
  const frame = new T.Mesh(
    mergeGeometries(fittings),
    new T.MeshStandardMaterial({ vertexColors: true, metalness: 0, roughness: 0.91 }),
  )
  const plate = new T.Mesh(
    mergeGeometries(faces),
    new T.MeshStandardMaterial({ map: registration(), roughness: 0.72 }),
  )
  for (const mesh of [plate, frame]) {
    mesh.material.customProgramCacheKey = () => (mesh === plate ? 'registration' : 'plateHolder')
    mesh.material.onBeforeCompile = (s) => {
      s.uniforms.plateJitter = plateJitter
      s.vertexShader =
        'uniform vec2 plateJitter;\n' +
        s.vertexShader.replace(
          '#include <project_vertex>',
          '#include <project_vertex>\ngl_Position.xy -= 2.*plateJitter*gl_Position.w;',
        )
      if (mesh === plate)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <map_fragment>',
          'diffuseColor.rgb *= texture2D(map,vMapUv,-.54).rgb;',
        )
      if (mesh.material.userData.exterior)
        s.fragmentShader = s.fragmentShader.replace(
          '#include <opaque_fragment>',
          '#include <opaque_fragment>\ngl_FragColor.a=.5;',
        )
    }
  }
  frame.name = 'Plaka çerçeveleri ve vidalar'
  plate.name = 'TR • 54 YL 054'
  body.add(frame, plate)
}
