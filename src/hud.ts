import { streets } from './navigation'
import type { Drive } from './drive'
import type { createWorld } from './world'
type Point = [number, number]
export const el = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
function canvas(id: string) {
  return el<HTMLCanvasElement>(id).getContext('2d')!
}
const gold = '#ffd349'
export function hud(
  world: ReturnType<typeof createWorld>,
  s: Drive,
  boundary: Point[],
  near: ReturnType<typeof streets>,
  valid: (x: number, z: number) => boolean,
  travel: (target: ReturnType<typeof near>) => void,
) {
  const mini = canvas('mini'),
    dial = canvas('dial'),
    map = canvas('full')
  const raster = document.createElement('canvas')
  const scale = 0.8,
    ox = 2700,
    oz = 1620
  raster.width = 4200
  raster.height = 3000
  const c = raster.getContext('2d')!
  c.scale(scale, scale)
  c.translate(ox, oz)
  function path(points: Point[]) {
    c.beginPath()
    for (const [x, z] of points) c.lineTo(x, z)
  }
  c.fillStyle = '#1b2429'
  c.fillRect(-ox, -oz, 5300, 3800)
  path(boundary)
  c.fillStyle = '#30393d'
  c.fill()
  c.save()
  c.clip()
  for (const b of world.buildings) {
    path(b.points)
    c.fillStyle = '#41494c'
    c.fill()
  }
  c.restore()
  path([...world.coast, [4000, -4000], [-4000, -4000]])
  c.fillStyle = '#1d626f'
  c.fill()
  c.strokeStyle = '#90c7c9'
  c.lineWidth = 2
  c.stroke()
  c.lineJoin = 'round'
  c.lineCap = 'round'
  for (const r of world.roads) {
    path(r.points)
    c.lineWidth = Math.max(3, r.width * 0.78)
    c.strokeStyle = r.width > 8 ? '#f4eada' : '#a7b4b7'
    c.stroke()
  }
  const f = el<HTMLCanvasElement>('full')
  let mx = 0,
    my = 0,
    k = 1
  function arrow(ctx: CanvasRenderingContext2D, a: number) {
    ctx.rotate(-a)
    ctx.shadowBlur = 9
    ctx.shadowColor = '#000'
    ctx.beginPath()
    ctx.moveTo(0, -23)
    ctx.lineTo(15, 17)
    ctx.lineTo(0, 11)
    ctx.lineTo(-15, 17)
    ctx.closePath()
    ctx.fillStyle = gold
    ctx.fill()
    ctx.lineWidth = 3
    ctx.strokeStyle = '#1a1f20'
    ctx.stroke()
  }
  const named = streets(world.roads.filter((r) => r.name))
  type Target = ReturnType<typeof near>
  let pending: Target | undefined
  let zoom = 1,
    cx = raster.width / 2,
    cy = raster.height / 2
  let drag: { id: number; x: number; y: number; moved: boolean } | undefined
  function full() {
    if (!f.clientWidth || !f.clientHeight) return
    const w = f.clientWidth * 2,
      h = f.clientHeight * 2
    if (f.width !== w) f.width = w
    if (f.height !== h) f.height = h
    k = Math.min(w / raster.width, h / raster.height) * zoom
    const clamp = (center: number, size: number, visible: number) => {
      const edge = Math.min(size / 2, visible / (2 * k))
      return Math.max(edge, Math.min(size - edge, center))
    }
    cx = clamp(cx, raster.width, w)
    cy = clamp(cy, raster.height, h)
    mx = w / 2 - cx * k
    my = h / 2 - cy * k
    map.fillStyle = '#192429'
    map.fillRect(0, 0, w, h)
    map.drawImage(raster, mx, my, raster.width * k, raster.height * k)
    map.textAlign = 'center'
    map.fillStyle = '#a8dbdf'
    map.font = 'bold 17px sans-serif'
    map.fillText('K A R A D E N İ Z', mx + raster.width * k * 0.55, my + raster.height * k * 0.22)
    map.save()
    map.translate(mx + (ox + s.x) * scale * k, my + (oz + s.z) * scale * k)
    arrow(map, s.yaw)
    map.restore()
    if (pending) {
      map.save()
      map.translate(mx + (ox + pending.x) * scale * k, my + (oz + pending.z) * scale * k)
      map.fillStyle = '#101a20'
      map.strokeStyle = gold
      map.lineWidth = 5
      map.beginPath()
      map.arc(0, 0, 19, 0, Math.PI * 2)
      map.fill()
      map.stroke()
      map.fillStyle = gold
      map.beginPath()
      map.arc(0, 0, 8, 0, Math.PI * 2)
      map.fill()
      map.restore()
    }
    el<HTMLButtonElement>('zoomOut').disabled = zoom <= 1
    el<HTMLButtonElement>('zoomIn').disabled = zoom >= 10
  }
  const project = (a: number, b: number) => ({
    x: (a * 2 - mx) / k / scale - ox,
    z: (b * 2 - my) / k / scale - oz,
  })
  function fit() {
    zoom = 1
    cx = raster.width / 2
    cy = raster.height / 2
    full()
  }
  function magnify(factor: number, a = f.clientWidth / 2, b = f.clientHeight / 2) {
    const next = Math.max(1, Math.min(10, zoom * factor))
    const offset = (1 - zoom / next) / k
    cx += (2 * a - f.clientWidth) * offset
    cy += (2 * b - f.clientHeight) * offset
    zoom = next
    full()
  }
  el('fitMap').onclick = fit
  el('zoomIn').onclick = () => magnify(1.6)
  el('zoomOut').onclick = () => magnify(1 / 1.6)
  f.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      magnify(
        Math.exp(-Math.max(-0.45, Math.min(0.45, e.deltaY * (e.ctrlKey ? 0.009 : 0.0025)))),
        e.offsetX,
        e.offsetY,
      )
    },
    { passive: false },
  )
  for (const event of ['gesturestart', 'gesturechange', 'gestureend'])
    f.addEventListener(event, (e) => e.preventDefault(), { passive: false })
  function targetAt(a: number, b: number) {
    const { x, z } = project(a, b)
    const p = near(x, z, s.yaw)
    if (!valid(x, z) || p.distance > Math.min(85, Math.max(10, 32 / k / scale)) || !valid(p.x, p.z)) return
    return p
  }
  function label(p: Target) {
    if (p.name !== 'Yalı Mahallesi') return p.name
    const closest = named(p.x, p.z)
    return 'İsimsiz yol · ' + closest.name + ' (' + Math.round(closest.distance) + ' m)'
  }
  function select(p?: Target, invalid = false) {
    pending = p
    el('actions').hidden = !p
    el('location').textContent = p ? 'SEÇİLEN KONUM' : 'KONUM SEÇ'
    el('street').textContent = p ? label(p) : invalid ? 'Burada uygun bir yol yok' : 'Haritadan bir yol seç'
    el('hint').textContent = p
      ? 'Bu noktaya ışınlanmak istiyor musun?'
      : invalid
        ? 'Mahalle sınırları içindeki bir yola dokun.'
        : 'Yakınlaştırabilir ve haritayı sürükleyebilirsin.'
    full()
  }
  function cancel() {
    if (!pending) return false
    select()
    return true
  }
  el('cancelTravel').onclick = cancel
  el('confirmTravel').onclick = () => {
    if (pending) travel(pending)
  }
  f.onpointerdown = (e) => {
    if (e.button !== 0 || drag) return
    f.setPointerCapture(e.pointerId)
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, moved: false }
  }
  f.onpointermove = (e) => {
    if (drag && drag.id === e.pointerId) {
      const dx = e.clientX - drag.x,
        dy = e.clientY - drag.y
      if (!drag.moved && Math.hypot(dx, dy) < 5) return
      drag.moved = true
      drag.x = e.clientX
      drag.y = e.clientY
      f.classList.add('dragging')
      cx -= (dx * 2) / k
      cy -= (dy * 2) / k
      full()
    } else if (!pending && !drag) {
      const p = targetAt(e.offsetX, e.offsetY)
      el('location').textContent = p ? label(p) : 'KONUM SEÇ'
    }
  }
  f.onpointerleave = () => {
    if (!pending) el('location').textContent = 'KONUM SEÇ'
  }
  f.onpointerup = (e) => {
    if (drag?.id !== e.pointerId || drag.moved) return
    select(targetAt(e.offsetX, e.offsetY), true)
  }
  f.onlostpointercapture = () => {
    drag = undefined
    f.classList.remove('dragging')
  }
  new ResizeObserver(full).observe(f)
  function openMap() {
    drag = undefined
    f.classList.remove('dragging')
    zoom = 1
    cx = raster.width / 2
    cy = raster.height / 2
    select()
  }
  let last = -1
  function update(name: string, t: number) {
    const speed = String(Math.round(Math.abs(s.speed) * 3.6)),
      gear = s.gear < 0 ? 'R' : String(s.gear)
    for (const [id, value] of [
      ['speed', speed],
      ['gear', gear],
      ['road', name === 'Yalı Mahallesi' ? 'Ara sokak' : name],
    ])
      if (el(id).textContent !== value) el(id).textContent = value
    if (t - last < 0.05) return
    last = t
    mini.save()
    mini.translate(232, 232)
    mini.fillStyle = '#17242b'
    mini.fillRect(-232, -232, 464, 464)
    mini.save()
    mini.rotate(s.yaw)
    mini.scale(1.7, 1.7)
    mini.drawImage(raster, -(ox + s.x) * scale, -(oz + s.z) * scale)
    mini.translate(0, -117)
    mini.rotate(-s.yaw)
    mini.fillStyle = '#0d181e'
    mini.beginPath()
    mini.arc(0, 0, 12, 0, 7)
    mini.fill()
    mini.fillStyle = 'white'
    mini.font = '800 14px sans-serif'
    mini.textAlign = 'center'
    mini.fillText('K', 0, 5)
    mini.restore()
    mini.scale(1.35, 1.35)
    arrow(mini, 0)
    mini.restore()
    dial.clearRect(0, 0, 540, 540)
    dial.save()
    dial.translate(270, 270)
    const angle = (n: number) => Math.PI * (0.75 + (n * 1.5) / 8)
    const rpm = Math.min(8, s.rpm / 1000)
    for (let i = 0; i <= 80; i++) {
      const a = angle(i / 10),
        x = Math.cos(a),
        y = Math.sin(a),
        r = i % 10 ? 225 : 212
      dial.beginPath()
      dial.moveTo(x * r, y * r)
      dial.lineTo(x * 236, y * 236)
      dial.strokeStyle = i >= 70 ? '#ff6652' : i % 5 ? '#ffffff77' : '#fff'
      dial.lineWidth = i % 5 ? 2 : 4
      dial.stroke()
      if (i % 10 === 0) {
        dial.fillStyle = dial.strokeStyle
        dial.textAlign = 'center'
        dial.font = '500 33px "Barlow Condensed"'
        dial.fillText(String(i / 10), x * 182, y * 182 + 11)
      }
    }
    dial.beginPath()
    dial.arc(0, 0, 249, angle(0), angle(rpm))
    dial.strokeStyle = gold
    dial.lineWidth = 9
    dial.stroke()
    dial.rotate(angle(rpm))
    dial.beginPath()
    dial.moveTo(172, 0)
    dial.lineTo(258, 0)
    dial.lineWidth = 6
    dial.stroke()
    dial.restore()
  }
  return { update, full, openMap, cancel }
}
