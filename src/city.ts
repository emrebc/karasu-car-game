import { tileBytes, tileUploader } from './tile-upload'
import { stopped, pathDistance } from './lookahead'
import { plantTransition } from './stream-fade'
import { wall as perforate, opening, casement, portal } from './facades/openings.ts'
import { mobileRender } from './mobile-render'
import { buildSite66, west66, rowPlan, siteTrees, teachersSource } from './site66'
import { buildCampus } from './campus'
import { shopEntry, shopProfile, anonymousShop } from './shop-entries'
import {
  residence,
  apartmentTrim,
  workshop,
  graveGarden,
  marker,
  observedFace,
  forecourt,
  poolEdge,
} from './neighbourhood'
import { shoreYard, type ShoreYard } from './shore-yards'
import { fitTerrace, type Furnishing } from './shop-terraces'
import { displays, displayType, signPaint, dressShop } from './shop-displays'
import promenade from './promenade.json'
import * as T from 'three'
import { installNight } from './night'
import { recessedRooms, roomDepth } from './window-depth'
import { claddingFragment, claddingVertex } from './wall-cladding'
import { wear, plaster } from './materials'
import { facades, estimatedFinish } from './city-profiles'
import { distributeDesigns, hasBalcony, elevation, curvedBalcony, arch, type Design } from './architecture'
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
  SUN_CANOPY = 35,
  SUN_POST = 36,
  SUN_CHAIR = 37,
  SAND_CONTACT = 38,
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
  for (let id = 0; id < 64; id++) {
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
      (id >= 40 && id <= 50)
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
        // The sky is reflected by the material. The texture describes
        // the interior only, without a fixed skyline in each window.
        for (let n = 0; n < 5; n++) {
          const u = 10 + r() * 231
          fill('#211f1d33', u, 29, 2 + r() * 11, 218)
        }
        fill(grad(50, 178, '#b8d4e245', '#97b5be29', '#1323293b', '#eee3c542'), 0, 50, 256, 178)
        for (let j = 0; j < 10; j++)
          fill('rgba(244,220,175,.34)', 18 + r() * 215, 39 + r() * 13, 3 + r() * 16, 3)
        for (let j = 0; j <= 3; j++) fill('#252729', j * 84, 0, 4, 256)
        fill('#ae9f8d', 0, 240, 256, 4)
        fill('#1c1f21', 0, 39, 256, 7)
      } else if (clear) {
        fill(grad(0, 256, '#283338', '#839597', '#606f73', '#38464a', '#555e60'))
        for (let k = 0; k < 42; k++) fill('#fff8dc08', r() * 256, 0, 1 + 3 * r(), r() * 245)
        fill('#cecfc866', 0, 5, 256, 3)
        for (let i = 0; i < 3; i++) fill('#4b5255', i * 84, 0, 2, 256)
      } else {
        const interior =
          [
            '#7c8889',
            '#676b63',
            '#859098',
            '#6c7272',
            '#817870',
            '#666f74',
            '#65767e',
            '#867866',
            '#5e635f',
            '#685e59',
            '#77706c',
          ][id - 40] ?? '#677077'
        fill(grad(0, 256, '#393f40', interior, '#454e51', '#353c40'))
        const local = random(id * 79911)
        const curtain =
          id === 16 ? 26 : id === 22 ? 118 : ([74, 51, 106, 75, 116, 62, 54, 21, 0, 58, 0][id - 40] ?? 0)
        const tone =
          id === 40 || id === 45 ? '225,218,201' : id === 42 || id === 44 ? '225,231,231' : '205,206,196'
        for (const side of [-1, 1]) {
          const width = id === 48 && side < 0 ? 79 : curtain * (0.86 + 0.52 * local())
          const phase = local() * 6
          const frequency = 0.19 + local() * 0.38
          for (let i = 0; i < width; i++) {
            const fold =
              0.45 +
              0.21 * Math.sin(i * frequency + phase) +
              0.16 * Math.cos(i * frequency * 1.67) +
              local() * 0.13
            const x = side < 0 ? i : 255 - i
            fill('rgba(' + tone + ',' + fold + ')', x, 1, 1, 255)
            if (i % 4 === 0) fill('#1b1b1418', x, 0, 1, 255)
          }
        }
        if (id === 42 || id === 44 || id === 46 || id === 40) {
          for (let i = 0; i < 256; i += 2)
            fill('rgba(' + tone + ',' + (0.16 + 0.24 * local()) + ')', i, 0, 2, 256)
          fill('#e0d9cb65', 0, 208, 256, 3)
          fill('#d0cfc647', 0, 216, 256, 2)
        }
        fill(grad(0, 256, '#15171663', '#252a2800', '#252a280a', '#171f2040'))
        if (id === 49 || id === 50) {
          const drop = id === 49 ? 118 : 252
          fill(grad(0, drop, '#716957', '#c4b198', '#ac9f89'), 0, 0, 256, drop)
          for (let k = 0; k < drop; k += 8) {
            fill('#423c336e', 0, k, 256, 2)
            fill('#fefbf4aa', 0, k + 3, 256, 1)
          }
          fill('#56554f', 0, drop - 5, 256, 6)
        }
        if (id === 41 || id === 47 || id === 43) {
          const length = id === 41 ? 105 : id === 47 ? 175 : 69
          fill('#c5c1b5', 0, 0, 256, length)
          for (let k = 0; k < length; k += 6) fill('#837d72', 0, k, 256, 1)
        }
        const divisions = id >= 40 ? 1 : id % 2 === 0 ? 2 : 3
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
    } else if (id === 28) {
      c.clearRect(0, 0, 256, 256)
      fill(grad(0, 256, '#61727e8e', '#aac3cb58', '#53727a4b', '#2a3a446d'))
      fill('#d3d6c1ac', 0, 132, 256, 5)
      fill('#d3d6c185', 0, 139, 256, 2)
      for (let j = 0; j < 3; j++) {
        c.beginPath()
        c.moveTo(89 + j * 32, 0)
        c.lineTo(-42 + j * 32, 256)
        c.strokeStyle = '#fffde916'
        c.lineWidth = j === 0 ? 31 : 12
        c.stroke()
      }
    } else if (id === SHADOW) {
      c.clearRect(0, 0, 256, 256)
      const g = c.createRadialGradient(128, 128, 0, 128, 128, 127)
      g.addColorStop(0, '#120e09cf')
      g.addColorStop(0.62, '#21191153')
      g.addColorStop(1, '#241e1200')
      fill(g)
    } else if (id === ROOF) {
      const clay = random(417)
      fill('#eae5dc')
      for (let j = 0; j < 12; j++) {
        const y = j * (256 / 12)
        for (let i = 0; i < 14; i++) {
          const x = i * (256 / 14)
          fill(pick(clay, ['#b4987720', '#6438211a', '#ffefcd2b', '#713d1a13']), x, y, 18.4, 21.4)
          fill('#ffffff94', x + 1, y + 1, 3, 18)
          fill('#201e1c49', x + 5, y + 2, 4, 19)
          fill('#201e1c16', x + 9, y + 2, 2, 19)
          fill('#27180957', x, y + 19, 18.4, 2)
          fill('#fff6e857', x, y + 1, 18.4, 1)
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
    } else if (id === 59) {
      // Broken limestone, pale joints and an irregular split face.
      fill('#c8bfb3')
      let y = -12
      while (y < 256) {
        const height = 42 + r() * 49
        let x = -25 * r()
        while (x < 256) {
          const width = 12 + r() * 31
          c.beginPath()
          c.moveTo(x + 1, y + 6)
          c.lineTo(x + width * 0.63, y + 2)
          c.lineTo(x + width - 1, y + 7)
          c.lineTo(x + width - 1, y + height - 8)
          c.lineTo(x + width * 0.44, y + height - 2)
          c.lineTo(x + 1, y + height - 9)
          c.closePath()
          c.fillStyle = pick(r, ['#776e63', '#9b9286', '#665e58', '#ab9986', '#787978', '#988777'])
          c.fill()
          c.strokeStyle = '#514943'
          c.lineWidth = 0.9
          c.stroke()
          fill('#fff5e038', x + 2, y + 6, width - 5, 3)
          x += width
        }
        y += height - 2
      }
      for (let k = 0; k < 5400; k++)
        fill(k % 2 ? '#190a0028' : '#fff4cd39', 256 * r(), 256 * r(), 0.4 + 2 * r(), 0.5 + 6 * r())
      fill(grad(0, 256, '#21130f50', '#3122150b', '#3a33205b'))
    } else if (id === 60) {
      fill('#666359')
      for (let i = 0; i < 10; i++)
        for (let j = 0; j < 10; j++) {
          const x = i * 25.6,
            y = j * 25.6
          const rose = i === 1 || i === 8 || ((i === 4 || i === 5) && j % 5 === 1)
          fill(
            rose
              ? pick(r, ['#99594b', '#9d6359', '#ad7568'])
              : pick(r, ['#c5bfb5', '#c9c1b2', '#c8c8c3', '#b7b4ab']),
            x + 0.54,
            y + 0.45,
            24.6,
            24.7,
          )
          fill('#ffffff55', x + 0.8, y + 0.8, 24, 1.4)
        }
      for (let k = 0; k < 6000; k++) fill('#31251a26', r() * 256, r() * 256, 1 + 2 * r(), 0.7 + 2 * r())
    } else if (id === 61) {
      for (let i = 0; i < 16; i++) {
        const x = 16 * i + 8
        fill('#313534', x - 1.65, 25, 3.3, 231)
        fill('#696a62', x - 1.6, 29, 1, 221)
        c.fillStyle = '#393b38'
        c.beginPath()
        c.moveTo(x, 1)
        c.lineTo(x + 5, 23)
        c.lineTo(x, 38)
        c.lineTo(x - 5, 23)
        c.closePath()
        c.fill()
      }
      for (const top of [48, 65, 220]) {
        fill('#232827', 0, top, 256, 10)
        fill('#8b877b', 0, top, 256, 2)
      }
    } else if (id === 62) {
      // Bus stop pictogram, no fictional service or route number.
      fill('#204b7c')
      fill('#fbf9ee', 12, 12, 232, 232)
      fill('#262d30', 38, 66, 180, 122)
      for (let i = 0; i < 4; i++) fill('#d8e4e2', 45 + i * 43, 76, 36, 53)
      for (const x of [78, 176]) {
        c.fillStyle = '#272e30'
        c.beginPath()
        c.arc(x, 188, 21, 0, tau)
        c.fill()
        c.fillStyle = '#cfcdc3'
        c.beginPath()
        c.arc(x, 188, 10, 0, tau)
        c.fill()
      }
    } else if (id === 63) {
      for (let i = 0; i < 920; i++) {
        const x = 256 * r(),
          y = 265 - r() ** 2 * 215
        const lean = (r() - 0.5) * 35
        c.beginPath()
        c.moveTo(x, 260)
        c.quadraticCurveTo(x, y + 31, x + lean, y)
        c.lineTo(x + 2 + r() * 3, 260)
        c.fillStyle = pick(r, ['#424526', '#566434', '#77793e', '#ac9657', '#80824c', '#92895e'])
        c.fill()
      }
      fill(grad(110, 146, '#070b0100', '#171807ae'), 0, 210, 256, 46)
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
    } else if (id >= SUN_CANOPY && id <= SAND_CONTACT) {
      c.clearRect(0, 0, 256, 256)
      if (id === SUN_CANOPY) {
        const penumbra = c.createRadialGradient(128, 128, 0, 128, 128, 126)
        penumbra.addColorStop(0, '#22222a91')
        penumbra.addColorStop(0.65, '#24232a90')
        penumbra.addColorStop(0.82, '#2a273155')
        penumbra.addColorStop(1, '#352d2d00')
        fill(penumbra)
      } else if (id === SAND_CONTACT) {
        // An unprojected footprint, with a soft skirt that survives grazing views.
        const footprint = c.createRadialGradient(128, 128, 0, 128, 128, 125)
        footprint.addColorStop(0, '#140e0ac4')
        footprint.addColorStop(0.29, '#1d17117e')
        footprint.addColorStop(0.62, '#251e1737')
        footprint.addColorStop(1, '#342c2300')
        fill(footprint)
      } else {
        c.shadowColor = id === SUN_CHAIR ? '#251f1978' : '#201b19a6'
        c.shadowBlur = id === SUN_POST ? 41 : 29
        // Paint just the blurred copy to avoid a hard border on the sand.
        c.shadowOffsetX = 320
        if (id === SUN_POST) fill('#463b2a', 79 - 320, 0, 98, 256)
        else fill('#463b2a', 51 - 320, 34, 154, 188)
        c.shadowColor = 'transparent'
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
  mesh(mat: T.Material, group: T.Group, shadow: boolean, glazing = false) {
    if (!this.idx.length) return
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uv, 2))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    if (glazing) {
      // Each atlas quad represents a single opening. Stable across tile rebuilds.
      const rooms = new Uint8Array(this.pos.length / 3)
      for (let i = 0; i < rooms.length; i += 4) {
        const j = i * 3
        rooms.fill(hash(this.pos[j], this.pos[j + 2] + this.pos[j + 1] * 0.17) & 255, i, i + 4)
      }
      g.setAttribute('roomSeed', new T.BufferAttribute(rooms, 1, true))
    }
    g.setIndex(this.idx)
    g.computeVertexNormals()
    const m = new T.Mesh(g, mat)
    m.castShadow = shadow
    m.receiveShadow = true
    group.add(m)
  }
}

export type Layers = {
  labels: Batch
  fabric: Batch
  displays: Batch
  atlas: SignAtlas
  solid: Batch
  glass: Batch
  cutout: Batch
  leaves: Batch
  shade: Batch
}
const white = 0xffffff
// Gains above 1.5 on the plain white atlas square tag a practical light.
// Kept in the existing opaque vertex stream instead of a draw per fixture.
const lightGain = 2
// A frame along one footprint edge. Local +z points towards the street.
export function facade(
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
      if (d > 0 && room < 0.22) d *= room / 0.22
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
  display?: number
  index: number
  background: string
  ink: string
  point?: Point
}
export type Frontage = {
  house: House
  background?: boolean
  design?: Design
  face: number
  labels: Placard[]
  coastal: boolean
  yard?: ShoreYard
  terrace?: Furnishing[]
  garden?: { path: number; barriers: [number, number][]; depth: number }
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
  'veterinary',
  'automotive_service',
  'building_or_construction_service',
])
function namedSigns(world: World): SignAtlas {
  // A geocoded point alone does not determine which property it occupies.
  // Only records that the GIS import assigned to this footprint may be labelled.
  const records = new Map<number, Place[]>(),
    labels = new Map<number, Placard[]>()
  for (const p of world.places ?? []) {
    if (
      p.approximate ||
      p.buildingId == null ||
      !p.name?.trim() ||
      (!p.source?.startsWith('osm:') && !p.evidenceURL)
    )
      continue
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
      const [background, ink] = retail
        ? signPaint(kind, label)
        : b.id === -15336
          ? ['#edd477', '#272728']
          : b.id === 997240217
            ? ['#ecdcc4', '#35322d']
            : b.id === -46723
              ? ['#d694ac', '#481f45']
              : ['#363639', '#e7d7b7']
      const display = retail ? displayType(kind, label) : undefined
      const labelInfo = { text: label, retail, display, index: all.length, background, ink, point }
      all.push(labelInfo)
      signs.push(labelInfo)
    }
    // The courtyard nameplate is a site marker, not a tenant of either block.
    if (b.id === west66) {
      const name = world.places.find((p) => p.source === teachersSource)?.name
      if (name) add(name, 'residential')
    }
    for (const p of records.get(b.id) ?? []) {
      const title =
        p.source === 'osm:node/9056442781'
          ? 'Little Caesars Pizza'
          : p.name.startsWith('A101 ')
            ? 'A101'
            : p.name
      add(title, p.kind, [p.x, p.z])
    }
    if (!signs.length && b.id > 0 && b.name) add(b.name, b.kind ?? 'building')
    if (b.addresses?.length === 1 && b.addresses[0].includes('No:')) add(b.addresses[0], 'address')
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
  for (const { text, index, background, ink, retail, display } of all) {
    c.save()
    c.translate((index % columns) * 512, Math.floor(index / columns) * h)
    c.fillStyle = background
    c.fillRect(0, 0, 512, h)
    c.strokeStyle = '#eee5ce60'
    c.lineWidth = 1.8
    c.strokeRect(7, 7, 498, h - 14)
    if (retail) {
      c.fillStyle = ink
      c.fillRect(12, h - 10, 488, 2)
      if (display === 0) {
        c.fillRect(21, h * 0.14, 61, h * 0.7)
        c.fillStyle = background
        c.font = '900 ' + Math.round(h * 0.71) + 'px Arial'
        c.textBaseline = 'middle'
        c.fillText('E', 30, h * 0.526, 45)
      }
    }
    c.font = 'bold ' + Math.round(h * (retail ? 0.74 : 0.62)) + 'px Arial'
    c.fillStyle = ink
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.fillText(text, display === 0 ? 284 : 256, h * 0.53, display === 0 ? 398 : 468)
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
    face: observedFace(house.id, points, face),
    labels: signs.labels.get(house.id ?? NaN) ?? [],
    coastal,
    boulevard,
    clearance: points.map((p, i) => wallClearance(p, points[(i + 1) % points.length], roads)),
  }
}
export function placeLabel(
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
  l.labels.quad(
    at(x, y, d),
    at(x + w, y, d),
    at(x + w, y + h, d),
    at(x, y + h, d),
    label.retail ? white : 0x000000,
  )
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
    clay = buildingColor(front.house.roofColor) ?? 0xb56542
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
function bayCount(w: number, school: boolean, modern: boolean, compact: boolean, design?: Design) {
  return Math.max(1, Math.round(w / (design?.spacing ?? (school ? 3.1 : modern ? 3.72 : compact ? 3.18 : 3.4))))
}
const buildingColor = (hex?: string) =>
  hex && /^#[0-9a-f]{6}$/i.test(hex) ? Number.parseInt(hex.slice(1), 16) : undefined
function isUtility(h: House) {
  return (
    ['industrial', 'harbour', 'pitch', 'park', 'military'].includes(h.zone ?? '') ||
    ['warehouse', 'industrial', 'garage', 'garages', 'shed', 'service', 'farm_auxiliary'].includes(
      h.kind ?? '',
    )
  )
}
function isSchool(h: House) {
  return h.kind === 'school' || h.zone === 'school'
}
function facadeStyle(front: Frontage) {
  const { house, coastal, labels } = front,
    p = house.points
  const floors = T.MathUtils.clamp(house.levels ?? Math.round(house.height / 3.1), 1, 16)
  const maxEdge = Math.max(
    ...p.map(([x, z], i) => Math.hypot(p[(i + 1) % p.length][0] - x, p[(i + 1) % p.length][1] - z)),
  )
  const home = residence(house)
  const profile = facades.get(house.id ?? NaN) ?? shopProfile(house.id) ?? home
  const villa = house.kind === 'house' || floors <= 2
  const mosque = house.kind === 'mosque'
  const school = isSchool(house) || labels.some((s) => s.text.includes('OKULU'))
  const office = house.kind === 'commercial' || labels.some((s) => s.text.includes('MERKEZ OFİS'))
  const institutional = mosque || school || office || isUtility(house)
  const classic = front.boulevard.length > 0 && !institutional && floors <= 4
  const compact = maxEdge < 14
  const modern =
    !classic &&
    !profile &&
    !institutional &&
    !villa &&
    ((coastal && floors >= 4) || maxEdge >= 18 || house.name?.includes('İnci Evler') === true)
  return {
    maxEdge,
    floors,
    profile,
    home,
    villa,
    mosque,
    school,
    office,
    institutional,
    classic,
    compact,
    modern,
  }
}
// An estimate of the immediate entrance area, never a surveyed parcel line.
// Only use free space between a street-facing entrance and its nearest walk.
function entranceSpace(front: Frontage, roads: Segment[], walls: Segment[], obstacles: House[]) {
  const { house, face } = front
  if (
    house.id === -15330 ||
    house.id === -31889 ||
    front.boulevard.length ||
    front.labels.some((l) => l.retail)
  )
    return
  const { institutional, modern, compact } = facadeStyle(front)
  if (institutional) return
  const [x, z] = house.points[face],
    [u, v] = house.points[(face + 1) % house.points.length]
  const width = Math.hypot(u - x, v - z)
  if (width < 4.7 || width > 40) return
  const tx = (u - x) / width,
    tz = (v - z) / width
  const point = (a: number, d: number): Point => [x + tx * a - tz * d, z + tz * a + tx * d]
  const count = bayCount(width, false, modern, compact, front.design)
  const center = ((Math.floor((count - 1) * 0.5) + 0.5) * width) / count
  let distance = 0,
    sidewalk = 1.4
  const opening: [number, number] = [center - 1.19, center + 1.19]
  for (const road of roads) {
    const [a, b] = point(center, 0),
      dot = (a - road.x) * road.dx + (b - road.z) * road.dz
    const t = Math.min(1, Math.max(0, dot * road.inv))
    const dx = road.x + t * road.dx - a,
      dz = road.z + t * road.dz - b
    const len = Math.hypot(dx, dz)
    const facing = (-tz * dx + tx * dz) / len
    if (facing <= 0.65) continue
    const d = (len - road.clearance) / facing
    if (d < 0.6 || d > 17 || (distance && distance < d)) continue
    distance = d
    sidewalk = road.walk ?? 1.4
  }
  if (!distance) return
  const doorway = wallClearance(point(opening[0], 0), point(opening[1], 0), roads)
  const path = Math.min(distance - 0.18, doorway - 0.12)
  if (path < 0.4 || path + sidewalk < distance) return
  if (walls.some((w) => wallClearance(point(center, 0), point(center, path), [w]) < 1.14)) return
  const depth = Math.min(8.5, distance - sidewalk - 0.51, front.clearance[face] - sidewalk - 0.41)
  const barriers: [number, number][] = []
  front.garden = { path, depth, barriers }
  if (depth < 1.75 || distance > 13 || width < 7.5) return
  const edges: [number, number][] = [
    [0.42, opening[0] - 0.18],
    [opening[1] + 0.18, width - 0.42],
  ]
  for (const [a, b] of edges) {
    if (b - a < 1.34 || wallClearance(point(a, depth), point(b, depth), walls) < 1.02) continue
    if (wallClearance(point(a, depth), point(b, depth), roads) < sidewalk + 0.26) continue
    if (
      wallClearance(point(a, 0), point(a, depth), walls) < 0.45 ||
      wallClearance(point(b, 0), point(b, depth), walls) < 0.45
    )
      continue
    barriers.push([a, b])
    obstacles.push({
      kind: 'prop',
      height: 0.91,
      points: [
        point(a, depth - 0.13),
        point(b, depth - 0.13),
        point(b, depth + 0.13),
        point(a, depth + 0.13),
      ],
    })
  }
}

// Local coordinates are the same ones used by fitTerrace. Floor slabs sit
// at 9.3 cm and adjoining paving at 11.5 cm. Sink only the furniture feet.
function terraceProps(
  l: Layers,
  frame: ReturnType<typeof facade>,
  items: Furnishing[],
  paint: number,
  close: boolean,
) {
  const { at, box, panel } = frame
  const steel = 0x303838,
    wood = 0xb5764e
  for (const { kind, u, d, span, depth } of items) {
    const x0 = u - span * 0.77,
      x1 = u + span * 0.77,
      z0 = d - depth * 0.8,
      z1 = d + depth * 0.8
    if (close)
      l.shade.quad(at(x0, 0.124, z1), at(x1, 0.124, z1), at(x1, 0.124, z0), at(x0, 0.124, z0), white, SHADOW)
    if (kind === 'planter') {
      box(u - 0.24, 0.083, d - 0.226, 0.48, 0.506, 0.452, 0x985737)
      box(u - 0.263, 0.54, d - 0.244, 0.526, 0.09, 0.488, 0xc1845d)
      box(u - 0.22, 0.625, d - 0.211, 0.44, 0.017, 0.422, 0x443328)
      for (const off of [-0.1, 0.08])
        panel(u - 0.425, 0.56, d + off, 0.85, 0.82, 0xcddd9b, LEAVES + 1, l.leaves)
      l.leaves.quad(
        at(u, 0.56, d - 0.4),
        at(u, 0.56, d + 0.4),
        at(u, 1.35, d + 0.4),
        at(u, 1.35, d - 0.4),
        0xe0eace,
        LEAVES,
      )
      panel(u - 0.265, 0.8, d + 0.14, 0.53, 0.25, white, 52)
    } else if (kind === 'bench') {
      for (const side of [-0.71, 0.71]) {
        for (const v of [-0.19, 0.14]) box(u + side - 0.031, 0.073, d + v, 0.062, 0.466, 0.065, steel)
        box(u + side - 0.035, 0.433, d - 0.26, 0.07, 0.556, 0.057, steel)
      }
      for (let i = 0; i < 4; i++) box(u - 0.915, 0.54, d - 0.23 + i * 0.124, 1.83, 0.053, 0.111, wood)
      for (let i = 0; i < 3; i++) box(u - 0.915, 0.665 + i * 0.122, d - 0.204, 1.83, 0.105, 0.043, wood)
    } else {
      box(u - 0.236, 0.096, d - 0.236, 0.472, 0.065, 0.472, steel)
      box(u - 0.057, 0.122, d - 0.057, 0.114, 0.749, 0.114, steel)
      box(u - 0.419, 0.84, d - 0.414, 0.838, 0.062, 0.828, wood)
      if (close) {
        for (let i = 0; i < 6; i++)
          box(u - 0.405 + i * 0.138, 0.902, d - 0.406, 0.122, 0.011, 0.812, 0xd79a63)
        box(u - 0.079, 0.914, d - 0.072, 0.158, 0.116, 0.144, 0xf3dcc2)
        panel(u - 0.143, 1, d, 0.286, 0.268, white, LEAVES + 1, l.leaves)
        panel(u - 0.125, 1.07, d + 0.05, 0.25, 0.134, white, 52)
      }
      for (const side of [-1, 1]) {
        const x = u + 0.774 * side
        for (const i of [-0.178, 0.178])
          for (const j of [-0.172, 0.172])
            box(x + i - 0.021, 0.084, d + j - 0.021, 0.042, 0.464, 0.042, steel)
        box(x - 0.226, 0.54, d - 0.233, 0.452, 0.068, 0.466, paint)
        for (const j of [-0.192, 0.192])
          box(x + 0.19 * side - 0.02, 0.564, d + j - 0.022, 0.04, 0.443, 0.044, steel)
        for (let i = 0; i < 3; i++)
          box(
            x + 0.19 * side - 0.025,
            0.716 + i * 0.098,
            d - 0.221,
            0.05,
            0.083,
            0.442,
            i === 1 ? wood : paint,
          )
      }
    }
  }
}

function drawYard(l: Layers, yard: ShoreYard, close: boolean, label?: Placard) {
  const stone = [0xb5afa5, 0x9d907c, 0xb7a18f, 0xb9b1a0][yard.style]
  const metal = [0x32454c, 0x3e403d, 0x59443a, 0x293638][yard.style]
  let signed = false
  for (const run of yard.runs) {
    const { x, z, tx, tz, length, gate } = run
    const { box, panel, at } = facade(l.solid, x, z, tx, tz)
    const base = [0.48, 0.65, 0.42, 0.74][yard.style]
    const count = Math.max(1, Math.ceil(length / 2.48))
    const span = length / count
    box(0, -0.057, -0.094, length, base + 0.057, 0.188, stone)
    box(-0.026, base, -0.119, length + 0.052, 0.072, 0.238, 0xe1dbcd)
    box(0, 1.016, -0.032, length, 0.06, 0.064, metal)
    for (let k = 0; k < count; k++) {
      const a = k * span
      const tile = yard.style === 1 || yard.style === 3 ? 57 : 59
      panel(a, 0, 0.097, span, base, stone, tile)
      if (yard.style === 2 || yard.style === 1) {
        const boards = yard.style === 2 ? 5 : 3
        const step = (0.944 - base) / boards
        for (let j = 0; j < boards; j++) {
          const y = base + 0.092 + j * step
          if (close) box(a, y, -0.034, span, step - 0.026, 0.068, yard.style === 2 ? 0x8e6448 : metal)
          else panel(a, y, 0, span, step - 0.026, yard.style === 2 ? 0x8e6448 : metal)
        }
      } else panel(a, base + 0.064, 0, span, 0.961 - base, white, yard.style === 0 ? 61 : RAIL, l.cutout)
      if (close) {
        if (k) box(a - 0.033, base, -0.04, 0.066, 1.028 - base, 0.08, metal)
        l.shade.quad(
          at(a - 0.21, 0.015, 0.58),
          at(a + span + 0.21, 0.015, 0.58),
          at(a + span + 0.21, 0.015, -0.58),
          at(a - 0.21, 0.015, -0.58),
          white,
          SHADOW,
        )
        if (gate) panel(a + 0.05, 0.014, 0.113, span - 0.1, 0.157, white, 63, l.leaves)
      }
    }
    if (!gate) continue
    for (const u of [0, length]) {
      box(u - 0.126, -0.042, -0.137, 0.252, 1.268, 0.274, stone)
      box(u - 0.154, 1.21, -0.157, 0.308, 0.068, 0.314, 0xe1dbd2)
      if (close) {
        box(u - 0.091, 1.278, -0.095, 0.182, 0.067, 0.19, metal)
        box(u - 0.077, 1.345, -0.08, 0.154, 0.149, 0.16, 0xeee0b9)
        panel(u - 0.069, 1.351, 0.081, 0.138, 0.137, 0xffdea1, 24, l.solid, lightGain)
        box(u - 0.095, 1.494, -0.096, 0.19, 0.038, 0.192, metal)
      }
    }
    if (label && !signed) {
      const sw = Math.min(length - 0.28, 1.82)
      const u = length - sw - 0.14
      box(u - 0.024, 0.69, 0.037, sw + 0.048, 0.374, 0.082, metal)
      placeLabel(l, at, label, u, 0.716, 0.129, sw, 0.323)
      signed = true
    }
  }
}

function gardenWall(
  l: Layers,
  frame: ReturnType<typeof facade>,
  garden: NonNullable<Frontage['garden']>,
  modern: boolean,
) {
  const { depth: d, barriers } = garden
  const { box, panel, at } = frame
  for (const [a, b] of barriers) {
    const w = b - a,
      segments = Math.max(1, Math.round(w / 2.37))
    const foot = modern ? 0.62 : 0.49
    box(a, -0.094, d - 0.104, w, foot + 0.094, 0.208, modern ? 0xc4b7a9 : 0x766859)
    box(a - 0.023, foot, d - 0.13, w + 0.046, 0.073, 0.26, 0xc3bbae)
    for (let i = 0; i <= segments; i++) {
      const u = a + (i * w) / segments
      if (i === 0 || i === segments) {
        box(u - 0.104, -0.05, d - 0.129, 0.208, 1.19, 0.258, modern ? 0x8d867e : 0xc4baab)
        box(u - 0.121, 1.14, d - 0.15, 0.242, 0.06, 0.3, 0xd5d0c2)
      } else panel(u - 0.024, foot, d + 0.008, 0.048, 0.58, 0x3a3d3b)
      if (i === segments) break
      const span = w / segments
      panel(u, 0, d + 0.107, span, foot, white, modern ? 57 : 59, l.solid, modern ? 0.75 : 1)
      panel(u, foot + 0.073, d, span, 0.59, white, modern ? RAIL : 61, l.cutout)
      panel(u, 0.0, d + 0.16, span, 0.19, 0xd1d2b6, 63, l.leaves)
      panel(u, foot + 0.064, d - 0.31, span, 0.37, 0xdde2ca, 63, l.leaves)
      l.shade.quad(
        at(u - 0.22, 0.012, d + 0.65),
        at(u + span + 0.22, 0.012, d + 0.65),
        at(u + span + 0.22, 0.012, d - 0.65),
        at(u - 0.22, 0.012, d - 0.65),
        white,
        SHADOW,
      )
    }
  }
}

// Sahil Park's central four-lobed tensile pavilion and the smaller shade
// sails. Satellite footprints set position and scale; angles, ribs and
// fabric tension are estimates from oblique park views. No tenancy implied.
function parkPavilion(l: Layers, h: House, detail: number) {
  const big = h.id === -36141,
    row = h.id === -28829
  const [x, z] = h.points[0],
    [x2, z2] = h.points[1]
  const len = Math.hypot(x - x2, z - z2),
    tx = (x2 - x) / len,
    tz = (z2 - z) / len
  const axes = h.points.map(([a, b]) => [(a - x) * tx + (b - z) * tz, (b - z) * tx - (a - x) * tz])
  const range = (j: number) => {
    const v = axes.map((a) => a[j]),
      min = Math.min(...v),
      max = Math.max(...v)
    return [(min + max) * 0.5, (max - min) * 0.5]
  }
  const [u, w] = range(0),
    [v, d] = range(1)
  const { at, box, panel } = facade(l.solid, x + tx * u - tz * v, z + tx * v + tz * u, tx, tz)
  const canvas = 0xfffcf3,
    steel = 0xe5e5dc
  const sections = row ? 3 : 1
  const span = w / sections
  box(-w, -0.102, -d, 2 * w, 0.209, 2 * d, 0xc6beb1)
  if (big) {
    // Glazed core is inset beneath the sail. The ML footprint includes
    // awning projections, so no additional structure outside the footprint.
    box(-6.25, 0.06, -4.9, 12.5, 3.51, 9.8, 0x475054)
    for (const side of [1, -1]) {
      for (let k = 0; k < 5; k++) panel(-6.25 + k * 2.5, 0.32, side * 4.94, 2.48, 3.08, white, 21, l.glass)
      box(-6.65, 3.47, side * 5.1 - 0.17, 13.3, 0.22, 0.34, 0x6a5441)
      for (let j = 0; j < 9; j++) box(-6.4 + j * 1.6, 0.094, side * 5.1 - 0.056, 0.106, 3.61, 0.112, 0x96836a)
    }
    for (const side of [1, -1]) {
      for (let i = 0; i < 4; i++) {
        const a = side * 6.28,
          z = -4.9 + 2.45 * i
        l.glass.quad(at(a, 0.33, z), at(a, 0.33, z + 2.42), at(a, 3.35, z + 2.42), at(a, 3.35, z), white, 21)
        box(a - 0.06, 0.18, z, 0.12, 3.41, 0.12, 0x917d64)
      }
      for (let k = 0; k < 4; k++) {
        const p = side * (6.2 - k * 3.45)
        box(p - 0.82, 0.11, side * 8.71 - 0.4, 1.64, 0.62, 0.8, 0x9f8b73)
        panel(p - 0.82, 0.13, side * 8.71 + 0.404, 1.64, 0.61, 0xb4a699, 53)
        panel(p - 0.85, 0.63, side * 8.71, 1.7, 0.77, 0xe0ecc7, LEAVES + 2, l.leaves)
      }
    }
    box(-6.62, 3.51, -5.1, 13.24, 0.23, 10.2, 0x453f36)
  }
  for (let part = 0; part < sections; part++) {
    const origin = (part + 0.5) * span * 2 - w
    const point = (s: number, t: number) => {
      const a = s * s,
        b = t * t
      const high = big
        ? 8.2 + 2.6 * (a + b) - 4.3 * (a - b) ** 2 - 1.26 * a * b
        : 2.9 + 1.9 * (1 - Math.abs(s)) * (1 - Math.abs(t)) + 0.36 * a * b
      return at(origin + span * s * (0.9 + 0.12 * b), high, d * t * (0.9 + 0.12 * a))
    }
    const grid = big ? (detail === 2 ? 24 : 10) : 6
    for (let i = 0; i < grid; i++)
      for (let j = 0; j < grid; j++) {
        const s = (2 * i) / grid - 1,
          t = (2 * j) / grid - 1,
          step = 2 / grid
        const a = point(s, t),
          b = point(s + step, t),
          c = point(s + step, t + step),
          e = point(s, t + step)
        l.solid.quad(a, e, c, b, canvas, 24, 1.12)
      }
    for (const side of [-1, 1]) {
      for (const dir of [-1, 1]) {
        if (big) {
          const post = (r: number) =>
            at(dir * (6.9 + 6.1 * r * r), 0.09 + 11.7 * r, side * (6.9 + 6.1 * r * r))
          for (let i = 0; i < 8; i++)
            branch(l.solid, post(i / 8), post((i + 1) / 8), 0.185 - i * 0.008, 0.177 - i * 0.008, steel)
          branch(l.solid, post(0), point(dir, 0), 0.116, 0.083, steel)
          branch(l.solid, post(0), point(0, side), 0.116, 0.083, steel)
        } else if (!part || dir === 1)
          branch(l.solid, at(origin + dir * span, 0.08, side * d), point(dir, side), 0.063, 0.041, steel)
      }
      if (detail)
        for (let i = 0; i < grid; i++) {
          const lower = ([a, b, c]: XYZ): XYZ => [a, b - (big ? 0.112 : 0.06), c]
          for (const axis of [0, 1]) {
            const edge = (s: number) => (axis ? point(s, side) : point(side, s))
            const a = edge((i * 2) / grid - 1),
              b = edge(((i + 1) * 2) / grid - 1)
            l.solid.quad(lower(a), lower(b), b, a, steel)
          }
        }
    }
  }
}
const parkSails = new Set([-36141, -28829, -4106, -48667, -53227, -29605])

function buildHouse(l: Layers, front: Frontage, detail: number) {
  if (buildSite66(l, front, detail, facade, placeLabel)) return
  if (buildCampus(l, front, detail, facade, branch, placeLabel)) return
  const { house, face, labels, coastal } = front
  if (house.id === -68093) forecourt(l, facade, branch, detail)
  if (house.zone === 'park' && parkSails.has(house.id ?? 0)) return parkPavilion(l, house, detail)
  if (house.id === -15330 && beachHouse(l, front, detail)) return
  const { maxEdge, profile, home, villa, mosque, school, office, institutional, classic, compact, modern } =
    facadeStyle(front)
  const p = house.points,
    n = p.length
  const shoreHut = house.id === -31889
  const floors = shoreHut ? 1 : T.MathUtils.clamp(house.levels ?? Math.round(house.height / 3.1), 1, 16)
  const utility = isUtility(house)
  const roofY = shoreHut ? 3.03 : house.height * (mosque && !profile ? 0.59 : 1)
  const floorCount = mosque ? 2 : floors
  const h = roofY / floorCount
  const cx = p.reduce((s, b) => s + b[0], 0) / n,
    cz = p.reduce((s, b) => s + b[1], 0) / n
  const spanX = Math.max(...p.map((i) => i[0])) - Math.min(...p.map((i) => i[0]))
  const spanZ = Math.max(...p.map((i) => i[1])) - Math.min(...p.map((i) => i[1]))
  const longWing = maxEdge >= 24 && floors >= 3
  const observed = buildingColor(house.wallColor)
  const casementSeed = Math.abs(hash(cx, cz))
  const plan = front.design
  const finish =
    !observed && !profile && !institutional && !house.wallMaterial && !front.background
      ? estimatedFinish(casementSeed)
      : undefined
  // In the absence of an individual survey, use the local construction
  // types observed on similar low-rise, broad and narrow residential blocks.
  const bayWindows = plan
    ? plan.kind === 'bay'
    : !profile && !institutional && !modern && !villa && floors === 3 && maxEdge >= 13.5
  const insetBands = plan
    ? plan.kind === 'frame'
    : !profile && !institutional && floors >= 3 && (modern || (maxEdge >= 10.2 && maxEdge < 13.1))
  const warmBrick = house.wallMaterial === 'brick'
  const neutralSiding = plan
    ? plan.kind === 'coast'
    : house.wallMaterial === 'siding' || (!profile && compact && !modern && !institutional)
  const wall =
    observed ??
    profile?.shell ??
    finish?.shell ??
    (warmBrick ? 0xcb8f77 : utility ? 0xd0ccc2 : undefined) ??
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
            : insetBands
              ? 0xf1ede3
              : bayWindows
                ? 0xf4efeb
                : villa
                  ? 0xf2e0c6
                  : compact
                    ? 0xe3c8b7
                    : floors === 3
                      ? 0xeee7dc
                      : 0xe8e0d6)
  const accent =
    profile?.trim ??
    finish?.trim ??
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
            : insetBands
              ? 0x966654
              : bayWindows
                ? 0x9c7b5d
                : villa
                  ? 0x986547
                  : compact
                    ? 0x956e58
                    : floors === 3
                      ? 0xa28f7b
                      : 0x8f7d70)
  const casing = finish?.frame ?? (modern ? 0x465054 : 0xf2eae1)
  const hip =
    (!plan || plan.pitch > 0 || !!house.roofShape) &&
    house.roofShape !== 'flat' &&
    !mosque &&
    !office &&
    n <= 5 &&
    maxEdge < 40
  const topY = roofY + 0.12
  // The smaller beach building has a surveyed gable and a low white shell.
  // The recorded elevation includes the ridge rather than a second storey.
  const gable = shoreHut && n === 4 && house.roofShape === 'gabled'
  if (gable) {
    const ends = [0, 2].map(
      (i) => [(p[i][0] + p[i + 1][0]) / 2, house.height, (p[i][1] + p[i + 1][1]) / 2] as XYZ,
    )
    const corner = (i: number): XYZ => [p[i][0], topY, p[i][1]]
    for (let j = 0; j < 2; j++) {
      const i = j * 2,
        peak = ends[j]
      l.solid.quad(corner(i), corner(i + 1), peak, peak, wall, 57)
      l.solid.quad(
        corner(i + 1),
        corner((i + 2) % 4),
        ends[1 - j],
        peak,
        buildingColor(house.roofColor) ?? 0xa84942,
        ROOF,
      )
    }
  }
  const ridgeY =
    topY +
    Math.min(
      2.8,
      Math.min(spanX, spanZ) *
        (house.roofShape ? 0.148 : (plan?.pitch ?? (profile?.finish === 'siding' ? 0.072 : 0.148))),
    )
  const roofColor = buildingColor(house.roofColor) ?? plan?.roof ?? (modern && !coastal ? 0x777675 : 0xb77254)
  if (
    detail &&
    n === 4 &&
    !institutional &&
    !shoreHut &&
    maxEdge > 8 &&
    Math.min(spanX, spanZ) > 6 &&
    !profile &&
    !front.background
  )
    roofPlant(l, cx, cz, hip ? ridgeY + 0.05 : roofY + 0.13, casementSeed, detail === 2)
  const roofTile = house.roofMaterial === 'metal' || utility ? 30 : ROOF
  const [fx, fz] = p[face],
    [fu, fv] = p[(face + 1) % n]
  const shopSigns = labels.filter((s) => s.retail)
  const plate = labels.find((s) => !s.retail)
  const numberPlate = labels.find((s) => !s.retail && s.text.includes('NO:'))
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
    const glazedBase = !institutional && !villa && front.boulevard.includes(j) && (!front.yard || !!profile)
    const cladding = profile?.finish === 'siding' || neutralSiding ? 53 : 57
    const fin = profile?.finish === 'ribbed' || (!profile && !modern && floors >= 4 && !institutional)
    const enclosed =
      (profile?.enclosed ||
        (plan?.style ?? finish?.style) === 'loggia' ||
        (!profile && !finish && !modern && !villa && (compact || classic))) &&
      (main || seaFacing)
    const room = Math.max(0, front.clearance[j] - 0.24)
    const { at, box, panel } = facade(l.solid, x, z, tx, tz, room, w)
    const eaves = Math.min(room * 0.65, hip ? 0.33 : 0.14)
    if (gable) {
      box(-0.055, roofY - 0.032, 0, w + 0.11, 0.164, 0.103, accent, true)
    } else if (hip) {
      const upper = (u: number): XYZ => [
        x + tx * u + (cx - x - tx * u) * 0.74,
        ridgeY,
        z + tz * u + (cz - z - tz * u) * 0.74,
      ]
      const a = upper(0),
        b = upper(w)
      if (detail === 2 && eaves > 0.05) {
        // Cap the joint where two courses of terracotta meet.
        const start = at(-eaves, topY + 0.019, eaves)
        const end: XYZ = [a[0], a[1] + 0.022, a[2]]
        const cap = (p: XYZ, k: number): XYZ => [
          p[0] + tx * 0.092 * k,
          p[1] + (1 - Math.abs(k)) * 0.053,
          p[2] + tz * 0.092 * k,
        ]
        for (const side of [-1, 1])
          l.solid.quad(cap(start, side), cap(start, 0), cap(end, 0), cap(end, side), roofColor, 24, 1.095)
      }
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
          roofTile,
        )
      }
      l.solid.quad(a, b, [cx, ridgeY + 0.05, cz], [cx, ridgeY + 0.05, cz], roofColor, roofTile)
      if (detail) box(-eaves, roofY - 0.12, 0, w + 2 * eaves, 0.24, eaves, modern ? 0x3e4142 : 0x66554a, true)
      else panel(0, roofY, 0, w, 0.14, roofColor)
    } else {
      if (detail) box(-0.08, roofY - 0.13, 0, w + 0.16, 0.42, 0.14, accent, true)
      else panel(0, roofY, 0, w, 0.16, accent)
    }
    if (house.zoneId === 279611074 && w > 4.2 && (wide || main) && roofY > 4) {
      workshop(l, { at, box, panel }, detail, w, roofY, casementSeed + j)
      continue
    }
    if (utility) {
      // Keep port workshops, park outbuildings and covered pitches free
      // of apartment windows, residential entrances and balconies.
      const shed = house.zone === 'pitch'
      const chunks = Math.max(1, Math.ceil(w / 5.8)),
        span = w / chunks
      for (let i = 0; i < chunks; i++) {
        const a = i * span
        if (!shed) {
          panel(a, -0.08, 0, span, roofY + 0.2, wall, utility && w > 12 ? 30 : 57)
          if (detail && span > 2 && roofY > 2.8) {
            if (main && i === Math.floor(chunks / 2))
              panel(a + 0.25, 0.05, 0.018, span - 0.5, Math.min(3.6, roofY - 0.38), 0xb8bdba, 54)
            else panel(a + 0.37, roofY - 1.5, 0.018, span - 0.74, 0.94, white, 16, l.glass)
          }
        }
        if (detail || shed) box(a, -0.06, -0.09, 0.15, roofY + 0.11, 0.21, 0x515658, true)
      }
      if (shed) panel(0, roofY - 0.51, 0, w, 0.62, 0xb6bcbd, 30)
      continue
    }
    if (w < 1.8) {
      panel(0, -0.08, 0, w, roofY + 0.16, wall, 0)
      continue
    }
    const count = bayCount(w, school, modern, compact, front.design),
      bay = w / count
    if (detail === 0) {
      if (main || seaFacing) {
        panel(0, roofY - 0.21, 0.016, w, 0.28, accent)
        if (floorCount > 1 && !institutional)
          for (const q of [0, w - bay]) panel(q, h, 0.012, 0.27, roofY - h, accent)
      }
      for (let k = 0; k < floorCount; k++)
        for (let i = 0; i < count; i++) panel(i * bay, k * h, 0, bay, h, wall, mosque ? 23 : 2 + 2 * (i % 4))
      continue
    }
    const close =
      detail === 2 &&
      (main ||
        wide ||
        seaFacing ||
        institutional ||
        !!profile ||
        front.clearance[j] < 12 ||
        (!!plan && w > 4.8 && room > 1.5))
    // Individual observations and their URLs live in city-profiles.ts.
    // Bay dimensions, construction details and illumination are estimates.
    const hotel = profile?.finish === 'hotel' && main
    const headquarters = house.id === 1308588666 && main
    if (hotel) {
      const center = (Math.floor((count - 1) / 2) + 0.5) * bay
      // Dark barrel-vaulted entrance canopy, with rim and metal ribs.
      const vault = (i: number, z: number): XYZ => {
        const a = (tau * i) / 20
        return at(center + Math.cos(a) * 1.41, 2.21 + 0.584 * Math.sin(a), z)
      }
      for (let i = 0; i < 10; i++) {
        l.solid.quad(vault(i, 0.318), vault(i, 1.46), vault(i + 1, 1.46), vault(i + 1, 0.318), 0x33323d)
        l.solid.quad(vault(i, 1.46), vault(i, 1.489), vault(i + 1, 1.489), vault(i + 1, 1.46), 0xb69f79)
        if (close && i % 2 === 1) {
          const a = vault(i, 0.318),
            b = vault(i, 1.48)
          l.solid.quad(a, b, [b[0], b[1] + 0.031, b[2]], [a[0], a[1] + 0.031, a[2]], 0xbdb5a2)
        }
      }
      for (let i = 0; i <= count; i++) {
        const a = i * bay
        box(a - 0.104, 0.114, 0, 0.208, h - 0.11, 0.242, 0xd4ba90, true)
        for (const y of [0.167, 2.115, h - 0.188])
          box(a - 0.129, y, 0.097, 0.258, 0.117, 0.17, 0xecd9b5, true)
        if (close)
          for (const d of [-0.052, 0.052])
            box(a + d - 0.013, 0.284, 0.218, 0.026, 1.83, 0.044, 0xf3deb5, true)
        if (i > 0 && i < count) {
          box(a - 0.057, h, 0.009, 0.114, roofY - h, 0.135, 0xf4e4ca, true)
          for (let k = 1; k < floorCount; k++) {
            box(a - 0.081, h * k + 0.23, 0.124, 0.162, 0.265, 0.082, accent, true)
            panel(a - 0.062, h * k + 0.255, 0.209, 0.124, 0.215, 0xffda91, 24, l.solid, lightGain)
          }
        }
        panel(a - 0.047, 2.124, 0.269, 0.094, 0.089, 0xffdf92, 24, l.solid, lightGain)
      }
    }
    if (headquarters) {
      box(0, h - 0.97, 0.148, w, 0.888, 0.112, 0xa52529, true)
      for (const y of [h - 0.998, h - 0.087]) box(0, y, 0.151, w, 0.052, 0.12, 0x454749, true)
      for (let k = 0; k <= count; k++)
        box(k * bay - 0.064, 0.092, 0.051, 0.128, h - 1.075, 0.164, 0x343c40, true)
    }
    const yard = main ? front.yard : undefined
    if (yard) drawYard(l, yard, close, numberPlate ?? plate)
    if (yard?.drive && close) {
      const drive = yard.drive,
        d = yard.depth
      const frame = facade(l.solid, x, z, tx, tz)
      const right = drive + 1.68
      // Open retractable vehicle gate with top runner and a recessed road track.
      frame.box(drive - 1.61, 0.003, d - 0.055, 3.23, 0.009, 0.112, 0x6d7070)
      const run = yard.runs.find(
        (q) => q.gate && Math.hypot(q.x - frame.at(right, 0, d)[0], q.z - frame.at(right, 0, d)[2]) < 0.12,
      )
      if (run) {
        const span = Math.min(3.2, run.length)
        for (const a of [0.134, 1.062]) frame.box(right, a, d - 0.223, span, 0.059, 0.064, 0x363c3d)
        for (let a = 0; a < span; a += 0.139)
          frame.box(right + a, 0.184, d - 0.218, 0.042, 0.89, 0.052, 0x475355)
        frame.box(right, 0.12, d - 0.345, 0.292, 0.29, 0.203, 0x57595d)
      }
    }
    if (close && (main || glazedBase)) {
      // Connect street-facing foyers to the walk, below its 11.5 cm surface.
      // The strip stops short of the nearest lane and never replaces a street.
      const open = !yard && (glazedBase || shopSigns.length > 0 || institutional)
      const deep = yard?.path ?? (open ? Math.min(12, room) : (front.garden?.path ?? Math.min(1.22, room)))
      if (main && front.garden) gardenWall(l, { at, box, panel }, front.garden, modern)
      const paved = open ? w : yard?.drive ? bay + 2.67 : Math.min(2.1, bay - 0.12)
      const start = open
        ? 0
        : yard?.drive
          ? yard.gate - 1.07
          : (Math.floor((count - 1) * 0.5) + 0.5) * bay - paved * 0.5
      // Paved garage aprons stay flush with the driveable ground. The
      // existing 11.5 cm sidewalk continues over them at the road edge.
      const base = yard?.drive ? 0.003 : 0.093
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
            l.solid.quad(
              at(a, base, d2),
              at(b, base, d2),
              at(b, base, d1),
              at(a, base, d1),
              white,
              yard ? (yard.style % 2 ? 60 : 55) : open || modern ? 55 : 60,
            )
          }
        }
        panel(start, -0.061, deep, paved, base + 0.061, 0x867f79)
        for (const a of [start, start + paved])
          l.solid.quad(at(a, -0.06, 0), at(a, -0.06, deep), at(a, base, deep), at(a, base, 0), 0x948d86)
      }
    }
    const entrance = Math.floor((count - 1) / 2)
    // Continue the masonry base up to the edges of the entrance threshold.
    if (close) {
      const depth = Math.min(1.45, w * 0.25)
      const contact = yard?.drive ? 0.015 : 0.124
      l.shade.quad(
        at(0, contact, depth),
        at(w, contact, depth),
        at(w, contact, -0.7),
        at(0, contact, -0.7),
        white,
        SHADOW,
      )
      const walkIn = main && !shopSigns.length && !mosque && !anonymousShop(house.id)
      const plinthEdge = (entrance + 0.17) * bay
      const plinth = (left: number, right: number) => {
        box(left, -0.11, -0.015, right - left, 0.42, 0.11, 0x6c6964, true)
        box(left, 0.3, 0.09, right - left, 0.057, 0.052, 0xd8d3ca, true)
      }
      if (walkIn) {
        plinth(-0.028, plinthEdge)
        plinth(plinthEdge + bay * 0.66, w + 0.028)
      } else plinth(-0.028, w + 0.028)
      for (let m = 0; m < count; m++) {
        if (walkIn && m === entrance) {
          for (const dx of [0, 0.83])
            panel((m + dx) * bay, -0.03, 0.1, bay * 0.17, 0.34, white, modern || institutional ? 19 : 59)
        } else panel(m * bay, -0.03, 0.1, bay, 0.34, white, modern || institutional ? 19 : 59)
        if (
          !(yard?.drive && m === Math.floor((count - 1) * 0.5) + 1) &&
          !glazedBase &&
          !institutional &&
          !shopSigns.length &&
          room > 1.3 &&
          (!main || m !== Math.floor((count - 1) * 0.5))
        ) {
          panel(m * bay + 0.05, -0.04, 0.27, bay - 0.16, 0.29, 0xc7cba3, 63, l.leaves)
        }
      }
    }
    if (plan && (main || seaFacing || wide) && room > 0.24 && w > 3.2 && h > 2.15)
      elevation({ at, box, panel }, plan, w, h, floorCount, count, accent, wall, close, !house.roofShape)
    if (home && (main || wide || seaFacing))
      apartmentTrim(
        home,
        { at, box, panel },
        w,
        h,
        floorCount,
        count,
        entrance,
        main && !shopSigns.length && !glazedBase,
        close,
      )
    const project = (s: Placard) => (s.point ? (s.point[0] - x) * tx + (s.point[1] - z) * tz : w * 0.5)
    const tenants = main ? [...shopSigns].sort((a, b) => project(a) - project(b)) : []
    const apartment = !institutional && floorCount > 1 && house.id !== -68093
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
        (plan
          ? hasBalcony(plan, i, count, entrance)
          : end ||
            (home?.gallery && count >= 4 && (i === 1 || i === count - 2) && i !== entrance) ||
            (count >= 6 && i % 4 === 1) ||
            (finish?.style === 'terrace' && count >= 4 && i === count - 2))
      const stair = main && i === entrance && !end && count > 2 && apartment
      const strong = (plan ? plan.kind === 'frame' : modern) && (balcony || stair)
      const exposed = main || seaFacing || wide
      for (let f = 0; f < floorCount; f++) {
        if (f > 0 && house.id === -68093) {
          panel(u, h, 0, bay, h, 0x504d49, 30)
          panel(u + 0.062, h + 0.22, 0.04, bay - 0.124, h - 0.65, 0x758490, 21, l.glass)
          box(u, h, 0, 0.107, h, 0.143, 0x363b40, true)
          box(u, roofY - 0.41, 0.079, bay, 0.35, 0.24, 0xe4e0d6, true)
          continue
        }
        if (f === 0 && main && close && anonymousShop(house.id)) continue
        const y = f * h
        if (f > 0 && enclosed && balcony) {
          // Stacked enclosed winter gardens follow the observed siding row.
          const winter = (casementSeed + j * 17 + i * 7 + f * 3) % 5
          const mullions = plan?.kind === 'ribbon' ? 3 : [4, 3, 5, 4, 3][winter]
          const anodized = plan?.kind === 'ribbon' ? plan.tint : winter === 2 ? 0x786f64 : 0xece9df
          const d = Math.min(0.91, bay * 0.3),
            sill = h * (plan?.kind === 'ribbon' ? 0.174 : 0.305),
            top = h - 0.145
          box(u, y, 0, bay, sill, d, wall, true)
          panel(u, y, d + 0.009, bay, sill, plan?.tint ?? wall, plan?.tile ?? cladding)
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
          if (close) {
            box(u, y + sill - 0.044, d - 0.03, bay, 0.058, 0.133, 0xd4cdc1, true)
            for (let k = 1; k < mullions; k++)
              panel(u + (k * bay) / mullions - 0.023, y + sill, d + 0.028, 0.046, top - sill, anodized)
            if (winter !== 1 && winter !== 4) panel(u, y + top - 0.41, d + 0.031, bay, 0.042, anodized)
            if (winter === 1 || winter === 3) {
              const leaf = bay / mullions
              const start = winter === 1 ? u : u + bay - leaf
              const drop = (top - sill) * (winter === 1 ? 0.44 : 0.68)
              panel(start, y + top - drop, d + 0.052, leaf, drop, 0xded9c9, 54)
              box(start, y + top - 0.102, d + 0.032, leaf, 0.102, 0.088, anodized, true)
            }
            panel(u, y + 0.018, d + 0.019, bay, 0.046, accent)
          }
          continue
        }
        if (f === 0 && yard?.drive && i === entrance + 1) {
          const gateWidth = Math.min(3.12, bay - 0.23),
            a = u + (bay - gateWidth) / 2
          const top = Math.min(2.37, h - 0.26)
          panel(u, 0, 0, bay, h, wall, cladding)
          panel(a, 0.008, 0.152, gateWidth, top - 0.008, modern ? 0x5f696c : 0x898a84, 54)
          if (close) {
            for (const q of [a - 0.076, a + gateWidth])
              box(q, 0.065, 0.054, 0.076, top - 0.055, 0.151, 0x404447, true)
            box(a - 0.08, top, 0.073, gateWidth + 0.16, 0.18, 0.23, 0x525a5b, true)
            for (let k = 0; k < 4; k++)
              panel(
                a + 0.16 + (k * (gateWidth - 0.28)) / 4,
                top - 0.416,
                0.163,
                (gateWidth - 0.48) / 4,
                0.174,
                0x506678,
                21,
                l.glass,
              )
            box(a + gateWidth / 2 - 0.119, 0.75, 0.156, 0.238, 0.049, 0.046, 0x3e403f, true)
          }
          continue
        }
        const retail =
          f === 0 && ((main && shopSigns.length > 0) || (glazedBase && !(main && i === entrance)))
        const entry = main && f === 0 && i === entrance && !retail
        if (retail || entry) {
          const top = headquarters ? h - 0.97 : Math.min(h - (tenants.length ? 0.72 : 0.52), 2.48),
            left = u + bay * 0.17
          const recess = close && retail && tenants.length ? Math.min(0.86, bay * 0.246) : 0
          const entranceCut = opening(left, 0.22, bay * 0.66, top - 0.22)
          const displayCut = opening(u + 0.08, 0.09, bay - 0.16, top - 0.09)
          const insetShop =
            close && retail && !tenants.length && !(profile?.rollups && (i === 1 || i === count - 2))
          if (close && (entry || insetShop))
            perforate(
              l,
              { at, box, panel },
              opening(u, y, bay, h),
              [entry ? entranceCut : displayCut],
              0,
              accent,
              30,
            )
          else if (!recess) panel(u, y, 0, bay, h, accent, 30)
          else {
            // Solid returns, ceiling and floor behind the mullions. Shop
            // textures form the back wall, with real parallax at the window.
            const c = 0xd9ceb8
            panel(u, top - 0.016, 0, bay, h - top + 0.016, accent, 30)
            panel(u, 0, 0, bay, 0.13, accent)
            for (const s of [u, u + bay - 0.08])
              box(s, 0.1, -recess - 0.01, 0.08, top - 0.09, recess + 0.066, c)
            box(u + 0.07, 0.09, -recess, bay - 0.14, 0.074, recess + 0.07, 0xa89b89)
            box(u + 0.07, top - 0.065, -recess, bay - 0.14, 0.07, recess + 0.07, c)
            box(u + 0.19, top - 0.096, -recess * 0.62, bay - 0.38, 0.036, 0.12, 0xffefc9)
            panel(
              u + 0.21,
              top - 0.097,
              -recess * 0.62 + 0.123,
              bay - 0.42,
              0.032,
              0xffe9c4,
              24,
              l.solid,
              lightGain,
            )
          }
          if (retail) {
            const shutter = profile?.rollups && !shopSigns.length && (i === 1 || i === count - 2)
            const shop = tenants[Math.floor((i * tenants.length) / count)]
            if (shop) {
              // Only one checkout or reception desk, next to the entrance.
              // Other bays alternate stocked shelving, coolers and seating.
              const counter = Math.min(count - 1, entrance + 1)
              const layout = i === counter ? 0 : 1 + (((i > counter ? i - 1 : i) + casementSeed) % 3)
              const cell = (shop.display ?? 7) + layout * 8
              const a = cell % 4,
                b = Math.floor(cell / 4)
              const s = (a + 0.012) / 4,
                t = 1 - (b + 0.988) / 8
              panel(
                u + 0.075,
                0.12,
                recess ? -recess : 0.046,
                bay - 0.15,
                top - 0.13,
                i === entrance ? 0xbdd3d8 : white,
                24,
                l.displays,
              )
              l.displays.uv.splice(
                l.displays.uv.length - 8,
                8,
                s,
                t,
                s + 0.244,
                t,
                s + 0.244,
                t + 0.122,
                s,
                t + 0.122,
              )
              const paint = Number.parseInt(shop.background.slice(1), 16)
              box(u + 0.01, top, 0.072, bay - 0.02, h - top - 0.097, 0.118, paint, true)
              if (close) {
                box(u + 0.05, 0.216, 0.128, bay - 0.1, 0.114, 0.045, paint, true)
                dressShop(box, u, bay, top, recess, i === entrance, shop.display ?? 7, room)
                if (i !== entrance && recess > 0.37) {
                  const d = -recess * 0.74
                  if (shop.display === 3 || shop.display === 4 || shop.display === 6) {
                    box(u + bay * 0.12, 0.164, d, 0.07, 0.64, 0.21, 0x645344)
                    box(u + bay * 0.88 - 0.07, 0.164, d, 0.07, 0.64, 0.21, 0x645344)
                    box(u + bay * 0.1, 0.804, d - 0.04, bay * 0.8, 0.065, 0.34, 0xb78f63)
                    for (const p of [0.24, 0.72]) {
                      box(u + bay * p, 0.868, d, 0.15, 0.14, 0.16, 0x945c43)
                      panel(u + bay * p - 0.09, 0.968, d + 0.082, 0.32, 0.37, white, LEAVES + 1, l.leaves)
                    }
                  } else if ((shop.display ?? 7) < 3) {
                    box(u + 0.13, 0.16, d, bay - 0.26, 0.27, 0.31, 0xbbb9b0)
                    for (let j = 0; j < 6; j++) {
                      const a = u + 0.19 + ((bay - 0.36) * j) / 6
                      const width = Math.min(0.34, (bay - 0.39) / 6)
                      box(a, 0.43, d + 0.034, width, 0.25 + (j % 3) * 0.072, 0.195, j % 2 ? paint : 0xe4cf9f)
                      panel(a + 0.01, 0.496, d + 0.233, width - 0.02, 0.095, 0xf1eddc)
                    }
                  }
                }
                if (i === entrance) {
                  if (numberPlate) placeLabel(l, at, numberPlate, u + 0.119, 1.704, 0.174, bay * 0.25, 0.182)
                  for (const v of [0.31, 0.69])
                    box(u + v * bay - 0.024, 0.21, 0.094, 0.048, top - 0.27, 0.061, 0x353d3f, true)
                  for (const v of [0.473, 0.527])
                    box(u + v * bay, 0.85, 0.12, 0.024, 0.49, 0.069, 0xc0c4bd, true)
                  box(u + bay * 0.5, 0.205, 0.103, 0.028, top - 0.23, 0.038, 0x373c3d, true)
                }
                if ((shop.display === 3 || shop.display === 4 || shop.display === 5) && room > 1.1) {
                  const color = shop.display === 5 ? 0x38614b : paint
                  for (let k = 0; k < 9; k++) {
                    const q = u + (k * bay) / 9,
                      r = q + bay / 9
                    const stripe = k % 2 ? 0xe8d5b1 : color
                    l.solid.quad(
                      at(q, top - 0.2, 0.986),
                      at(r, top - 0.2, 0.986),
                      at(r, top + 0.04, 0.21),
                      at(q, top + 0.04, 0.21),
                      stripe,
                    )
                    panel(q, top - 0.31, 0.985, r - q, 0.115, stripe)
                  }
                }
              }
            } else if (shutter)
              panel(u + 0.08, 0.09, 0.042, bay - 0.16, top - 0.09, i === 1 ? 0xada8a1 : 0x89665d, 54)
            else if (insetShop)
              casement(l, { at, box, panel }, displayCut, casementSeed, i, 21, 3, 0x495052, true, false)
            else panel(u + 0.08, 0.09, 0.041, bay - 0.16, top - 0.09, white, 21, l.glass)
            box(u, 0.05, 0, 0.12, top, 0.14, 0x282f31, true)
            if (close) {
              if (!shutter && !insetShop) {
                for (const v of shop && i === entrance ? [] : [0.333, 0.666])
                  box(u + bay * v - 0.024, 0.133, 0.042, 0.048, top - 0.13, 0.064, 0x464a48, true)
                panel(u + 0.1, top - 0.54, 0.105, bay - 0.16, 0.041, 0x283035)
                panel(u + 0.14, top - 0.122, 0.091, bay - 0.28, 0.07, 0xb5afa5)
              }
              // A recessed continuous ground-floor window line with a metal
              // transom, narrow projecting soffit and a stone window stool.
              box(u, 0.1, 0.055, bay, 0.115, 0.18, 0x827c70, true)
              box(u, top - 0.48, 0.05, bay, 0.065, 0.061, 0x696862, true)
              box(u, top - 0.045, 0.06, bay, 0.083, 0.54, 0x61615d, true)
              panel(u, top + 0.05, 0.04, bay, Math.max(0.08, h - top - 0.12), profile?.fascia ?? 0x646363, 30)
            }
            if (!shop && main && i === entrance)
              panel(u + bay * 0.31, 0.07, 0.12, bay * 0.38, top - 0.12, white, 17, l.glass)
          } else {
            const dw = bay * 0.66
            if (!close) panel(left, 0.22, 0.03, dw, top - 0.22, white, 17, l.glass)
            if (close) {
              portal(l, { at, box, panel }, entranceCut, casementSeed)
              perforate(
                l,
                { at, box, panel },
                opening(u + 0.029, 0.31, bay - 0.058, top - 0.22),
                [entranceCut],
                0.012,
                white,
                modern ? 18 : 59,
                0.79,
              )
              for (const edge of [left - 0.13, left + dw])
                box(edge, 0.18, 0.02, 0.13, top - 0.18, 0.16, 0xa69c8d, true)
              box(left - 0.23, top, 0.02, dw + 0.46, 0.105, 0.87, 0x33393b, true)
              box(left - 0.2, 0.03, 0.02, dw + 0.4, 0.11, 0.7, 0xc8c4bd, true)
              box(left - 0.13, 0.14, 0, dw + 0.26, 0.097, 0.4, 0xb7b3a9, true)
              box(left - 0.258, 1.21, 0.02, 0.116, 0.31, 0.06, 0x323934, true)
              panel(left - 0.242, 1.422, 0.083, 0.084, 0.068, 0x86bbbb)
              for (let k = 0; k < 4; k++) panel(left - 0.24, 1.237 + k * 0.041, 0.083, 0.081, 0.015, 0xd4c6a9)
              if (apartment && bay >= 2.68) {
                const a = left + dw + 0.146,
                  colour = [0x475958, 0x9d654e, 0x8a847a, 0x433e38][casementSeed % 4]
                const rows = Math.min(floors, 5)
                box(a, 0.86, 0.018, 0.274, 0.136 * rows, 0.136, colour, true)
                for (let k = 0; k < rows; k++) {
                  panel(a + 0.024, 0.923 + k * 0.136, 0.156, 0.226, 0.025, 0x292929)
                  panel(a + 0.028, 0.883 + k * 0.136, 0.156, 0.086, 0.022, 0xe7dbcd)
                }
                if (casementSeed % 3 === 1)
                  for (const a of [left - 0.077, left + dw])
                    box(a, 0.23, 0.052, 0.076, top - 0.23, 0.094, colour, true)
                if (casementSeed % 3 === 2)
                  for (let k = 0; k < 3; k++)
                    box(left - 0.186, top + 0.102, 0.177 + k * 0.205, dw + 0.372, 0.052, 0.082, colour, true)
              }
            }
            if (close && numberPlate && plate !== numberPlate) {
              const sx = left + dw + 0.144
              box(sx, 1.77, 0.018, 0.75, 0.205, 0.058, 0x343b40, true)
              placeLabel(l, at, numberPlate, sx, 1.77, 0.08, 0.75, 0.205)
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
        const french =
          apartment && !balcony && !stair && f > 0 && (modern || insetBands) && end && room > 0.59
        const tall = balcony || office || stair || shoreHut || french
        const highDoor = balcony && f > 0
        const clad =
          !!plan &&
          ((plan.kind === 'brick' && f > 0 && !stair && !balcony) ||
            ((plan.kind === 'garden' || plan.kind === 'arcade') && f === 0) ||
            (plan.kind === 'timber' && (balcony || stair || (end && f > 0))) ||
            (plan.kind === 'frame' && (stair || (f === 0 && end))) ||
            (plan.kind === 'ribbon' && (stair || f === 0)) ||
            (plan.kind === 'bay' && (stair || (f > 0 && !balcony))))
        const brickBase = plan?.kind === 'brick' && f === 0
        const faceColor = brickBase
          ? 0xd5c4aa
          : clad
            ? plan.tint
            : profile
              ? wall
              : stair
                ? accent
                : balcony
                  ? classic
                    ? 0xe3d8c5
                    : 0xcec7bc
                  : wall
        if (!close) {
          panel(u, y, 0, bay, h, faceColor, tall ? 11 : 2 + ((i + f) % 3) * 2)
        } else {
          const winW =
            bay *
            (stair
              ? plan?.kind === 'ribbon'
                ? 0.78
                : plan?.kind === 'brick'
                  ? 0.36
                  : 0.53
              : office
                ? 0.905
                : tall
                  ? 0.745
                  : plan
                    ? plan.glazing
                    : school
                      ? 0.735
                      : bayWindows
                        ? 0.678
                        : modern
                          ? 0.625
                          : insetBands
                            ? 0.526
                            : 0.565)
          const wing = bayWindows && f > 0 && !stair && !balcony && room > 1.01 && exposed
          const offset = wing ? 0.286 : 0
          const skin = wing ? facade(l.solid, x - tz * offset, z + tx * offset, tx, tz) : { box, panel, at }
          if (wing) {
            for (const k of [u, u + bay])
              l.solid.quad(at(k, y, 0), at(k, y, offset), at(k, y + h, offset), at(k, y + h, 0), wall)
            box(u, y + 0.012, 0.016, bay, 0.133, offset + 0.087, accent, true)
            if (f === floorCount - 1) box(u, roofY - 0.13, 0.02, bay, 0.19, offset + 0.094, accent, true)
          }
          const low = y + h * (highDoor ? 0.062 : office ? 0.13 : tall ? 0.168 : (plan?.sill ?? 0.301))
          const winH = y + h * 0.839 - low
          const left = u + (bay - winW) * 0.5
          // Non-repeating run along each floor with a new starting point at the corner.
          const start = (casementSeed + f * 7 + j * 3) % 11
          const option = (start + i * (f % 2 ? 3 : 5)) % 11
          const code = shoreHut ? 56 : stair ? 16 : office ? 21 : 40 + (highDoor ? option % 9 : option)
          const cut = opening(left, low, winW, winH)
          const finishTile = brickBase ? 65 : clad ? plan.tile : stair && !profile ? 31 : cladding
          perforate(l, skin, opening(u, y, bay, h), [cut], 0, faceColor, finishTile, f === 0 ? 0.86 : 0.99)
          const band = insetBands && !stair && !balcony && !profile
          if (band) {
            perforate(
              l,
              skin,
              opening(left - 0.185, y + 0.01, winW + 0.37, h - 0.02),
              [cut],
              0.016,
              accent,
              modern ? 30 : 53,
            )
            skin.panel(left - 0.235, y + 0.01, 0.026, 0.05, h - 0.02, 0xdedbd3)
            skin.panel(left + winW + 0.185, y + 0.01, 0.026, 0.05, h - 0.02, 0xdedbd3)
          }
          if (plan?.kind === 'brick' && !highDoor && !stair && winW > 1 && room > 0.29) {
            skin.box(left - 0.138, low + winH + 0.05, 0.031, winW + 0.276, 0.117, 0.16, 0xe9dcc4, true)
            if (f > 0 && (i + f + casementSeed) % 3 === 0) {
              skin.box(left - 0.055, low - 0.19, 0.084, winW + 0.11, 0.16, 0.204, 0x635242, true)
              skin.panel(left - 0.052, low - 0.051, 0.241, winW + 0.1, 0.274, 0xebf2cd, 33, l.leaves)
            }
          }
          if (plan?.kind === 'arcade' && !stair && !highDoor && room > 0.24 && winW > 1.05 && h > 2.48)
            arch(l, skin, left - 0.082, low + winH + 0.059, winW + 0.164, 0.153, accent)
          const panes = plan?.kind === 'ribbon' ? 4 : plan?.kind === 'garden' ? 2 : code % 2 === 0 ? 2 : 3
          casement(
            l,
            skin,
            cut,
            casementSeed,
            f * 4096 + j * 128 + i,
            code,
            stair ? 2 : panes,
            casing,
            wing || school || (modern && f === 0),
            !stair && !balcony && !office && !french && exposed && f > 0,
            band ? 0.016 : 0,
          )
          if (close && f > 0 && !stair && !balcony && !french && exposed && room > 0.55) {
            if ((plan?.style ?? finish?.style) === 'shutters' && bay - winW > 0.62) {
              const leaf = Math.min(0.42, (bay - winW) * 0.5 - 0.1)
              for (const a of [left - leaf - 0.07, left + winW + 0.07]) {
                skin.panel(a, low, 0.114, leaf, winH, accent, 54)
                for (const y0 of [low + 0.085, low + winH - 0.135])
                  skin.panel(a, y0, 0.119, leaf, 0.05, casing)
              }
            } else if ((plan?.style ?? finish?.style) === 'screen' && main) {
              const base = i === 0 ? u + 0.054 : u + bay - 0.412
              skin.panel(base, y + 0.07, 0.13, 0.355, h - 0.14, white, 18)
              for (let k = 0; k < 4; k++)
                skin.panel(base + 0.023 + k * 0.088, y + 0.07, 0.15, 0.036, h - 0.14, 0x352a20)
            }
          }
          if (french) {
            skin.panel(left - 0.08, low, 0.223, winW + 0.16, 0.62, white, RAIL, l.cutout)
            skin.box(left - 0.115, low + 0.598, 0.189, winW + 0.23, 0.047, 0.064, 0x3b3a37)
            for (const edge of [left - 0.08, left + winW + 0.08])
              skin.box(edge, low + 0.594, 0, 0.039, 0.053, 0.238, 0x363a3c)
          }
          if (fin && f > 0) {
            box(u, y, 0, 0.186, h, 0.164, 0xddd7cd, true)
            for (const off of [0.03, 0.117]) panel(u + off, y, 0.169, 0.036, h, 0xb4a99c)
          }
          if (strong && !stair) box(u + 0.011, y, 0, 0.125, h, 0.086, casing, true)
          if (stair && modern) panel(u + 0.06, y, 0.03, 0.25, h, white, 18)
        }
        if (highDoor) {
          const full = bay - 0.035
          const d = Math.min(1.36, bay * 0.35),
            railY = y + 0.16
          if (
            plan?.kind === 'coast' &&
            close &&
            exposed &&
            bay > 2.3 &&
            room > 1.05 &&
            h > 2.35 &&
            (i + f + casementSeed) % 3 === 0
          ) {
            // A retractable canvas sunshade, fixed above the balcony door.
            for (let k = 0; k < 11; k++) {
              const a = u + 0.09 + ((bay - 0.18) * k) / 11,
                b = a + (bay - 0.18) / 11
              const shade = k % 2 ? 0xefe6ce : accent
              const bottom = y + h - 0.54
              l.solid.quad(
                at(a, bottom, d),
                at(b, bottom, d),
                at(b, y + h - 0.12, 0.095),
                at(a, y + h - 0.12, 0.095),
                shade,
              )
              panel(a, bottom - 0.094, d, b - a, 0.095, shade)
            }
          }
          if (plan?.kind === 'coast' && exposed && bay > 2.3 && room > 0.8) {
            curvedBalcony(l, { at, box, panel }, u, railY, bay, d, accent, close)
            continue
          }
          box(u + 0.015, y - 0.09, 0, full, 0.25, d, modern ? 0xf2f2ef : 0xe3dacb, true)
          const railTone = plan?.kind === 'timber' ? 0xc4b7a2 : plan?.kind === 'frame' ? 0xb6d6d6 : 0xf8f6f4
          if (home?.parapet || (plan?.style ?? finish?.style) === 'terrace') {
            box(u + 0.04, railY, d - 0.128, full - 0.05, 0.58, 0.115, wall, true)
            panel(
              u + 0.045,
              railY + 0.016,
              d - 0.007,
              full - 0.059,
              0.547,
              plan?.kind === 'arcade' ? plan.tint : accent,
              plan?.kind === 'arcade' ? 65 : plan?.kind === 'frame' ? 67 : 53,
            )
            panel(u + 0.04, railY + 0.588, d - 0.03, full - 0.05, 0.3, railTone, 20, l.glass)
          } else if (plan?.kind === 'timber') {
            panel(u + 0.043, railY, d - 0.022, full - 0.055, 0.795, plan.tint, 66)
            for (const y0 of [0.045, 0.78, 0.878])
              panel(u + 0.034, railY + y0, d - 0.012, full - 0.044, 0.048, 0x343838)
          } else if (modern) {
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
            if (room > 1.16 && bay > 2.61 && h > 2.6 && (main || seaFacing))
              balconyProps(
                l,
                { at, box, panel },
                u,
                bay,
                railY,
                d,
                Math.abs(hash(cx + f * 11.83 + i * 2.14, cz + j * 6.98)),
              )
            if ((casementSeed + i + f) % 4 === 2) {
              box(u + 0.29, railY + 0.61, d - 0.16, 0.68, 0.233, 0.24, 0x87654d)
              panel(u + 0.22, railY + 0.78, d + 0.026, 0.84, 0.39, 0xe4eddf, LEAVES + 1, l.leaves)
              panel(u + 0.28, railY + 0.83, d + 0.041, 0.72, 0.168, white, 52)
            }
            if ((plan?.style ?? finish?.style) === 'screen' && end) {
              const start = i === 0 ? u + 0.08 : u + bay - 0.745
              for (let k = 0; k < 5; k++)
                box(start + k * 0.124, railY, d + 0.02, 0.068, h - 0.19, 0.09, 0x966344, true)
            }
            if (
              (plan?.style ?? finish?.style) === 'canopy' &&
              room > 1.02 &&
              (f + casementSeed + i) % 3 !== 0
            ) {
              const depth = d + 0.115
              const drop = y + h - 0.62
              for (let k = 0; k < 9; k++) {
                const a = u + 0.03 + ((bay - 0.06) * k) / 9,
                  b = a + (bay - 0.06) / 9
                const tone = k % 2 === 0 ? accent : 0xe6ded0
                l.solid.quad(
                  at(a, drop, depth),
                  at(b, drop, depth),
                  at(b, y + h - 0.24, 0.11),
                  at(a, y + h - 0.24, 0.11),
                  tone,
                )
                panel(a, drop - 0.138, depth, b - a, 0.14, tone)
              }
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
          !(bayWindows && room > 1.01) &&
          (casementSeed + i + 2 * f + j) % 6 === 1 &&
          f > 0 &&
          h > 2.6
        ) {
          box(u + bay * 0.52, y + 0.223, 0.013, 0.79, 0.47, 0.35, 0xd6cfc2, true)
          panel(u + bay * 0.52, y + 0.223, 0.369, 0.79, 0.47, white, AC)
        }
      }
    }
    if (main && house.id === 997646850) {
      // East pavement on Plaj Cd. Stop at the sidewalk even when the north
      // corner's closer side street shortened the wall-wide apron.
      const approach = facade(l.solid, x, z, tx, tz).at
      for (let k = 0; k < 6; k++) {
        const a = 1.28 + k * 1.26
        l.solid.quad(
          approach(1.65, 0.094, a),
          approach(w - 1.25, 0.094, a),
          approach(w - 1.25, 0.094, a + 1.255),
          approach(1.65, 0.094, a + 1.255),
          0xd3c9bd,
          55,
        )
      }
    }
    if (main && close) shopEntry(house.id, { box, panel }, w, h, count, entrance, room)
    if (main && shopSigns.length) {
      if (front.terrace?.length)
        terraceProps(
          l,
          facade(l.solid, x, z, tx, tz),
          front.terrace,
          Number.parseInt(tenants[0].background.slice(1), 16),
          close,
        )
      const m = tenants.length
      for (let b = 0; b < m; b++) {
        const shop = tenants[b]
        const sw = Math.min(w / m - 0.14, Math.max(4.35, Math.min(10.6, shop.text.length * 0.41)))
        const x0 = ((b + 0.5) * w) / m - sw * 0.5
        const sy = headquarters ? h - 0.957 : hotel ? h - 0.536 : Math.min(h - 0.72, 2.48)
        const sh = Math.min(headquarters ? 0.819 : 0.67, h - sy - 0.071)
        const paint = Number.parseInt(shop.background.slice(1), 16)
        box(x0 - 0.034, sy + 0.03, 0.163, sw + 0.068, sh, 0.116, paint, true)
        placeLabel(l, at, shop, x0, sy + 0.04, 0.286, sw, sh - 0.02)
        // A projecting double-sided light box can be read from a moving car
        // before the main fascia faces the camera. Keep clear of the lane.
        if (close && room > 1.64 && w / m > 5 && shop.text.length <= 15) {
          const anchor = ((b + 1) * w) / m - 0.47
          const high = sy + 0.128
          box(anchor - 0.038, high + 0.115, 0.17, 0.076, 0.11, 0.32, 0x26292c, true)
          box(anchor - 0.061, high, 0.426, 0.122, 0.347, 1.037, paint)
          for (const side of [-1, 1]) {
            const signAt = (a: number, y: number): XYZ =>
              at(anchor + side * 0.067, y, 0.943 - side * (a - 0.508))
            placeLabel(l, signAt, shop, 0, high + 0.015, 0, 1.016, 0.317)
          }
        }
      }
    }
    if (close) {
      if (w > 5.1 && room > 0.55) {
        const d = hip ? eaves : 0.132
        box(-0.025, roofY - 0.155, d - 0.014, w + 0.05, 0.094, 0.088, 0x817a6f, true)
        for (let y = 0.57; y < roofY - 0.9; y += 3.1) panel(0.113, y, 0.174, 0.094, 0.057, 0x827968)
      }
      for (let f = 1; f < floorCount; f++) {
        if (plan && ['brick', 'coast', 'ribbon', 'timber'].includes(plan.kind)) continue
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
    for (const [a, b, c] of triangles)
      l.solid.quad(v(a), v(c), v(b), v(b), buildingColor(house.roofColor) ?? 0x79736c)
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
  twin?: boolean
  shape?: Point[]
  kind:
    | 'pool'
    | 'marker'
    | 'lamp'
    | 'tree'
    | 'bench'
    | 'sign'
    | 'sunshade'
    | 'bush'
    | 'traffic_signals'
    | 'give_way'
    | 'speed_display'
    | 'bus_stop'
    | 'shelter'
    | 'roof'
}
export function branch(b: Batch, a: XYZ, d: XYZ, r0: number, r1: number, color: number, n = 5, tile = 24) {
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
  if (detail === 0 && p.kind !== 'lamp') return
  // The pitched backs are at -d. Point +d away from the street,
  // with slight variation between pairs, so the loungers face the sea.
  const facing = p.kind === 'sunshade' ? -side : side
  const swivel = p.kind === 'sunshade' ? (r() - 0.5) * 0.31 : 0
  const a = Math.cos(swivel),
    b = Math.sin(swivel)
  const { box, at, panel } = facade(l.solid, x, z, (tx * a - tz * b) * facing, (tz * a + tx * b) * facing)
  const steel = 0x70716d,
    wood = 0xa46f43
  if (p.kind === 'pool' && p.shape) return poolEdge(l, p.shape, facade, branch, detail)
  if (p.kind === 'marker') return marker(l, { at, box, panel }, branch, detail, r)
  if (p.kind === 'roof' && p.shape?.length === 4) {
    const ring = p.shape
    const top = (i: number): XYZ => [ring[i % 4][0], 4.39, ring[i % 4][1]]
    const lower = (i: number): XYZ => [ring[i % 4][0], 4.1, ring[i % 4][1]]
    l.solid.quad(top(0), top(1), top(2), top(3), 0x827d76, 30)
    l.solid.quad(lower(0), lower(1), lower(2), lower(3), 0xc2c0af, 30)
    for (let i = 0; i < 4; i++) {
      l.solid.quad(lower(i), lower(i + 1), top(i + 1), top(i), 0x74797a)
      const [a, , b] = lower(i)
      const u = a * 0.88 + x * 0.12,
        v = b * 0.88 + z * 0.12
      branch(l.solid, [u, -0.06, v], [u, 4.14, v], 0.144, 0.14, steel, 8)
    }
    return
  }
  if (p.kind === 'shelter') {
    box(-1.6, -0.1, -0.74, 3.2, 0.218, 1.56, 0xb3a99d)
    box(-1.52, 2.26, -0.67, 3.04, 0.139, 1.34, 0x495659)
    box(-1.44, 2.39, -0.59, 2.88, 0.064, 1.18, 0x89918f)
    for (const s of [-1.36, 0, 1.36]) {
      box(s - 0.035, -0.09, -0.56, 0.07, 2.37, 0.09, steel)
      if (s > 0) continue
      panel(s + 0.032, 0.43, -0.514, 1.296, 1.78, white, 28, l.shade)
    }
    box(-1.21, 0.52, -0.42, 2.42, 0.085, 0.45, wood)
    for (const y of [0.84, 0.951]) box(-1.21, y, -0.46, 2.42, 0.096, 0.06, wood)
    for (const side of [-1, 1]) {
      const u = side * 1.37
      l.shade.quad(at(u, 0.42, -0.49), at(u, 0.42, 0.45), at(u, 2.23, 0.45), at(u, 2.23, -0.49), white, 28)
      box(u - 0.024, -0.05, 0.44, 0.048, 2.33, 0.057, steel)
    }
    for (const s of [-1, 1]) box(s * 0.94, -0.09, -0.34, 0.07, 0.61, 0.32, 0x42474b)
    return
  }
  if (
    p.kind === 'traffic_signals' ||
    p.kind === 'give_way' ||
    p.kind === 'speed_display' ||
    p.kind === 'bus_stop'
  ) {
    const signal = p.kind === 'traffic_signals'
    const mast = signal ? 0.075 : 0.043
    branch(l.solid, at(0, -0.065, 0), at(0, signal ? 3.67 : 2.48, 0), mast, mast, steel, 8)
    branch(l.solid, at(0, -0.05, 0), at(0, 0.36, 0), mast * 1.63, mast * 1.37, 0x4b5354)
    if (signal) {
      // Unlit static lenses. There is no signal phase or right-of-way simulator.
      box(-0.216, 2.52, 0.056, 0.432, 1.17, 0.167, 0x232728)
      box(-0.246, 2.49, 0.074, 0.492, 1.23, 0.035, 0xaaa699)
      const lens = [0x184638, 0x654717, 0x691f1c]
      for (let i = 0; i < 3; i++) {
        const y = 2.75 + i * 0.354,
          rim = (k: number, d: number): XYZ =>
            at(0.145 * Math.cos((tau * k) / 16), y + 0.145 * Math.sin((tau * k) / 16), d)
        for (let k = 0; k < 16; k++) {
          l.solid.quad(at(0, y, 0.235), rim(k, 0.23), rim(k + 1, 0.23), at(0, y, 0.235), lens[i])
          if (k < 8)
            l.solid.quad(rim(k, 0.228), rim(k + 1, 0.228), rim(k + 1, 0.396), rim(k, 0.396), 0x1d2021)
        }
      }
    } else if (p.kind === 'give_way') {
      for (const [d, w, color] of [
        [0.048, 0.423, 0x6d7377],
        [0.06, 0.423, 0xbd241d],
        [0.067, 0.31, 0xfffbf2],
      ]) {
        const a = at(0, 2.36 - 1.154 * w, d)
        l.solid.quad(a, at(w, 2.36 + 0.577 * w, d), at(-w, 2.36 + 0.577 * w, d), a, color)
      }
    } else if (p.kind === 'bus_stop') {
      box(-0.255, 2.08, 0.033, 0.51, 0.51, 0.037, steel)
      panel(-0.255, 2.08, 0.072, 0.51, 0.51, white, 62)
    } else {
      box(-0.39, 2.14, 0.03, 0.78, 0.94, 0.142, 0x434647)
      panel(-0.358, 2.18, 0.176, 0.716, 0.86, 0x111517)
      for (const x of [-0.172, 0.026])
        for (const y of [2.536, 2.55]) panel(x, y, 0.18, 0.136, 0.013, 0x7a5c2e)
    }
    return
  }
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
    if (p.twin) {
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
    const color = pick(r, [0xb9874c, 0x517f93, 0xb9664e, 0x60928a, 0x9e9c78])
    const gamma = 0.82 + 0.28 * r(),
      height = 2.15 + r() * 0.31
    const point = (i: number, y: number, rad: number) =>
      at(Math.sin((i * tau) / 10) * rad * gamma, y, Math.cos((i * tau) / 10) * rad * gamma)
    // The vertex shader projects each height onto the sand using the
    // actual sun direction. Keep a small static occlusion under each foot.
    const cast = (u: number, half: number, len: number, back: number, front: number, tile: number, gain = 1) => {
      l.shade.quad(
        at(u - half, front, len),
        at(u + half, front, len),
        at(u + half, back, -len),
        at(u - half, back, -len),
        white,
        tile,
        gain,
      )
    }
    // The rim is level. Its projection should not stretch along the chair axis.
    cast(0, 1.88 * gamma, 1.88 * gamma, height - 0.46, height - 0.46, SUN_CANOPY)
    // Wide indirect occlusion remains visible when the feet are subpixel.
    cast(0, 2.22, 2.16, 0, 0, SAND_CONTACT, 0.34)
    cast(0, 0.46, 0.46, 0, 0, SAND_CONTACT)
    // Axis perpendicular to the low sun's ground projection, so that
    // the shaft cannot collapse to a line when parallel to the shore.
    const tip = (q: number, y: number): XYZ => [x + q * (0.061 + y * 0.024), y, z - q * (0.094 + y * 0.031)]
    l.shade.quad(tip(-1, 0), tip(1, 0), tip(1, height - 0.41), tip(-1, height - 0.41), white, SUN_POST)
    branch(l.solid, at(0, -0.17, 0), at(0, height + 0.04, 0), 0.043, 0.033, 0xaf9a72)
    for (let i = 0; i < 10; i++) {
      const tone = i % 2 ? 0xf0e4c6 : color
      const crown = at(0, height, 0)
      const a = point(i, height - 0.46, 1.49),
        b = point(i + 1, height - 0.46, 1.49)
      const c = point(i, height - 0.185, 0.93),
        e = point(i + 1, height - 0.185, 0.93)
      l.fabric.quad(a, b, e, c, tone)
      l.fabric.quad(c, e, crown, crown, tone)
      l.fabric.quad(point(i, height - 0.575, 1.48), point(i + 1, height - 0.575, 1.48), b, a, tone)
    }
    for (const u of [-1.07, 0.34]) {
      const peak = 0.584 + r() * 0.225
      const depth = -0.36 - Math.sqrt(0.675 ** 2 - (peak - 0.3) ** 2)
      const frame = 0xf3eee4
      cast(u + 0.335, 0.55, 1.28, (0.3 + peak) * 0.5, 0.249, SUN_CHAIR)
      cast(u + 0.335, 0.77, 1.82, 0, 0, SAND_CONTACT, 0.72)
      if (detail === 1) {
        l.solid.quad(
          at(u, 0.3, 0.95),
          at(u + 0.67, 0.3, 0.95),
          at(u + 0.67, 0.3, -0.36),
          at(u, 0.3, -0.36),
          color,
        )
        l.solid.quad(
          at(u, 0.3, -0.36),
          at(u + 0.67, 0.3, -0.36),
          at(u + 0.67, peak, depth),
          at(u, peak, depth),
          color,
        )
        continue
      }
      box(u, 0.24, -0.922, 0.67, 0.061, 1.872, frame)
      for (const i of [-0.74, 0.714]) {
        for (const leg of [u + 0.049, u + 0.55]) {
          box(leg, -0.064, i, 0.071, 0.327, 0.065, frame)
          l.shade.quad(
            at(leg - 0.14, 0, i + 0.23),
            at(leg + 0.21, 0, i + 0.23),
            at(leg + 0.21, 0, i - 0.16),
            at(leg - 0.14, 0, i - 0.16),
            white,
            SAND_CONTACT,
          )
        }
        l.shade.quad(
          at(u - 0.07, 0, i),
          at(u + 0.74, 0, i),
          at(u + 0.74, 0.318, i - 0.016),
          at(u - 0.07, 0.318, i - 0.016),
          white,
          SUN_CHAIR,
        )
      }
      l.solid.quad(
        at(u + 0.024, 0.305, 0.89),
        at(u + 0.646, 0.305, 0.89),
        at(u + 0.646, 0.305, -0.358),
        at(u + 0.024, 0.305, -0.358),
        color,
        30,
        0.96,
      )
      l.solid.quad(
        at(u, 0.303, -0.36),
        at(u + 0.67, 0.303, -0.36),
        at(u + 0.67, peak, depth),
        at(u, peak, depth),
        color,
        30,
      )
      // Fabric wrapped over an inclined frame, with a separate folding stay.
      l.solid.quad(
        at(u, 0.287, -0.366),
        at(u, peak - 0.018, depth - 0.014),
        at(u + 0.67, peak - 0.018, depth - 0.014),
        at(u + 0.67, 0.287, -0.366),
        color,
        30,
        1.34,
      )
      box(u - 0.007, peak - 0.017, depth - 0.022, 0.684, 0.031, 0.039, frame)
      for (const end of [u, u + 0.628]) {
        const rail = (a: number, b: number, y: number, z: number) => {
          l.solid.quad(at(end, a, b), at(end + 0.042, a, b), at(end + 0.042, y, z), at(end, y, z), frame)
          for (const edge of [end, end + 0.042])
            l.solid.quad(
              at(edge, a, b),
              at(edge, a, b + 0.034),
              at(edge, y, z + 0.034),
              at(edge, y, z),
              frame,
            )
        }
        rail(0.292, -0.389, peak, depth - 0.023)
        rail(0.282, -0.901, 0.3 + 0.74 * (peak - 0.3), -0.36 + (depth + 0.36) * 0.74 - 0.025)
      }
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
function district(world: World, signs: SignAtlas, planting: [number, number, number][]) {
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
  const walls = new Map<number, (Segment & { owner?: number })[]>()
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
        walk: road.sidewalkWidth ?? (road.kind === 'primary' || road.kind === 'secondary' ? 2.4 : 1.35),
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
  function addBuilding(b: House, background = false) {
    const n = b.points.length
    if (n < 3 || b.height <= 0) return
    const x = b.points.reduce((s, p) => s + p[0], 0) / n,
      z = b.points.reduce((s, p) => s + p[1], 0) / n
    const r = Math.max(...b.points.map(([u, v]) => Math.hypot(u - x, v - z)))
    if (!Number.isFinite(r)) return
    const span = r + 16
    index(footprints, { x, z, r }, x - span, z - span, x + span, z + span)
    for (let k = 0; k < n; k++) {
      const [a, bz] = b.points[k],
        [c, d] = b.points[(k + 1) % n],
        dx = c - a,
        dz = d - bz
      index(
        walls,
        {
          owner: b.id,
          x: a,
          z: bz,
          dx,
          dz,
          inv: 1 / Math.max(0.001, dx * dx + dz * dz),
          clearance: 0.12,
          boulevard: false,
        },
        Math.min(a, c) - 30,
        Math.min(bz, d) - 30,
        Math.max(a, c) + 30,
        Math.max(bz, d) + 30,
      )
    }
    const facade = frontage(b, streets.get(near(x, z)) ?? [], signs, inland(x, z) < 240)
    facade.background = background
    tile(x, z).buildings.push(facade)
  }
  for (const house of world.buildings) addBuilding(house)
  // Match entrance walks, gardens and upper floors to the same bay spacing.
  const inferred = Array.from(tiles.values())
    .flatMap((t) => t.buildings)
    .filter((front) => {
      const { house } = front
      const { profile, institutional } = facadeStyle(front)
      return (
        !profile &&
        !institutional &&
        !house.wallColor &&
        !house.wallMaterial &&
        !rowPlan(house) &&
        house.id !== -68093 &&
        house.id !== -15330 &&
        house.height >= 2.9
      )
    })
  distributeDesigns(inferred)
  for (const t of tiles.values())
    for (const front of t.buildings) {
      if (rowPlan(front.house)) continue
      const k = near(...front.house.points[front.face])
      entranceSpace(
        front,
        streets.get(k) ?? [],
        (walls.get(k) ?? []).filter((w) => w.owner !== front.house.id),
        obstacles,
      )
    }
  // No labels, entrances, destinations or colliders outside the playable district.
  for (const house of world.skyline) addBuilding(house, true)

  const park = world.features?.find((f) => f.id === 391941024)?.points ?? []
  const inPark = (x: number, z: number) => {
    let inside = false
    for (let i = 0, j = park.length - 1; i < park.length; j = i++) {
      const [a, b] = park[i],
        [u, v] = park[j]
      if (b > z !== v > z && x < ((u - a) * (z - b)) / (v - b) + a) inside = !inside
    }
    return inside
  }
  const trees = new Map<number, Footprint[]>()
  const reserve = (x: number, z: number, s = 0.15) => {
    obstacles.push({
      kind: 'prop',
      height: 1.48,
      points: [
        [x - s, z - s],
        [x + s, z - s],
        [x + s, z + s],
        [x - s, z + s],
      ],
    })
    index(footprints, { x, z, r: s + 0.5 }, x - 4, z - 4, x + 4, z + 4)
  }
  if (world.buildings.some((b) => b.id === west66)) {
    for (const { x, z } of siteTrees) {
      const plant: CityPlant = { x, z, kind: 'tree' }
      tile(x, z).plants.push(plant)
      plantRoots.push(plant)
      index(trees, { x, z, r: 3 }, x - 4, z - 4, x + 4, z + 4)
    }
  }
  for (const feature of world.features ?? []) {
    const { points, kind } = feature
    if (!points.length) continue
    const [x, z] = points[0]
    if (kind === 'swimming_pool' && points.length >= 3)
      tile(x, z).props.push({ x, z, tx: 1, tz: 0, side: 1, kind: 'pool', shape: points })
    if (feature.id === 279607639) {
      for (const m of graveGarden(points)) {
        if (!clear(m.x, m.z, 1.6) || !empty(m.x, m.z, 1.2)) continue
        if (m.tree) {
          const plant: CityPlant = { x: m.x, z: m.z, kind: 'tree' }
          plantRoots.push(plant)
          tile(m.x, m.z).plants.push(plant)
          index(trees, { x: m.x, z: m.z, r: 3 }, m.x - 4, m.z - 4, m.x + 4, m.z + 4)
        } else tile(m.x, m.z).props.push({ x: m.x, z: m.z, tx: 0.89, tz: 0.456, side: 1, kind: 'marker' })
      }
    }
    if (kind === 'tree') {
      if (!clear(x, z, 0.35)) continue
      const plant: CityPlant = { x, z, kind }
      plantRoots.push(plant)
      tile(x, z).plants.push(plant)
      index(trees, { x, z, r: 4 }, x - 5, z - 5, x + 5, z + 5)
      reserve(x, z)
    }
    if (kind === 'roof' && points.length === 4) {
      const a = points.reduce((s, p) => s + p[0], 0) / 4,
        b = points.reduce((s, p) => s + p[1], 0) / 4
      const pillars: Point[] = points.map(([u, v]) => [a * 0.12 + u * 0.88, b * 0.12 + v * 0.88])
      if (!pillars.every((p) => clear(...p, 0.27))) continue
      tile(a, b).props.push({ x: a, z: b, tx: 1, tz: 0, side: 1, kind, shape: points })
      for (const p of pillars) reserve(...p)
    }
    if (kind === 'shelter' || kind === 'bus_stop') {
      let best = Number.POSITIVE_INFINITY
      let tx = 0,
        tz = 0,
        side = 1
      for (const s of streets.get(near(x, z)) ?? []) {
        const ax = x - s.x,
          az = z - s.z
        const t = T.MathUtils.clamp((s.dx * ax + s.dz * az) * s.inv, 0, 1)
        const dist = Math.hypot(ax - t * s.dx, az - t * s.dz) - s.clearance
        if (dist >= best) continue
        best = dist
        tx = s.dx * Math.sqrt(s.inv)
        tz = s.dz * Math.sqrt(s.inv)
        side = tx * az - tz * ax > 0 ? -1 : 1
      }
      const reach = kind === 'shelter' ? 1.52 : 0.255
      const shift = Math.max(0, (kind === 'shelter' ? 0.87 : 0.43) - best)
      if (shift > 2.8) continue
      const a = x + side * tz * shift,
        b = z - side * tx * shift
      if (![-reach, 0, reach].every((d) => clear(a + d * tx, b + d * tz, kind === 'shelter' ? 0.7 : 0.3)))
        continue
      tile(a, b).props.push({ x: a, z: b, tx, tz, side, kind })
      if (kind === 'shelter') {
        for (const s of [-1.32, 0, 1.32])
          reserve(a + side * (s * tx + tz * 0.51), b + side * (s * tz - tx * 0.51))
      } else reserve(a, b)
    }
    if (kind !== 'give_way' && kind !== 'traffic_signals' && kind !== 'speed_display') continue
    if (feature.bearing === undefined) continue
    const dir = feature.bearing + (feature.direction === 'backward' ? Math.PI : 0)
    const tx = Math.cos(dir),
      tz = Math.sin(dir)
    const road = world.roads.find((r) => r.id === feature.roadId)
    if (!road) continue
    // These nodes are on the lane centreline. Place the mast on the
    // approaching side of that same road; reject blocked junction corners.
    const d = road.width * 0.5 + 0.79
    for (const n of [0, 1.1, 2.3, 3.6, 4.9]) {
      const a = x - tz * d - n * tx,
        b = z + tx * d - n * tz
      if (!clear(a, b, 0.57) || !empty(a, b, 0.3)) continue
      tile(a, b).props.push({ x: a, z: b, tx: -tz, tz: tx, side: 1, kind })
      reserve(a, b)
      break
    }
  }
  // Westbound tangent. Benches look seaward, shelters face the traffic.
  // Reserve footprints before placing avenue trees and light poles.
  for (const [kind, items] of [
    ['bench', promenade.benches],
    ['shelter', promenade.stops],
    ['sunshade', promenade.shades],
  ] as const) {
    for (const [x, z, angle] of items) {
      const tx = Math.cos(angle),
        tz = Math.sin(angle)
      const side = kind === 'bench' ? 1 : -1
      tile(x, z).props.push({ x, z, tx, tz, side, kind })
      if (kind === 'sunshade') continue
      const stop = kind === 'shelter'
      const a = stop ? 1.59 : 0.94,
        b = stop ? 0.76 : 0.28
      const points: Point[] = [
        [-a, -b],
        [a, -b],
        [a, b],
        [-a, b],
      ].map(([u, v]) => [x + tx * u - tz * v, z + tz * u + tx * v])
      obstacles.push({ points, height: stop ? 2.46 : 0.96, kind: 'prop' })
      index(footprints, { x, z, r: stop ? 2.3 : 1.2 }, x - 6, z - 6, x + 6, z + 6)
      if (stop) {
        const u = x + tx * 2.08 + tz * 0.35,
          v = z + tz * 2.08 - tx * 0.35
        tile(x, z).props.push({ kind: 'bus_stop', x: u, z: v, tx, tz, side })
        reserve(u, v)
      }
    }
  }
  for (const [x, z] of promenade.facilities)
    index(footprints, { x, z, r: 6.2 }, x - 11, z - 11, x + 11, z + 11)
  for (const [x, z] of promenade.playgrounds)
    index(footprints, { x, z, r: 10 }, x - 14, z - 14, x + 14, z + 14)

  for (const [a, b, u, v] of [...promenade.playPaths, ...promenade.paths]) {
    const steps = Math.ceil(Math.hypot(u - a, v - b) / 2)
    for (let i = 0; i <= steps; i++) {
      const x = a + ((u - a) * i) / steps,
        z = b + ((v - b) * i) / steps
      index(footprints, { x, z, r: 1.35 }, x - 6, z - 6, x + 6, z + 6)
    }
  }

  // These are estimated fixtures, not mapped street assets. Retry along
  // the road at intersections, leaving room for the full mast footing.
  const streetLights = new Map<number, Footprint[]>()
  for (const road of world.roads) {
    const isCoastal = road.id === 1568692993 || road.name.includes('Karadeniz Caddesi')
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
          const median = isCoastal && road.oneway && side === -1
          const at = (v: number, delta = 0): Point => [
            ux - tz * side * (v + road.width * 0.5) + tx * delta,
            uz + tx * side * (v + road.width * 0.5) + tz * delta,
          ]
          const prop = (kind: Prop['kind'], v: number, delta = 0, check = 0.6) => {
            const [a, b] = at(v, delta)
            if (kind === 'lamp' && Math.hypot(a - world.spawn.x, b - world.spawn.z) < 9) return
            // Use an enclosing radius for long objects at bends and junctions.
            const radius = kind === 'sign' ? 1.2 : kind === 'bench' ? 1 : kind === 'bush' ? 1.35 : 0.32
            if (!empty(a, b, radius)) return
            if (kind === 'lamp') {
              if (
                streetLights
                  .get(near(a, b))
                  ?.some((p) => (p.x - a) ** 2 + (p.z - b) ** 2 < (isCoastal ? 17 : 5) ** 2)
              )
                return
              if (median) check = 0.315
            }
            if (!median) check = Math.max(check, radius + 0.16)
            if (inland(a, b) < 24 || !clear(a, b, check) || !empty(a, b, 0.15)) return
            if (seaward && inPark(a, b) && kind !== 'lamp') return
            if (kind === 'tree') {
              if (!empty(a, b, 2)) return
              if (trees.get(near(a, b))?.some((t) => (a - t.x) ** 2 + (b - t.z) ** 2 < 19)) return
              index(trees, { x: a, z: b, r: 4 }, a - 5, b - 5, a + 5, b + 5)
            }
            if (kind !== 'bush') {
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
            } else
              tile(a, b).props.push({ x: a, z: b, tx, tz, side: -side, kind, road: road.name, twin: median })
            if (kind === 'lamp') index(streetLights, { x: a, z: b, r: 26 }, a - 26, b - 26, a + 26, b + 26)
            return true
          }
          const post = main ? 1.13 : 0.78
          if (median) {
            // Sample both carriageway boundaries. The median narrows to
            // less than a metre in places, so a constant inset misses it.
            if (tx < 0 && k % 2 === 0) {
              for (const offset of [0, 2.8, -2.8, 5.6, -5.6, 8.4, -8.4]) {
                if (next + offset < 0 || next + offset > len) continue
                const [a, b] = at(0, offset)
                let gap = Infinity
                for (const s of streets.get(near(a, b)) ?? []) {
                  if (!s.boulevard || tx * s.dx + tz * s.dz >= 0) continue
                  const t = T.MathUtils.clamp(((a - s.x) * s.dx + (b - s.z) * s.dz) * s.inv, 0, 1)
                  gap = Math.min(gap, Math.hypot(a - s.x - s.dx * t, b - s.z - s.dz * t) - s.clearance)
                }
                const inset = Math.min(1.35, gap * 0.5)
                if (
                  inset < 0.315 ||
                  !clear(...at(inset, offset - 1.15), 0.29) ||
                  !clear(...at(inset, offset + 1.15), 0.29)
                )
                  continue
                if (prop('lamp', inset, offset)) break
              }
            }
            next += 16
            k++
            continue
          }
          if ((!isCoastal || !road.oneway) && ((k % 2 === 0 && main) || (k % 3 === 0 && side === 1))) {
            for (const offset of [0, 3.6, -3.6, 6.8, -6.8]) {
              if (next + offset >= 0 && next + offset <= len && prop('lamp', post, offset)) break
            }
          }
          if (road.name && side === 1 && (k === 0 || k % 9 === 5)) prop('sign', main ? 1.58 : 1.43, 4)
          if (seaward) {
            // Leave the centre of the 9.4 m path clear of planting.
            if (k % 2 === 0) prop('tree', 10.85, 3)
            if (k % 3 !== 0) prop('bush', 11.55, -3, 2)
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
  // Missing/narrow islands and undivided lengths of the coastal avenue
  // get single-arm kerb fixtures only if no other post already serves them.
  for (const road of world.roads) {
    if (!road.name.includes('Karadeniz Caddesi')) continue
    let step = 6
    for (let i = 1; i < road.points.length; i++) {
      const [x, z] = road.points[i - 1],
        [u, v] = road.points[i]
      const length = Math.hypot(u - x, v - z)
      if (length < 0.05) continue
      const tx = (u - x) / length,
        tz = (v - z) / length
      const side = road.oneway ? 1 : tx > 0 ? 1 : -1
      for (; step < length; step += 6) {
        const inset = side * (road.width * 0.5 + 0.89)
        const a = x + tx * step - tz * inset,
          b = z + tz * step + tx * inset
        // A long port warehouse's enclosing circle spans both carriageways.
        // Test the measured walls rather than excluding the entire circle.
        if (!clear(a, b, 0.61) || inland(a, b) < 24) continue
        if (!empty(a, b, 0.54) && wallClearance([a, b], [a, b], walls.get(near(a, b)) ?? []) < 0.72) continue
        if (streetLights.get(near(a, b))?.some((p) => (p.x - a) ** 2 + (p.z - b) ** 2 < 26 ** 2)) continue
        if (
          Math.hypot(world.spawn.x - a, world.spawn.z - b) < 9 ||
          trees.get(near(a, b))?.some((p) => (p.x - a) ** 2 + (p.z - b) ** 2 < 6)
        )
          continue
        if (obstacles.some((o) => o.points.some(([i, j]) => Math.abs(i - a) < 1.3 && Math.abs(j - b) < 1.3)))
          continue
        tile(a, b).props.push({ kind: 'lamp', x: a, z: b, tx, tz, side: -side, road: road.name })
        reserve(a, b, 0.19)
        index(streetLights, { x: a, z: b, r: 26 }, a - 26, b - 26, a + 26, b + 26)
      }
      step -= length
    }
  }
  for (const [x, z] of planting) {
    const tree: CityPlant = { x, z, kind: 'tree' }
    tile(x, z).plants.push(tree)
    plantRoots.push(tree)
  }
  for (const t of tiles.values())
    for (const front of t.buildings) {
      const shop = front.labels.find((label) => label.retail)
      if (!shop || front.background) continue
      const { house, face } = front,
        p = house.points
      const a = p[face],
        b = p[(face + 1) % p.length]
      const key = near(...a)
      const style = facadeStyle(front)
      const bays = bayCount(Math.hypot(a[0] - b[0], a[1] - b[1]), false, style.modern, style.compact, front.design)
      front.terrace = fitTerrace(
        a,
        b,
        bays,
        shop.display === 3 || shop.display === 4,
        front.clearance[face],
        streets.get(key) ?? [],
        (walls.get(key) ?? []).filter((w) => w.owner !== house.id),
        obstacles,
        plantRoots,
      )
    }
  for (const t of tiles.values())
    for (const front of t.buildings) {
      if (front.background || !front.boulevard.includes(front.face) || front.labels.some((l) => l.retail))
        continue
      const { house, face } = front,
        p = house.points
      const style = facadeStyle(front)
      if (style.institutional || house.height < 3 || (house.zone && house.zone !== 'residential')) continue
      const a = p[face],
        b = p[(face + 1) % p.length]
      const key = near(...a)
      const bays = bayCount(Math.hypot(a[0] - b[0], a[1] - b[1]), false, style.modern, style.compact, front.design)
      front.yard = shoreYard(
        a,
        b,
        bays,
        house.id ?? 0,
        streets.get(key) ?? [],
        (walls.get(key) ?? []).filter((w) => w.owner !== house.id),
        world.features,
        obstacles,
        plantRoots,
      )
    }
  return { tiles, obstacles, plantRoots }
}

export function createCity(
  scene: T.Scene,
  world: World,
  addTrees?: PlantBatch,
  planting: [number, number, number][] = [],
  landmarks = new Map<number, T.Group>(),
) {
  const signs = namedSigns(world)
  const { tiles, obstacles, plantRoots } = district(world, signs, planting),
    map = atlas()
  const common = { map, vertexColors: true, side: T.DoubleSide }
  const signage = new T.MeshStandardMaterial({ map: signs.texture, roughness: 0.49 })
  const solid = new T.MeshStandardMaterial({ ...common, roughness: 0.86 })
  const glass = new T.MeshStandardMaterial({
    ...common,
    roughness: 0.126,
    metalness: 0.09,
    envMapIntensity: 1.48,
  })
  // The curtain plane sits behind the fixed aluminium frame. Moving past
  // the window changes the visible strip of interior independently of the
  // environment reflection, which is still computed at the glass surface.
  const rooms = recessedRooms()
  glass.onBeforeCompile = (shader) => {
    shader.uniforms.roomMap = { value: rooms }
    shader.uniforms.windowTime = now
    shader.uniforms.nightPower = nightPower
    shader.vertexShader =
      'attribute float roomSeed; varying float room;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nroom=roomSeed;')
    shader.fragmentShader =
      'varying float room; uniform sampler2D roomMap; uniform float nightPower,windowTime;\n' +
      shader.fragmentShader
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <map_fragment>',
        `
      vec2 cell=floor(vMapUv*8.);
      vec3 roomLight=vec3(0.);
      if(cell.y==2.||(cell.y==1.&&cell.x<=2.)){
        vec2 p=fract(vMapUv*8.);
        vec3 eye=normalize(vViewPosition);
        vec3 up=vec3(viewMatrix[1]);
        vec2 angle=vec2(dot(eye,normalize(cross(up,vNormal))),dot(eye,up));
        vec2 depth=clamp(angle,vec2(-.96),vec2(.96))*vec2(.089,.07);
        vec2 uvInterior=cell+clamp(.5+(p-.5)*.817+depth,vec2(.025),vec2(.975));
        diffuseColor*=texture2D(map,uvInterior/8.);
        vec2 pane=uvInterior-cell;
        float shade=fract(room*13.73);
        float warm=fract(room*29.51);
        vec3 fabric=mix(vec3(.72,.86,1.),vec3(1.11,.94,.76),warm);
        diffuseColor.rgb*=fabric*mix(.32,1.16,shade);
        // Recessed roller blinds, with fine slats fading below pixel size.
        float y=pane.y*32.;
        float slats=1.-.22*cos(y*6.283)*(1.-smoothstep(.12,.5,fwidth(y)));
        float lift=.27+.58*shade;
        float blind=step(.68,room)*smoothstep(lift-.006,lift+.006,pane.y);
        diffuseColor.rgb=mix(diffuseColor.rgb, fabric*.19*slats,blind);
        float frame=min(min(p.x,1.-p.x),1.-p.y);
        float edgeShade=.55+.45*smoothstep(.01,.096,frame);
        diffuseColor.rgb*=edgeShade;
        if(room>.46){
          vec3 lamp=mix(vec3(1.,.49,.165),vec3(.63,.78,1.),step(.83,warm));
          float interior=dot(diffuseColor.rgb,vec3(.23,.66,.11));
          if(warm>.88)lamp*=.82+.12*sin(windowTime*1.71+room*234.)+.06*sin(windowTime*4.3+room*61.);
          roomLight=lamp*(.026+interior*2.8)*(.42+1.9*shade)*edgeShade;
          // Occasional soft shadows behind lit curtains. The person walks
          // past the opening and spends most of the cycle out of sight.
          if(nightPower>.5 && room>.48 && room<.62 && warm<.6) {
            float walk=fract(room*58.7+windowTime*(.024+.026*warm));
            vec2 q=pane-vec2(3.3*walk-1.15,.62+.009*sin(walk*86.));
            float head=length(q*vec2(19.,14.));
            float torso=max((abs(q.x-.012)-.092)*12.,(q.y+.096)*11.+q.x*q.x*44.)+1.;
            float person=1.-smoothstep(.45,1.67,min(head,torso));
            roomLight*=1.-.43*person*(1.-blind);
          }
        }
      ${roomDepth}
      }else{
        diffuseColor*=texture2D(map,vMapUv);
        // Shopfronts, foyers and enclosed winter gardens. The rail glass
        // on an open balcony (atlas slot 20) is never an emitter.
        if((cell.y==0.||(cell.y==5.&&cell.x!=4.))&&room>.44){
          float dimmer=.25+.94*fract(room*31.73);
          vec3 tint=mix(vec3(1.,.53,.24),vec3(.66,.84,1.),step(.72,fract(13.*room)));
          roomLight=diffuseColor.rgb*tint*dimmer*2.45;
        }
      }
    `,
      )
      .replace(
        '#include <opaque_fragment>',
        `
      // A soft sky return through the glazing keeps the folds legible even
      // when the window faces away from the directional light.
      // Limit bright probe highlights separately from the curtain colour.
      // Preserve the reflected sky gradient and the frame under overcast light.
      vec3 reflection=reflectedLight.directSpecular+reflectedLight.indirectSpecular;
      float peak=max(max(reflection.r,reflection.g),reflection.b);
      float excess=max(0.,peak-.21);
      float shoulder=excess/(1.+excess*3.8);
      outgoingLight-=reflection*((excess-shoulder)/max(.001,peak));
      outgoingLight+=mix(diffuseColor.rgb*.118*vec3(.93,1.,1.04),roomLight,nightPower);
      #include <opaque_fragment>
    `,
      )
  }
  // World-space rain streaks and rising damp continue across separate bays.
  solid.onBeforeCompile = (shader) => {
    shader.uniforms.weathering = { value: wear }
    shader.uniforms.nightPower = nightPower
    if (plaster) {
      shader.uniforms.plasterScan = { value: plaster }
      // Reduce the plaster slope on painted siding and roller shutters.
      shader.fragmentShader =
        '#define CLADDING_SCAN\nuniform sampler2D plasterScan;\n' +
        shader.fragmentShader.replace(
          '#include <normal_fragment_maps>',
          `
        #include <normal_fragment_maps>
        vec2 cell57 = floor(vMapUv * 8.);
        vec3 dir57 = normal * mat3(viewMatrix);
        vec2 tangent57 = abs(dir57.z)>abs(dir57.x) ? vec2(1.,0.) : vec2(0.,1.);
        vec2 metric57 = vec2(dot(facadePoint.xz,tangent57),facadePoint.y)/3.6;
        vec2 dx57 = dFdx(metric57), dy57 = dFdy(metric57);
        bool siding=cell57.x==5. && cell57.y==1.;
        bool shutter=cell57.x==6. && cell57.y==1.;
        float boardScale=shutter?36.57143:21.33333;
        float boardFootprint=fwidth(vMapUv.y*8.)*boardScale;
        if((siding||shutter||(cell57.x==1. && cell57.y==0.)) && vViewPosition.z<60.) {
          float weight=1.-smoothstep(21.,60.,vViewPosition.z);
          vec4 coat=textureGrad(plasterScan,metric57,dx57,dy57);
          float stain=smoothstep(.51,.72,streaks.g*.68+streaks.b*.32);
          float salt=1.-smoothstep(.02,.75+.82*streaks.b,facadePoint.y);
          diffuseColor.rgb*=1.+weight*((coat.a-.63)*2.25-.19*stain-salt*vec3(.23,.17,.12));
          roughnessFactor=clamp(roughnessFactor+weight*(coat.b-.86-.2*salt),.39,1.);
          vec2 relief=(coat.rg*2.-1.)*(siding||shutter?.18:.59)*weight;
          if(siding||shutter) {
            // Preserve the existing plank rhythm while resolving the underside
            // of the lap and its narrow highlight in the near field.
            float cadence=(1.-fract(vMapUv.y*8.))*boardScale;
            float seam=fract(cadence);
            float strength=weight*(1.-smoothstep(.14,.66,boardFootprint));
            float lip=smoothstep(.69,.98,seam);
            float reveal=1.-smoothstep(.0,.22,seam);
            relief.y+=strength*(lip*.29-reveal*.42+.043);
            diffuseColor.rgb*=1.+strength*(.11*lip-.38*reveal);
            roughnessFactor-=weight*(shutter?.36:.16);
          }
          normal=normalize(normal+mat3(viewMatrix)*vec3(tangent57.x*relief.x,relief.y,tangent57.y*relief.x));
        }
        `,
        )
    }
    const facadeVaryings = 'varying vec3 facadePoint; varying vec3 wallFinish;\n'
    shader.vertexShader =
      facadeVaryings +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        facadePoint=position;
        ${claddingVertex}
      `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <normal_fragment_maps>',
      `#include <normal_fragment_maps>
      ${claddingFragment}`,
    )
    shader.fragmentShader =
      facadeVaryings +
      'uniform float nightPower; uniform sampler2D weathering;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
      if(vColor.r>1.5)diffuseColor.rgb*=.5;
      vec2 wallUV=vec2(facadePoint.x+facadePoint.z*.83,facadePoint.y);
      vec3 streaks=texture2D(weathering, wallUV*vec2(.18,.035)).rgb;
      float grime=1.0-smoothstep(0.0,.26+.58*streaks.r,facadePoint.y);
      diffuseColor.rgb*=.951+.11*streaks.r+.079*(streaks.b-.5)-.2*smoothstep(.62,.9,streaks.g);
      diffuseColor.rgb*=1.-grime*vec3(.44,.39,.44);
      vec2 paintCell=floor(vMapUv*8.);
      if((paintCell.x==5.&&paintCell.y==1.)||(paintCell.x==1.&&paintCell.y==0.)) {
        // Runoff at projecting sills and beneath the cornice. The weather
        // field follows the facade rather than resetting for every panel.
        vec2 bay=fract(vMapUv*8.);
        float under=1.-smoothstep(.02,.22,1.-bay.y);
        float age=smoothstep(.38,.71,streaks.r*.6+streaks.g*.4);
        float seep=smoothstep(.46,.71,streaks.g*.7+streaks.b*.3);
        float drips=1.-smoothstep(.0,.11+.53*age,1.-bay.y);
        float sill=1.-smoothstep(.0,.07+.29*age,.39-bay.y);
        float trail=1.-smoothstep(.012,.063,abs(abs(bay.x-.5)-.266));
        float leak=trail*sill*(1.-smoothstep(.37,.395,bay.y));
        diffuseColor.rgb*=1.-(.13*under+.16*seep*drips+.27*age*leak);
      }
    `,
      )
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <opaque_fragment>',
      `
      // The distant LOD stores its windows in the wall atlas.
      if(nightPower>.5){
        if(vColor.r>1.5)outgoingLight+=vColor.rgb*1.17;
        vec2 cell=floor(vMapUv*8.);
        float slot=8.*(7.-cell.y)+cell.x;
        if(slot>=1.&&slot<=15.){
          vec2 p=fract(vMapUv*8.);
          float w=slot>8.?.357:(mod(slot,4.)==1.?.21:.28);
          float bottom=slot>8.?.116:.383;
          float pane=step(abs(p.x-.5),w)*step(bottom,p.y)*step(p.y,.795);
          float dimmer=fract(sin(dot(floor(facadePoint/vec3(6.,3.12,6.)),vec3(11.3,.71,47.2)))*431.12);
          outgoingLight+=pane*step(.61,dimmer)*dimmer*vec3(.73,.38,.16);
        }
      }
      #include <opaque_fragment>
    `,
    )
  }
  const cutout = new T.MeshLambertMaterial({ ...common, alphaTest: 0.42 })
  const leaves = new T.MeshLambertMaterial({ ...common, alphaTest: 0.45 })
  const shade = new T.MeshBasicMaterial({
    ...common,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  // Beach furniture outside the directional shadow map still needs a
  // soft shadow. Fade the projected shadow in beyond the map's near field.
  const sunlight = { value: new T.Vector3(3.8, 2.6, 1) }
  const anchor = { value: new T.Vector2() }
  let sun: T.DirectionalLight | undefined
  shade.onBeforeRender = () => {
    sun ??= scene.getObjectByName('Karasu • güneş') as T.DirectionalLight | undefined
    if (!sun) return
    const pos = sun.position,
      target = sun.target.position
    const dy = Math.max(0.1, pos.y - target.y)
    sunlight.value.set((target.x - pos.x) / dy, (target.z - pos.z) / dy, Math.min(1, sun.intensity * 0.273))
    anchor.value.set(target.x, target.z)
  }
  shade.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { beachSun: sunlight, beachAnchor: anchor })
    shader.vertexShader =
      'uniform vec3 beachSun; uniform vec2 beachAnchor; varying float shadowFade;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      vec2 cell=floor(uv*8.);
      shadowFade=1.;
      if(cell.y==3.&&cell.x>=3.&&cell.x<=6.){
        if(cell.x==6.){
          shadowFade=.88*color.r;
        }else{
          // Compare with the 44 m orthographic map in light space. At low
          // sun angles its footprint extends far along the projected ray.
          transformed.xz+=beachSun.xy*(position.y+.015);
          vec2 delta=transformed.xz-beachAnchor;
          vec2 dir=beachSun.xy/max(.001,length(beachSun.xy));
          float across=abs(dot(delta,vec2(dir.y,-dir.x)));
          float along=abs(dot(delta,dir))*inversesqrt(1.+dot(beachSun.xy,beachSun.xy));
          float outside=smoothstep(40.,45.,max(across,along));
          shadowFade=beachSun.z*mix(.06,1.,outside)*(cell.x==4.?.75:1.);
        }
        transformed.y=-.012;
      }
    `,
      )
    shader.fragmentShader =
      'varying float shadowFade;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        '#include <map_fragment>\ndiffuseColor.a*=shadowFade;',
      )
  }
  const emitters: [number, number, number, number, number][] = []
  for (const t of tiles.values())
    for (const p of t.props) {
      if (p.kind !== 'lamp') continue
      const twin = p.twin
      for (const d of twin ? [-2.45, 2.45] : [1.305])
        emitters.push([p.x - p.tz * p.side * d, twin ? 7.95 : 6.83, p.z + p.tx * p.side * d, -p.tz, p.tx])
    }
  const storefronts: typeof emitters = []
  for (const t of tiles.values())
    for (const { labels, face, house } of t.buildings) {
      if (!labels.some((q) => q.retail)) continue
      const [x, z] = house.points[face],
        [a, b] = house.points[(face + 1) % house.points.length]
      const w = Math.hypot(a - x, b - z)
      if (w < 1.8) continue
      const n = Math.ceil(w / 6)
      for (let i = 0; i < n; i++) {
        const k = (i + 0.5) / n
        storefronts.push([x + (a - x) * k, w / n, z + (b - z) * k, (a - x) / w, (b - z) / w])
      }
    }
  const nightPower = installNight(scene, emitters, solid, storefronts)
  const shopGlass = displays(nightPower)
  signage.onBeforeCompile = (s) => {
    s.uniforms.signPower = nightPower
    s.vertexShader =
      'attribute vec3 color; varying float shopMask;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nshopMask=color.r;')
    s.fragmentShader =
      'uniform float signPower; varying float shopMask;\n' +
      s.fragmentShader.replace(
        '#include <emissivemap_fragment>',
        `
      #include <emissivemap_fragment>
      totalEmissiveRadiance+=diffuseColor.rgb*shopMask*mix(.10,1.56,signPower);
    `,
      )
  }
  // Fade between tile versions with complementary coverage, without
  // transparent depth sorting or a separate material for each district.
  const now = { value: 0 }
  const cloth = new T.MeshStandardMaterial({ ...common, roughness: 0.93 })
  cloth.onBeforeCompile = (s, r) => {
    illuminateCloth(s, r)
    s.vertexShader = s.vertexShader.replace(
      '#include <begin_vertex>',
      `
    #include <begin_vertex>
    float wave = sin(position.x*1.62+position.z*.86+cityTime*2.33);
    float ripple = sin(position.z*3.74-position.x*1.15+cityTime*4.81);
    transformed.y+=(wave*.035+ripple*.011)*(1.-smoothstep(1.77,2.25,position.y));
    `,
    )
  }
  const illuminateCloth = solid.onBeforeCompile.bind(solid)
  const duration = 0.42
  for (const m of [solid, cloth, glass, signage, shopGlass, cutout, leaves, shade]) {
    const before = m.onBeforeCompile.bind(m)
    const key = m.customProgramCacheKey()
    m.customProgramCacheKey = () => key + '-coverage'
    m.onBeforeCompile = (shader, r) => {
      before(shader, r)
      shader.uniforms.cityTime = now
      shader.vertexShader =
        'attribute float tileChange; uniform float cityTime; varying float coverage;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        float elapsed=cityTime-abs(tileChange);
        coverage=sign(tileChange)*max(.000001,smoothstep(0.,${duration},elapsed));
      `,
        )
      shader.fragmentShader =
        'varying float coverage;\n' +
        shader.fragmentShader
          .replace(
            '#include <clipping_planes_fragment>',
            `
        #include <clipping_planes_fragment>
        if(coverage<1.){
          float d=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
          if(coverage<0. ? d< -coverage : d>=coverage)discard;
        }
      `,
          )
          .replace(
            '#include <fog_fragment>',
            `
        #include <fog_fragment>
        #ifdef USE_FOG
          gl_FragColor.rgb=mix(gl_FragColor.rgb,fogColor,smoothstep(${mobileRender ? '230.,300.' : '425.,535.'},vFogDepth));
        #endif
      `,
          )
    }
  }
  const active = new Set<Tile>()
  const retiring = new Map<T.Group, number>()
  const plantStamps = new WeakMap<T.Group, { value: number }>()
  function release(group: T.Group) {
    scene.remove(group)
    group.traverse((child) => {
      if (child instanceof T.InstancedMesh) {
        child.dispose()
        if (plantStamps.has(group)) (child.material as T.Material).dispose()
      }
      else if (child.parent === group && child instanceof T.Mesh) child.geometry.dispose()
    })
  }
  function transition(g: T.Group, t: number) {
    for (const child of g.children) {
      if (child instanceof T.Mesh) {
        const geo = child.geometry as T.BufferGeometry
        let attr = geo.getAttribute('tileChange') as T.BufferAttribute
        if (!attr) {
          attr = new T.BufferAttribute(new Float32Array(geo.getAttribute('position').count), 1)
          geo.setAttribute('tileChange', attr)
        }
        attr.array.fill(t)
        attr.needsUpdate = true
      } else {
        let stamp = plantStamps.get(g)
        if (!stamp) {
          stamp = { value: t }
          plantStamps.set(g, stamp)
          for (const plant of child.children)
            if (plant instanceof T.InstancedMesh)
              plant.material = plantTransition(plant.material as T.Material, now, stamp, duration)
        }
        stamp.value = t
      }
    }
  }
  function remove(t: Tile, blend = false) {
    if (!t.group) return
    if (blend) {
      transition(t.group, -now.value)
      retiring.set(t.group, now.value + duration)
    } else release(t.group)
    t.group = undefined
    t.lod = -1
    active.delete(t)
  }
  // Keep the old tile live until the replacement is completely built.
  function* assemble(t: Tile, detail: number, initial: boolean): Generator<void, T.Group> {
    const g = new T.Group()
    g.name = 'Yalı ' + t.i + '/' + t.j
    const l: Layers = {
      labels: new Batch(),
      fabric: new Batch(),
      displays: new Batch(),
      atlas: signs,
      solid: new Batch(),
      glass: new Batch(),
      cutout: new Batch(),
      leaves: new Batch(),
      shade: new Batch(),
    }
    for (const b of t.buildings) {
      if (b.house.id && landmarks.has(b.house.id)) continue
      buildHouse(l, b, b.background ? Math.min(detail, 1) : detail)
      if (!initial) yield
    }
    let batch = 0
    for (const p of t.props) {
      streetProp(l, p, detail)
      if (!initial && (mobileRender || ++batch % 10 === 0)) yield
    }
    if (t.plants.length && addTrees) {
      const planting = new T.Group()
      g.add(planting)
      // Root occlusion follows each receiving surface in groundLight.
      addTrees(planting, t.plants, detail)
      if (!initial) yield
    }
    l.labels.mesh(signage, g, false)
    l.fabric.mesh(cloth, g, detail === 2)
    l.displays.mesh(shopGlass, g, false)
    if (!initial) yield
    l.solid.mesh(solid, g, detail === 2)
    if (!initial) yield
    l.glass.mesh(glass, g, false, true)
    l.cutout.mesh(cutout, g, false)
    l.leaves.mesh(leaves, g, detail === 2)
    l.shade.mesh(shade, g, false)
    return g
  }
  // Reserve only the heaviest blocks along the initial heading. Position,
  // visibility and fade distances stay under the regular streaming scheduler.
  const reserve = new Map<Tile, T.Group>()
  const startup = { warmed: 0, hits: 0, bytes: 0, ms: 0 }
  async function prewarm(renderer: T.WebGLRenderer) {
    if (mobileRender || startup.warmed) return
    const started = performance.now()
    const { x, z, yaw } = world.spawn
    const sin = Math.sin(yaw), cos = Math.cos(yaw)
    const candidates: { tile: Tile; score: number }[] = []
    for (const tile of tiles.values()) {
      if (tile.lod === 2 || !tile.buildings.length) continue
      const dx = (tile.i + 0.5) * CELL - x, dz = (tile.j + 0.5) * CELL - z
      const along = -dx * sin - dz * cos
      if (along < 0 || along > 2000 || Math.abs(dx * cos - dz * sin) > near + 32) continue
      const score = tile.buildings.reduce((n, b) => n + (b.background ? 0 : b.house.height), 0)
      if (score > 0) candidates.push({ tile, score })
    }
    candidates.sort((a, b) => b.score - a.score)
    const stage = tileUploader(renderer)
    const budget = 112 * 1024 * 1024
    try {
      for (const { tile } of candidates.slice(0, 16)) {
        if (budget - startup.bytes < 4 * 1024 * 1024) break
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
        const group = assemble(tile, 2, true).next().value!
        transition(group, 1)
        const bytes = tileBytes(group)
        if (startup.bytes + bytes > budget) {
          release(group)
          continue
        }
        stage.upload(group)
        reserve.set(tile, group)
        startup.bytes += bytes
        startup.warmed++
      }
    } finally {
      stage.dispose()
      startup.ms = Math.round(performance.now() - started)
    }
  }
  function* build(t: Tile, detail: number, initial: boolean) {
    let g = detail === 2 ? reserve.get(t) : undefined
    if (g) {
      reserve.delete(t)
      startup.hits++
    } else {
      g = yield* assemble(t, detail, initial)
    }
    if (initial) install(t, g, detail, true)
    else prepared.set(t, { group: g, detail })
  }
  // CPU construction follows the predicted path. A second, shorter lead
  // covers the fade and GPU upload, keeping distant detail off the draw list.
  const prepared = new Map<Tile, { group: T.Group; detail: number }>()
  const near = mobileRender ? 112 : 154
  const middle = mobileRender ? 210 : 284
  const horizon = mobileRender ? 380 : 610
  function install(t: Tile, g: T.Group, detail: number, initial: boolean) {
    if (!initial && detail > t.lod) {
      const d = Math.hypot((t.i + 0.5) * CELL - lastX, (t.j + 0.5) * CELL - lastZ)
      if (detail === 2) stats.nearAt = Math.round(d)
      if (detail === 1) stats.midAt = Math.round(d)
      if (t.lod < 0) stats.firstAt = Math.round(d)
    }
    remove(t, !initial)
    transition(g, initial ? 1 : now.value)
    t.lod = detail
    t.group = g
    scene.add(g)
    active.add(t)
  }
  let lastX = Infinity, lastZ = Infinity, lastPath = stopped
  const stats = { nearAt: 0, midAt: 0, firstAt: 0 }
  const queue: { tile: Tile; level: number; distance: number }[] = []
  let pending: { tile: Tile; level: number; work: Generator } | undefined
  function update(x: number, z: number, initial = false, ahead = stopped) {
    now.value = 2 + performance.now() * 0.001
    for (const [g, end] of retiring)
      if (initial || now.value >= end) {
        release(g)
        retiring.delete(g)
      }
    if (initial || Math.hypot(lastX - x, lastZ - z) >= 5 ||
        Math.hypot(lastPath.dx - ahead.dx, lastPath.dz - ahead.dz) >= 9) {
      lastPath = ahead
      queue.length = 0
      lastX = x
      lastZ = z
      const dist = (t: Tile) => pathDistance((t.i + 0.5) * CELL - x, (t.j + 0.5) * CELL - z, ahead)
      for (const [tile, item] of prepared) {
        if (!initial && dist(tile) <= horizon) continue
        release(item.group)
        prepared.delete(tile)
      }
      if (initial) pending = undefined
      if (pending && dist(pending.tile) > horizon) pending = undefined
      for (const t of active) if (dist(t) > horizon + 40) remove(t)
      const span = Math.ceil((horizon + ahead.length) / CELL)
      for (let i = Math.floor(x / CELL) - span; i <= Math.floor(x / CELL) + span; i++)
        for (let j = Math.floor(z / CELL) - span; j <= Math.floor(z / CELL) + span; j++) {
          const t = tiles.get(id(i, j))
          if (!t) continue
          const d = dist(t)
          if (d > horizon) continue
          const detail = d < near + (t.lod === 2 ? 38 : 0) ? 2 : d < middle + (t.lod >= 1 ? 38 : 0) ? 1 : 0
          const item = prepared.get(t)
          if (item) {
            if (item.detail === detail) continue
            release(item.group)
            prepared.delete(t)
          }
          if (pending?.tile === t) {
            if (pending.level === detail) continue
            pending = undefined
          }
          if (detail !== t.lod) queue.push({ tile: t, level: detail, distance: d + (detail < t.lod ? horizon : 0) })
        }
      queue.sort((a, b) => b.distance - a.distance)
    }
    const deadline = performance.now() + (mobileRender ? 1.35 : 2)
    while (pending || queue.length) {
      if (!pending) {
        const { tile, level } = queue.pop()!
        pending = { tile, level, work: build(tile, level, initial) }
      }
      if (pending.work.next().done) {
        pending = undefined
        // Avoid uploading multiple dense replacement blocks in one drive frame.
        if (!initial) break
      }
      if (!initial && performance.now() >= deadline) break
    }
    let next: Tile | undefined
    let priority = Infinity
    const lead = Math.min(mobileRender ? 16 : 28, ahead.length * 0.35)
    for (const [tile, item] of prepared) {
      const d = Math.hypot((tile.i + 0.5) * CELL - x, (tile.j + 0.5) * CELL - z)
      const limit = item.detail === 2 ? near : item.detail === 1 ? middle : horizon
      if (d > limit + lead && item.detail > tile.lod) continue
      if (d < priority) {
        next = tile
        priority = d
      }
    }
    if (next) {
      const { group, detail } = prepared.get(next)!
      prepared.delete(next)
      install(next, group, detail, false)
    }
  }
  update(world.spawn.x, world.spawn.z, true)
  const streaming = () => ({ ...stats, startup: { ...startup }, prepared: prepared.size, ahead: lastPath.length, waiting: queue.length + Number(!!pending), blending: retiring.size })
  return { update, obstacles, streaming, prewarm, plantRoots: plantRoots as readonly CityPlant[] }
}

// Roof equipment represents regional building types, not surveyed appliances.
// Use the flat central part of the roof only on broad four-sided houses.
function roofPlant(l: Layers, cx: number, cz: number, y: number, seed: number, close: boolean) {
  const { at, box } = facade(l.solid, cx, cz, 1, 0)
  const steel = 0x767b7b
  if (seed % 3 !== 0) {
    box(-1.05, y - 0.7, -0.49, 0.46, 1.59, 0.51, seed % 2 ? 0xc99775 : 0xe0d2bd)
    box(-1.11, y + 0.88, -0.55, 0.58, 0.09, 0.63, 0x554e45)
    if (close) for (const a of [-1, -0.81]) box(a, y + 0.97, -0.33, 0.135, 0.19, 0.14, 0x916451)
  }
  if (seed % 4 === 1) {
    // Solar hot-water collector, pitched south, with insulated header tank.
    const slope = (u: number, v: number) => at(u, y + 0.16 + v * 0.98, 0.64 - v * 1.12)
    const panel = (a: number, b: number, c: number, d: number, t: number) =>
      l.solid.quad(slope(a, c), slope(b, c), slope(b, d), slope(a, d), t)
    panel(-0.43, 1.05, 0, 0.045, steel)
    panel(-0.43, 1.05, 0.955, 1, steel)
    for (const e of [-0.43, 0.28, 1.01]) panel(e, e + 0.04, 0.045, 0.955, steel)
    for (const e of [-0.39, 0.32]) panel(e, e + 0.67, 0.045, 0.955, 0x243b50)
    for (const a of [-0.41, 0.99]) {
      box(a, y - 0.1, -0.5, 0.05, 1.48, 0.055, steel)
      box(a, y - 0.11, 0.58, 0.05, 0.31, 0.055, steel)
    }
    const end = (a: number, i: number) =>
      at(a, y + 1.38 + 0.204 * Math.sin((i * tau) / 8), -0.48 + 0.204 * Math.cos((i * tau) / 8))
    for (let i = 0; i < 8; i++) {
      l.solid.quad(end(-0.5, i), end(1.14, i), end(1.14, i + 1), end(-0.5, i + 1), 0xd1d5d3)
      for (const a of [-0.5, 1.14])
        l.solid.quad(end(a, i), end(a, i + 1), at(a, y + 1.38, -0.48), at(a, y + 1.38, -0.48), steel)
    }
  } else if (seed % 2 === 0) {
    box(0.5, y - 0.13, 0.18, 0.054, 1.23, 0.06, steel)
    const p = at(0.527, y + 0.96, 0.24)
    const edge = (i: number) =>
      at(
        0.527 + 0.36 * Math.cos((tau * i) / 10),
        y + 1.01 + 0.33 * Math.sin((tau * i) / 10),
        0.34 - 0.124 * Math.sin((tau * i) / 10),
      )
    for (let i = 0; i < 10; i++) l.solid.quad(p, edge(i), edge(i + 1), p, 0xd7d6d1)
    if (close) {
      branch(l.solid, edge(8), at(0.53, y + 1.04, 0.73), 0.016, 0.014, steel, 4)
      box(0.49, y + 1.03, 0.68, 0.078, 0.082, 0.107, 0x585854)
    }
  }
}

function balconyProps(
  l: Layers,
  frame: ReturnType<typeof facade>,
  u: number,
  w: number,
  y: number,
  d: number,
  key: number,
) {
  const { at, box, panel } = frame
  const mid = u + w * 0.5
  switch (key % 8) {
    case 0:
    case 5: {
      const z = d - 0.24,
        top = y + 1.67
      for (const a of [mid - 0.89, mid + 0.89]) box(a, y + 0.84, z, 0.023, 0.84, 0.024, 0xb4b5b5)
      box(mid - 0.89, top, z, 1.8, 0.013, 0.016, 0x6d7171)
      const cloth = [0x6484a0, 0xe6ded1, 0xa65c4f, 0x6c8a88, 0xe5d9ca, 0xc8c8bd]
      for (let k = 0; k < 3; k++) {
        const a = mid - 0.8 + 0.54 * k,
          base = top - 0.46 - 0.107 * ((key + k) % 3)
        const tone = cloth[(key + 5 * k) % cloth.length]
        for (let i = 0; i < 3; i++) {
          const edge = (j: number, h: number) => at(a + j * 0.15, h, z + 0.022 + 0.034 * (j % 2))
          l.solid.quad(
            edge(i, base),
            edge(i + 1, base),
            edge(i + 1, top),
            edge(i, top),
            tone,
            24,
            i === 1 ? 0.78 : 0.98,
          )
        }
      }
      break
    }
    case 1:
    case 6:
      box(u + w - 0.99, y + 0.062, 0.031, 0.78, 0.47, 0.337, 0xd4d4d1)
      panel(u + w - 0.99, y + 0.062, 0.374, 0.78, 0.47, white, AC)
      for (const a of [u + w - 0.92, u + w - 0.31]) box(a, y, 0.05, 0.048, 0.066, 0.32, 0x696e70)
      break
    case 2: {
      const z = d * 0.52,
        frameColor = 0x484744
      box(mid - 0.285, y + 0.689, z - 0.28, 0.57, 0.049, 0.56, 0xae7952)
      box(mid - 0.04, y, z - 0.04, 0.08, 0.69, 0.08, frameColor)
      for (const s of [-1, 1]) {
        const a = mid + s * 0.65
        box(a - 0.216, y + 0.416, z - 0.206, 0.432, 0.055, 0.412, 0xd6c3a4)
        box(a + s * 0.19 - 0.024, y + 0.46, z - 0.206, 0.048, 0.401, 0.412, 0x9b805e)
        for (const b of [-0.17, 0.17]) box(a - 0.18, y, z + b, 0.36, 0.42, 0.028, frameColor)
      }
    }
  }
}
