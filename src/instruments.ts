import * as T from 'three'
import type { Drive } from './drive'

// Centres and inclinations sampled from the six dashboards in body space.
// The BMW and VW retain their original dial faces either side of the LCD.
type Mount = [x: number, y: number, z: number, pitch: number, width: number, height: number, color: string]
const mounts: Record<string, Mount> = {
  mercedes: [-0.343, 0.911, -0.481, -0.17, 0.33, 0.108, '#f34b42'],
  bmw: [0.362, 0.922, -0.516, -0.37, 0.026, 0.061, '#ff9759'],
  scirocco: [-0.36, 0.889, -0.737, -0.73, 0.058, 0.069, '#ff4046'],
  porsche: [-0.38, 0.878, -0.596, -0.31, 0.414, 0.095, '#f1f6ff'],
  ferrari: [-0.324, 0.732, -0.882, -0.046, 0.27, 0.102, '#ffce25'],
  aventador: [-0.378, 0.778, -0.716, -0.22, 0.111, 0.108, '#ffad2d'],
}

function display(root: T.Group, id: string) {
  const [x, y, z, pitch, w, h, accent] = mounts[id]
  const canvas = document.createElement('canvas')
  const height = 144
  canvas.height = height
  canvas.width = Math.round((height * w) / h)
  const g = canvas.getContext('2d')!
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  const material = new T.MeshBasicMaterial({ map, alphaTest: 0.28, toneMapped: false, fog: false })
  const mesh = new T.Mesh(new T.PlaneGeometry(w, h), material)
  mesh.name = 'Kokpit • göstergeler'
  mesh.position.set(x, y, z)
  mesh.rotation.x = pitch
  mesh.layers.set(7)
  root.getObjectByName('Body')!.parent!.add(mesh)
  const white = '#ebf2fa',
    ink = '#080d15'
  g.textAlign = 'center'
  g.textBaseline = 'middle'
  function text(value: string, size: number, u: number, v: number, color = white) {
    g.font = 'bold ' + size + 'px Arial, sans-serif'
    g.fillStyle = color
    g.fillText(value, u, v, canvas.width - 4)
  }
  function dial(u: number, radius: number, value: number, limit: number, step: number, needle: boolean) {
    g.save()
    g.translate(u, 0)
    g.fillStyle = ink
    g.beginPath()
    g.arc(0, 0, radius, 0, 2 * Math.PI)
    g.fill()
    const angle = (v: number) => Math.PI * (0.76 + (1.48 * v) / limit)
    g.lineWidth = 3
    g.strokeStyle = '#768597'
    g.beginPath()
    g.arc(0, 0, radius - 4, angle(0), angle(limit))
    g.stroke()
    for (let k = 0; k <= step * 4; k++) {
      const a = angle((limit * k) / (step * 4))
      g.save()
      g.rotate(a)
      g.fillStyle = k >= step * 3.5 ? '#fc3a2c' : white
      g.fillRect(radius - 7, -1.5, k % 4 ? -4 : -9, 3)
      g.restore()
      if (needle && k % 4 === 0)
        text(String((limit * k) / (step * 4)), 12, Math.cos(a) * (radius - 23), Math.sin(a) * (radius - 23))
    }
    if (needle) {
      g.rotate(angle(value))
      g.fillStyle = accent
      g.fillRect(-8, -2, radius - 2, 4)
    } else {
      g.strokeStyle = accent
      g.lineWidth = 7
      g.beginPath()
      g.arc(0, 0, radius - 10, angle(0), angle(value))
      g.stroke()
    }
    g.restore()
  }
  let oldSpeed = -1,
    oldGear = 0,
    oldRpm = -1
  function render(s: Drive) {
    const speed = Math.round(Math.abs(s.speed) * 3.6),
      rpm = Math.round(s.rpm / 50) * 50
    if (speed === oldSpeed && rpm === oldRpm && s.gear === oldGear) return
    oldSpeed = speed
    oldGear = s.gear
    oldRpm = rpm
    const gear = s.gear < 0 ? 'R' : s.gear === 0 ? 'N' : String(s.gear)
    const half = canvas.width / 2
    g.setTransform(1, 0, 0, 1, half, height / 2)
    g.clearRect(-half, -72, canvas.width, 144)
    if (id === 'porsche') {
      g.fillStyle = '#080c12'
      g.beginPath()
      g.roundRect(-half, -48, canvas.width, 120, 40)
      g.fill()
      for (const x of [-244, -129, 129, 244]) {
        g.fillStyle = '#080c13'
        g.strokeStyle = '#485466'
        g.lineWidth = 2
        g.beginPath()
        g.arc(x, 5, 54, 0, Math.PI * 2)
        g.fill()
        g.stroke()
      }
      dial(-129, 53, Math.min(speed, 320), 320, 4, true)
      dial(0, 71, rpm / 1000, 8, 8, true)
      text(String(speed), 25, 0, 26)
      text('km/h', 10, 0, 45)
      text('911', 14, 0, -23)
      text(s.gear > 0 ? 'D' + gear : gear, 25, 129, 2)
      text('NORMAL', 12, 129, 25)
      text('PDK', 12, 129, -25, '#afbaca')
      text('Carrera', 19, 244, 0)
      text('4S', 18, 244, 21, '#ff5141')
      text('PORSCHE', 14, -244, -5)
      text('911', 20, -244, 17)
    } else if (id === 'bmw' || id === 'scirocco' || id === 'mercedes') {
      if (id === 'mercedes') {
        dial(-153, 65, Math.min(speed, 320), 320, 8, true)
        dial(153, 65, rpm / 1000, 8, 8, true)
      }
      const width = Math.min(half, 48)
      g.fillStyle = ink
      g.fillRect(-width, -65, width * 2, 130)
      text(gear, 31, 0, -43, accent)
      text(String(speed), 46, 0, -3)
      text('km/h', 18, 0, 28)
      g.fillStyle = '#313944'
      g.fillRect(-width + 6, 47, width * 2 - 12, 9)
      g.fillStyle = accent
      g.fillRect(-width + 6, 47, ((width * 2 - 12) * rpm) / 8000, 9)
    } else {
      dial(0, 71, rpm / 1000, 8, 8, false)
      text(String(speed), 42, 0, -7)
      text('km/h', 16, 0, 20)
      if (id === 'aventador') text(gear, 27, 0, 46, accent)
      if (id !== 'aventador') {
        text(String(rpm), 30, -130, -1)
        text('RPM', 17, -130, 23, accent)
        text(s.gear > 0 ? 'D' + gear : gear, 35, 130, 0, accent)
      }
    }
    map.needsUpdate = true
  }
  return { mesh, render }
}

const displays = new WeakMap<T.Group, ReturnType<typeof display>>()
export function instruments(root: T.Group, id: string, enabled: boolean, s: Drive): void {
  let screen = displays.get(root)
  if (!screen) {
    if (!enabled || !mounts[id]) return
    screen = display(root, id)
    displays.set(root, screen)
  }
  screen.mesh.visible = enabled
  if (enabled) screen.render(s)
}
