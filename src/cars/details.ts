import * as T from 'three'

function canvas(width: number, height: number) {
  const c = document.createElement('canvas')
  c.width = width
  c.height = height
  return c.getContext('2d')!
}
function map(g: CanvasRenderingContext2D) {
  const t = new T.CanvasTexture(g.canvas)
  t.colorSpace = T.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// The original 992 lettering follows the curved light housing. Preserve its curvature.
function lettering(m: T.Mesh) {
  const p = m.geometry.attributes.position,
    v = new T.Vector3(),
    inv = m.matrixWorld.clone().invert()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
    if (Math.abs(v.x) > 0.269 || v.y <= 0.75 || v.y >= 0.8 || v.z <= 2.04) continue
    v.x += 0.0047
    v.y += 0.022
    v.z += 0.018
    v.applyMatrix4(inv)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  p.needsUpdate = true
  m.geometry.boundingBox = m.geometry.boundingSphere = null
}

// Orthographic silhouette from the licensed LaFerrari's rear chrome emblem.
function emblem(body: T.Group) {
  const path = new Path2D()
  body.traverse((m) => {
    if (!(m instanceof T.Mesh) || m.userData.finishKey !== 'metal') return
    const {
      index,
      attributes: { position: p },
    } = m.geometry
    const points = new Map<number, T.Vector2>(),
      v = new T.Vector3()
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
      if (Math.abs(v.x) < 0.028 && v.y > 0.594 && v.y < 0.669 && v.z > 2.16)
        points.set(i, new T.Vector2((v.x + 0.02551) / 0.05218, (0.66705 - v.y) / 0.07189))
    }
    if (!points.size) return
    for (let i = 0; i < (index?.count ?? p.count); i += 3) {
      const a = points.get(index?.getX(i) ?? i)
      if (!a) continue
      let b = points.get(index?.getX(i + 1) ?? i + 1),
        c = points.get(index?.getX(i + 2) ?? i + 2)
      if (!b || !c) continue
      if ((b.x - a.x) * (c.y - a.y) < (c.x - a.x) * (b.y - a.y)) [b, c] = [c, b]
      path.moveTo(a.x, a.y)
      path.lineTo(b.x, b.y)
      path.lineTo(c.x, c.y)
      path.closePath()
    }
  })
  const g = canvas(768, 256)
  g.fillStyle = '#ffcb06'
  g.fillRect(0, 0, 768, 256)
  function horse(x: number, y: number, w: number, h: number) {
    g.save()
    g.translate(x, y)
    g.scale(w, h)
    g.fillStyle = '#100f0d'
    g.fill(path)
    g.restore()
  }
  g.fillStyle = g.strokeStyle = '#141313'
  g.lineWidth = 5
  g.strokeRect(5, 4, 246, 248)
  for (let i = 0; i < 3; i++) {
    g.fillStyle = ['#007c42', '#fff', '#d60f18'][i]
    g.fillRect(8 + 80 * i, 7, 80, 21)
    g.fillRect(256 + 86 * i, 0, 86, 40)
  }
  g.fillStyle = '#151411'
  g.textAlign = 'center'
  g.fillRect(7, 28, 242, 3)
  g.fillRect(256, 39, 256, 4)
  horse(24, 40, 208, 157)
  g.font = 'bold 51px Georgia,serif'
  g.fillText('Ferrari', 128, 240, 217)
  horse(323, 49, 122, 160)
  g.font = 'italic bold 34px Georgia,serif'
  g.fillText('S', 324, 185)
  g.fillText('F', 444, 185)
  horse(571, 32, 138, 192)
  g.beginPath()
  g.arc(640, 128, 123, 0, Math.PI * 2)
  g.stroke()
  return map(g)
}

function badges(m: T.Mesh, t: T.Texture) {
  const p = m.geometry.attributes.position,
    uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
  const bounds = new T.Box3().setFromObject(m, true),
    size = bounds.getSize(new T.Vector3())
  const v = new T.Vector3()
  for (let i = 0; i < p.count; i++) {
    const { x, y, z } = v.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld)
    let u: number, h: number, slot: number
    if (z < -2) {
      slot = 0
      u = 0.5 - x / 0.03074
      h = (z + 2.46677) / 0.05479
    } else if (Math.abs(x) > 0.9) {
      slot = 2
      u = 0.5 - Math.sign(x) * ((z - bounds.min.z) / size.z - 0.5)
      h = (y - bounds.min.y) / size.y
    } else if (Math.abs(x) > 0.6) {
      slot = 1
      u = 0.5 - (Math.sign(x) * (z + 0.8908)) / 0.08553
      h = (y - 0.65111) / 0.0832
    } else {
      slot = 2
      u = (x + 0.35658) / 0.05914
      h = (y - 0.67575) / 0.05624
    }
    uv.setXY(i, (slot + T.MathUtils.clamp(u, 0.005, 0.995)) / 3, h)
  }
  m.geometry.setAttribute('uv', uv)
  Object.assign(m.material, { map: t, roughness: 0.39, metalness: 0.1, color: new T.Color(0xffffff) })
}

// The Aventador has bored geometry. Only the other two models need an alpha mask.
function rotorTexture(drill: boolean) {
  const g = canvas(512, 512)
  g.translate(256, 256)
  g.fillStyle = '#92908b'
  g.fillRect(-256, -256, 512, 512)
  function circle(x: number, y: number, r: number) {
    g.beginPath()
    g.arc(x, y, r, 0, Math.PI * 2)
    g.fill()
  }
  g.fillStyle = '#464545'
  circle(0, 0, 143)
  for (let r = 144; r < 257; r++) {
    g.strokeStyle = 'rgba(37,31,26,' + (0.1 + 0.09 * Math.sin(r * 58)) + ')'
    g.beginPath()
    g.arc(0, 0, r, 0, Math.PI * 2)
    g.stroke()
  }
  if (drill)
    for (let i = 0; i < 20; i++) {
      for (let j = 0; j < 4; j++) {
        const a = ((i + j * 0.145) * Math.PI) / 10,
          r = 165 + 24 * j,
          x = r * Math.cos(a),
          y = r * Math.sin(a)
        g.fillStyle = '#c3bdb6'
        circle(x, y + 1, 5)
        g.fillStyle = '#231f1a'
        circle(x, y, 5)
        g.globalCompositeOperation = 'destination-out'
        circle(x, y, 3.4)
        g.globalCompositeOperation = 'source-over'
      }
    }
  return map(g)
}

function disc(m: T.Mesh, t: T.Texture, drill: boolean) {
  const geo = m.geometry,
    p = geo.attributes.position,
    n = geo.attributes.normal
  geo.computeBoundingBox()
  const box = geo.boundingBox!,
    size = box.getSize(new T.Vector3())
  const uv = new T.BufferAttribute(new Float32Array(p.count * 2), 2)
  const colors = new T.BufferAttribute(new Float32Array(p.count * 3), 3)
  const right = box.getCenter(new T.Vector3()).applyMatrix4(m.matrixWorld).x > 0
  for (let i = 0; i < p.count; i++) {
    uv.setXY(i, (p.getZ(i) - box.min.z) / size.z, (p.getY(i) - box.min.y) / size.y)
    const x = (p.getX(i) - box.min.x) / size.x
    const c =
      0.035 +
      0.965 *
        T.MathUtils.smoothstep(right ? x : 1 - x, 0.73, 0.9) *
        (drill ? 1 : T.MathUtils.smoothstep(Math.abs(n.getX(i)), 0.18, 0.68))
    colors.setXYZ(i, c, c, c)
  }
  geo.setAttribute('uv', uv)
  geo.setAttribute('color', colors)
  Object.assign(m.material, {
    map: t,
    vertexColors: true,
    alphaTest: drill ? 0.42 : 0,
    metalness: 0.55,
    roughness: 0.37,
    color: new T.Color(0xffffff),
  })
}

export function addDetails(body: T.Group, root: T.Group, id: string) {
  if (id === 'scirocco') return
  root.updateMatrixWorld(true)
  const horse = id === 'ferrari' ? emblem(body) : null
  // The steering rim splits from the body, retaining its original badge material.
  let badgeMaterial: T.Material | undefined
  if (horse)
    body.traverse((m) => {
      if (m instanceof T.Mesh && m.userData.finishKey === 'badge') badgeMaterial = m.material
    })
  const drill = id !== 'aventador',
    rotor = rotorTexture(drill)
  root.traverse((m) => {
    if (!(m instanceof T.Mesh)) return
    const key = m.userData.finishKey
    if (horse && (key === 'badge' || m.material === badgeMaterial)) badges(m, horse)
    if (key === 'metal' && id === 'porsche') lettering(m)
    if (key === 'rotor') disc(m, rotor, drill)
  })
}
