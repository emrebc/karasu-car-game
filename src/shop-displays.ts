import * as T from 'three'

// The imported business kind selects the fit-out. Interiors and colours
// are illustrations, not survey data. No products, prices or tenants named.
export function displayType(kind: string, label: string) {
  if (kind === 'pharmacy') return 0
  if (kind === 'supermarket' && !label.includes('TEKEL')) return 1
  if (kind === 'convenience' || label.includes('TEKEL')) return 2
  if (label.includes('KOMAGENE')) return 4
  if (kind === 'fast_food') return 3
  if (kind === 'restaurant' || kind === 'cafe') return 4
  if (kind === 'garden_centre') return 5
  if (kind === 'hotel') return 6
  return 7
}

export function signPaint(kind: string, label: string): [string, string] {
  if (kind === 'pharmacy') return ['#fff9f0', '#bc1327']
  if (label === 'A101') return ['#049cc8', '#fbfbeb']
  if (label.includes('KÖFTECİ SERDAR')) return ['#563125', '#ffce34']
  if (label.startsWith('OSMAN USTA')) return ['#eae3d3', '#93382c']
  if (label.startsWith('HİLAL CAN')) return ['#176969', '#e6f9ef']
  if (label === 'LASSA') return ['#9d2c25', '#f7f0e9']
  if (label === 'ESSEN') return ['#47484e', '#ff8253']
  if (label === 'SHELL SELECT') return ['#ffb600', '#fffdf0']
  if (label === 'ÇARŞI TEKEL SHOP 3') return ['#54322b', '#ebd5ac']
  if (label.startsWith("35'LİK")) return ['#242d37', '#c6e9ee']
  if (label.includes('FERHAT EKŞİ')) return ['#293039', '#f7e3bd']
  if (label === 'ŞOK') return ['#f7bd12', '#193683']
  if (label.startsWith('HAKMAR')) return ['#24613a', '#f6f6ee']
  if (label.includes('MERKEZ OFİS')) return ['#a52529', '#fff7ed']
  if (label.includes('CAESARS')) return ['#29282e', '#ff732d']
  if (label.includes('KOMAGENE')) return ['#b44d27', '#fff4de']
  return [
    ['#bb252b', '#982f29', '#29353f', '#cb5e24', '#663128', '#285747', '#31302e', '#344a59'][
      displayType(kind, label)
    ],
    '#fff1cf',
  ]
}

// Extra detail only for the closest building LOD. The frame writes into
// the existing opaque batch. All offsets are in metres and pass through
// the facade's pavement-clearance transform like the rest of the shop.
type Trim = (
  u: number,
  y: number,
  depth: number,
  w: number,
  h: number,
  length: number,
  paint: number,
  sideOnly?: boolean,
) => void

export function dressShop(
  box: Trim,
  u: number,
  bay: number,
  top: number,
  recess: number,
  entry: boolean,
  type: number,
  room: number,
) {
  if (bay < 1.15 || top < 1.68 || recess < 0.13) return
  const warm = type === 3 || type === 4 || type === 6
  const alloy = warm ? 0xa5835b : 0x929d9d
  const shadow = 0x252a29
  // Nested frame around the recessed glazing. The dark returns hide the
  // cut edge of the plaster. Thin cappings catch the sun from either side.
  for (const offset of [0.083, bay - 0.124]) {
    box(u + offset, 0.167, -recess, 0.041, top - 0.24, 0.07, shadow, true)
    box(u + offset, 0.216, 0.058, 0.04, top - 0.257, 0.087, alloy, true)
  }
  box(u + 0.08, 0.166, -recess, bay - 0.16, 0.036, recess + 0.05, shadow, true)
  box(u + 0.084, top - 0.51, 0.115, bay - 0.168, 0.028, 0.028, alloy, true)
  if (entry) {
    // Surface-mounted closer, protective plates and fixing brackets for
    // the two pull handles. Keep the doorway free of display fixtures.
    box(u + bay * 0.31, top - 0.247, 0.096, bay * 0.38, 0.125, 0.076, shadow, true)
    box(u + bay * 0.5 - 0.08, top - 0.238, 0.172, 0.16, 0.06, 0.044, 0x121917, true)
    for (const p of [0.31, 0.5])
      box(u + bay * p + 0.036, 0.234, 0.156, bay * 0.19 - 0.072, 0.116, 0.025, alloy, true)
    for (const p of [0.473, 0.527]) {
      for (const y of [0.876, 1.27]) box(u + bay * p - 0.011, y, 0.089, 0.046, 0.04, 0.077, shadow, true)
    }
  } else {
    // Drip edge and a recessed channel under the metal sill.
    box(u + 0.09, 0.209, 0.171, bay - 0.18, 0.031, 0.055, shadow, true)
    box(u + 0.08, 0.321, 0.123, bay - 0.16, 0.028, 0.088, alloy, true)
  }
  if ((type === 3 || type === 4 || type === 5) && room > 1.1) {
    // Woven valance on an aluminium tube. Stay inside the existing awning.
    box(u + 0.02, top - 0.244, 0.936, bay - 0.04, 0.04, 0.046, shadow)
    box(u + 0.01, top - 0.315, 0.982, bay - 0.02, 0.017, 0.013, 0xb79a71, true)
  }
}

function interiors() {
  const canvas = document.createElement('canvas')
  const size = 256
  canvas.width = size * 4
  // 32 back walls (256 px) and 32 transparent foregrounds (128 px)
  // share the same sampler. Each row keeps its own mip-safe inset.
  canvas.height = size * 10
  const c = canvas.getContext('2d')!
  for (let tile = 0; tile < 32; tile++) {
    const type = tile % 8,
      layout = Math.floor(tile / 8),
      variant = layout % 2 === 1
    let seed = 4345 + tile * 33
    const rand = () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
    function begin(x: number, y: number, extent: number) {
      c.save()
      c.translate(x, y)
      c.scale(extent / 512, extent / 384)
      c.beginPath()
      c.rect(0, 0, 512, 384)
      c.clip()
    }
    const back = () => begin((tile % 4) * size, Math.floor(tile / 4) * size, size)
    function foreground(floor = 322) {
      c.restore()
      begin((type * size) / 2, size * 8 + (layout * size) / 2, size / 2)
      // Each group rests on the projected floor, including as the camera rises.
      c.scale(1, 372 / floor)
    }
    back()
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
      foreground(306)
      oval(x + 110, 295, 147, 13, '#18141468')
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
        foreground()
        pot(81, 321, 1.35)
        pot(384, 303, 0.81)
      } else if (layout === 3) {
        for (let i = 0; i < 36; i++) rect(i * 15, 66, 7, 214, warm ? '#673921' : '#60696b')
        foreground()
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
          rect(u, base + 4, 126, 6, '#07070557')
          rect(u, base, 126, 4, chemist ? '#f8ffff' : '#a99e85')
          for (let j = 0; j < 4; j++) rect(u + j * 29 + 7, base, 11, 4, '#fff3b2')
        }
      }
      if (layout === 0) {
        foreground()
        const x = 94
        oval(x + 111, 321, 128, 12, '#120d0a52')
        rect(x, 224, 218, 97, chemist ? '#dae2df' : '#363737')
        rect(x - 4, 219, 226, 9, '#474b49')
        rect(x, 228, 218, 7, '#0d0b0a48')
        rect(x + 7, 311, 204, 7, '#171b1f65')
        rect(x, 243, 218, 6, chemist ? '#c23936' : '#b4562e')
        rect(x + 44, 202, 8, 18, '#232832')
        rect(x + 21, 183, 57, 32, '#1e2528')
        rect(x + 24, 186, 51, 5, '#77888f')
        rect(x + 169, 209, 25, 9, '#161718')
        rect(x + 166, 202, 32, 9, '#6e7d79')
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
        foreground(307)
        pot(394, 307, 0.82)
      } else if (layout === 3) {
        foreground()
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
        foreground(312)
        pot(420, 297, 1.17)
        for (const x of [62, 203]) {
          rect(x, 239, 113, 73, chemist ? '#d3e0e2' : '#3b453c')
          rect(x + 4, 226, 104, 15, '#e1e7e3')
          for (let i = 0; i < 4; i++) rect(x + 8 + 25 * i, 192 + i * 4, 19, 34 - i * 4, colors[i])
        }
      } else {
        foreground()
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
      foreground(354)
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
          if (type === 4) {
            oval(x + 98, 113, 23, 17, '#d1cdb0')
            for (let j = 0; j < 4; j++) {
              oval(x + 84 + 9 * j, 107, 5, 10, '#699a41', 0.28)
              oval(x + 84 + 9 * j, 117, 4, 9, '#9b4022', 0.28)
            }
            continue
          }
          oval(x + 98, 113, 23, 21, '#e2b56c')
          for (let j = 0; j < 12; j++)
            oval(x + 84 + rand() * 27, 98 + rand() * 30, 3, 3, j % 2 ? '#ca3e28' : '#547044')
        }
        rect(0, 210, 512, 75, '#44291f')
        rect(0, 209, 512, 6, '#cf9e68')
        for (let x = 0; x < 512; x += 9) rect(x, 219, 5, 66, '#81432c')
        foreground(344)
        for (const x of layout === 1 ? [133, 364] : layout === 3 ? [219] : [88, 255, 424]) {
          rect(x, 0, 3, 134, '#31271f')
          oval(x, 136, 27, 17, '#332e27')
          oval(x, 147, 25, 5, '#ffda8c')
          oval(x, 339, 87, 11, '#1d140e50')
          rect(x - 4, 258, 8, 76, '#2c2420')
          rect(x - 59, 250, 118, 10, '#cf8550')
          rect(x - 13, 234, 26, 16, '#d2bf97')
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
        foreground(330)
        rect(x - 23, 219, 268, 88, warm ? '#64412d' : '#465563')
        rect(x - 29, 215, 280, 8, '#f7e2b0')
        for (let i = 0; i < 24; i++) rect(x - 19 + i * 11, 228, 4, 79, '#0d151651')
        rect(x + 42, 176, 68, 38, '#232526')
        rect(x + 71, 212, 10, 6, '#161719')
        pot(variant ? 108 : 415, 330, 1.54)
      }
    }
    c.restore()
    back()
    // Bake pools of downlight and contact shade into the shared atlas once.
    // The floor, ceiling and reveals are projected separately in the shader.
    const shade = c.createLinearGradient(0, 0, 0, 384)
    shade.addColorStop(0, '#10121663')
    shade.addColorStop(0.17, '#120f0d88')
    shade.addColorStop(0.38, '#0b131630')
    shade.addColorStop(0.7, '#0b131661')
    shade.addColorStop(1, '#0b121a95')
    c.fillStyle = shade
    c.fillRect(0, 0, 512, 384)
    for (let i = 0; i < 4; i++) {
      const x = (variant ? i * 149 : 27 + i * 138) + 38
      const light = c.createRadialGradient(x, 69, 1, x, 100, 116)
      light.addColorStop(0, warm ? '#ffda9385' : '#e2f5ff7b')
      light.addColorStop(1, '#ffd7b600')
      c.fillStyle = light
      c.fillRect(x - 117, 65, 234, 154)
    }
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
      {
        // Cast a ray through each pane into a shallow box. The real return,
        // frames and foreground props are meshes in front of this opening.
        vec2 grid=vec2(4.,8.);
        vec2 cell=floor(vMapUv*grid);
        vec2 pane=clamp((fract(vMapUv*grid)-.012)/.976,0.,1.);
        vec3 eye=normalize(vViewPosition);
        vec3 up=viewMatrix[1].xyz;
        vec3 face=normalize(vNormal);
        float facing=max(.001,dot(eye,face));
        vec2 ray=-vec2(dot(eye,cross(up,face)),dot(eye,up))*vec2(.42,.56)/facing;
        vec2 bounds=mix(pane,1.-pane,step(vec2(0.),ray));
        vec2 hit=(bounds+vec2(.095,.01))/max(abs(ray),vec2(.0001));
        float depth=min(1.,min(hit.x,hit.y));
        vec2 p=(pane+depth*ray+vec2(.095,.01))/vec2(1.19,1.02);
        float type=cell.x+4.*mod(7.-cell.y,2.);
        bool warm=type==3. || type==4. || type==6.;
        vec3 lamp=warm?vec3(1.,.64,.31):vec3(.84,.96,1.);
        // Keep the atlas lookup and screen derivatives outside divergent branches.
        vec2 lookup=(cell+vec2(.017,.21)+vec2(.966,.756)*p)/grid;
        vec3 interior=texture2D(map,lookup*vec2(1.,.8)+vec2(0.,.2)).rgb;
        // Counters, furniture and pendants stand halfway down the bay.
        vec2 front=pane+.5*ray;
        vec2 slot=vec2(type,3.-floor((7.-cell.y)/2.));
        vec2 uv=(slot+clamp(front,vec2(.018),vec2(.982)))/vec2(8.,20.);
        vec4 props=texture2D(map,uv);
        float edge=min(min(p.x,1.-p.x),min(p.y,1.-p.y));
        float footprint=max(fwidth(pane.x),fwidth(pane.y));
        float detail=1.-smoothstep(.009,.04,footprint);
        vec2 joints=vec2(p.x*7.,depth*3.);
        vec2 filterSize=max(vec2(.023),fwidth(joints));
        if(depth<1.){
          if(hit.x<hit.y){
            // Vertical wood battens or painted service wall with a metal dado.
            float strip=fract(depth*16.);
            float grooves=1.-.5*detail*(1.-smoothstep(.025,.14,abs(strip-.5)));
            interior=warm ? vec3(.21,.095,.042)*grooves : vec3(.31,.33,.32);
            interior*=mix(.35,1.,smoothstep(.012,.075,p.y));
            interior*=1.-.55*(1.-smoothstep(.006,.013,abs(p.y-.37)));
            interior+=.13*lamp*(1.-smoothstep(.005,.034,abs(p.y-.9)));
          }else{
            // Pale ceiling with two rows of downlights. Their diffuse reflection
            // is deliberately broader on the glazed floor tiles.
            vec2 fixture=fract(vec2(p.x*4.,depth*2.))-.5;
            float radius=length(fixture*vec2(1.,1.23));
            if(ray.y>0.){
              interior=.18*lamp+lamp*(.32*(1.-smoothstep(.03,.42,radius))
                  +3.6*(1.-smoothstep(.06,.09+footprint*2.,radius))*detail);
            }else{
              vec2 tile=abs(fract(joints+.5)-.5);
              vec2 lines=(1.-smoothstep(vec2(.0),filterSize,tile))*.023/filterSize;
              float grout=max(lines.x,lines.y);
              interior=(warm ? vec3(.22,.13,.072) : vec3(.23,.24,.22))
                  *(1.-.37*grout*detail)+.14*lamp*(1.-smoothstep(.03,.36,radius));
            }
          }
          edge=min(min(depth,1.-depth),hit.x<hit.y?min(p.y,1.-p.y):min(p.x,1.-p.x));
        }
        interior*=.49+.51*smoothstep(.0,.092,edge);
        vec2 extent=min(front,1.-front);
        float visibility=smoothstep(.01,.038,min(extent.x,extent.y));
        interior=mix(interior,props.rgb*(.42+.42*front.y),props.a*visibility);
        // The door markings and frame shadows stay on the glass.
        if(vColor.r<.8 && abs(pane.x-.5)<.19 && pane.y<.95){
          interior=interior*vec3(.59,.72,.74)+vec3(.012,.02,.023);
          interior+=vec3(.19,.22,.23)*(1.-smoothstep(.003,.011+footprint,abs(pane.y-.48)));
        }
        float seal=min(min(pane.x,1.-pane.x),min(pane.y,1.-pane.y));
        float transmission=(.13+.87*smoothstep(.03,.72,facing))*(.65+.35*smoothstep(0.,.055,seal));
        diffuseColor.rgb=interior*vec3(.21,.24,.23)*transmission;
        totalEmissiveRadiance+=interior*mix(.49,1.43,shopNight)*transmission;
      }
    `,
      )
  }
  return m
}
