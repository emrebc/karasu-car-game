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
  travel: (x: number, z: number) => void,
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
  function full() {
    const w = (f.width = f.clientWidth * 2),
      h = (f.height = f.clientHeight * 2)
    k = Math.min(w / raster.width, h / raster.height)
    mx = (w - raster.width * k) / 2
    my = (h - raster.height * k) / 2
    map.fillStyle = '#192429'
    map.fillRect(0, 0, w, h)
    map.drawImage(raster, mx, my, raster.width * k, raster.height * k)
    map.save()
    map.translate(mx + (ox + s.x) * scale * k, my + (oz + s.z) * scale * k)
    arrow(map, s.yaw)
    map.restore()
    map.textAlign = 'center'
    map.fillStyle = '#a8dbdf'
    map.font = 'bold 17px sans-serif'
    map.fillText('K A R A D E N İ Z', mx + w * 0.55, my + raster.height * k * 0.22)
  }
  const project = (a: number, b: number) => ({
    x: (a * 2 - mx) / k / scale - ox,
    z: (b * 2 - my) / k / scale - oz,
  })
  f.onclick = (e) => {
    const { x, z } = project(e.offsetX, e.offsetY)
    travel(x, z)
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
  return { update, full, project }
}
