import { copyFileSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { cityPlugin } from '../district/plugin.mjs'
import { inject } from '../pilot184/hooks.mjs'
import { frames as oldCameras } from '../district/frames.mjs'
import { streetFrames } from './street/frames.mjs'
import closeUps from './shots.json' with { type: 'json' }
export const frames = [
  ...oldCameras,
  ...streetFrames,
  ...closeUps,
  ['dalga', 'Karadeniz · Kıyı çizgisi', 1, [676, 8.7, 96, 563, 2, 44, 56], [674, 162, 1.13]],
  ['panorama', 'Yalı · Kıyıdan içeriye', 1, [774, 79, 182, 664, 13, 359, 60], [774, 211, 2.8]],
  ['kiyi', 'Karadeniz · Kıyı', 0, [784, 18, 146, 438, 0, -28, 54], [781, 213, 1.1]],
  ['yagis', 'Plaj Caddesi · Yağmurda yürüyüş', 2, [216, 1.85, 383, 220, 2.8, 342, 49], [216, 382, 0]],
]
export const archive = '.local/atlas/world'
export function atlasPlugin(options = {}) {
  const district = cityPlugin(options)
  let out
  return {
    name: 'opencities-atlas',
    enforce: 'pre',
    configResolved(config) {
      out = config.build.outDir
    },
    writeBundle() {
      for (const f of ['yali.json', 'surfaces.json'])
        copyFileSync(archive + '/' + f, resolve(out, 'world', f))
    },
    load(id) {
      if (id.endsWith('/src/promenade.json')) return readFileSync(archive + '/promenade.json', 'utf8')
      if (id.endsWith('/district/map-index.json')) return readFileSync('atlas/map-index.json', 'utf8')
    },
    transformIndexHtml(html) {
      return html
        .replace('<title>Karasu Car Game • Yalı Mahallesi', '<title>Yalı Mahallesi · OpenCities')
        .replace(
          '</body>',
          `<div style="pointer-events:none;position:fixed;z-index:6;bottom:2px;left:50%;transform:translateX(-50%);padding:2px 6px;font:9px system-ui;color:#fff;background:#1117;white-space:nowrap">OpenCities · © OpenStreetMap contributors · Overture Maps · ODbL · WRI / Meta · Copernicus</div></body>`,
        )
    },
    transform(code, id) {
      code = district.transform(code, id) ?? code
      if (id.endsWith('/src/world.ts')) {
        code = inject(code, '.concat(street184 as Building[])', '')
        code = inject(
          code,
          '.map(surveyedPlace)',
          `.map(surveyedPlace).map(p=>p.buildingId && !buildings.some(b=>b.id===p.buildingId) ? {...p,buildingId:undefined,approximate:true} : p)`,
        )
        return code
      }
      if (id.endsWith('/src/main.ts')) {
        // A native 4K frame is already the requested size. Read the rendered
        // framebuffer before compositing, with no HUD or desktop scaling.
        if (options.capture && options.width === 3840) {
          const frame = Number(process.env.SAMPLES || 32)
          if (!Number.isInteger(frame) || frame < 1) throw Error('Invalid SAMPLES')
          code = inject(
            code,
            'a.count++;',
            'a.count++;if(a.count===' + frame + ')a.jpg=renderer.domElement.toDataURL("image/jpeg",.98)',
          )
        }
        code = "import { addStreet } from '../atlas/street/index'\n" + code
        code = inject(
          code,
          'const pipeline = film(renderer)',
          `const newStreet=addStreet(scene,world,roadside,city.plantRoots)
      const atlasCounts=()=>['Yalı · yaya hareketi','Yalı · sokak donatıları'].map(name=>scene.getObjectByName(name)?.userData.sites.reduce((a,s)=>{a[s.k]=(a[s.k]||0)+1;return a},{}))
      const pipeline = film(renderer)`,
        )
        code = inject(
          code,
          'ui.update(road.name,t)',
          'newStreet(s.x,s.z,t,night,weather);ui.update(road.name,t)',
        )
        return inject(
          code,
          'inspectDrive: () => ({',
          'inspectDrive: () => ({ atlasCounts:atlasCounts(),trees:city.plantRoots.filter(p=>p.chm).length,',
        )
      }
      if (id.endsWith('/src/city.ts')) {
        code =
          "import {roller} from '../atlas/shades'\nimport {canopy} from '../atlas/forest'\nimport {palette,scanWalls} from '../atlas/facades'\n" +
          code
        code = inject(
          code,
          'return { tiles, obstacles, plantRoots }',
          'canopy(plantRoots,tile);return { tiles, obstacles, plantRoots }',
        )
        code = inject(code, 'finishWalls(solid);', 'finishWalls(solid);scanWalls(solid);')
        code = inject(
          code,
          'for (const [a,b] of this.pilotRanges)marked.fill(1,a,b)',
          'for (const [a,b,pack] of this.pilotRanges)marked.fill(pack??1,a,b)',
        )
        code = inject(
          code,
          'solidStart,l.solid.pos.length/3]',
          'solidStart,l.solid.pos.length/3,(palette[b.house.id]?.[2]??0)+1]',
        )
        code = inject(
          code,
          "const panes = plan?.kind === 'ribbon'",
          `if(plan && !profile && !balcony && !stair && !french && !wing && exposed && room>.45 && f>0 && (casementSeed+i*7+j*19+f*3)%7===1)
          roller(skin,left,low,winW,winH,casementSeed+i+f,accent)
          const panes = plan?.kind === 'ribbon'`,
        )
        code = inject(code, 'finish?.shell ??', 'palette[house.id]?.[0] ?? finish?.shell ??')
        return inject(code, 'finish?.trim ??', 'palette[house.id]?.[1] ?? finish?.trim ??')
      }
      if (id.endsWith('/src/plants.ts')) {
        return inject(
          code,
          'scale.set(w, h, w * (0.74 + 0.36 * b))',
          `const factor=plants[i].chm??h,spread=plants[i].chm?Math.sqrt(factor):1
      scale.set(w*spread,factor,w*spread*(.74+.36*b))`,
        )
      }
      if (id.endsWith('/src/surf.ts')) {
        const a = code.indexOf('vec2 tilt='),
          b = code.indexOf('vec4 bubbles=', a)
        if (a < 0 || b < a) throw Error('Water shader changed')
        return code.slice(0, a) + readFileSync('atlas/swell.glsl', 'utf8') + code.slice(b)
      }
      if (id.endsWith('/src/architecture.ts')) {
        return inject(
          code,
          'return { kind, spacing, glazing, sill, pitch, tile, tint: tone, style, roof, mirror:',
          `return {kind, spacing: spacing*(.906+(seed%13)*.016),glazing:glazing*(.92+((seed>>>9)%9)*.019),sill:sill*(.9+((seed>>>17)%5)*.05),pitch,tile,tint:tone,style,roof,mirror:`,
        )
      }
      if (
        id.endsWith('/src/film.ts') ||
        id.endsWith('/src/meadow.ts') ||
        id.endsWith('/three/build/three.module.js')
      )
        return code
    },
  }
}
