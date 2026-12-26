import * as T from 'three'

// The imported business kind selects the fit-out. Interiors and colours
// are illustrations, not survey data. No products, prices or tenants named.
export function displayType(kind: string, label: string) {
  if (kind === 'pharmacy') return 0
  if (kind === 'supermarket' && !label.includes('TEKEL')) return 1
  if (kind === 'convenience' || label.includes('TEKEL')) return 2
  if (kind === 'fast_food') return 3
  if (kind === 'restaurant' || kind === 'cafe') return 4
  if (kind === 'garden_centre') return 5
  if (kind === 'hotel') return 6
  return 7
}

export function signPaint(kind: string, label: string): [string, string] {
  if (kind === 'pharmacy') return ['#fff9f0', '#bc1327']
  if (label === 'A101') return ['#058d9d', '#fbfbeb']
  if (label === 'ŞOK') return ['#f8d31d', '#b42324']
  if (label.startsWith('HAKMAR')) return ['#14604b', '#f6f6ee']
  if (label.includes('MERKEZ OFİS')) return ['#a52529', '#fff7ed']
  if (label.includes('LITTLE CAESARS')) return ['#c34e1d', '#fff3db']
  if (label.includes('KOMAGENE')) return ['#76253b', '#fff4de']
  return [
    ['#bb252b', '#982f29', '#29353f', '#cb5e24', '#663128', '#285747', '#31302e', '#344a59'][
      displayType(kind, label)
    ],
    '#fff1cf',
  ]
}

function interiors() {
  const canvas = document.createElement('canvas')
  const size = 256
  canvas.width = size * 4
  canvas.height = size * 8
  const c = canvas.getContext('2d')!
  for (let tile = 0; tile < 32; tile++) {
    const type = tile % 8,
      layout = Math.floor(tile / 8),
      variant = layout % 2 === 1
    let seed = 4345 + tile * 33
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    c.save()
    c.translate((tile % 4) * size, Math.floor(tile / 4) * size)
    c.scale(size / 512, size / 384)
    c.beginPath()
    c.rect(0, 0, 512, 384)
    c.clip()
    function rect(x: number, y: number, w: number, h: number, color: string) {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    function oval(x: number, y: number, a: number, b: number, color: string, angle = 0) {
      c.fillStyle = color
      c.beginPath()
      c.ellipse(x, y, a, b, angle, 0, Math.PI * 2)
      c.fill()
    }
    function pot(x: number, y: number, scale: number) {
      c.save()
      c.translate(x, y)
      c.scale(scale, scale)
      oval(0, 0, 34, 6, '#140e0b60')
      for (let i = 0; i < 22; i++) {
        const t = (rand() - 0.5) * 1.9
        oval(
          32 * Math.sin(t),
          -48 - rand() * 67,
          7 + rand() * 5,
          36,
          ['#426744', '#244533', '#94a35c', '#32705b'][i % 4],
          t,
        )
      }
      rect(-22, -41, 44, 39, '#af613c')
      rect(-26, -46, 52, 9, '#d38559')
      rect(7, -37, 15, 34, '#955233')
      c.restore()
    }
    const warm = type === 3 || type === 4 || type === 6
    rect(0, 0, 512, 384, warm ? '#4e3427' : '#445457')
    rect(0, 65, 512, 228, warm ? '#ba845c' : '#a9b8b2')
    rect(0, 280, 512, 104, warm ? '#93694d' : '#929288')
    for (let i = -4; i <= 4; i++) {
      c.fillStyle = '#2021214f'
      c.beginPath()
      c.moveTo(256 + i * 50, 280)
      c.lineTo(256 + i * 100, 384)
      c.lineTo(258 + i * 100, 384)
      c.fill()
    }
    for (const y of [303, 343]) rect(0, y, 512, 2, '#29272846')
    for (let i = 0; i < 4; i++) {
      const x = variant ? i * 149 : 27 + i * 138
      c.shadowBlur = 13
      c.shadowColor = warm ? '#ffc46b' : '#fff'
      rect(x, 29, 76, 6, '#fff9e7')
      rect(x + 22, 53, 38, 3, '#f6e9d2')
      c.shadowBlur = 0
    }
    function waitingArea() {
      const dark = warm ? '#53362d' : '#364c52'
      const fabric = warm ? '#936444' : '#67868b'
      const x = variant ? 230 : 56
      rect(x, 103, 213, 89, dark)
      rect(x + 6, 109, 201, 77, '#b2cccb')
      rect(x + 6, 148, 201, 38, '#346c7a')
      oval(x + 73, 131, 12, 12, '#ffdc97')
      for (let j = 0; j < 4; j++) oval(x + 164 - j * 10, 174 + j * 3, 40, 4, '#d2d6bb')
      rect(x - 27, 216, 266, 69, dark)
      for (let j = 0; j < 3; j++) {
        rect(x - 21 + j * 86, 219, 82, 47, fabric)
        rect(x - 21 + j * 86, 270, 82, 19, fabric)
      }
      for (const side of [-26, 221]) rect(x + side, 247, 18, 53, dark)
      rect(x - 17, 284, 249, 14, dark)
      oval(x + 110, 307, 76, 10, '#37291f33')
      rect(x + 108, 280, 5, 30, dark)
      oval(x + 110, 278, 68, 8, '#ce9962')
      pot(variant ? 101 : 401, 306, 1.25)
      rect(variant ? 124 : 397, 0, 3, 108, dark)
      oval(variant ? 125 : 398, 111, 29, 23, '#ffe0a1')
    }
    if (type >= 6 && layout > 0) {
      if (layout === 2) {
        for (let j = 0; j < 3; j++) {
          const x = 32 + 157 * j
          rect(x, 89, 138, 195, '#283d49')
          rect(x + 6, 95, 126, 184, '#537987')
          rect(x + 8, 111, 122, 9, '#9bbabf')
          rect(x + 20, 210, 4, 42, '#eee1d4')
        }
        pot(81, 321, 1.35)
        pot(384, 303, 0.81)
      } else if (layout === 3) {
        for (let i = 0; i < 36; i++) rect(i * 15, 66, 7, 214, warm ? '#673921' : '#60696b')
        for (let j = 0; j < 3; j++) pot(96 + 149 * j, 324, 1.6 - j * 0.34)
      } else waitingArea()
    } else if (type < 3) {
      const chemist = type === 0,
        bottles = type === 2
      const colors = chemist
        ? ['#fff9df', '#e3eeed', '#fff', '#dce7eb']
        : ['#a84531', '#608652', '#e6be55', '#af3436', '#f8ebc1', '#30587b']
      const rows = [5, 4, 3, 6][layout]
      for (let col = 0; col < 4; col++) {
        if ((layout === 1 && col === 3) || (layout === 2 && col < 2) || (layout === 3 && col === 0)) continue
        const u = col * 130 - 5
        rect(u, 74, 126, 203, chemist ? '#758586' : bottles ? '#1b1c1e' : '#3c3930')
        rect(u, 74, 126, 13, chemist ? '#f5ffff' : bottles ? '#96392b' : '#cd8039')
        for (let row = 0; row < rows; row++) {
          const base = 84 + ((row + 1) * 186) / rows
          for (let x = u + 4; x < u + 117;) {
            const w = bottles ? 8 + layout : 9 + rand() * 11 + (6 - rows) * 3,
              h = (bottles ? 17 : 15) + rand() * 10
            const color = colors[Math.floor(rand() * colors.length)]
            if (bottles) {
              rect(x + 2, base - h - 6, w - 4, h, '#373a28')
              rect(x, base - h, w, h, '#40311e')
              rect(x, base - h * 0.71, w, h * 0.52, color)
              rect(x, base - h, 1, h, '#feffdf88')
            } else {
              rect(x, base - h, w, h, color)
              rect(x, base - h + 4, w, 4, chemist ? ['#ca635f', '#318f88', '#2e78b9'][row % 3] : '#faeed3')
              rect(x + 2, base - 6, w - 6, 2, '#625447')
            }
            x += w + 2
          }
          rect(u, base, 126, 4, chemist ? '#f8ffff' : '#a99e85')
          for (let j = 0; j < 4; j++) rect(u + j * 29 + 7, base, 11, 4, '#fff3b2')
        }
      }
      if (layout === 0) {
        const x = 94
        rect(x, 224, 218, 97, chemist ? '#dae2df' : '#363737')
        rect(x - 4, 219, 226, 9, '#474b49')
        rect(x, 243, 218, 6, chemist ? '#c23936' : '#b4562e')
        rect(x + 44, 202, 8, 18, '#232832')
        rect(x + 21, 183, 57, 32, '#1e2528')
        rect(x + 169, 209, 25, 9, '#161718')
        if (chemist) {
          rect(x + 101, 263, 39, 13, '#b92a39')
          rect(x + 114, 250, 13, 39, '#b92a39')
        }
      } else if (layout === 2) {
        rect(22, 84, 221, 201, chemist ? '#f6f1e2' : '#2f4246')
        rect(31, 103, 202, 175, '#839ca1')
        for (let i = 0; i < 3; i++) {
          const y = 143 + i * 54
          rect(31, y, 201, 6, '#f3ebdc')
          for (let j = 0; j < 7; j++) {
            const x = 39 + 27 * j
            rect(x, y - 29, 18, 29, colors[(j + i) % colors.length])
            rect(x + 5, y - 35, 8, 7, '#e6e4da')
            rect(x + 2, y - 22, 14, 9, '#f5e8d0')
          }
        }
        rect(126, 103, 8, 176, '#373d41')
        pot(394, 307, 0.82)
      } else if (layout === 3) {
        pot(95, 322, 1.35)
        const color = chemist ? '#85a7aa' : '#9c6846'
        for (let j = 0; j < 4; j++) {
          for (let i = j; i < 7 - j; i++) {
            rect(196 + 35 * i, 276 - j * 31, 34, 29, color)
            rect(211 + 35 * i, 276 - j * 31, 5, 29, '#dfcea3')
            rect(197 + 35 * i, 278 - j * 31, 11, 5, '#f6eee5')
          }
        }
      } else if (chemist || bottles) {
        pot(420, 297, 1.17)
        for (const x of [62, 203]) {
          rect(x, 239, 113, 73, chemist ? '#d3e0e2' : '#3b453c')
          rect(x + 4, 226, 104, 15, '#e1e7e3')
          for (let i = 0; i < 4; i++) rect(x + 8 + 25 * i, 192 + i * 4, 19, 34 - i * 4, colors[i])
        }
      } else {
        for (let j = 0; j < 4; j++) {
          const x = j * 114 + 33
          rect(x, 246, 107, 82, '#544332')
          for (let i = 0; i < 42; i++)
            oval(
              x + 8 + rand() * 91,
              243 - rand() * 34,
              7,
              7,
              ['#e59c23', '#8fa643', '#c62c27', '#577c36'][j],
            )
          for (let row = 0; row < 4; row++) rect(x, 244 + row * 22, 107, 15, '#ac7745')
        }
      }
    } else if (type === 5) {
      rect(0, 75, 512, 183, '#476459')
      for (let i = 0; i < 20; i++) pot(rand() * 512, 266 + rand() * 43, 0.45 + rand() * 1.2)
      rect(0, 294, 512, 13, '#835c3e')
      for (let i = 0; i < 8; i++) pot(25 + i * 64, 354, 0.54 + rand() * 0.31)
    } else {
      for (let i = 0; i < 46; i++) rect(i * 12, 70, 5, 207, warm ? '#50302155' : '#464a4655')
      if ((type === 3 || type === 4) && layout === 2) waitingArea()
      else if (type === 3 || type === 4) {
        for (let i = 0; i < (layout === 0 ? 3 : 0); i++) {
          const x = 46 + i * 143
          rect(x, 81, 134, 65, '#211d1b')
          rect(x + 3, 84, 128, 59, '#452b22')
          for (let j = 0; j < 6; j++) rect(x + 10, 95 + j * 7, 26 + rand() * 32, 2, '#efd799')
          oval(x + 98, 113, 23, 21, '#e2b56c')
          for (let j = 0; j < 12; j++)
            oval(x + 84 + rand() * 27, 98 + rand() * 30, 3, 3, j % 2 ? '#ca3e28' : '#547044')
        }
        rect(0, 210, 512, 75, '#44291f')
        rect(0, 209, 512, 6, '#cf9e68')
        for (let x = 0; x < 512; x += 9) rect(x, 219, 5, 66, '#81432c')
        for (const x of layout === 1 ? [133, 364] : layout === 3 ? [219] : [77, 239, 410]) {
          rect(x, 0, 3, 104, '#31271f')
          oval(x, 103, 27, 17, '#332e27')
          oval(x, 114, 25, 4, '#ffda8c')
          rect(x - 4, 258, 8, 76, '#2c2420')
          rect(x - 59, 250, 118, 10, '#cf8550')
          for (const side of [-1, 1]) {
            const a = x + side * 58
            rect(a - 20, 230, 41, 68, variant ? '#a9452b' : '#4a564e')
            for (const b of [a - 17, a + 13]) rect(b, 296, 5, 48, '#29221d')
          }
        }
      } else {
        const x = variant ? 225 : 45
        rect(x, 122, 215, 76, '#c5b999')
        rect(x + 6, 128, 203, 64, '#465354')
        rect(x - 23, 219, 268, 88, warm ? '#64412d' : '#465563')
        rect(x - 29, 215, 280, 8, '#f7e2b0')
        for (let i = 0; i < 24; i++) rect(x - 19 + i * 11, 228, 4, 79, '#0d151651')
        rect(x + 42, 176, 68, 38, '#232526')
        rect(x + 71, 212, 10, 6, '#161719')
        pot(variant ? 108 : 415, 330, 1.54)
      }
    }
    const shade = c.createLinearGradient(0, 0, 0, 384)
    shade.addColorStop(0, '#161e22b5')
    shade.addColorStop(0.42, '#14191928')
    shade.addColorStop(1, '#0b121acc')
    c.fillStyle = shade
    c.fillRect(0, 0, 512, 384)
    c.restore()
  }
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return map
}

export function displays(night: { value: number }) {
  const m = new T.MeshStandardMaterial({
    map: interiors(),
    vertexColors: true,
    roughness: 0.14,
    metalness: 0.08,
    envMapIntensity: 0.74,
  })
  m.onBeforeCompile = (s) => {
    s.uniforms.shopNight = night
    s.fragmentShader =
      'uniform float shopNight;\n' +
      s.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 grid=vec2(4.,8.);
      vec2 pane=fract(vMapUv*grid);
      vec3 eye=normalize(vViewPosition);
      vec3 tangent=normalize(cross(viewMatrix[1].xyz,normalize(vNormal)));
      vec2 parallax=vec2(dot(eye,tangent),dot(eye,viewMatrix[1].xyz));
      vec2 lookup=(floor(vMapUv*grid)+.105+.79*pane-.08*parallax)/grid;
      vec3 interior=texture2D(map,lookup).rgb;
      // The double doors carry a cooler tint and a safety stripe. Keep the
      // occupied room visible through the pane even after dark.
      if(vColor.r<.8 && abs(pane.x-.5)<.19 && pane.y<.95){
        interior=interior*vec3(.34,.44,.54)+vec3(.028,.042,.051)*(.5+pane.y);
        interior+=vec3(.16,.2,.21)*(1.-smoothstep(.003,.011,abs(pane.y-.48)));
      }
      float transmittance=smoothstep(.0,.8,dot(eye,normalize(vNormal)));
      diffuseColor.rgb=interior*vec3(.28,.33,.34);
      totalEmissiveRadiance+=interior*mix(.32,1.48,shopNight)*(.25+.75*transmittance);
    `,
      )
  }
  return m
}
