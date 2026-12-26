import { cabinDetail } from './cars/cabin.ts'
import { wetWindows } from './cars/windshield.ts'
import * as T from 'three'
import type { Drive } from './drive.ts'

// Local eye point and pitch in the sprung body. The F80 is right-hand drive.
const eyes: Record<string, number[]> = {
  juniper: [-0.385, 1.305, 0.125, 0.151],
  mercedes: [-0.36, 1.125, 0.132, 0.115],
  bmw: [0.37, 1.138, 0.085, 0.115],
  scirocco: [-0.36, 1.09, -0.045, 0.118],
  ferrari: [-0.324, 0.894, -0.124, 0.105],
  aventador: [-0.378, 0.901, -0.088, 0.105],
  porsche: [-0.38, 1.032, -0.026, 0.11],
}
const mounts = new WeakMap<T.Group, ReturnType<typeof mount>>()
function mount(root: T.Group, id: string) {
  const wheel = root.getObjectByName('Steering')!
  const glass: T.Mesh[] = []
  const arms: Array<{ geometry: T.BufferGeometry; original: T.BufferAttribute; inside: T.BufferAttribute }> =
    []
  root.traverse((o) => {
    if (o instanceof T.Mesh && o.material.name === 'cabinGlass') glass.push(o)
    if (!(o instanceof T.SkinnedMesh) || o.material.name !== 'driver') return
    // Keep the original skeleton and hand pose. Mask the torso and head by
    // bone weights so the near plane can sit behind the driver's forearms.
    const geometry = o.geometry as T.BufferGeometry
    const { skinIndex, skinWeight } = geometry.attributes
    const original = geometry.index!
    const mask = o.skeleton.bones.map((b: T.Bone) =>
      /^(Lower_Arm|hand|Index|Middle|Thumb|Ring|Pinky)_/.test(b.name),
    )
    const include = new Uint8Array(skinIndex.count)
    for (let i = 0; i < include.length; i++) {
      let weight = 0
      for (let k = 0; k < 4; k++)
        if (mask[skinIndex.getComponent(i, k)]) weight += skinWeight.getComponent(i, k)
      include[i] = Number(weight > 0.1)
    }
    const faces = []
    for (let i = 0; i < original.count; i += 3) {
      const a = original.getX(i),
        b = original.getX(i + 1),
        c = original.getX(i + 2)
      if (include[a] || include[b] || include[c]) faces.push(a, b, c)
    }
    arms.push({ geometry, original, inside: new T.Uint32BufferAttribute(faces, 1) })
  })
  const body = wheel.parent!.parent! as T.Group
  return {
    body,
    detail: cabinDetail(body, id),
    arms,
    glass,
    active: false,
    nav: navigation(body, id),
    windows: wetWindows(body, glass, id),
  }
}
export function cockpit(
  camera: T.PerspectiveCamera,
  root: T.Group,
  id: string,
  active: boolean,
  turn: number,
  drive: Drive,
  weather = 0,
  t = 0,
  night = false,
  hoodHeight = 0,
) {
  const speed = Math.abs(drive.speed)
  let seat = mounts.get(root)
  if (!seat) {
    if (!active && !hoodHeight && weather !== 2) return
    seat = mount(root, id)
    mounts.set(root, seat)
  }
  if (seat.detail) seat.detail.visible = active
  seat.nav?.(active, t, night, drive)
  seat.windows(active, weather === 2, t, speed)
  if (active !== seat.active) {
    seat.active = active
    seat.body.userData.cockpit = active
    for (const part of seat.glass) part.visible = !active
    for (const m of seat.arms) m.geometry.setIndex(active ? m.inside : m.original)
  }
  if (hoodHeight) {
    const low = id === 'ferrari'
    seat.body.localToWorld(camera.position.set(0, hoodHeight * (low ? 0.84 : 0.76), low ? -1.34 : -1.08))
    seat.body.getWorldQuaternion(camera.quaternion)
    camera.rotateY(T.MathUtils.clamp(turn, -1.35, 1.35))
    camera.rotateX(-0.085)
    camera.fov = 65 + Math.max(0, 1.45 - camera.aspect) * 28
    camera.near = 0.045
    return
  }
  if (!active) return
  const [x, y, z, pitch] = eyes[id]
  seat.body.localToWorld(camera.position.set(x, y, z))
  seat.body.getWorldQuaternion(camera.quaternion)
  camera.rotateY(T.MathUtils.clamp(turn, -1.35, 1.35))
  camera.rotateX(-pitch)
  camera.fov =
    (id === 'juniper' ? 72 : 67) + Math.min(6, speed * 0.13) + Math.max(0, 1.42 - camera.aspect) * 22
  camera.near = 0.055
}

// Flush screens measured from the actual console planes. The game map
// already contains the road network and the current direction of travel.
const consoles: Record<string, number[]> = {
  juniper: [0, 1.0645, -0.541, -0.14, 0, 0.345, 0.214],
  porsche: [0, 0.773, -0.536, 0, 0, 0.256, 0.095],
  mercedes: [0.002, 0.952, -0.428, -0.076, 0, 0.204, 0.112],
  bmw: [-0.008, 0.973, -0.551, -0.16, 0.055, 0.188, 0.067],
  scirocco: [-0.009, 0.833, -0.591, -0.42, 0, 0.14, 0.073],
  aventador: [0.002, 0.629, -0.656, -0.97, 0, 0.135, 0.072],
}
function navigation(body: T.Group, id: string) {
  const mini = document.querySelector<HTMLCanvasElement>('#mini')
  if (!mini || !consoles[id]) return
  const [x, y, z, pitch, yaw, w, h] = consoles[id]
  const canvas = document.createElement('canvas')
  canvas.width = 384
  canvas.height = Math.round((384 * h) / w)
  const ctx = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const glass = new T.MeshBasicMaterial({ map, toneMapped: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), glass)
  mesh.name = 'Kokpit • navigasyon'
  mesh.layers.set(7)
  mesh.position.set(x, y, z)
  mesh.rotation.set(pitch, yaw, 0, 'YXZ')
  body.add(mesh)
  let last = -Infinity,
    lastSpeed = -1,
    lastGear = 0
  return (active: boolean, t: number, night: boolean, drive: Drive) => {
    mesh.visible = active
    if (!active) return
    const kmh = Math.round(Math.abs(drive.speed) * 3.6)
    const changed = id === 'juniper' && (kmh !== lastSpeed || drive.gear !== lastGear)
    if (!changed && t - last < 0.08) return
    lastSpeed = kmh
    lastGear = drive.gear
    last = t
    glass.color.setScalar(night ? 0.68 : 1.24)
    const span = canvas.height
    if (id !== 'juniper') ctx.drawImage(mini, 40, 232 - span / 2, 384, span, 0, 0, 384, span)
    if (id === 'juniper') {
      // Use the live neighbourhood map beside the speed and drive selector.
      ctx.drawImage(mini, 36, 68, 392, 328, 125, 0, 259, span - 21)
      ctx.fillStyle = '#111a26'
      ctx.beginPath()
      ctx.roundRect(135, 9, 98, 26, 12)
      ctx.fill()
      ctx.fillStyle = '#f5f9ff'
      ctx.font = 'bold 13px Arial'
      ctx.textAlign = 'left'
      ctx.fillText('Navigasyon', 147, 27)
      ctx.fillStyle = night ? '#20232c' : '#f1f4f8'
      ctx.fillRect(0, 0, 125, span)
      ctx.fillStyle = night ? '#fbfcff' : '#161e2a'
      ctx.textAlign = 'center'
      ctx.font = 'bold 54px Arial'
      ctx.fillText(String(kmh), 62, 84)
      ctx.font = 'bold 14px Arial'
      ctx.fillText('km/sa', 62, 104)
      ctx.font = 'bold 17px Arial'
      for (const [i, label] of ['R', 'N', 'D'].entries()) {
        const active = label === (drive.gear < 0 ? 'R' : 'D')
        ctx.globalAlpha = active ? 1 : 0.32
        ctx.fillText(label, 37 + i * 25, 25)
      }
      ctx.globalAlpha = 1
      ctx.fillStyle = night ? '#465369' : '#dae0e8'
      ctx.beginPath()
      ctx.moveTo(49, 118)
      ctx.lineTo(75, 118)
      ctx.lineTo(115, 218)
      ctx.lineTo(9, 218)
      ctx.fill()
      ctx.fillStyle = '#252f38'
      for (const x of [41, 76]) for (const y of [154, 185]) ctx.fillRect(x, y, 7, 12)
      ctx.fillStyle = '#8eb0c8'
      ctx.beginPath()
      ctx.roundRect(43, 144, 38, 59, 10)
      ctx.fill()
      ctx.fillStyle = '#25303a'
      ctx.beginPath()
      ctx.roundRect(47, 155, 30, 37, 7)
      ctx.fill()
      ctx.fillStyle = '#f5faff'
      ctx.fillRect(48, 148, 28, 2)
      ctx.fillStyle = '#ee3642'
      ctx.fillRect(46, 197, 32, 3)
      ctx.fillStyle = '#0c121a'
      ctx.fillRect(0, span - 21, 384, 21)
      ctx.fillStyle = '#eff7ff'
      ctx.font = 'bold 12px Arial'
      ctx.fillText('MODEL Y', 62, span - 6)
      ctx.fillText('Karasu   •   Yalı Mahallesi', 254, span - 6)
    }
    if (id === 'porsche') {
      ctx.fillStyle = '#0c1523'
      ctx.fillRect(0, 0, 32, span)
      ctx.fillRect(0, 0, 384, 14)
      ctx.fillRect(276, 14, 108, span)
      ctx.fillStyle = '#b42c26'
      ctx.fillRect(0, 14, 32, 34)
      ctx.fillStyle = '#e9f3ff'
      ctx.textAlign = 'center'
      ctx.font = 'bold 11px Arial'
      for (const [i, text] of ['NAV', 'CAR', 'MAP', '•••'].entries()) ctx.fillText(text, 16, 35 + i * 31)
      ctx.fillText('Navigasyon', 330, 45)
      ctx.font = '16px Arial'
      ctx.fillText('Karasu', 330, 72)
      ctx.fillStyle = '#97a9bc'
      ctx.fillRect(285, 90, 90, 1)
      ctx.font = '12px Arial'
      ctx.fillText('Carrera 4S', 330, 115)
    }
    const shade = ctx.createLinearGradient(0, 0, 0, span)
    shade.addColorStop(0, '#c1ecff22')
    shade.addColorStop(0.51, '#5992aa12')
    shade.addColorStop(0.53, '#0000000c')
    shade.addColorStop(1, '#02071164')
    ctx.fillStyle = shade
    ctx.fillRect(0, 0, 384, span)
    map.needsUpdate = true
  }
}
