import * as T from 'three'
import type { createWorld } from './world'

type World = ReturnType<typeof createWorld>
type Point = [number, number]
type XYZ = [number, number, number]
type House = World['buildings'][number]
const tau = 2 * Math.PI
const hash = (x: number, z: number) =>
  Math.imul(Math.round(x * 121), 73856093) ^ Math.imul(Math.round(z * 121), 19349663)
function random(seed: number) {
  return () => ((seed = (Math.imul(1664525, seed) + 1013904223) | 0) >>> 0) / 4294967296
}
const pick = <T>(r: () => number, choices: T[]) => choices[Math.floor(r() * choices.length)]
const SHOPS = [
  'YALI FIRIN',
  'MAVİ MARKET',
  'SAHİL KAFE',
  'KARASU EMLAK',
  'ÇINAR BÜFE',
  'GÜNEŞ PANSİYON',
  'KUMSAL',
  'ECZANE',
]
const shopColors = ['#87522c', '#1e5178', '#265051', '#36536c', '#be552e', '#297784', '#92643b', '#b72127']
const LEAVES = 32,
  SHOP = 16,
  RAIL = 25,
  AC = 26,
  SHADOW = 27,
  SIGN = 28,
  ROOF = 29
// An atlas of procedural material samples, shared between all district tiles.
// Dark window reveals and leaf occlusion stay readable outside the shadow map.
function atlas() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 2048
  const c = canvas.getContext('2d')!
  const r = random(17493)
  const fill = (color: string | CanvasGradient, x = 0, y = 0, w = 256, h = 256) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const grad = (y: number, h: number, ...colors: string[]) => {
    const g = c.createLinearGradient(0, y, 0, y + h)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  const label = (word: string, x: number, y: number, w: number, h: number) => {
    c.fillStyle = '#452c23'
    c.font = 'bold ' + h + 'px Arial'
    c.textAlign = 'center'
    c.fillText(word, x + 1, y + 2, w)
    c.fillStyle = '#fff7d8'
    c.fillText(word, x, y, w)
  }
  for (let id = 0; id < 53; id++) {
    c.save()
    c.translate((id % 8) * 256, Math.floor(id / 8) * 256)
    c.beginPath()
    c.rect(0, 0, 256, 256)
    c.clip()
    if (id < LEAVES) fill('#fff')
    if (id < 16) {
      const door = id >= 9,
        w = id === 0 ? 0 : door ? 198 : id % 4 === 1 ? 122 : 157,
        h = door ? 196 : 123
      const x = (256 - w) / 2,
        y = 42
      fill(grad(0, 256, '#b9b6b1', '#faf9f6', '#ffffff', '#f7f6f4', '#dddad8'))
      for (let i = 0; i < 64; i++) fill('rgba(90,72,54,0.035)', r() * 256, 0, 1 + r() * 5, 256 * r())
      if (w) {
        c.shadowColor = '#21181288'
        c.shadowBlur = 12
        c.shadowOffsetY = 7
        fill('#988e84', x - 6, y - 6, w + 12, h + 14)
        c.shadowColor = 'transparent'
        fill('#372e27', x - 2, y - 3, w + 4, h + 7)
        fill('#aba9a5', x + 1, y, w - 2, h)
        const n = door ? 3 : id % 2 === 1 ? 2 : 3
        for (let col = 0; col < n; col++) {
          const xx = x + 5 + (col * (w - 6)) / n,
            ww = (w - 6) / n - 5
          fill('#2f3539', xx, y + 4, ww, h - 8)
          fill(
            grad(y, h, '#43525b', '#90a4a7', '#31454e', '#26373b', '#152229'),
            xx + 2,
            y + 6,
            ww - 4,
            h - 12,
          )
          if (r() < 0.6) {
            const stop = y + 8 + r() * 40
            for (let j = 0; j < ww - 5; j += 2)
              fill('rgba(239,233,216,' + (0.15 + r() * 0.49) + ')', xx + 3 + j, stop, 2, h - 5 - (stop - y))
          }
          if (r() < 0.24) {
            const height = 10 + r() * (h - 25)
            fill('#cdc6b8', xx, y + 4, ww, height)
            for (let j = 0; j < height; j += 4) fill('#a29d95', xx, y + 4 + j, ww, 1)
          }
          fill('#f6f1e8', xx - 4, y + 4, 2, h - 7)
          fill('rgba(15,20,29,.42)', xx, y + 4, ww, 12)
        }
        fill('#504e4c', x - 8, y + h, w + 16, 5)
        fill('#fffcf6', x - 8, y + h, w + 16, 3)
      }
    } else if (id < SHOP + 8 || (id >= 40 && id < 48)) {
      const j = id % 8
      fill('#bcb6ab')
      fill(grad(46, 200, '#162832', '#637f87', '#182020', '#172323'), 6, 44, 244, 196)
      for (let k = 0; k < 6; k++) {
        for (let l = 0; l < 25; l++)
          fill(
            pick(r, ['#925a39', '#afa074', '#334848', '#8e9184', '#343036']),
            8 + l * 9,
            104 + k * 19,
            5 + r() * 4,
            r() * 12,
          )
        fill('#282728', 8, 116 + k * 19, 238, 4)
      }
      for (let k = 12; k < 250; k += 58) fill('#2d3535', k, 45, 5, 191)
      fill('#ffffff17', 10, 51, 228, 182)
      fill('#18161380', 8, 48, 240, 15)
      fill(shopColors[j], 0, 3, 256, 50)
      fill('#301c1d66', 0, 50, 256, 3)
      if (id < 40) label(SHOPS[j], 128, 38, 234, 30)
    } else if (id === RAIL) {
      c.clearRect(0, 0, 256, 256)
      for (let x = 0; x < 256; x += 10) fill('#373839', x, 0, 2.4, 256)
      fill('#504a43', 0, 0, 256, 20)
      fill('#2b2722', 0, 230, 256, 26)
      fill('#857d76', 0, 0, 256, 5)
    } else if (id === AC) {
      fill('#e2ddd0')
      fill('#cac3b4', 162, 12, 82, 16)
      for (let j = 0; j < 9; j++) {
        c.beginPath()
        c.ellipse(84, 127, 66 - 7 * j, 112 - 12 * j, 0, 0, tau)
        c.strokeStyle = '#646966'
        c.lineWidth = 5
        c.stroke()
      }
      fill('#496a76', 176, 59, 51, 17)
    } else if (id === SHADOW) {
      c.clearRect(0, 0, 256, 256)
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 127)
      g.addColorStop(0, '#120e09cf')
      g.addColorStop(0.62, '#21191153')
      g.addColorStop(1, '#241e1200')
      fill(g)
    } else if (id === SIGN) {
      fill('#f7f6f3')
      fill('#236097', 4, 10, 248, 236)
      label('YALI', 128, 115, 212, 99)
      label('MAHALLESİ', 128, 204, 220, 68)
    } else if (id === ROOF) {
      fill('#b17759')
      for (let j = 0; j < 12; j++) {
        fill('#634737', 0, j * 22, 256, 3)
        for (let i = 0; i < 15; i++) {
          fill('#f8c89388', i * 18, j * 22 + 4, 4, 17)
          fill('#49261866', i * 18 + 6, j * 22 + 4, 5, 17)
        }
      }
    } else if (id === 48) {
      fill('#c51b30')
      const disc = (x: number, y: number, w: number, h: number, col: string) => {
        c.fillStyle = col
        c.beginPath()
        c.ellipse(x, y, w, h, 0, 0, tau)
        c.fill()
      }
      disc(95, 128, 50, 67, '#fffee7')
      disc(109, 128, 40, 55, '#c51b30')
      c.fillStyle = '#fffde9'
      c.beginPath()
      for (let j = 0; j < 10; j++) {
        const t = Math.PI + (j * tau) / 10,
          s = j % 2 ? 0.4 : 1
        c.lineTo(158 + 22 * s * Math.cos(t), 128 + 31 * s * Math.sin(t))
      }
      c.closePath()
      c.fill()
    } else if (id === 49 || id === 50) {
      fill('#1d697f')
      const title = id === 49 ? 'DOĞU' : 'BATI'
      label(title + ' KARADENİZ', 128, 109, 225, 44)
      label('CADDESİ', 128, 178, 199, 53)
      fill('#f3e8cf', 8, 10, 240, 6)
      fill('#f3e8cf', 8, 240, 240, 6)
    } else if (id === 52) {
      fill('#688545')
      for (let i = 0; i < 820; i++) {
        const u = r() * 256,
          v = r() * 256
        c.fillStyle = pick(r, ['#243b22', '#445835', '#839d60', '#ffddd2', '#b24362', '#e676a6', '#92345d'])
        c.beginPath()
        c.arc(u, v, 3 + r() * 5, 0, tau)
        c.fill()
      }
    } else if (id === 51) {
      fill('#ddd5ce')
      for (let i = 0; i < 540; i++) {
        const u = r() * 256,
          v = r() * 256
        c.lineWidth = 0.7 + r() * 4
        c.strokeStyle = pick(r, ['#4a3c2b6b', '#fff1eab0', '#3e302853'])
        c.beginPath()
        c.moveTo(u, v)
        c.lineTo(u + r() * 13, v + r() * 51)
        c.stroke()
      }
    } else if (id >= LEAVES) {
      const tone = id % 4
      // Small terminal twigs with clusters of overlapping, individually lit leaves.
      for (let branch = 0; branch < 31; branch++) {
        const a = branch * 2.39996,
          dist = (0.25 + 0.68 * Math.sqrt(r())) * 106
        const bx = 128 + Math.sin(a) * dist,
          by = 128 + Math.cos(a) * dist
        c.strokeStyle = '#564834'
        c.lineWidth = 1.2
        c.beginPath()
        c.moveTo(128 + 12 * r(), 128 + 9 * r())
        c.lineTo(bx, by)
        c.stroke()
        for (let i = 0; i < 46; i++) {
          const theta = r() * tau,
            rad = r() * 28
          const x = bx + Math.cos(theta) * rad,
            y = by + Math.sin(theta) * rad
          if (x < 7 || x > 249 || y < 7 || y > 249) continue
          const light = 19 + 26 * r() + 17 * (1 - y / 256)
          c.fillStyle = 'hsl(' + (62 + tone * 10 + 13 * r()) + ',' + (20 + r() * 23) + '%,' + light + '%)'
          c.beginPath()
          c.ellipse(x, y, 3 + r() * 5, 1.8 + r() * 2.3, r() * tau, 0, tau)
          c.fill()
        }
      }
    }
    if (id < LEAVES && id !== RAIL && id !== SHADOW) {
      for (let j = 0; j < 4800; j++) fill('rgba(38,31,26,.056)', r() * 256, r() * 256, r() * 4, 1 + r() * 2)
    }
    c.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.colorSpace = T.SRGBColorSpace
  texture.anisotropy = 4
  return texture
}

const tints = new Map<number, T.Color>()
function rgb(color: number) {
  if (!tints.has(color)) tints.set(color, new T.Color(color))
  return tints.get(color)!
}
class Batch {
  pos: number[] = []
  uv: number[] = []
  colors: number[] = []
  idx: number[] = []
  quad(a: XYZ, b: XYZ, c: XYZ, d: XYZ, color: number, tile = 24, gain = 1) {
    const first = this.pos.length / 3
    this.pos.push(...a, ...b, ...c, ...d)
    const t = rgb(color)
    for (let j = 0; j < 4; j++) this.colors.push(t.r * gain, t.g * gain, t.b * gain)
    const u = ((tile % 8) + 0.013) / 8,
      v = 1 - (Math.floor(tile / 8) + 0.987) / 8,
      s = 0.974 / 8
    this.uv.push(u, v, u + s, v, u + s, v + s, u, v + s)
    this.idx.push(first, first + 1, first + 2, first, first + 2, first + 3)
  }
  mesh(mat: T.Material, group: T.Group, shadow: boolean) {
    if (!this.idx.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const m = new T.Mesh(g, mat)
    m.castShadow = shadow
    m.receiveShadow = true
    group.add(m)
  }
}

type Layers = { solid: Batch; glass: Batch; cutout: Batch; leaves: Batch; shade: Batch }
const white = 0xffffff
// A frame along one footprint edge. Local +z points towards the street.
function facade(batch: Batch, x: number, z: number, tx: number, tz: number) {
  const at = (u: number, y: number, d: number): XYZ => [x + u * tx - d * tz, y, z + u * tz + d * tx]
  function panel(
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    color: number,
    tile = 24,
    b = batch,
    gain = 1,
  ) {
    b.quad(at(u, y, d), at(u + w, y, d), at(u + w, y + h, d), at(u, y + h, d), color, tile, gain)
  }
  function box(
    u: number,
    y: number,
    d: number,
    w: number,
    h: number,
    l: number,
    color: number,
    sideOnly = false,
  ) {
    const a = at(u, y, d),
      b = at(u + w, y, d),
      c = at(u + w, y + h, d),
      e = at(u, y + h, d)
    const f = at(u, y, d + l),
      g = at(u + w, y, d + l),
      i = at(u + w, y + h, d + l),
      j = at(u, y + h, d + l)
    batch.quad(f, g, i, j, color)
    if (!sideOnly) batch.quad(b, a, e, c, color)
    batch.quad(a, f, j, e, color, 24, 0.94)
    batch.quad(g, b, c, i, color, 24, 0.94)
    batch.quad(e, j, i, c, color)
    batch.quad(a, b, g, f, color, 24, 0.58)
  }
  return { at, panel, box }
}
const stucco = [
  0xfff3dc, 0xe6dfce, 0xf4e5d6, 0xe4d9cb, 0xfff2db, 0xd3d1cb, 0xe6e5dc, 0xe8bc9f, 0xd1c5b1, 0xa7c4c2,
]
const accents = [0x586064, 0x8c6f63, 0xa65c44, 0x675e55, 0x4b6170, 0x998370, 0x80857d, 0xafa08a, 0xb6895f]
function buildHouse(l: Layers, house: House, detail: number) {
  const p = house.points
  const r = random(hash(p[0][0], p[0][1]))
  const wall = pick(r, stucco),
    accent = pick(r, accents)
  const floorCount = T.MathUtils.clamp(Math.round(house.height / 3.1), 1, 14),
    h = house.height / floorCount
  const ends = house.height
  const area = p.reduce((s, [x, z], i) => s + x * p[(i + 1) % p.length][1] - z * p[(i + 1) % p.length][0], 0)
  const points = area > 0 ? [...p].reverse() : p
  const cx = points.reduce((s, b) => s + b[0], 0) / p.length,
    cz = points.reduce((s, b) => s + b[1], 0) / p.length
  const spanX = Math.max(...p.map((i) => i[0])) - Math.min(...p.map((i) => i[0]))
  const spanZ = Math.max(...p.map((i) => i[1])) - Math.min(...p.map((i) => i[1]))
  const hip = p.length <= 5 && spanX < 30 && spanZ < 30 && r() < 0.66
  const shop = house.id === -20625 ? 2 : r() < 0.29 && floorCount >= 2 ? Math.floor(8 * r()) : -1
  const glass = r() < 0.48
  const trim = r() < 0.5 ? 0xf7f2e6 : accent
  const railTone = pick(r, [0x738f96, 0x5e737d, 0x91acb3, 0x516771, 0x81857e])
  const shadeSize = 0.85
  if (detail > 0) {
    const d = (spanX + spanZ) * 0.8
    l.shade.quad(
      [cx - d * 0.5, 0.048, cz + d * 0.5],
      [cx + d * 0.5, 0.048, cz + d * 0.5],
      [cx + d * 0.5, 0.048, cz - d * 0.5],
      [cx - d * 0.5, 0.048, cz - d * 0.5],
      white,
      SHADOW,
      shadeSize,
    )
  }
  const topY = ends + 0.15
  const roofColor = pick(r, [0xbb7e65, 0xe0a88d, 0xaa7667, 0xe2ba95, 0xc98e72])
  const ridgeY = topY + Math.min(3, Math.min(spanX, spanZ) * 0.2)
  for (let j = 0; j < points.length; j++) {
    const [x, z] = points[j],
      [x1, z1] = points[(j + 1) % points.length]
    const w = Math.hypot(x1 - x, z1 - z)
    if (w < 0.02) continue
    const rand = random(hash(x, z)),
      tx = (x1 - x) / w,
      tz = (z1 - z) / w
    const { at, box, panel } = facade(l.solid, x, z, tx, tz)
    const eaves = hip ? 0.28 : 0.1
    if (hip) {
      const edge = w * 0.2
      const upper = (u: number): XYZ => [
        x + tx * u + (cx - x - tx * u) * 0.69,
        ridgeY,
        z + tz * u + (cz - z - tz * u) * 0.69,
      ]
      const a = upper(0),
        b = upper(w)
      l.solid.quad(at(-eaves, topY, eaves), at(w + eaves, topY, eaves), b, a, roofColor, ROOF)
      l.solid.quad(a, b, [cx, ridgeY + 0.05, cz], [cx, ridgeY + 0.05, cz], roofColor, ROOF)
      if (detail > 0) box(-eaves, ends - 0.08, 0, w + 2 * eaves, 0.23, eaves, 0x66554a, true)
      else panel(0, ends, 0, w, 0.16, roofColor)
      if (j === 0 && w > 7 && detail === 2) box(edge, ridgeY - 0.95, -2, 0.45, 1.2, 0.65, 0xc6b6a2)
    } else {
      if (detail > 0) box(-0.1, ends - 0.12, 0, w + 0.2, 0.39, 0.1, trim, true)
      else panel(0, ends, 0, w, 0.16, trim)
    }
    if (w < 2.4 || detail === 0) {
      panel(0, -0.08, 0, w, ends + 0.24, wall)
      if (detail === 0 && w >= 3) {
        const n = Math.min(10, Math.round(w / 3.25))
        for (let k = 0; k < floorCount; k++)
          for (let i = 0; i < n; i++) panel((i * w) / n, k * h, 0.04, w / n, h, wall, 1 + ((i + k) % 8))
      }
      continue
    }
    const count = Math.max(1, Math.round(w / 3.32)),
      bay = w / count,
      balconySide = rand() < 0.6
    const inset = rand() < 0.5
    const band = rand() < 0.57
    const salt = Math.floor(rand() * 28)
    for (let i = 0; i < count; i++) {
      const u = i * bay
      const balcony = w > 5.4 && (i + (balconySide ? 0 : 1)) % 3 === 0
      for (let f = 0; f < floorCount; f++) {
        const y = f * h,
          canvas = (salt + f * 13 + i * 7) % 29
        const apron = shop >= 0 && f === 0 && w > 5
        const code = apron ? (i % 3 === 0 ? SHOP : 40) + shop : balcony ? 9 + (canvas % 7) : 1 + (canvas % 8)
        const tint = apron ? white : balcony && inset ? 0xd7cabb : wall
        panel(u, y, 0, bay, h, tint, code, l.solid, balcony ? 0.8 : 1)
        if (apron) {
          if (detail === 2) {
            const depth = 0.82
            l.solid.quad(
              at(u, h * 0.68, depth),
              at(u + bay, h * 0.68, depth),
              at(u + bay, h * 0.8, 0.01),
              at(u, h * 0.8, 0.01),
              Number.parseInt(shopColors[shop].slice(1), 16),
            )
            panel(u, h * 0.68 - 0.13, depth, bay, 0.13, 0xfaede3)
            if (i === 0) box(u, y, 0, 0.18, h, 0.16, 0x746a60, true)
          }
          continue
        }
        if (f === 0 && detail === 2) box(u, 0.04, 0, bay, 0.23, 0.13, accent, true)
        if (balcony && f > 0) {
          const d = 1.04
          box(u - 0.04, y - 0.035, 0, bay + 0.08, 0.19, d, trim, true)
          const railY = y + 0.155
          if (glass) {
            panel(u, railY, d - 0.025, bay, 0.81, railTone, 24, l.glass)
            if (detail === 2)
              for (const s of [0, bay / 2, bay - 0.035])
                box(u + s, railY, d - 0.055, 0.04, 0.85, 0.05, 0x474d4e)
          } else panel(u, railY, d - 0.025, bay, 0.83, white, RAIL, l.cutout)
          if (detail === 2) {
            for (const s of [0, bay]) {
              const a = u + s
              l.solid.quad(
                at(a, railY, 0),
                at(a, railY, d),
                at(a, railY + 0.3, d),
                at(a, railY + 0.3, 0),
                trim,
              )
              box(a - 0.025, railY + 0.8, 0, 0.05, 0.05, d, 0x393b3b)
            }
            if (
              f === 2 &&
              ((i < 2 && j === 0 && canvas % 2 === 0) ||
                (house.id === -33078 && i === 3 && tx < -0.5) ||
                (house.id === -3745 && tx > 0 && i === 1))
            ) {
              panel(u + 0.29, railY - 0.41, d + 0.022, 1.6, 1.26, white, 48)
            } else if (canvas % 6 === 1) {
              box(u + 0.25, railY + 0.54, 0.95, 0.67, 0.25, 0.24, 0xad623f)
              panel(u + 0.12, railY + 0.67, 1.08, 0.93, 0.42, 0xe3fdde, LEAVES + 1, l.leaves)
              panel(u + 0.15, railY + 0.78, 1.1, 0.82, 0.21, white, 52)
            }
          }
          panel(u, railY + 0.81, d, bay, 0.06, 0x343738)
          panel(u, railY, d, bay, 0.11, trim)
        } else {
          if (band && f > 0) panel(u, y, 0.02, bay, 0.15, accent)
          if (detail === 2 && canvas % 5 === 0) {
            box(u + bay * 0.59, y + 0.58, 0.01, 0.78, 0.45, 0.36, 0xd5cdbf, true)
            panel(u + bay * 0.59, y + 0.58, 0.375, 0.78, 0.45, white, AC)
          }
          if (detail === 2 && f > 0) {
            const winW = (code % 4 === 1 ? 0.48 : 0.61) * bay
            box(u + (bay - winW) * 0.5 - 0.04, y + h * 0.335, 0, winW + 0.08, 0.062, 0.105, 0xe4e0d8, true)
          }
        }
      }
    }
    if (detail === 2) {
      box(-0.046, 0.12, -0.04, 0.18, ends - 0.12, 0.19, accent, true)
      if (w > 7 && band) box(w * 0.5 - 0.08, 0.1, 0.005, 0.16, ends, 0.09, accent, true)
      if (w > 6 && j % 2 === 0) box(0.23, 0.12, 0.04, 0.08, ends - 0.13, 0.084, 0xe0ded8)
    }
  }
  if (!hip) {
    const triangles = T.ShapeUtils.triangulateShape(
      points.map(([x, z]) => new T.Vector2(x, z)),
      [],
    )
    for (const [a, b, c] of triangles) {
      const v = (i: number): XYZ => [points[i][0], ends + 0.13, points[i][1]]
      l.solid.quad(v(a), v(c), v(b), v(b), 0x79736c)
    }
  }
}

type Prop = {
  x: number
  z: number
  tx: number
  tz: number
  side: number
  road?: string
  kind: 'car' | 'lamp' | 'tree' | 'bench' | 'sign' | 'hedge' | 'sunshade' | 'garden' | 'bush'
}
function branch(b: Batch, a: XYZ, d: XYZ, r0: number, r1: number, color: number, n = 5, tile = 24) {
  const edge = (p: XYZ, r: number, i: number): XYZ => [
    p[0] + Math.cos((tau * i) / n) * r,
    p[1],
    p[2] + Math.sin((tau * i) / n) * r,
  ]
  for (let i = 0; i < n; i++)
    b.quad(
      edge(a, r0, i),
      edge(d, r1, i),
      edge(d, r1, i + 1),
      edge(a, r0, i + 1),
      color,
      tile,
      0.79 + 0.21 * (i % 2),
    )
}
function foliage(l: Layers, p: Prop, detail: number) {
  const { x, z } = p
  const r = random(hash(x, z))
  const tone = pick(r, [0xf5f6ba, 0xdeda91, 0xb3b278, 0xbddd9d, 0xc4c599])
  const species = Math.floor(r() * 4),
    shrub = p.kind === 'bush'
  const h = shrub ? 0.9 + 1.7 * r() : 5.4 + r() * 5.5
  const radius = h * (species === 3 ? 0.21 : 0.27) + r() * 0.85
  const trunk = pick(r, [0x574734, 0x635542, 0x47372a, 0x766853])
  const root: XYZ = [x, -0.06, z]
  const fork: XYZ = [x + 0.4 * r() - 0.2, h * (shrub ? 0.12 : 0.33), z + 0.34 * r() - 0.17]
  if (!shrub) {
    const knee: XYZ = [x + (r() - 0.5) * 0.22, 0.83, z + (r() - 0.5) * 0.24]
    const top: XYZ = [fork[0], fork[1] + 0.52, fork[2]]
    branch(l.solid, root, knee, h * 0.026, h * 0.019, trunk, detail ? 8 : 3, 51)
    branch(l.solid, knee, top, h * 0.019, h * 0.013, trunk, detail ? 8 : 3, 51)
    branch(l.solid, top, [x + 0.15, h * 0.69, z + 0.17], h * 0.013, h * 0.006, trunk, 5, 51)
  }
  const n = detail === 2 ? 11 : detail === 1 ? 5 : 2
  const blur = 1.58 * radius
  if (detail > 0)
    l.shade.quad(
      [x - blur, 0.045, z + blur],
      [x + blur, 0.045, z + blur],
      [x + blur, 0.045, z - blur],
      [x - blur, 0.045, z - blur],
      white,
      SHADOW,
    )
  for (let i = 0; i < n; i++) {
    const t = i * 2.39996 + r() * 0.55
    const y = h * ((shrub ? 0.22 : 0.51) + (0.35 * i) / n) + r() * h * 0.1
    const spread = radius * (1 - i / n) ** 0.57 * (0.62 + r() * 0.29)
    const x0 = x + Math.cos(t) * spread,
      z0 = z + Math.sin(t) * spread
    const elbow = r() * 0.78 + 0.33
    const mid: XYZ = [
      fork[0] + Math.cos(t + elbow) * spread * 0.66,
      y * (0.67 + r() * 0.16),
      fork[2] + Math.sin(t + elbow) * spread * 0.66,
    ]
    if (detail === 2 && !shrub) {
      const split: XYZ = [fork[0], fork[1] - 0.04 + 0.43 * r(), fork[2]]
      branch(l.solid, split, mid, 0.059, 0.043, trunk, 5, 51)
      branch(l.solid, mid, [x0, y, z0], 0.055, 0.013, trunk, 3)
    }
    const wide = radius * (0.61 + 0.35 * r()) * (detail === 2 ? 1 : detail === 1 ? 1.25 : 1.78)
    const tall = wide * (species === 3 ? 1.3 : 0.76)
    for (let m = 0; m < (detail === 2 ? 3 : 2); m++) {
      const phi = t + m * 1.53
      const cs = Math.cos(phi) * wide,
        sn = Math.sin(phi) * wide
      const s = (m === 2 ? 0.95 : 0.36) * tall,
        dy = m === 2 ? tall * 0.26 : tall
      const sx = -Math.sin(phi) * s,
        sz = Math.cos(phi) * s
      const tile = LEAVES + species + (i % 2) * 4
      l.leaves.quad(
        [x0 - cs - sx, y - dy, z0 - sn - sz],
        [x0 + cs - sx, y - dy, z0 + sn - sz],
        [x0 + cs + sx, y + dy, z0 + sn + sz],
        [x0 - cs + sx, y + dy, z0 - sn + sz],
        tone,
        tile,
        0.63 + (0.63 * i) / n,
      )
    }
  }
}
function streetProp(l: Layers, p: Prop, detail: number) {
  const { x, z, tx, tz, side } = p
  const r = random(hash(x, z))
  if (p.kind === 'tree' || p.kind === 'bush') {
    foliage(l, p, detail)
    return
  }
  if (detail === 0) return
  const { box, at, panel } = facade(l.solid, x, z, tx * side, tz * side)
  const steel = 0x4c5050,
    wood = 0xa46f43
  if (p.kind === 'car') {
    const paint = pick(r, [0xe5e6dd, 0xf2efe5, 0x1e3443, 0x425360, 0x54282c, 0xa6aeb2, 0x3d4041, 0xe9e4d7])
    const h = 1.4 + r() * 0.18,
      roofback = -0.9 - r() * 0.35
    const cross = (x: number, y: number, w: number) => [at(x, y, -w), at(x, y, w)]
    const rows = [
      cross(-2.16, 0.33, 0.81),
      cross(-2.11, 0.84, 0.86),
      cross(-1.73, 0.91, 0.85),
      cross(roofback, h - 0.04, 0.66),
      cross(-0.28, h, 0.67),
      cross(0.52, h - 0.03, 0.66),
      cross(1.34, 0.86, 0.82),
      cross(2.03, 0.77, 0.834),
      cross(2.16, 0.6, 0.847),
      cross(2.12, 0.33, 0.824),
    ]
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = rows[i - 1],
        [c, d] = rows[i]
      if (i === 3 || i === 6) l.glass.quad(a, b, d, c, 0x262f38)
      else l.solid.quad(a, b, d, c, paint)
    }
    box(-2.105, 0.236, -0.82, 4.19, 0.185, 1.64, 0x252527)
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1
      const v = rows.map((a) => a[i])
      l.solid.quad(v[0], v[9], v[8], v[1], paint)
      l.solid.quad(v[1], v[8], v[7], v[2], paint)
      l.solid.quad(v[7], v[6], v[2], v[2], paint)
      l.glass.quad(v[2], v[6], v[5], v[3], 0x26323b)
      l.solid.quad(v[3], v[4], v[5], v[5], paint)
      l.solid.quad(
        at(-0.22, 0.877, s * 0.85),
        at(-0.093, 0.877, s * 0.85),
        at(-0.094, h, s * 0.684),
        at(-0.18, h, s * 0.684),
        0x1b1e1f,
      )
      l.solid.quad(v[2], at(-1.37, 0.914, s * 0.851), at(roofback + 0.19, h - 0.049, s * 0.67), v[3], paint)
      box(1.01, 0.866, s * 0.86 - 0.1, 0.17, 0.125, 0.2, paint)
      box(-2.172, 0.67, s * 0.65 - 0.181, 0.095, 0.125, 0.362, 0xb5161e)
      box(2.062, 0.565, s * 0.647 - 0.157, 0.128, 0.124, 0.314, 0xfff7d6)
      const steps = detail === 2 ? 14 : 8
      for (const axle of [-1.36, 1.4]) {
        const ring = (j: number, radius: number, d: number) =>
          at(axle + Math.cos((tau * j) / steps) * radius, 0.315 + Math.sin((tau * j) / steps) * radius, s * d)
        for (let j = 0; j < steps; j++) {
          l.solid.quad(
            ring(j, 0.333, 0.91),
            ring(j + 1, 0.333, 0.91),
            ring(j + 1, 0.333, 0.742),
            ring(j, 0.333, 0.742),
            0x17191a,
          )
          l.solid.quad(
            ring(j, 0.333, 0.91),
            ring(j + 1, 0.333, 0.91),
            ring(j + 1, 0.211, 0.909),
            ring(j, 0.211, 0.909),
            0x191c1d,
          )
          l.solid.quad(
            ring(j, 0.211, 0.909),
            ring(j + 1, 0.211, 0.909),
            ring(j + 1, 0, 0.91),
            ring(j, 0, 0.91),
            j % 2 === 0 ? 0xb7babb : 0x52575a,
          )
        }
      }
    }
    box(-2.164, 0.477, -0.258, 0.055, 0.132, 0.516, 0xe8e3d3)
    box(2.125, 0.339, -0.515, 0.049, 0.213, 1.03, 0x171b1d)
    l.shade.quad(
      at(-3.2, 0.026, 1.85),
      at(3.2, 0.026, 1.85),
      at(3.2, 0.026, -1.85),
      at(-3.2, 0.026, -1.85),
      white,
      SHADOW,
    )
  } else if (p.kind === 'lamp') {
    branch(l.solid, at(0, 0.04, 0), at(0, 6.65, 0), 0.086, 0.056, steel, 6)
    branch(l.solid, at(0, -0.12, 0), at(0, 0.7, 0), 0.16, 0.113, 0x343634)
    if (detail === 2) {
      box(-0.19, -0.083, -0.19, 0.38, 0.234, 0.38, 0x414142)
      l.shade.quad(
        at(-0.8, 0.124, 0.8),
        at(0.8, 0.124, 0.8),
        at(0.8, 0.124, -0.8),
        at(-0.8, 0.124, -0.8),
        white,
        SHADOW,
      )
    }
    branch(l.solid, at(0, 6.35, 0), at(0, 6.92, 0.93), 0.063, 0.046, steel, 5)
    box(-0.147, 6.866, 0.82, 0.294, 0.12, 0.89, steel)
    box(-0.126, 6.845, 1.02, 0.25, 0.027, 0.57, 0xfff2cb)
    if (detail === 2) {
      if (p.road?.includes('Karadeniz Caddesi') && r() < 0.26) {
        const facing = tx < 0 ? -1 : 1
        const bracket = facade(l.solid, x, z, tz * facing, -tx * facing)
        bracket.box(-1.35, 5.35, -0.025, 1.44, 0.043, 0.045, steel)
        bracket.panel(-1.27, 4.56, 0, 1.21, 0.79, white, 48)
      }
      box(-0.066, 0.76, -0.061, 0.135, 0.22, 0.12, 0xc99d3b)
      branch(l.solid, at(0, 3.1, 0), at(0, 3.24, 0), 0.09, 0.09, 0xbcbaba)
    }
  } else if (p.kind === 'bench') {
    for (const u of [-0.73, 0.73]) {
      box(u, 0.06, -0.18, 0.072, 0.48, 0.083, steel)
      box(u, 0.06, 0.17, 0.072, 0.48, 0.083, steel)
      box(u, 0.42, -0.225, 0.072, 0.53, 0.074, steel)
      box(u, 0.42, -0.225, 0.072, 0.081, 0.53, steel)
    }
    for (let i = 0; i < 4; i++) {
      box(-0.92, 0.5, -0.166 + i * 0.12, 1.84, 0.052, 0.103, wood)
      if (i < 3) box(-0.92, 0.612 + i * 0.123, -0.215, 1.84, 0.115, 0.053, wood)
    }
    box(1.32, 0.085, -0.21, 0.43, 0.83, 0.42, steel)
    box(1.31, 0.92, -0.22, 0.45, 0.07, 0.44, 0x202c2b)
  } else if (p.kind === 'sign') {
    branch(l.solid, at(0, 0.08, 0), at(0, 3.0, 0), 0.047, 0.044, 0xbab8ab)
    box(-0.78, 2.26, 0.035, 1.56, 0.74, 0.055, 0x838b8d)
    panel(
      -0.779,
      2.265,
      0.096,
      1.558,
      0.73,
      white,
      p.road?.includes('Doğu Karadeniz') ? 49 : p.road?.includes('Batı Karadeniz') ? 50 : SIGN,
    )
  } else if (p.kind === 'garden') {
    const wall = pick(r, [0xbcb6a9, 0xcfcbc2, 0x998675])
    box(-3, -0.08, 0, 6, 0.59, 0.26, wall)
    box(-3, 0.5, -0.06, 6, 0.064, 0.38, 0xe9decb)
    panel(-3, 0.55, 0.17, 6, 0.81, white, RAIL, l.cutout)
    for (let j = 0; j < 3; j++) {
      box(-3 + j * 3, 0, -0.04, 0.31, 1.41, 0.32, wall)
      box(-3.06 + j * 3, 1.41, -0.095, 0.42, 0.069, 0.42, 0xede7dc)
    }
  } else if (p.kind === 'hedge') {
    box(-1.45, -0.15, -0.47, 2.9, 0.72, 0.94, 0xb8ac97)
    box(-1.5, 0.52, -0.51, 3, 0.093, 1.02, 0xede4d6)
    for (let j = 0; j < 5; j++) {
      const u = -1.8 + j * 0.59
      panel(u, 0.45, 0.22, 1.32, 1.13 + r() * 0.46, 0xcbda90, LEAVES + (j % 3), l.leaves)
      panel(u, 0.52, 0.02, 1.43, 1.21 + r() * 0.39, 0xdfdc92, LEAVES + 4 + (j % 3), l.leaves)
    }
  } else if (p.kind === 'sunshade') {
    const color = pick(r, [0xd69648, 0x386e9d, 0xcc6149, 0x31978f])
    branch(l.solid, at(0, -0.6, 0), at(0, 2.42, 0), 0.044, 0.038, 0xccbd9d)
    const point = (i: number, y: number) =>
      at(Math.sin((i * tau) / 10) * 1.57, y, Math.cos((i * tau) / 10) * 1.57)
    for (let j = 0; j < 10; j++) {
      const dye = j % 2 === 0 ? color : 0xfff1d3
      l.solid.quad(point(j, 1.9), point(j + 1, 1.9), at(0, 2.47, 0), at(0, 2.47, 0), dye)
      l.solid.quad(point(j, 1.77), point(j + 1, 1.77), point(j + 1, 1.9), point(j, 1.9), dye)
    }
    for (const u of [-1.09, 0.29]) {
      box(u, 0.22, -1, 0.68, 0.18, 2, 0xf6e6c9)
      box(u, 0.35, -0.95, 0.68, 0.35, 0.3, color)
    }
  }
}

const CELL = 96
const id = (x: number, z: number) => x * 65536 + z
type Tile = { i: number; j: number; props: Prop[]; buildings: House[]; lod: number; group?: T.Group }
type Segment = { x: number; z: number; dx: number; dz: number; inv: number; clearance: number }
type Footprint = { x: number; z: number; r: number }
function district(world: World) {
  const obstacles: House[] = []
  const tiles = new Map<number, Tile>()
  function tile(x: number, z: number) {
    const i = Math.floor(x / CELL),
      j = Math.floor(z / CELL),
      k = id(i, j)
    let t = tiles.get(k)
    if (!t) {
      t = { i, j, props: [], buildings: [], lod: -1 }
      tiles.set(k, t)
    }
    return t
  }
  const coast = world.coast
  const coastGrid = new Map<number, number>()
  for (let n = 1; n < coast.length; n++) {
    const [x, z] = coast[n - 1],
      [x2, z2] = coast[n],
      count = Math.max(1, Math.ceil(Math.abs(x - x2)))
    for (let i = 0; i <= count; i++) {
      const k = Math.round(x + ((x2 - x) * i) / count)
      coastGrid.set(k, Math.max(coastGrid.get(k) ?? -Infinity, z + ((z2 - z) * i) / count))
    }
  }
  const inland = (x: number, z: number) => z - (coastGrid.get(Math.round(x)) ?? -1e5)
  const streets = new Map<number, Segment[]>()
  const footprints = new Map<number, Footprint[]>()
  function index<T>(collection: Map<number, T[]>, v: T, x: number, z: number, u: number, w: number) {
    for (let i = Math.floor(x / 32); i <= Math.floor(u / 32); i++)
      for (let j = Math.floor(z / 32); j <= Math.floor(w / 32); j++) {
        const k = id(i, j)
        if (!collection.has(k)) collection.set(k, [])
        collection.get(k)!.push(v)
      }
  }
  const near = (x: number, z: number) => id(Math.floor(x / 32), Math.floor(z / 32))
  const clear = (x: number, z: number, r: number) => {
    for (const s of streets.get(near(x, z)) ?? []) {
      const ax = x - s.x,
        az = z - s.z
      const t = Math.min(1, Math.max(0, (ax * s.dx + az * s.dz) * s.inv))
      if ((ax - s.dx * t) ** 2 + (az - s.dz * t) ** 2 < (s.clearance + r) ** 2) return false
    }
    return true
  }
  const empty = (x: number, z: number, r: number) =>
    !(footprints.get(near(x, z)) ?? []).some((b) => (b.x - x) ** 2 + (b.z - z) ** 2 < (r + b.r) ** 2)
  for (const road of world.roads) {
    for (let n = 1; n < road.points.length; n++) {
      const [x, z] = road.points[n - 1],
        [u, w] = road.points[n],
        dx = u - x,
        dz = w - z
      if (dx * dx + dz * dz < 0.001) continue
      const segment = { x, z, dx, dz, inv: 1 / (dx * dx + dz * dz), clearance: road.width / 2 }
      const margin = 19 + segment.clearance
      index(
        streets,
        segment,
        Math.min(x, u) - margin,
        Math.min(z, w) - margin,
        Math.max(x, u) + margin,
        Math.max(z, w) + margin,
      )
    }
  }
  function addBuilding(b: House) {
    const n = b.points.length
    if (n < 3 || b.height <= 0) return
    const x = b.points.reduce((s, p) => s + p[0], 0) / n,
      z = b.points.reduce((s, p) => s + p[1], 0) / n
    const r = Math.max(...b.points.map(([u, v]) => Math.hypot(u - x, v - z)))
    if (!Number.isFinite(r)) return
    const span = r + 16
    index(footprints, { x, z, r }, x - span, z - span, x + span, z + span)
    tile(x, z).buildings.push(b)
  }
  for (const house of world.buildings) addBuilding(house)
  // Roadside identity signs are indicative, independent of geographic source data.
  const entry = world.spawn
  const sx = Math.sin(entry.yaw),
    sz = Math.cos(entry.yaw)
  const xEntry = entry.x - sx * 8 + sz * 7.25,
    zEntry = entry.z - sz * 8 - sx * 7.25
  const trees = new Map<number, Footprint[]>()
  for (const road of world.roads) {
    const isCoastal = road.name.includes('Karadeniz Caddesi')
    const main = road.kind === 'primary' || road.kind === 'secondary'
    if (road.kind.startsWith('trunk') || road.kind.endsWith('_link')) continue
    const r = random(hash(...road.points[0]))
    for (const side of [-1, 1]) {
      let k = 0,
        next = 5 + 9 * r()
      for (let n = 1; n < road.points.length; n++) {
        const [x, z] = road.points[n - 1],
          [x2, z2] = road.points[n],
          len = Math.hypot(x2 - x, z2 - z)
        if (len < 0.05) continue
        const tx = (x2 - x) / len,
          tz = (z2 - z) / len
        const seaward = isCoastal && tx * side < 0
        while (next < len) {
          const ux = x + tx * next,
            uz = z + tz * next
          const at = (v: number, delta = 0): Point => [
            ux - tz * side * (v + road.width * 0.5) + tx * delta,
            uz + tx * side * (v + road.width * 0.5) + tz * delta,
          ]
          const prop = (kind: Prop['kind'], v: number, delta = 0, check = 0.6) => {
            const [a, b] = at(v, delta)
            if (kind === 'lamp' && Math.hypot(a - world.spawn.x, b - world.spawn.z) < 9) return
            if (kind === 'sign' && Math.hypot(a - world.spawn.x, b - world.spawn.z) < 27) return
            if (inland(a, b) < 24 || !clear(a, b, check) || !empty(a, b, 0.15)) return
            if (kind === 'tree') {
              if (Math.hypot(a - xEntry, b - zEntry) < 4.2) return
              if (trees.get(near(a, b))?.some((t) => (a - t.x) ** 2 + (b - t.z) ** 2 < 19)) return
              index(trees, { x: a, z: b, r: 4 }, a - 5, b - 5, a + 5, b + 5)
            }
            if (
              kind === 'car' ||
              kind === 'lamp' ||
              kind === 'tree' ||
              kind === 'garden' ||
              kind === 'hedge' ||
              kind === 'bench'
            ) {
              const length =
                kind === 'car'
                  ? 2.12
                  : kind === 'bench'
                    ? 0.93
                    : kind === 'garden'
                      ? 3
                      : kind === 'hedge'
                        ? 1.46
                        : 0.11
              const width = kind === 'car' ? 0.895 : kind === 'bench' ? 0.24 : kind === 'hedge' ? 0.5 : 0.117
              const origin = v + (kind === 'garden' ? -0.14 : 0)
              const points: Point[] = [
                at(origin - width, delta - length),
                at(origin - width, delta + length),
                at(origin + width, delta + length),
                at(origin + width, delta - length),
              ]
              obstacles.push({ points, height: 1.5, kind: 'prop' })
            }
            tile(a, b).props.push({ x: a, z: b, tx, tz, side: -side, kind, road: road.name })
          }
          const post = main ? 1.13 : 0.78
          if ((k % 2 === 0 && main) || (k % 3 === 0 && side === 1)) {
            prop('lamp', post)
          } else if (k % 6 === 1 && main) prop('sign', post)
          if (seaward) {
            prop('tree', 2.98, 4)
            prop('tree', 8 + r() * 4, -2.3)
            prop('bench', 3.15, -2.8)
            prop('hedge', 3.6, 1.8)
            for (let j = 0; j < 4; j++) prop('bush', 5 + r() * 9, j * 3 - 6, 2.65)
            if (k % 2 === 0) {
              for (let j = 0; j < 4; j++) {
                const dist = 4 * j - 4
                // Place parasols on the sand, never behind the apartment row.
                let depth = 22
                while (depth < 170 && inland(...at(depth, dist)) > 42) depth += 3
                if (depth < 170) prop('sunshade', depth + 6 * (j % 2), dist)
              }
            }
          } else {
            if (r() < 0.75) prop('tree', main ? 3.25 : 2.24, 3)
            const bush = r() < 0.5
            const v = r()
            if (v < 0.36 && empty(...at(main ? 4.65 : 3.3, -2), 2.3)) prop('car', main ? 4.65 : 3.3, -2, 2.36)
            else if (v < 0.74) {
              prop('garden', 4.9, -1.5, 3.15)
              if (bush) prop('bush', 6.2, -3)
            } else prop('hedge', main ? 3.4 : 2.3, -3, 1.65)
          }
          next += main ? 16 : 18
          k++
        }
        next -= len
      }
    }
  }
  const x = xEntry,
    z = zEntry
  if (clear(x, z, 0.8)) {
    tile(x, z).props.push({ x, z, tx: sz, tz: -sx, kind: 'sign', side: 1 })
    obstacles.push({
      points: [
        [x - 0.05, z - 0.05],
        [x + 0.05, z - 0.05],
        [x + 0.05, z + 0.05],
        [x - 0.05, z + 0.05],
      ],
      height: 3,
      kind: 'prop',
    })
  }
  return { tiles, obstacles }
}

export function createCity(scene: T.Scene, world: World) {
  const { tiles, obstacles } = district(world),
    map = atlas()
  const common = { map, vertexColors: true, side: T.DoubleSide }
  const solid = new T.MeshStandardMaterial({ ...common, roughness: 0.86 })
  const glass = new T.MeshStandardMaterial({ ...common, roughness: 0.18, metalness: 0.52 })
  const cutout = new T.MeshLambertMaterial({ ...common, alphaTest: 0.42 })
  const leaves = new T.MeshLambertMaterial({ ...common, alphaTest: 0.45 })
  const shade = new T.MeshBasicMaterial({
    ...common,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  const active = new Set<Tile>()
  function remove(t: Tile) {
    if (!t.group) return
    scene.remove(t.group)
    for (const child of t.group.children) (child as T.Mesh).geometry.dispose()
    t.group = undefined
    t.lod = -1
    active.delete(t)
  }
  function build(t: Tile, detail: number) {
    remove(t)
    const g = new T.Group()
    g.name = 'Yalı ' + t.i + '/' + t.j
    const l: Layers = {
      solid: new Batch(),
      glass: new Batch(),
      cutout: new Batch(),
      leaves: new Batch(),
      shade: new Batch(),
    }
    for (const b of t.buildings) buildHouse(l, b, detail)
    for (const p of t.props) streetProp(l, p, detail)
    l.solid.mesh(solid, g, detail === 2)
    l.glass.mesh(glass, g, false)
    l.cutout.mesh(cutout, g, false)
    l.leaves.mesh(leaves, g, detail === 2)
    l.shade.mesh(shade, g, false)
    t.lod = detail
    t.group = g
    scene.add(g)
    active.add(t)
  }
  let lastX = Infinity,
    lastZ = Infinity
  const queue: { tile: Tile; level: number; distance: number }[] = []
  function update(x: number, z: number) {
    if (Math.hypot(lastX - x, lastZ - z) > 9) {
      queue.length = 0
      lastX = x
      lastZ = z
      const dist = (t: Tile) => Math.hypot((t.i + 0.5) * CELL - x, (t.j + 0.5) * CELL - z)
      for (const t of active) if (dist(t) > 560) remove(t)
      for (let i = Math.floor(x / CELL) - 6; i <= Math.floor(x / CELL) + 6; i++)
        for (let j = Math.floor(z / CELL) - 6; j <= Math.floor(z / CELL) + 6; j++) {
          const t = tiles.get(id(i, j))
          if (!t) continue
          const d = dist(t)
          if (d > 510) continue
          const detail = d < 146 + (t.lod === 2 ? 24 : 0) ? 2 : d < 284 + (t.lod >= 1 ? 24 : 0) ? 1 : 0
          if (detail !== t.lod) queue.push({ tile: t, level: detail, distance: d })
        }
      queue.sort((a, b) => b.distance - a.distance)
    }
    const start = performance.now()
    while (queue.length) {
      const { tile: t, level } = queue.pop()!
      build(t, level)
      if (performance.now() - start > 2) break
    }
  }
  update(world.spawn.x, world.spawn.z)
  while (queue.length) {
    const item = queue.pop()!
    build(item.tile, item.level)
  }
  return { update, obstacles }
}
