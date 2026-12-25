import * as T from 'three'
import { facades } from './city-profiles'
import { wallClearance, type StreetSegment as Segment } from './city-siting'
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
const LEAVES = 32,
  RAIL = 25,
  AC = 26,
  SHADOW = 27,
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
  for (let id = 0; id < 59; id++) {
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
    } else if (
      id === 16 ||
      id === 17 ||
      id === 20 ||
      id === 21 ||
      id === 22 ||
      id === 23 ||
      (id >= 40 && id <= 47)
    ) {
      // Floor-to-ceiling glass. Separate specular mesh means reflections move with the camera.
      const foyer = id === 17,
        retail = id === 21,
        clear = id === 20
      fill(grad(0, 256, '#0f151b', '#30414e', '#44585f', '#202b30', '#11181b'))
      if (foyer) {
        fill('#111920')
        fill(grad(0, 256, '#151f23', '#52585b', '#212527'), 18, 16, 219, 227)
        fill('#d3d1c3', 12, 0, 7, 256)
        fill('#cccab9', 237, 0, 6, 256)
        fill('#cbc5b9', 125, 16, 5, 220)
        fill('#8d8371', 18, 45, 219, 6)
        fill('#ded5ba', 108, 116, 4, 53)
        fill('#ded5ba', 141, 116, 4, 53)
        fill('#726c62', 19, 222, 218, 24)
      } else if (id === 23) {
        fill('#efe6d7')
        for (let i = 0; i < 3; i++) {
          const x = 43 + i * 85
          c.beginPath()
          c.moveTo(x - 29, 229)
          c.lineTo(x - 29, 89)
          c.quadraticCurveTo(x - 28, 53, x, 29)
          c.quadraticCurveTo(x + 28, 53, x + 29, 89)
          c.lineTo(x + 29, 229)
          c.closePath()
          c.fillStyle = '#38404b'
          c.fill()
          c.strokeStyle = '#ac956c'
          c.lineWidth = 5
          c.stroke()
          for (let j = 0; j < 5; j++) fill('#9d9f93', x - 27, 91 + j * 24, 54, 2)
          fill('#b4aea5', x, 33, 2, 192)
        }
      } else if (retail) {
        fill(grad(0, 256, '#25323a', '#3f5359', '#3a464a', '#202527'))
        // Muted silhouettes and sky reflections break up an otherwise flat frontage.
        for (let n = 0; n < 6; n++) {
          const top = 95 + r() * 32
          fill('#a5a99d26', n * 44, top, 42, 186 - top)
          for (let k = 0; k < 3; k++) fill('#28343b50', n * 44 + 4, top + 5 + k * 17, 18, 11)
        }
        fill(grad(50, 178, '#b8d4e245', '#97b5be29', '#1323293b', '#eee3c542'), 0, 50, 256, 178)
        for (let j = 0; j < 10; j++)
          fill('rgba(244,220,175,.34)', 18 + r() * 215, 39 + r() * 13, 3 + r() * 16, 3)
        for (let j = 0; j <= 3; j++) fill('#252729', j * 84, 0, 4, 256)
        fill('#ae9f8d', 0, 240, 256, 4)
        fill('#1c1f21', 0, 39, 256, 7)
      } else if (clear) {
        fill(grad(0, 256, '#436276', '#82999e', '#4d686e', '#3c5256'))
        for (let i = 0; i < 3; i++) fill('#4b5255', i * 84, 0, 2, 256)
      } else {
        const light = id === 40 || id === 45
        fill(grad(0, 256, '#23323c', light ? '#a2b8c5' : '#697f8b', '#7f9199', '#384e56', '#363f47'))
        // Reflected roofline and separate curtain folds behind the glazing.
        for (let k = 0; k < 7; k++) {
          const top = 100 + r() * 45
          fill('#19222e34', 42 * k, top, 42, 256 - top)
          for (let j = 0; j < 4; j++) fill('#b4c1c329', 42 * k + 6, top + 10 + j * 19, 16, 9)
        }
        const curtain = id === 16 ? 34 : id === 22 ? 120 : 15 + ((id * 37) % 107)
        for (let i = 0; i < curtain; i += 2) {
          const a = 0.34 + r() * 0.54
          fill('rgba(235,233,219,' + a + ')', i, 6, 2, 250)
          fill('rgba(236,231,215,' + a + ')', 254 - i, 6, 2, 250)
        }
        if (id === 41 || id === 47 || id === 43) {
          const length = id === 41 ? 145 : id === 47 ? 213 : 79
          fill('#c5c1b5', 0, 0, 256, length)
          for (let k = 0; k < length; k += 6) fill('#837d72', 0, k, 256, 1)
        }
        const divisions = id % 2 === 0 ? 2 : 3
        for (let i = 0; i <= divisions; i++) {
          fill('#2f353c', (i * 250) / divisions, 0, 6, 256)
          fill('#dbdcd5', (i * 250) / divisions, 0, 2, 256)
        }
        fill('#24282d', 0, 248, 256, 8)
      }
      if (id !== 23) {
        fill(grad(0, 71, '#00000060', '#00000000'), 0, 0, 256, 71)
        fill(grad(170, 86, '#00000000', '#11192138'), 0, 170, 256, 86)
      }
    } else if (id === 18 || id === 19 || id === 30 || id === 31) {
      const wood = id === 18,
        brick = id === 19
      fill(wood ? '#9a7050' : brick ? '#655d52' : id === 30 ? '#f1f0eb' : '#33373b')
      if (wood) {
        for (let i = 0; i < 150; i++) fill('rgba(41,21,9,' + r() * 0.27 + ')', r() * 256, 0, r() * 5, 256)
        for (let i = 0; i < 10; i++) {
          fill('#443432', 26 * i, 0, 3, 256)
          fill('#caa185', 26 * i + 3, 0, 1, 256)
        }
      } else if (brick) {
        for (let y = 0; y < 16; y++) {
          let x = -r() * 85
          while (x < 256) {
            const w = 15 + r() * 61
            fill(pick(r, ['#858075', '#77726a', '#918c7e', '#a29e94', '#827f77']), x, y * 16, w, 15)
            fill('#fff8d321', x, y * 16, w, 2)
            x += w + 1
          }
        }
      } else {
        for (let j = 0; j < 16; j++) fill('#25150915', 0, j * 16, 256, 2)
      }
      fill(grad(0, 256, '#30271784', '#4737240a', '#47372400', '#352e2624'))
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
    } else if (id === ROOF) {
      fill('#b17759')
      for (let j = 0; j < 12; j++) {
        fill('#634737', 0, j * 22, 256, 3)
        for (let i = 0; i < 15; i++) {
          fill('#f8c89388', i * 18, j * 22 + 4, 4, 17)
          fill('#49261866', i * 18 + 6, j * 22 + 4, 5, 17)
        }
      }
    } else if (id === 53 || id === 54) {
      // PVC clapboards and rolling shutters.
      fill(grad(0, 256, '#b9b5af', '#faf8f6', '#ffffff', '#ebe9e7', '#c2bfba'))
      const step = id === 53 ? 12 : 7
      for (let y = 0; y < 256; y += step) {
        fill('#281e193f', 0, y, 256, 1.5)
        fill('#ffffffe3', 0, y + 2, 256, 1.1)
      }
      for (let k = 0; k < 32; k++) fill('#35241d07', r() * 256, 0, r() * 7, 12 + r() * 244)
    } else if (id === 55) {
      // Weathered pavers with pale joints and darker damp edges.
      fill('#685e56')
      for (let row = 0; row < 10; row++) {
        for (let col = -1; col < 6; col++) {
          const x = (col + (row % 2) * 0.5) * 51.2,
            y = row * 25.6
          fill(pick(r, ['#b0a8a3', '#aea7a0', '#b3aaa1', '#a49993', '#b8b0a8']), x + 0.6, y + 0.5, 50.2, 24.5)
          fill('#ffffff5c', x + 1, y + 1, 50, 1)
        }
      }
      for (let n = 0; n < 5600; n++)
        fill(r() < 0.5 ? '#281d1830' : '#eae7be35', r() * 256, r() * 256, 1.3, 1.3)
      fill(grad(0, 256, '#312f2a4c', '#312d2411', '#31291500'))
    } else if (id === 56) {
      // Pale PVC folding terrace panes. Thin jambs contrast with dark interior.
      fill(grad(0, 256, '#7c8789', '#b2c3ca', '#9dacae', '#566369', '#344049'))
      for (let j = 0; j < 4; j++) {
        const x = j * 64
        fill('#1e292e42', x, 105 + j * 5, 64, 157)
        for (let v = 0; v < 18; v++)
          fill('rgba(233,228,219,' + (r() * 0.36 + 0.08) + ')', x + v * 3.5, 5, 2.9, 246)
        fill('#4f5759', x, 0, 6, 256)
        fill('#efece4', x + 1, 0, 4, 256)
      }
      fill('#444442', 0, 48, 256, 8)
      fill('#fff9ef', 0, 49, 256, 5)
      fill('#f5f0e9', 0, 243, 256, 9)
      fill(grad(0, 32, '#120b0640', '#120b0600'), 0, 0, 256, 32)
    } else if (id === 57) {
      fill(grad(0, 256, '#aaa59e', '#f5f0ea', '#fffcfa', '#e4e0dc'))
      for (let n = 0; n < 37; n++) fill('#4b342009', r() * 256, 0, 1 + r() * 9, r() * 245)
      for (let n = 0; n < 4800; n++)
        fill(r() < 0.6 ? '#2c201318' : '#fffbea37', r() * 256, r() * 256, 1.25, 1.25)
    } else if (id === 58) {
      fill(grad(0, 256, '#896b5e', '#bb7460', '#c7806d', '#b7725c', '#9b5a49'))
      for (let k = 0; k < 7300; k++) {
        fill(r() < 0.5 ? '#d1a18928' : '#52271a22', r() * 256, r() * 256, r() * 2, 1 + r() * 4)
      }
      for (let i = 0; i < 16; i++) {
        const theta = r() * tau
        for (let k = 0; k < 65; k++) {
          fill(
            '#dfcab088',
            76 + Math.cos(theta) * 23 + r() * 14,
            180 + Math.sin(theta) * 36 + r() * 16,
            1 + r() * 2,
            1 + r() * 4,
          )
        }
      }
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
    } else if (id >= LEAVES && id < 40) {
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

type Layers = {
  labels: Batch
  atlas: SignAtlas
  solid: Batch
  glass: Batch
  cutout: Batch
  leaves: Batch
  shade: Batch
}
const white = 0xffffff
// A frame along one footprint edge. Local +z points towards the street.
function facade(
  batch: Batch,
  x: number,
  z: number,
  tx: number,
  tz: number,
  room = Infinity,
  span = Infinity,
) {
  // Compress anything projecting from the wall when the pavement is narrow.
  // Leave the first 22 cm intact so glazing and its trims never z-fight.
  const extension = Math.min(1, Math.max(0, (room - 0.22) / 1.34))
  const at = (u: number, y: number, d: number): XYZ => {
    if (room < 1.56) {
      u = Math.max(-0.055, Math.min(span + 0.055, u))
      d = d > 0.22 ? 0.22 + (d - 0.22) * extension : d
      if (room < 0.22) d *= room / 0.22
    }
    return [x + u * tx - d * tz, y, z + u * tz + d * tx]
  }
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
type Place = World['places'][number]
type Placard = {
  text: string
  retail: boolean
  index: number
  background: string
  ink: string
  point?: Point
}
type Frontage = {
  house: House
  face: number
  labels: Placard[]
  coastal: boolean
  boulevard: number[]
  clearance: number[]
}
type SignAtlas = {
  roads: Map<string, Placard>
  labels: Map<number, Placard[]>
  texture: T.CanvasTexture
  columns: number
  rows: number
}
const commercial = new Set([
  'supermarket',
  'pharmacy',
  'fast_food',
  'restaurant',
  'cafe',
  'garden_centre',
  'bakery',
  'convenience',
  'hotel',
  'commercial',
  'butcher',
  'hairdresser',
  'clothes',
  'greengrocer',
  'department_store',
  'ice_cream',
  'florist',
  'optician',
  'bank',
  'hardware',
  'kiosk',
  'bar',
  'pub',
  'chemist',
])
function namedSigns(world: World): SignAtlas {
  // A geocoded point alone does not determine which property it occupies.
  // Only records that the GIS import assigned to this footprint may be labelled.
  const records = new Map<number, Place[]>(),
    labels = new Map<number, Placard[]>()
  for (const p of world.places ?? []) {
    if (p.approximate || p.buildingId == null || !p.name?.trim() || !p.source?.startsWith('osm:')) continue
    if (!records.has(p.buildingId)) records.set(p.buildingId, [])
    records.get(p.buildingId)!.push(p)
  }
  const all: Placard[] = []
  for (const b of world.buildings) {
    if (b.id == null) continue
    const signs: Placard[] = []
    function add(text: string, kind: string, point?: Point) {
      const label = text.trim().toLocaleUpperCase('tr-TR')
      if (!label || signs.some((s) => s.text === label)) return
      const retail = commercial.has(kind) || label.includes('MERKEZ OFİS')
      const [background, ink] =
        kind === 'pharmacy'
          ? ['#fff9ed', '#bf2426']
          : label === 'A101'
            ? ['#158797', '#f6f9e7']
            : label === 'ŞOK'
              ? ['#edd14a', '#a12c2a']
              : label.startsWith('HAKMAR')
                ? ['#145344', '#f7f5e6']
                : label.includes('MERKEZ OFİS')
                  ? ['#aa2727', '#fff9f1']
                  : retail
                    ? ['#303b41', '#fff6e5']
                    : ['#363639', '#e7d7b7']
      const labelInfo = { text: label, retail, index: all.length, background, ink, point }
      all.push(labelInfo)
      signs.push(labelInfo)
    }
    for (const p of records.get(b.id) ?? []) add(p.name, p.kind, [p.x, p.z])
    if (!signs.length && b.id > 0 && b.name) add(b.name, b.kind ?? 'building')
    if (!signs.length && b.addresses?.length === 1 && b.addresses[0].includes('No:'))
      add(b.addresses[0], 'address')
    if (signs.length) labels.set(b.id, signs)
  }
  const roads = new Map<string, Placard>()
  for (const { name } of world.roads) {
    if (!name || roads.has(name)) continue
    const item = {
      text: name.toLocaleUpperCase('tr-TR'),
      retail: false,
      index: all.length,
      background: '#15536a',
      ink: '#f9f9ef',
    }
    roads.set(name, item)
    all.push(item)
  }
  const columns = 4,
    rows = Math.max(1, Math.ceil(all.length / columns))
  const canvas = document.createElement('canvas')
  canvas.width = 2048
  const h = Math.min(92, Math.floor(4096 / rows))
  canvas.height = rows * h
  const c = canvas.getContext('2d')!
  for (const { text, index, background, ink } of all) {
    c.save()
    c.translate((index % columns) * 512, Math.floor(index / columns) * h)
    c.fillStyle = background
    c.fillRect(0, 0, 512, h)
    c.strokeStyle = '#eee5ce60'
    c.lineWidth = 1.8
    c.strokeRect(7, 7, 498, h - 14)
    c.font = 'bold ' + Math.round(h * 0.62) + 'px Arial'
    c.fillStyle = ink
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, 256, h * 0.53, 468)
    c.restore()
  }
  const texture = new T.CanvasTexture(canvas)
  texture.anisotropy = 8
  texture.colorSpace = T.SRGBColorSpace
  return { roads, labels, texture, columns, rows }
}
// Choose a plausible entrance on a real footprint by the street-facing normal,
// access distance and edge length. The doorway itself is not a surveyed point.
function frontage(house: House, roads: Segment[], signs: SignAtlas, coastal: boolean): Frontage {
  const ring = house.points
  const area = ring.reduce(
    (s, [x, z], i) => s + x * ring[(i + 1) % ring.length][1] - z * ring[(i + 1) % ring.length][0],
    0,
  )
  const points = area > 0 ? [...ring].reverse() : ring
  const boulevard: number[] = []
  let face = 0,
    best = Infinity
  for (let i = 0; i < points.length; i++) {
    const [x, z] = points[i],
      [u, w] = points[(i + 1) % points.length]
    const length = Math.hypot(u - x, w - z)
    if (length < 1.8) continue
    const mx = (x + u) * 0.5,
      mz = (z + w) * 0.5
    let distance = 200
    let streetFront = false
    for (const s of roads) {
      const ax = mx - s.x,
        az = mz - s.z
      const t = Math.max(0, Math.min(1, (ax * s.dx + az * s.dz) * s.inv))
      const dx = s.dx * t - ax,
        dz = s.dz * t - az
      const d = Math.hypot(dx, dz)
      if (d < 0.01) continue
      const facing = (-(w - z) * dx + (u - x) * dz) / (d * length)
      if (s.boulevard && facing > 0.865 && u < x && d - s.clearance < 12.5) streetFront = true
      if (facing > 0.2) distance = Math.min(distance, d - s.clearance + 17 * (1 - facing))
    }
    if (streetFront) boulevard.push(i)
    const cost = distance - Math.min(length, 30) * 0.23 - (streetFront ? 4 : 0)
    if (cost < best) {
      face = i
      best = cost
    }
  }
  return {
    house: { ...house, points },
    face,
    labels: signs.labels.get(house.id ?? NaN) ?? [],
    coastal,
    boulevard,
    clearance: points.map((p, i) => wallClearance(p, points[(i + 1) % points.length], roads)),
  }
}
function placeLabel(
  l: Layers,
  at: (u: number, y: number, d: number) => XYZ,
  label: Placard,
  x: number,
  y: number,
  d: number,
  w: number,
  h: number,
) {
  const { columns, rows } = l.atlas
  const u = ((label.index % columns) + 0.008) / columns,
    v = 1 - (Math.floor(label.index / columns) + 0.95) / rows
  const u1 = u + 0.984 / columns,
    v1 = v + 0.9 / rows
  l.labels.quad(at(x, y, d), at(x + w, y, d), at(x + w, y + h, d), at(x, y + h, d), white)
  l.labels.uv.splice(l.labels.uv.length - 8, 8, u, v, u1, v, u1, v1, u, v1)
}
// Westbound 4 June 2020. Same four-cornered seafront footprint near the
// crossing. Red gable, small dormer, sun porch, wall damage and basement lights.
// https://www.mapillary.com/app/?pKey=817664549136094
// https://www.mapillary.com/app/?pKey=970185457051882
// https://www.mapillary.com/app/?pKey=1354836691600661
// The photographs constrain the silhouette. All dimensions above grade
// are estimates. Do not apply the profile to a newly subdivided footprint.
function beachHouse(l: Layers, front: Frontage, detail: number) {
  const p = front.house.points
  if (p.length !== 4) return false
  const j = p.findIndex(([x], i) => p[(i + 1) % 4][0] - x > 7)
  if (j < 0) return false
  const [x, z] = p[j],
    [a, b] = p[(j + 1) % 4],
    [c, e] = p[(j + 3) % 4]
  const w = Math.hypot(a - x, b - z),
    depth = Math.hypot(c - x, e - z)
  if (w < 7 || w > 10 || depth < 13 || depth > 17 || Math.min(...front.clearance) < 1.7) return false
  const tx = (a - x) / w,
    tz = (b - z) / w
  const { at, box, panel } = facade(l.solid, x, z, tx, tz)
  const top = 4.04,
    ridge = 6.23,
    mid = w / 2
  const brick = 0xbf7963,
    eave = 0x674636,
    clay = 0xffd3b2
  // Align the porch and the ground floor to the measured polygon.
  box(0, -0.12, -depth, w, top + 0.12, depth - 1.36, brick)
  for (const d of [-1.36, -depth]) {
    l.solid.quad(at(0, top, d), at(w, top, d), at(mid, ridge, d), at(mid, ridge, d), brick, 57)
  }
  for (const u of [-0.27, w + 0.27]) {
    for (let k = 0; k < 5; k++) {
      const d1 = -depth - 0.29 + ((depth - 0.78) * k) / 5,
        d2 = -depth - 0.29 + ((depth - 0.78) * (k + 1)) / 5
      l.solid.quad(at(u, top, d1), at(u, top, d2), at(mid, ridge, d2), at(mid, ridge, d1), clay, ROOF)
    }
    box(u - 0.065, top - 0.1, -depth - 0.26, 0.126, 0.12, depth - 0.8, eave)
    l.solid.quad(
      at(u, top, -1.06),
      at(mid, ridge, -1.06),
      at(mid, ridge - 0.13, -1.06),
      at(u, top - 0.13, -1.06),
      eave,
    )
  }
  box(mid - 0.094, ridge - 0.03, -depth - 0.29, 0.188, 0.102, depth - 0.77, 0x95533c)
  panel(mid - 1.32, 3.78, -1.33, 2.64, 0.97, white, 56, l.glass)
  box(0, -0.08, -1.38, w, 1.15, 1.38, brick)
  panel(0, 1.07, 0, w, 1.45, 0x8a8475, 56, l.glass)
  for (let i = 0; i <= 9; i++) box((i * w) / 9 - 0.035, 0.98, -0.065, 0.07, 1.58, 0.102, 0x584638)
  panel(mid - 0.61, 0.08, 0.065, 1.22, 2.37, white, 17, l.glass)
  l.solid.quad(
    at(-0.21, 2.54, 0.31),
    at(w + 0.21, 2.54, 0.31),
    at(w + 0.21, 3.13, -1.39),
    at(-0.21, 3.13, -1.39),
    clay,
    ROOF,
  )
  box(-0.25, 2.43, 0.21, w + 0.5, 0.124, 0.125, eave)
  for (const side of [1, -1]) {
    const x0 = side > 0 ? w : 0
    const org = at(x0, 0, side > 0 ? 0 : -depth)
    const sidewall = facade(l.solid, org[0], org[2], tz * side, -tx * side)
    const start = side > 0 ? 1.36 : 0
    sidewall.panel(start, -0.09, 0.013, depth - 1.36, top + 0.1, white, 58)
    sidewall.panel(side > 0 ? 0 : depth - 1.36, 1.07, 0, 1.36, 1.45, 0x8a8475, 16, l.glass)
    sidewall.panel(side > 0 ? 0 : depth - 1.36, 2.49, 0, 1.36, 0.29, brick)
    for (let i = 0; i < 5; i++)
      sidewall.panel(start + 0.34 + i * 2.65, 0.02, 0.026, 1.15, 0.61, 0xbeb6b5, 16, l.glass)
    if (!detail) continue
    sidewall.panel(start + depth - 3.1, 1.32, 0.031, 1.03, 1.35, white, 56, l.glass)
    sidewall.box(start + 2.22, 0.05, 0.015, 0.084, 3.94, 0.084, 0x9c6149)
    sidewall.box(start + 6.4, 0.05, 0.015, 0.079, 3.94, 0.079, 0x8d5443)
    l.solid.quad(
      sidewall.at(start + 4.25, 4.71, 0.192),
      sidewall.at(start + 6.21, 4.71, 0.192),
      sidewall.at(start + 5.23, 5.2, 0.192),
      sidewall.at(start + 5.23, 5.2, 0.192),
      brick,
    )
    sidewall.box(start + 4.4, 3.85, -1.49, 1.66, 0.89, 1.59, brick)
    sidewall.panel(start + 4.49, 4.05, 0.121, 1.47, 0.56, white, 16, l.glass)
    for (const u of [start + 4.25, start + 6.21])
      l.solid.quad(
        sidewall.at(u, 4.72, 0.2),
        sidewall.at(start + 5.23, 5.22, 0.2),
        sidewall.at(start + 5.23, 5.22, -2.03),
        sidewall.at(u, 4.72, -2.03),
        clay,
        ROOF,
      )
    sidewall.box(start, 2.5, 0.03, 0.76, 0.43, 0.34, 0xded2bc)
    sidewall.panel(start, 2.5, 0.38, 0.76, 0.43, white, AC)
  }
  l.shade.quad(
    at(-4, 0.011, 3),
    at(w + 4, 0.011, 3),
    at(w + 4, 0.011, -depth - 4),
    at(-4, 0.011, -depth - 4),
    white,
    SHADOW,
  )
  return true
}

// Facade details are typological estimates. Never replace the outline or add
// a site, shop, block or floor using a random draw. Unmapped uses stay neutral.
function buildHouse(l: Layers, front: Frontage, detail: number) {
  const { house, face, labels, coastal } = front
  if (house.id === -15330 && beachHouse(l, front, detail)) return
  const profile = facades.get(house.id ?? NaN)
  const p = house.points
  const n = p.length
  // The small low building visible west of the red gable has no visible
  // upper storey (Mapillary 929955491137537). The roofline is estimated.
  const shoreHut = house.id === -31889
  const floors = shoreHut ? 1 : T.MathUtils.clamp(house.levels ?? Math.round(house.height / 3.1), 1, 16)
  const mosque = house.kind === 'mosque'
  const school = house.kind === 'school' || labels.some((s) => s.text.includes('OKULU'))
  const office = house.kind === 'commercial' || labels.some((s) => s.text.includes('MERKEZ OFİS'))
  const villa = house.kind === 'house' || floors <= 2
  const institutional = mosque || school || office
  const roofY = shoreHut ? 3.03 : house.height * (mosque && !profile ? 0.59 : 1)
  const floorCount = mosque ? 2 : floors
  const h = roofY / floorCount
  const cx = p.reduce((s, b) => s + b[0], 0) / n,
    cz = p.reduce((s, b) => s + b[1], 0) / n
  const spanX = Math.max(...p.map((i) => i[0])) - Math.min(...p.map((i) => i[0]))
  const spanZ = Math.max(...p.map((i) => i[1])) - Math.min(...p.map((i) => i[1]))
  const maxEdge = Math.max(...p.map(([x, z], i) => Math.hypot(p[(i + 1) % n][0] - x, p[(i + 1) % n][1] - z)))
  // The low-rise beachfront row uses pale render, glazed bases and open
  // balustrades visible along Doğu Karadeniz Cd. These are regional details,
  // not surveyed shop units or assertions about a building's occupants.
  const classic = front.boulevard.length > 0 && !institutional && floors <= 4
  const modern =
    !classic &&
    !profile &&
    !mosque &&
    !school &&
    !villa &&
    ((coastal && floors >= 4) || maxEdge >= 18 || house.name?.includes('İnci Evler'))
  // Nearby blocks of the same massing share finishes, instead of assigning
  // independent random colours to houses or apartment units.
  const longWing = maxEdge >= 24 && floors >= 3
  const compact = maxEdge < 14
  const wall =
    profile?.shell ??
    (mosque
      ? 0xf2e6d3
      : school
        ? 0xecd6b1
        : modern
          ? longWing
            ? 0xe3ddd1
            : floors > 4
              ? 0xe1e5e1
              : 0xf7f5ef
          : classic
            ? maxEdge > 21
              ? 0xf3e6d9
              : 0xf2e2bf
            : villa
              ? 0xf2e0c6
              : compact
                ? 0xe3c8b7
                : floors === 3
                  ? 0xeee7dc
                  : 0xe8e0d6)
  const accent =
    profile?.trim ??
    (mosque
      ? 0xa58e66
      : school
        ? 0x965545
        : modern
          ? longWing
            ? 0x78665c
            : floors > 4
              ? 0x52676d
              : 0x4b4c4e
          : classic
            ? maxEdge > 21
              ? 0x9b7464
              : 0xbdb19b
            : villa
              ? 0x986547
              : compact
                ? 0x956e58
                : floors === 3
                  ? 0xa28f7b
                  : 0x8f7d70)
  const casing = modern ? 0x394042 : 0xf2eae1
  const hip = !mosque && !office && n <= 5 && maxEdge < 40
  const topY = roofY + 0.12
  const ridgeY = topY + Math.min(2.8, Math.min(spanX, spanZ) * (profile?.finish === 'siding' ? 0.072 : 0.148))
  const roofColor = modern && !coastal ? 0x808080 : 0xf4c19e
  const [fx, fz] = p[face],
    [fu, fv] = p[(face + 1) % n]
  const shopSigns = labels.filter((s) => s.retail)
  const plate = labels.find((s) => !s.retail)
  if (detail) {
    const d = (spanX + spanZ) * 0.84
    l.shade.quad(
      [cx - d * 0.5, 0.018, cz + d * 0.5],
      [cx + d * 0.5, 0.018, cz + d * 0.5],
      [cx + d * 0.5, 0.018, cz - d * 0.5],
      [cx - d * 0.5, 0.018, cz - d * 0.5],
      white,
      SHADOW,
    )
  }
  for (let j = 0; j < n; j++) {
    const [x, z] = p[j],
      [x1, z1] = p[(j + 1) % n]
    const w = Math.hypot(x1 - x, z1 - z)
    if (w < 0.02) continue
    const tx = (x1 - x) / w,
      tz = (z1 - z) / w
    const main = j === face,
      wide = w >= maxEdge * 0.72
    const seaFacing = coastal && tx < -0.4
    const glazedBase = !institutional && !villa && front.boulevard.includes(j)
    const cladding =
      profile?.finish === 'siding' || (!profile && compact && !modern && !institutional) ? 53 : 57
    const fin = profile?.finish === 'ribbed' || (!profile && !modern && floors >= 4 && !institutional)
    const enclosed =
      (profile?.enclosed || (!profile && !modern && !villa && (compact || classic))) && (main || seaFacing)
    const room = Math.max(0, front.clearance[j] - 0.24)
    const { at, box, panel } = facade(l.solid, x, z, tx, tz, room, w)
    const eaves = Math.min(room * 0.65, hip ? 0.33 : 0.14)
    if (hip) {
      const upper = (u: number): XYZ => [
        x + tx * u + (cx - x - tx * u) * 0.74,
        ridgeY,
        z + tz * u + (cz - z - tz * u) * 0.74,
      ]
      const a = upper(0),
        b = upper(w)
      const strips = detail === 2 ? Math.ceil(w / 4.6) : 1
      for (let i = 0; i < strips; i++) {
        const u = i / strips,
          v = (i + 1) / strips
        l.solid.quad(
          at(-eaves + u * (w + 2 * eaves), topY, eaves),
          at(-eaves + v * (w + 2 * eaves), topY, eaves),
          upper(w * v),
          upper(w * u),
          roofColor,
          ROOF,
        )
      }
      l.solid.quad(a, b, [cx, ridgeY + 0.05, cz], [cx, ridgeY + 0.05, cz], roofColor, ROOF)
      if (detail) box(-eaves, roofY - 0.12, 0, w + 2 * eaves, 0.24, eaves, modern ? 0x3e4142 : 0x66554a, true)
      else panel(0, roofY, 0, w, 0.14, roofColor)
    } else {
      if (detail) box(-0.08, roofY - 0.13, 0, w + 0.16, 0.42, 0.14, accent, true)
      else panel(0, roofY, 0, w, 0.16, accent)
    }
    if (w < 1.8 || house.kind === 'farm_auxiliary') {
      panel(0, -0.08, 0, w, roofY + 0.16, wall, 0)
      continue
    }
    const count = Math.max(1, Math.round(w / (school ? 3.1 : modern ? 3.72 : compact ? 3.18 : 3.4))),
      bay = w / count
    if (detail === 0) {
      for (let k = 0; k < floorCount; k++)
        for (let i = 0; i < count; i++) panel(i * bay, k * h, 0, bay, h, wall, mosque ? 23 : 2 + 2 * (i % 4))
      continue
    }
    const close =
      detail === 2 && (main || wide || seaFacing || institutional || !!profile || front.clearance[j] < 3.6)
    if (close && (main || glazedBase)) {
      // Connect street-facing foyers to the walk, below its 11.5 cm surface.
      // The strip stops short of the nearest lane and never replaces a street.
      const open = glazedBase || shopSigns.length > 0 || institutional
      const deep = Math.min(open ? 9 : 5.4, room)
      const paved = open ? w : Math.min(2.1, bay - 0.12)
      const start = open ? 0 : (Math.floor((count - 1) * 0.5) + 0.5) * bay - paved * 0.5
      const zones = Math.max(1, Math.round(paved / 3.2))
      const rows = Math.max(1, Math.round(deep / 3))
      const slab = paved / zones
      if (deep > 0.44) {
        for (let k = 0; k < zones; k++) {
          const a = start + slab * k,
            b = a + slab
          for (let v = 0; v < rows; v++) {
            const d1 = (deep * v) / rows,
              d2 = (deep * (v + 1)) / rows
            l.solid.quad(at(a, 0.093, d2), at(b, 0.093, d2), at(b, 0.093, d1), at(a, 0.093, d1), white, 55)
          }
        }
        panel(start, -0.061, deep, paved, 0.154, 0x867f79)
        for (const a of [start, start + paved])
          l.solid.quad(at(a, -0.06, 0), at(a, -0.06, deep), at(a, 0.093, deep), at(a, 0.093, 0), 0x948d86)
      }
    }
    // Give buildings a sloped contact shadow and a continuous masonry base.
    if (close) {
      const depth = Math.min(1.45, w * 0.25)
      l.shade.quad(at(0, 0.016, depth), at(w, 0.016, depth), at(w, 0.016, 0), at(0, 0.016, 0), white, SHADOW)
      box(-0.028, -0.11, -0.015, w + 0.056, 0.42, 0.11, 0x6c6964, true)
      for (let m = 0; m < count; m++) panel(m * bay, -0.03, 0.1, bay, 0.34, white, 19)
      box(-0.02, 0.3, 0.09, w + 0.04, 0.057, 0.052, 0xd8d3ca, true)
    }
    const entrance = Math.floor((count - 1) / 2)
    const apartment = !institutional && floorCount > 1
    // Group equal facade bays according to street orientation. Room sizes
    // and assumed finishes are shared by similar blocks within one site.
    for (let i = 0; i < count; i++) {
      const u = i * bay
      const end = i === 0 || i === count - 1
      const balcony =
        apartment &&
        room > 0.47 &&
        count >= 2 &&
        (main || wide || seaFacing) &&
        (end || (count >= 6 && i % 4 === 1))
      const stair = main && i === entrance && !end && count > 2 && apartment
      const strong = modern && (balcony || stair)
      const exposed = main || seaFacing || wide
      for (let f = 0; f < floorCount; f++) {
        const y = f * h
        if (f > 0 && enclosed && balcony) {
          // Stacked enclosed winter gardens follow the observed siding row.
          const d = Math.min(0.91, bay * 0.3),
            sill = h * 0.305,
            top = h - 0.145
          box(u, y, 0, bay, sill, d, wall, true)
          panel(u, y, d + 0.009, bay, sill, wall, cladding)
          box(u, y + top, 0, bay, h - top, d + 0.08, 0xe2dacf, true)
          panel(u + 0.03, y + sill, d, bay - 0.06, top - sill, white, 56, l.glass)
          panel(u, y, 0, bay, h, wall, cladding)
          for (const a of [u + 0.015, u + bay - 0.015]) {
            l.glass.quad(
              at(a, y + sill, 0),
              at(a, y + sill, d),
              at(a, y + top, d),
              at(a, y + top, 0),
              white,
              16,
            )
            if (close) box(a - 0.029, y + sill, d - 0.025, 0.058, top - sill, 0.075, 0xeeeae3, true)
          }
          if (close) box(u, y + sill - 0.044, d - 0.03, bay, 0.058, 0.133, 0xd4cdc1, true)
          continue
        }
        const retail =
          f === 0 && ((main && shopSigns.length > 0) || (glazedBase && !(main && i === entrance)))
        const entry = main && f === 0 && i === entrance && !retail
        if (retail || entry) {
          const top = Math.min(h - 0.52, 2.48),
            left = u + bay * 0.17
          panel(u, y, 0, bay, h, accent, 30)
          if (retail) {
            const shutter = profile?.rollups && !shopSigns.length && (i === 1 || i === count - 2)
            if (shutter)
              panel(u + 0.08, 0.09, 0.042, bay - 0.16, top - 0.09, i === 1 ? 0xada8a1 : 0x89665d, 54)
            else panel(u + 0.08, 0.09, 0.041, bay - 0.16, top - 0.09, white, 21, l.glass)
            box(u, 0.05, 0, 0.12, top, 0.14, 0x282f31, true)
            if (close) {
              // A recessed continuous ground-floor window line with a metal
              // transom, narrow projecting soffit and a stone window stool.
              box(u, 0.1, 0.055, bay, 0.115, 0.18, 0x827c70, true)
              box(u, top - 0.48, 0.05, bay, 0.065, 0.061, 0x696862, true)
              box(u, top - 0.045, 0.06, bay, 0.083, 0.54, 0x61615d, true)
              panel(u, top + 0.05, 0.04, bay, Math.max(0.08, h - top - 0.12), profile?.fascia ?? 0x646363, 30)
            }
            if (main && i === entrance)
              panel(u + bay * 0.31, 0.07, 0.12, bay * 0.38, top - 0.12, white, 17, l.glass)
          } else {
            const dw = bay * 0.66
            panel(left, 0.22, 0.03, dw, top - 0.22, white, 17, l.glass)
            if (close) {
              for (const edge of [left - 0.13, left + dw])
                box(edge, 0.18, 0.02, 0.13, top - 0.18, 0.16, 0xa69c8d, true)
              box(left - 0.23, top, 0.02, dw + 0.46, 0.105, 0.87, 0x33393b, true)
              box(left - 0.2, 0.03, 0.02, dw + 0.4, 0.11, 0.7, 0xc8c4bd, true)
              box(left - 0.13, 0.14, 0.02, dw + 0.26, 0.097, 0.38, 0xb7b3a9, true)
              box(left - 0.258, 1.21, 0.02, 0.116, 0.31, 0.06, 0x323934, true)
            }
            if (plate) {
              const sw = Math.min(w - 0.14, Math.max(2.08, plate.text.length * 0.143))
              const sx = Math.max(0.07, Math.min(w - sw - 0.07, u + (bay - sw) * 0.5))
              box(sx, top + 0.08, 0.027, sw, 0.39, 0.16, 0x3b3127, true)
              placeLabel(l, at, plate, sx, top + 0.08, 0.194, sw, 0.39)
            }
          }
          continue
        }
        if (mosque) {
          panel(u, y, 0, bay, h, white, 23)
          if (close) box(u, y, 0, 0.19, h, 0.27, 0xd1bf9e, true)
          continue
        }
        const tall = balcony || office || stair || shoreHut
        const highDoor = balcony && f > 0
        const faceColor = profile ? wall : stair ? accent : balcony ? (classic ? 0xe3d8c5 : 0xcec7bc) : wall
        if (!close) {
          panel(u, y, 0, bay, h, faceColor, tall ? 11 : 2 + ((i + f) % 3) * 2)
        } else {
          const winW =
            bay * (stair ? 0.59 : office ? 0.97 : tall ? 0.79 : school ? 0.735 : modern ? 0.62 : 0.56)
          const low = y + h * (highDoor ? 0.062 : office ? 0.13 : tall ? 0.168 : 0.301)
          const winH = y + h * 0.839 - low
          const left = u + (bay - winW) * 0.5
          const code = shoreHut ? 56 : stair ? 16 : office ? 21 : 40 + ((f * 5 + i * 3 + j) % 8)
          // Projected wall skin, deep aluminium reveals and glazed recessed panes.
          panel(u, y, 0, bay, h, faceColor, stair && !profile ? 31 : cladding, l.solid, f === 0 ? 0.87 : 0.99)
          panel(left, low, 0.039, winW, winH, white, code, l.glass, highDoor ? 0.72 : 0.93)
          if (fin && f > 0) {
            box(u, y, 0, 0.186, h, 0.164, 0xddd7cd, true)
            for (const off of [0.03, 0.117]) panel(u + off, y, 0.169, 0.036, h, 0xb4a99c)
          }
          const lip = 0.062
          for (const d of [left - lip, left + winW]) panel(d, low - 0.05, 0.079, lip, winH + 0.1, casing)
          panel(left - lip, low + winH, 0.079, winW + 2 * lip, 0.075, casing)
          box(left - 0.12, low - 0.075, 0, winW + 0.24, 0.084, 0.182, casing, true)
          if (tall && winW > 2) box(left + winW * 0.5 - 0.035, low, 0.036, 0.07, winH, 0.05, casing, true)
          if (strong && !stair) panel(u + 0.011, y, 0.024, 0.125, h, white, 18)
          if (stair && modern) panel(u + 0.06, y, 0.03, 0.25, h, white, 18)
        }
        if (highDoor) {
          const full = bay - 0.035
          const d = Math.min(1.36, bay * 0.35),
            railY = y + 0.16
          box(u + 0.015, y - 0.09, 0, full, 0.25, d, modern ? 0xf2f2ef : 0xe3dacb, true)
          const railTone = 0xe4f3f1
          if (modern) {
            panel(u + 0.04, railY, d - 0.032, full - 0.05, 0.885, railTone, 20, l.glass)
            if (close)
              for (const s of [0, bay / 2, bay - 0.056])
                box(u + s, railY, d - 0.065, 0.044, 0.91, 0.059, 0x414549)
          } else panel(u + 0.04, railY, d - 0.03, full - 0.05, 0.89, white, RAIL, l.cutout)
          if (close) {
            for (const s of [u + 0.035, u + bay - 0.04]) {
              const top = railY + 0.88
              const a = at(s, railY, 0.1),
                b = at(s, railY, d),
                c = at(s, top, d),
                e = at(s, top, 0.1)
              if (modern) l.glass.quad(a, b, c, e, railTone, 20)
              else l.cutout.quad(a, b, c, e, white, RAIL)
              box(s - 0.025, top, 0, 0.05, 0.052, d, 0x3d4144)
            }
            if (f === floorCount - 1) box(u + 0.015, y + h - 0.218, 0, full, 0.16, d + 0.06, accent, true)
            if ((i + f) % 4 === 2) {
              box(u + 0.29, railY + 0.61, d - 0.16, 0.68, 0.233, 0.24, 0x87654d)
              panel(u + 0.22, railY + 0.78, d + 0.026, 0.84, 0.39, 0xe4eddf, LEAVES + 1, l.leaves)
              panel(u + 0.28, railY + 0.83, d + 0.041, 0.72, 0.168, white, 52)
            }
            if (modern && end)
              box(u + (i === 0 ? 0.018 : bay - 0.18), railY, 0.01, 0.16, h - 0.22, d + 0.01, accent, true)
          }
          panel(u, railY + 0.883, d, bay, 0.058, 0x333637)
          panel(u, railY - 0.09, d + 0.009, bay, 0.086, accent)
        } else if (
          close &&
          !profile &&
          exposed &&
          !stair &&
          !school &&
          !office &&
          (i + 2 * f + j) % 5 === 1 &&
          f > 0 &&
          h > 2.6
        ) {
          box(u + bay * 0.52, y + 0.223, 0.013, 0.79, 0.47, 0.35, 0xd6cfc2, true)
          panel(u + bay * 0.52, y + 0.223, 0.369, 0.79, 0.47, white, AC)
        }
      }
    }
    if (main && shopSigns.length) {
      // Sort a row of independently verified tenants by projected location.
      const project = (l: Placard) => (l.point ? (l.point[0] - x) * tx + (l.point[1] - z) * tz : w * 0.5)
      const sorted = [...shopSigns].sort((a, b) => project(a) - project(b))
      const m = sorted.length
      for (let b = 0; b < m; b++) {
        const sw =
          profile?.finish === 'office'
            ? Math.min(w / m - 0.12, 10.6)
            : Math.max(0.5, Math.min(w / m - 0.08, Math.max(3.2, sorted[b].text.length * 0.283)))
        const x0 = Math.max((w * b) / m, Math.min((w * (b + 1)) / m - sw, project(sorted[b]) - sw / 2))
        const sy = Math.min(h - 0.52, 2.48)
        if (profile?.finish === 'office' && m === 1) {
          box(0.024, sy, 0, w - 0.048, 0.5, 0.207, 0xaa2727, true)
          placeLabel(l, at, sorted[b], (w - sw) * 0.5, sy, 0.221, sw, 0.5)
        } else {
          box(x0, sy, 0, sw, 0.5, 0.207, 0x313232, true)
          placeLabel(l, at, sorted[b], x0, sy, 0.221, sw, 0.5)
        }
      }
    }
    if (close) {
      for (let f = 1; f < floorCount; f++) {
        box(0, f * h - 0.088, 0, w, 0.137, 0.114, modern ? 0xece7dd : accent, true)
        panel(0, f * h - 0.114, 0.012, w, 0.031, 0x56514d)
      }
      box(-0.03, 0.12, -0.018, 0.143, roofY - 0.12, 0.174, accent, true)
      if (w > 5) box(0.123, 0.1, 0.084, 0.075, roofY - 0.2, 0.088, 0xbab4aa)
    }
  }
  if (!hip) {
    const triangles = T.ShapeUtils.triangulateShape(
      p.map(([x, z]) => new T.Vector2(x, z)),
      [],
    )
    const v = (i: number): XYZ => [p[i][0], roofY + 0.13, p[i][1]]
    for (const [a, b, c] of triangles) l.solid.quad(v(a), v(c), v(b), v(b), 0x79736c)
  }
  if (mosque) {
    const radius = Math.min(spanX, spanZ) * 0.345
    // Simplified dome silhouette follows the measured building footprint.
    const dome = (x: number, z: number, r: number, height: number) => {
      branch(l.solid, [x, roofY + 0.08, z], [x, roofY + 0.34, z], r * 1.025, r * 1.015, 0x9f9581, 32)
      for (let j = 0; j < 7; j++) {
        const t = (j * Math.PI) / 14,
          t1 = ((j + 1) * Math.PI) / 14
        branch(
          l.solid,
          [x, roofY + height * Math.sin(t) + 0.11, z],
          [x, roofY + height * Math.sin(t1) + 0.11, z],
          r * Math.cos(t),
          r * Math.cos(t1),
          0xa2a198,
          32,
        )
      }
    }
    dome(cx, cz, radius, profile?.finish === 'mosque' ? radius * 0.72 : house.height - roofY)
    if (house.name === 'Ulu Camii') {
      const stone = 0xf0eee6
      branch(
        l.solid,
        [cx, roofY - 0.12, cz],
        [cx, roofY + 0.9, cz],
        radius * 1.06,
        radius * 1.03,
        0x708264,
        36,
      )
      // Pair of white minarets with a gold collar, seen in local coverage.
      // Both axes are inside the footprint. The spire heights are estimates.
      for (const t of [0.105, 0.895]) {
        const mx = (fx + (fu - fx) * t) * 0.86 + cx * 0.14
        const mz = (fz + (fv - fz) * t) * 0.86 + cz * 0.14
        const ring = (y: number, y1: number, r0: number, r1: number, color = stone) =>
          branch(l.solid, [mx, y, mz], [mx, y1, mz], r0, r1, color, 16)
        ring(roofY - 0.12, roofY + 2, 1.23, 0.94)
        ring(roofY + 2, 23, 0.83, 0.61)
        for (const at of [17, 21.4]) {
          ring(at - 0.9, at - 0.8, 0.81, 0.83, 0xd8ae61)
          ring(at - 0.8, at - 0.06, 0.79, 1.18)
          ring(at - 0.06, at + 0.69, 1.22, 1.22, 0xe3ddcc)
          ring(at + 0.69, at + 0.76, 1.26, 1.26, 0xbfa46e)
        }
        ring(23, 24.5, 0.66, 0.64)
        ring(24.5, 29.2, 0.75, 0.055, 0x838682)
        ring(29.2, 29.8, 0.1, 0.02, 0xcfa654)
      }
      const span = Math.hypot(fu - fx, fv - fz)
      const r = Math.min(radius * 0.27, span * 0.14)
      const offset = (r + 0.25) / Math.max(0.01, span)
      for (let j = 0; j < 3; j++)
        dome(
          fx + ((fu - fx) * (j + 0.5)) / 3 + (fv - fz) * offset,
          fz + ((fv - fz) * (j + 0.5)) / 3 - (fu - fx) * offset,
          r,
          1.65,
        )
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
  kind: 'lamp' | 'tree' | 'bench' | 'sign' | 'sunshade' | 'bush'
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
      0.95 + 0.05 * (i % 2),
    )
}
export type CityPlant = { x: number; z: number; kind: 'tree' | 'bush' }
type PlantBatch = (group: T.Group, plants: readonly CityPlant[], detail: number) => void

function streetProp(l: Layers, p: Prop, detail: number) {
  const { x, z, tx, tz, side } = p
  const r = random(hash(x, z))
  if (detail === 0) return
  const { box, at, panel } = facade(l.solid, x, z, tx * side, tz * side)
  const steel = 0x70716d,
    wood = 0xa46f43
  if (p.kind === 'lamp') {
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
    if (p.road?.includes('Karadeniz Caddesi')) {
      // Tapered Y-arms on the boulevard median. Keep both heads high and
      // the actual footing wholly inside the reserved strip.
      for (const dir of [-1, 1]) {
        const point = (t: number, angle: number): XYZ => {
          const radius = 0.067 - 0.027 * t
          const dy = 2.43 - 1.98 * t
          const h = Math.hypot(2.38, dy)
          const r = radius * Math.sin(angle)
          return at(
            Math.cos(angle) * radius,
            6.57 + 2.43 * t - 0.99 * t * t + (2.38 * r) / h,
            dir * (2.38 * t - (dy * r) / h),
          )
        }
        const segments = detail === 2 ? 6 : 3
        for (let i = 0; i < segments; i++)
          for (let n = 0; n < 5; n++) {
            const t = i / segments,
              next = (i + 1) / segments
            const a = (n * tau) / 5,
              b = ((n + 1) * tau) / 5
            l.solid.quad(point(t, a), point(next, a), point(next, b), point(t, b), steel)
          }
        box(-0.112, 7.985, dir * 2.45 - 0.28, 0.224, 0.11, 0.56, 0xa9aaa7)
        box(-0.095, 7.965, dir * 2.45 - 0.23, 0.19, 0.03, 0.46, 0xfff7d1)
      }
    } else {
      branch(l.solid, at(0, 6.35, 0), at(0, 6.92, 0.93), 0.063, 0.046, steel, 5)
      box(-0.147, 6.866, 0.82, 0.294, 0.12, 0.89, steel)
      box(-0.126, 6.845, 1.02, 0.25, 0.027, 0.57, 0xfff2cb)
    }
    if (detail === 2) {
      box(-0.066, 0.76, -0.061, 0.135, 0.22, 0.12, 0xc99d3b)
      branch(l.solid, at(0, 3.1, 0), at(0, 3.24, 0), 0.09, 0.09, 0xbcbaba)
    }
  } else if (p.kind === 'bench') {
    for (const u of [-0.73, 0.73]) {
      box(u, -0.04, -0.18, 0.072, 0.58, 0.083, steel)
      box(u, -0.04, 0.17, 0.072, 0.58, 0.083, steel)
      box(u, 0.42, -0.225, 0.072, 0.53, 0.074, steel)
      box(u, 0.42, -0.225, 0.072, 0.081, 0.53, steel)
    }
    for (let i = 0; i < 4; i++) {
      box(-0.92, 0.5, -0.166 + i * 0.12, 1.84, 0.052, 0.103, wood)
      if (i < 3) box(-0.92, 0.612 + i * 0.123, -0.215, 1.84, 0.115, 0.053, wood)
    }
  } else if (p.kind === 'sign') {
    branch(l.solid, at(0, -0.06, 0), at(0, 3.0, 0), 0.047, 0.044, 0xbab8ab)
    const street = l.atlas.roads.get(p.road ?? '')
    if (street) {
      const w = Math.min(2.32, Math.max(1.48, street.text.length * 0.1))
      box(-w * 0.5, 2.44, 0.036, w, 0.41, 0.05, 0xacaea8)
      placeLabel(l, at, street, -w * 0.5, 2.44, 0.092, w, 0.41)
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
type Tile = {
  i: number
  j: number
  props: Prop[]
  plants: CityPlant[]
  buildings: Frontage[]
  lod: number
  group?: T.Group
}
type Footprint = { x: number; z: number; r: number }
function district(world: World, signs: SignAtlas) {
  const obstacles: House[] = []
  const plantRoots: CityPlant[] = []
  const tiles = new Map<number, Tile>()
  function tile(x: number, z: number) {
    const i = Math.floor(x / CELL),
      j = Math.floor(z / CELL),
      k = id(i, j)
    let t = tiles.get(k)
    if (!t) {
      t = { i, j, props: [], plants: [], buildings: [], lod: -1 }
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
      const segment = {
        x,
        z,
        dx,
        dz,
        inv: 1 / (dx * dx + dz * dz),
        clearance: road.width / 2,
        boulevard: road.name.includes('Karadeniz Caddesi'),
      }
      const margin = 94 + segment.clearance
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
    tile(x, z).buildings.push(frontage(b, streets.get(near(x, z)) ?? [], signs, inland(x, z) < 240))
  }
  for (const house of world.buildings) addBuilding(house)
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
            // Use an enclosing radius for long objects at bends and junctions.
            const radius =
              kind === 'sign'
                ? 1.2
                : kind === 'bench'
                  ? 1
                  : kind === 'sunshade'
                    ? 1.61
                    : kind === 'bush'
                      ? 1.35
                      : 0.32
            if (!empty(a, b, radius)) return
            check = Math.max(check, radius + 0.16)
            if (inland(a, b) < 24 || !clear(a, b, check) || !empty(a, b, 0.15)) return
            if (kind === 'tree') {
              if (!empty(a, b, 2)) return
              if (trees.get(near(a, b))?.some((t) => (a - t.x) ** 2 + (b - t.z) ** 2 < 19)) return
              index(trees, { x: a, z: b, r: 4 }, a - 5, b - 5, a + 5, b + 5)
            }
            if (kind !== 'bush' && kind !== 'sunshade') {
              const length = kind === 'bench' ? 0.93 : kind === 'lamp' ? 0.19 : 0.14
              const width = kind === 'bench' ? 0.265 : kind === 'lamp' ? 0.19 : 0.14
              const origin = v
              const points: Point[] = [
                at(origin - width, delta - length),
                at(origin - width, delta + length),
                at(origin + width, delta + length),
                at(origin + width, delta - length),
              ]
              obstacles.push({ points, height: 1.5, kind: 'prop' })
            }
            if (kind === 'tree' || kind === 'bush') {
              const plant: CityPlant = { x: a, z: b, kind }
              plantRoots.push(plant)
              tile(a, b).plants.push(plant)
            } else tile(a, b).props.push({ x: a, z: b, tx, tz, side: -side, kind, road: road.name })
          }
          const post = main ? 1.13 : 0.78
          const median = isCoastal && road.oneway && side === -1
          if (median) {
            // A divided road contributes only one row of fittings, not a
            // second beach across the opposite carriageway.
            if (tx < 0 && k % 2 === 0 && clear(...at(post, -2.8), 0.48) && clear(...at(post, 2.8), 0.48))
              prop('lamp', post)
            next += 16
            k++
            continue
          }
          if (!isCoastal && ((k % 2 === 0 && main) || (k % 3 === 0 && side === 1))) {
            prop('lamp', post)
          }
          if (road.name && side === 1 && (k === 0 || k % 9 === 5)) prop('sign', main ? 1.58 : 1.43, 4)
          if (seaward) {
            if (k % 3 === 1) prop('tree', 2.98, 4)
            const inlandOffset = 8 + r() * 4
            if (k % 3 === 0) prop('tree', inlandOffset, -2.3)
            if (k % 3 === 1 && (ux < 570 || ux > 760)) prop('bench', 3.15, -2.8)

            for (let j = 0; j < 3; j++) prop('bush', 5 + r() * 9, j * 3 - 6, 2.65)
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
            if (r() < (isCoastal ? 0.27 : 0.75)) prop('tree', main ? 3.25 : 2.24, 3)
            if (!isCoastal && r() < 0.21) prop('bush', 4.6, -2.6)
          }
          next += main ? 16 : 18
          k++
        }
        next -= len
      }
    }
  }
  return { tiles, obstacles, plantRoots }
}

export function createCity(scene: T.Scene, world: World, addTrees?: PlantBatch) {
  const signs = namedSigns(world)
  const { tiles, obstacles, plantRoots } = district(world, signs),
    map = atlas()
  const common = { map, vertexColors: true, side: T.DoubleSide }
  const signage = new T.MeshStandardMaterial({ map: signs.texture, roughness: 0.49 })
  const solid = new T.MeshStandardMaterial({ ...common, roughness: 0.86 })
  const glass = new T.MeshStandardMaterial({
    ...common,
    roughness: 0.126,
    metalness: 0.18,
    envMapIntensity: 1.9,
  })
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
    t.group.traverse((child) => {
      if (child instanceof T.InstancedMesh) child.dispose()
      else if (child.parent === t.group && child instanceof T.Mesh) child.geometry.dispose()
    })
    t.group = undefined
    t.lod = -1
    active.delete(t)
  }
  function build(t: Tile, detail: number) {
    remove(t)
    const g = new T.Group()
    g.name = 'Yalı ' + t.i + '/' + t.j
    const l: Layers = {
      labels: new Batch(),
      atlas: signs,
      solid: new Batch(),
      glass: new Batch(),
      cutout: new Batch(),
      leaves: new Batch(),
      shade: new Batch(),
    }
    for (const b of t.buildings) buildHouse(l, b, detail)
    for (const p of t.props) streetProp(l, p, detail)
    if (t.plants.length && addTrees) {
      const planting = new T.Group()
      g.add(planting)
      addTrees(planting, t.plants, detail)
    }
    l.labels.mesh(signage, g, false)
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
  return { update, obstacles, plantRoots: plantRoots as readonly CityPlant[] }
}
