import type { createWorld } from '../world'
import type { MapView, Point, Spot, XY } from './model'
type World = ReturnType<typeof createWorld>
const gold = '#ffd349'
function geometry(points: Point[]) {
  const path = new Path2D()
  let left = Infinity,
    right = -Infinity,
    top = Infinity,
    bottom = -Infinity
  for (const [x, z] of points) {
    path.lineTo(x, z)
    left = Math.min(left, x)
    right = Math.max(right, x)
    top = Math.min(top, z)
    bottom = Math.max(bottom, z)
  }
  return { left, right, top, bottom, path }
}
type Shape = ReturnType<typeof geometry>
export function mapRenderer(canvas: HTMLCanvasElement, world: World, v: MapView, pois: Spot[]) {
  const layers = { Buildings: true, Places: true, Streets: true }
  const ctx = canvas.getContext('2d')!
  const district = geometry(world.boundary),
    sea = geometry([
      [-100000, -50000],
      ...world.coast,
      [100000, 50000],
      [100000, -100000],
      [-100000, -100000],
    ])
  const roads = world.roads.map((r) => ({ ...geometry(r.points), r })).sort((a, b) => b.r.width - a.r.width)
  const houses = world.buildings.map((b) => ({ ...geometry(b.points), b }))
  const features = (world.features ?? []).map((f) => ({ ...geometry(f.points), kind: f.kind }))
  const land: Record<string, string> = {
    school: '#514744',
    park: '#235548',
    pitch: '#235548',
    swimming_pool: '#318395',
    residential: '#2a3b45',
    parking: '#42505b',
    industrial: '#413d49',
  }
  const hits: { spot: Spot; x: number; y: number; w: number }[] = []
  function hit(a: number, b: number) {
    return hits.find((p) => Math.abs(a - p.x) <= p.w / 2 && Math.abs(b - p.y) <= 12)?.spot
  }
  function draw(car: XY & { yaw: number }, target?: XY & { name?: string }, spot?: Spot) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight
    if (!w || !h) return
    const dpr = Math.min(2, devicePixelRatio)
    if (canvas.width !== Math.round(w * dpr)) canvas.width = Math.round(w * dpr)
    if (canvas.height !== Math.round(h * dpr)) canvas.height = Math.round(h * dpr)
    v.width = w
    v.height = h
    v.clamp()
    const k = v.scale
    const min = v.unproject(-10, -10),
      max = v.unproject(w + 10, h + 10)
    const visible = (r: Shape) => r.left <= max.x && r.right >= min.x && r.bottom >= min.z && r.top <= max.z
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.fillStyle = '#17222d'
    ctx.fillRect(0, 0, w, h)
    ctx.save()
    ctx.translate(w / 2, h / 2)
    ctx.scale(k, k)
    ctx.translate(-v.x, -v.z)
    ctx.fillStyle = '#283641'
    ctx.fill(district.path)
    ctx.strokeStyle = '#89a4b566'
    ctx.lineWidth = 1.3 / k
    ctx.setLineDash([5 / k, 6 / k])
    ctx.stroke(district.path)
    ctx.setLineDash([])
    const water = ctx.createLinearGradient(v.x, v.z - h / (2 * k), v.x - (0.25 * w) / k, v.z + (0.18 * h) / k)
    water.addColorStop(0, '#0e354a')
    water.addColorStop(1, '#186174')
    ctx.fillStyle = water
    ctx.fill(sea.path)
    ctx.save()
    ctx.clip(sea.path)
    for (const offset of [10, 24, 43, 70, 108, 158]) {
      ctx.translate(0, -offset / k)
      ctx.strokeStyle = '#9cddd717'
      ctx.lineWidth = 1 / k
      ctx.stroke(sea.path)
      ctx.translate(0, offset / k)
    }
    ctx.restore()
    ctx.strokeStyle = '#7cc8c5'
    ctx.lineWidth = 1.6 / k
    ctx.stroke(sea.path)
    ctx.lineJoin = ctx.lineCap = 'round'
    for (const f of features) {
      if (!visible(f)) continue
      if (land[f.kind]) {
        ctx.fillStyle = land[f.kind]
        ctx.fill(f.path)
      } else if (f.kind === 'channel' || f.kind === 'cycleway' || f.kind === 'footway') {
        ctx.strokeStyle = f.kind === 'channel' ? '#327b92' : f.kind === 'cycleway' ? '#608f84' : '#56636b'
        ctx.lineWidth = Math.max(0.7 / k, f.kind === 'channel' ? 4 : 1.7)
        ctx.stroke(f.path)
      }
    }
    if (layers.Buildings && k > 0.45) {
      ctx.save()
      ctx.fillStyle = '#0b131c85'
      for (const { b, path, ...bounds } of houses) {
        if (!visible({ ...bounds, path })) continue
        const shadow = Math.min(6, b.height * 0.17 * k) / k
        ctx.translate(-shadow * 0.65, shadow)
        ctx.fill(path)
        ctx.translate(shadow * 0.65, -shadow)
      }
      ctx.restore()
    }
    if (layers.Buildings)
      for (const b of houses) {
        if (!visible(b)) continue
        const active = b.b === spot?.building
        ctx.fillStyle = active ? '#f1bb57' : b.b.source === 'Microsoft' ? '#40525a' : '#50646c'
        ctx.fill(b.path)
        if (k > 1 || active) {
          ctx.strokeStyle = active ? gold : '#92adb655'
          ctx.lineWidth = (active ? 2 : 1) / k
          ctx.stroke(b.path)
        }
      }
    const selectedName = spot?.road?.name ?? target?.name
    const routes = roads.filter(visible).reverse()
    if (selectedName)
      routes.sort((a, b) => Number(a.r.name === selectedName) - Number(b.r.name === selectedName))
    for (const casing of [true, false])
      for (const { r, path } of routes) {
        const main = /^(primary|secondary|trunk)$/.test(r.kind) || r.width >= 9,
          active = !!r.name && (spot?.road?.name ?? target?.name) === r.name
        ctx.strokeStyle = casing
          ? '#132029'
          : active
            ? gold
            : main
              ? '#f2bc68'
              : r.name
                ? '#bccbd2'
                : '#71838e'
        ctx.lineWidth =
          Math.max((active ? 5 : main ? 2.75 : r.name ? 1.35 : 0.82) / k, r.width * 0.9) +
          (casing ? 1.25 / k : 0)
        ctx.stroke(path)
      }
    routes.reverse()
    ctx.restore()
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    const [sx, sy] = v.project(620, -670)
    ctx.fillStyle = '#9cd2cf'
    ctx.font = '700 11px Manrope Variable,sans-serif'
    if (v.zoom < 3 && w > 410) ctx.fillText('K  A  R  A  D  E  N  İ  Z', sx, sy)
    hits.length = 0
    const [ax, ay] = v.project(car.x, car.z)
    const boxes: number[][] = [
      [ax, ay, 20, 20],
      [60, h - 26, 55, 20],
      [w - 40, h - 110, 32, 105],
    ]
    if (target) boxes.push([...v.project(target.x, target.z), 15, 15])
    const room = (x: number, y: number, a: number, b: number) => {
      if (
        x < a ||
        x > w - a ||
        y < b ||
        y > h - b ||
        (x + a > w - 58 && y - b < 76) ||
        boxes.some(([u, t, s, r]) => Math.abs(x - u) < s + a && Math.abs(y - t) < r + b)
      )
        return false
      boxes.push([x, y, a, b])
      return true
    }
    function dot(x: number, y: number, r: number, fill: string, line: string, lw = 2) {
      ctx.beginPath()
      ctx.arc(x, y, r, 0, Math.PI * 2)
      ctx.fillStyle = fill
      ctx.fill()
      ctx.strokeStyle = line
      ctx.lineWidth = lw
      ctx.stroke()
    }
    ctx.lineJoin = 'round'
    if (spot && !spot.road) {
      const [u, t] = v.project(spot.x, spot.z)
      const name = (spot.place?.approximate ? '≈ ' : '') + spot.name
      ctx.font = '800 13px "Manrope Variable",sans-serif'
      const width = Math.min(w - 50, ctx.measureText(name).width + 24)
      const cx = Math.max(width / 2 + 5, Math.min(w - width / 2 - 5, u))
      const ty = t > 53 ? t - 34 : t + 35
      if (u >= 0 && u <= w && t >= 0 && t <= h) {
        boxes.push([cx, ty, width / 2, 18])
        ctx.fillStyle = '#151f27'
        ctx.beginPath()
        ctx.roundRect(cx - width / 2, ty - 14, width, 28, 7)
        ctx.fill()
        ctx.fillStyle = gold
        ctx.fillText(name, cx, ty, width - 14)
      }
    }
    const printed = new Set<string>()
    if (layers.Streets)
      for (const { r } of routes) {
        if (!r.name || printed.has(r.name) || k < (/Caddesi/.test(r.name) ? 0.078 : 0.42)) continue
        ctx.font = '750 ' + (k > 1.4 ? 13 : 11) + 'px "Manrope Variable",sans-serif'
        const len = ctx.measureText(r.name).width + 12
        let longest = 0,
          px = 0,
          py = 0,
          angle = 0
        const placements: { x: number; y: number; angle: number; d: number }[] = []
        for (let start = 0; start < r.points.length - 1; start++) {
          const [x, y] = v.project(...r.points[start])
          let i = start + 1
          while (
            i + 1 < r.points.length &&
            Math.hypot(r.points[i][0] - r.points[start][0], r.points[i][1] - r.points[start][1]) * k < len
          )
            i++
          const [a, b] = v.project(...r.points[i])
          const dx = a - x,
            dy = b - y,
            d = Math.hypot(dx, dy)
          if (d < len * 0.66) continue
          const t = Math.max(0.1, Math.min(0.9, ((w / 2 - x) * dx + (h / 2 - y) * dy) / (d * d)))
          const u = x + t * dx,
            j = y + t * dy
          if (u < 0 || u > w || j < 0 || j > h) continue
          const a0 = Math.atan2(dy, dx)
          placements.push({ x: u, y: j, angle: a0, d })
          if (d > len * 1.6)
            for (const step of [-1, 1]) {
              const dt = t + (step * (len * 0.65 + 24)) / d
              if (dt > 0.12 && dt < 0.88)
                placements.push({ x: x + dx * dt, y: y + dy * dt, angle: a0, d: d * 0.9 })
            }
        }
        for (const candidate of placements.sort((a, b) => b.d - a.d)) {
          angle = candidate.angle
          if (
            !room(
              candidate.x,
              candidate.y,
              (Math.abs(Math.cos(angle)) * len) / 2 + 9,
              (Math.abs(Math.sin(angle)) * len) / 2 + 9,
            )
          )
            continue
          px = candidate.x
          py = candidate.y
          longest = candidate.d
          break
        }
        if (!longest) continue
        printed.add(r.name)
        ctx.save()
        ctx.translate(px, py)
        ctx.rotate(angle + (Math.cos(angle) < 0 ? Math.PI : 0))
        ctx.lineWidth = 3.5
        ctx.strokeStyle = '#162633'
        ctx.strokeText(r.name, 0, 0)
        ctx.fillStyle = '#faf8ef'
        ctx.fillText(r.name, 0, 0)
        ctx.restore()
      }
    ctx.font = '700 12px "Manrope Variable",sans-serif'
    if (layers.Places && k > 0.29)
      for (const poi of pois) {
        if (spot?.place === poi.place) continue
        const [x, y] = v.project(poi.x, poi.z)
        if (x < 0 || y < 0 || x > w || y > h) continue
        const name =
          (poi.place?.approximate ? '≈ ' : '') +
          (poi.name.length > 36 ? poi.name.slice(0, 34) + '…' : poi.name)
        const width = ctx.measureText(name).width + 8
        const label = room(x, y - 16, width / 2 + 5, 11)
        if (label) {
          ctx.lineWidth = 4
          ctx.strokeStyle = '#15282e'
          ctx.strokeText(name, x, y - 16)
          ctx.fillStyle = '#aff4e1'
          ctx.fillText(name, x, y - 16)
          hits.push({ spot: poi, x, y: y - 16, w: width })
        }
        if (label || k > 1) {
          dot(x, y, 3.5, '#7adfc9', '#122328', 1.5)
          hits.push({ spot: poi, x, y, w: 13 })
        }
      }
    const [a, b] = v.project(car.x, car.z)
    ctx.save()
    ctx.translate(a, b)
    dot(0, 0, 20, '#55b6ff35', '#7bd6ff65', 1)
    dot(0, 0, 14, '#157adf', '#f2fbff', 2)
    ctx.scale(0.68, 0.68)
    ctx.rotate(-car.yaw)
    ctx.beginPath()
    ctx.moveTo(0, -14)
    ctx.lineTo(10, 11)
    ctx.lineTo(0, 7)
    ctx.lineTo(-10, 11)
    ctx.closePath()
    ctx.fillStyle = '#fff'
    ctx.strokeStyle = '#13589f'
    ctx.lineWidth = 3
    ctx.stroke()
    ctx.fill()
    ctx.restore()
    if (target) {
      const [x, y] = v.project(target.x, target.z)
      if (spot && !spot.road) {
        const [u, t] = v.project(spot.x, spot.z)
        ctx.strokeStyle = gold
        ctx.lineWidth = 2
        ctx.setLineDash([4, 4])
        ctx.beginPath()
        ctx.moveTo(u, t)
        ctx.lineTo(x, y)
        ctx.stroke()
        ctx.setLineDash([])
        dot(u, t, 4, '#1b292f', gold)
      }
      dot(x, y, 10, '#19282e', gold, 3)
      dot(x, y, 4, gold, gold, 1)
    }
    const dist = [1000, 500, 200, 100, 50, 20, 10, 5, 2, 1].find((d) => d * k <= 88) ?? 1
    ctx.fillStyle = '#0f1d24db'
    ctx.beginPath()
    ctx.roundRect(10, h - 45, Math.max(64, dist * k + 20), 35, 7)
    ctx.fill()
    ctx.fillStyle = 'white'
    ctx.font = 'bold 11px sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(dist === 1000 ? '1 km' : dist + ' m', 20, h - 32)
    ctx.fillRect(20, h - 20, dist * k, 2)
  }
  return { draw, hit, layers }
}
