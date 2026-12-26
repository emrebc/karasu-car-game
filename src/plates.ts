import { defaultPlate, plateLayout } from './registration.ts'
import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Seat = [y: number, z: number, tilt: number, bracket?: number]
type End = 'plate' | 'frontPlate'
// Unmarked bumpers: face centres fitted to the metre-scale body geometry.
// Tilt is in the bumper's own frame (+Z points out of the vehicle).
const seats: Record<string, Partial<Record<End, Seat>>> = {
  juniper: { plate: [0.537, 2.375, 0], frontPlate: [0.542, -2.353, 0] },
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

export function drawPlate(canvas: HTMLCanvasElement, text: string) {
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
    '1': 'M9 28L44 0V144M12 144H76',
    '2': 'M3 29Q7 0 42 0Q82 0 82 34Q82 53 63 76L3 144H82',
    '3': 'M4 17Q12 0 41 0Q80 0 80 35Q80 70 44 70H32M44 70Q82 70 82 106Q82 144 41 144Q10 144 3 123',
    '6': 'M76 11Q64 0 44 0Q3 0 3 45V108Q3 144 42 144Q82 144 82 103Q82 63 44 63Q19 63 3 82',
    '7': 'M2 0H82L27 144',
    '8': 'M42 69C-9 69 -9 0 42 0C93 0 93 69 42 69C-12 69 -12 144 42 144C96 144 96 69 42 69',
    '9': 'M8 133Q20 144 40 144Q81 144 81 99V36Q81 0 42 0Q2 0 2 41Q2 81 40 81Q65 81 81 62',
    A: 'M1 144L40 0H44L83 144M14 102H70',
    B: 'M4 0H44Q79 0 79 34Q79 69 44 69H4M44 69Q83 69 83 107Q83 144 44 144H4V0',
    C: 'M81 30Q79 0 43 0Q3 0 3 36V108Q3 144 43 144Q79 144 81 114',
    D: 'M4 0H38Q81 0 81 42V102Q81 144 38 144H4Z',
    E: 'M81 0H5V144H81M5 70H65',
    F: 'M81 0H5V144M5 70H65',
    G: 'M80 24Q74 0 43 0Q3 0 3 36V108Q3 144 43 144Q81 144 81 110V79H51',
    H: 'M4 0V144M80 0V144M4 70H80',
    I: 'M12 0H72M42 0V144M12 144H72',
    J: 'M80 0V108Q80 144 42 144Q4 144 4 110',
    K: 'M4 0V144M80 0L4 85M37 49L81 144',
    M: 'M2 144V0L42 88L82 0V144',
    N: 'M3 144V0L81 144V0',
    O: 'M2 46Q2 0 42 0Q82 0 82 46V98Q82 144 42 144Q2 144 2 98Z',
    P: 'M4 144V0H43Q82 0 82 38Q82 77 43 77H4',
    Q: 'M3 36Q3 0 42 0Q81 0 81 36V103Q81 140 42 140Q3 140 3 103ZM51 110L82 144',
    R: 'M4 144V0H43Q82 0 82 38Q82 77 43 77H4M44 77L82 144',
    S: 'M79 22Q73 0 42 0Q4 0 4 33Q4 57 42 71Q80 85 80 110Q80 144 42 144Q9 144 4 120',
    T: 'M1 0H83M42 0V144',
    U: 'M3 0V107Q3 144 42 144Q81 144 81 107V0',
    V: 'M1 0L42 144L83 0',
    W: 'M0 0L15 144L42 61L69 144L84 0',
    X: 'M3 0L81 144M81 0L3 144',
    Z: 'M3 0H81L3 144H81',
    '5': 'M82 0H6L3 65Q18 55 42 55Q82 55 82 89V109Q82 144 42 144Q2 144 2 114',
    '4': 'M66 145V0H60L0 98H89',
    '0': 'M42 72h0M3 36Q3 0 43 0Q82 0 82 36V108Q82 144 43 144Q3 144 3 108Z',
    Y: 'M0 0L41 76L82 0M41 76V144',
    L: 'M5 0V144H82',
  }
  g.lineCap = 'round'
  g.lineJoin = 'round'
  g.lineWidth = 24
  const { letters, scale } = plateLayout(text)
  for (const { ch, center } of letters) {
    g.save()
    g.translate(center - 42 * scale, 42)
    g.scale(scale, 0.94)
    const path = new Path2D(dies[ch])
    g.strokeStyle = '#a6a8a4'
    g.translate(0, 3)
    g.stroke(path)
    g.translate(0, -3)
    g.strokeStyle = '#0d1216'
    g.stroke(path)
    g.restore()
  }
  if (text === defaultPlate) {
    g.strokeStyle = '#737d83'
    g.lineWidth = 2
    for (const radius of [18, 14, 5]) {
      g.beginPath()
      g.arc((letters[1].center + letters[2].center) / 2, 111, radius, 0, 2 * Math.PI)
      g.stroke()
    }
  }
}

export function setPlate(root: T.Group, text = defaultPlate) {
  const plate = root.getObjectByName('TR plaka') as
    T.Mesh<T.BufferGeometry, T.MeshStandardMaterial> | undefined
  if (!plate || plate.userData.registration === text) return
  const map = plate.material.map!
  drawPlate(map.image as HTMLCanvasElement, text)
  map.needsUpdate = true
  plate.userData.registration = text
}

function registration() {
  const canvas = document.createElement('canvas')
  drawPlate(canvas, defaultPlate)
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
    for (const x of [-0.202, 0.242]) {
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
  plate.name = 'TR plaka'
  plate.userData.registration = defaultPlate
  body.add(frame, plate)
}
