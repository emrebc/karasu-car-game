import { el } from './hud'
import type { VehicleSpec } from './car'
import type { createWorld } from './world'
import type { Drive } from './drive'

// A live crop of Yalı in the same coordinates as the full map.
export function menuArt(world: ReturnType<typeof createWorld>, car: Drive) {
  const c = el<HTMLCanvasElement>('mapArt').getContext('2d')!
  const dial = el<HTMLCanvasElement>('dialArt').getContext('2d')!
  dial.fillStyle = '#11171e'
  dial.fillRect(0, 0, 800, 780)
  dial.translate(625, 578)
  dial.rotate(-0.42)
  const gradient = dial.createRadialGradient(0, 0, 50, 0, 0, 548)
  for (const [d, s] of [
    [0, '#11161d'],
    [0.85, '#333d48'],
    [0.92, '#121820'],
    [0.96, '#656d72'],
    [0.98, '#1f2830'],
    [1, '#11151b'],
  ] as const)
    gradient.addColorStop(d, s)
  dial.fillStyle = gradient
  dial.beginPath()
  dial.arc(0, 0, 548, 0, 7)
  dial.fill()
  for (let i = 0; i <= 80; i++) {
    dial.save()
    dial.rotate(-2.12 + i * 0.053)
    dial.fillStyle = i >= 60 ? '#ff5837' : '#e9edf0'
    dial.fillRect(i % 10 ? -1.7 : -5, -485, i % 10 ? 3.4 : 10, i % 10 ? (i % 5 ? 19 : 33) : 56)
    if (i % 10 === 0) {
      dial.translate(0, -374)
      dial.rotate(2.12 - i * 0.053)
      dial.font = 'italic 800 80px sans-serif'
      dial.textAlign = 'center'
      dial.textBaseline = 'middle'
      dial.fillText(String(i / 10), 0, 0)
    }
    dial.restore()
  }
  dial.rotate(-0.31)
  dial.beginPath()
  dial.moveTo(-17, 0)
  dial.lineTo(-4, -453)
  dial.lineTo(4, -453)
  dial.lineTo(17, 0)
  dial.fillStyle = '#ffd454'
  dial.shadowBlur = 20
  dial.shadowColor = '#ff990088'
  dial.fill()
  dial.beginPath()
  dial.arc(0, 0, 68, 0, 7)
  dial.fillStyle = '#12161b'
  dial.fill()
  return (spec: VehicleSpec, street: string) => {
    el('pauseLocation').textContent = street
    el('garageCurrent').textContent = spec.name
    c.fillStyle = '#245367'
    c.fillRect(0, 0, 800, 780)
    c.save()
    c.translate(392, 332)
    c.rotate(-0.82)
    c.scale(1.4, 1.4)
    c.translate(-car.x, -car.z)
    function path(points: number[][]) {
      c.beginPath()
      for (const [x, z] of points) c.lineTo(x, z)
    }
    path(world.coast)
    c.lineTo(4500, 4500)
    c.lineTo(-4500, 4500)
    c.closePath()
    c.fillStyle = '#23303c'
    c.fill()
    c.fillStyle = '#465768'
    for (const b of world.buildings) {
      const [x, z] = b.points[0]
      if (Math.abs(x - car.x) > 520 || Math.abs(z - car.z) > 520) continue
      path(b.points)
      c.fill()
    }
    c.lineCap = c.lineJoin = 'round'
    for (const road of world.roads) {
      path(road.points)
      c.lineWidth = road.width * 0.94
      c.strokeStyle = road.kind === 'primary' ? '#d5a73c' : road.width > 6 ? '#9babb9' : '#637889'
      c.stroke()
    }
    c.restore()
    c.save()
    c.translate(392, 332)
    for (const r of [82, 58, 38, 23]) {
      c.beginPath()
      c.arc(0, 0, r, 0, 7)
      c.fillStyle = r > 40 ? '#ffd34944' : r === 38 ? '#fff' : '#ffb90b'
      c.fill()
    }
    c.restore()
  }
}

export function optionGroup(id: string, options: string[], change: (n: number) => void) {
  const container = el(id)
  const buttons = options.map((label, i) => {
    const b = document.createElement('button')
    b.textContent = label
    b.onclick = () => {
      change(i)
      sync(i)
    }
    b.onkeydown = (event) => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return
      event.preventDefault()
      const next = buttons[(i + (event.key === 'ArrowLeft' ? options.length - 1 : 1)) % options.length]
      next.focus()
      next.click()
    }
    container.append(b)
    return b
  })
  function sync(value: number) {
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === value)))
  }
  sync(0)
  return sync
}
