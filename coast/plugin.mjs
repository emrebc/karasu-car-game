import { controls, transport } from './transport/hooks.mjs'
import { lifePlugin } from '../life/plugin.mjs'
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { archive, atlasPlugin, frames as baseFrames } from '../atlas/plugin.mjs'
import { treesPlugin } from './trees/plugin.mjs'
import { inject } from '../pilot184/hooks.mjs'
export const frames = [
  ...baseFrames,
  ['kirilan', 'Karadeniz · Sığ suda', 1, [692, 2.3, 39, 641, 1, 8, 53], [674, 162, 1.13]],
  ['aksam', 'Karadeniz · Akşam dalgaları', 0, [703, 4.9, 54, 583, 1, -5, 53], [674, 162, 1.13]],
]
const source = (file) => readFileSync(new URL(file, import.meta.url), 'utf8')
function section(code, start, end, replacement) {
  const a = code.indexOf(start),
    b = code.indexOf(end, a + 1)
  if (a < 0 || b < a) throw Error('Eksik bölüm ' + start)
  return code.slice(0, a) + replacement + code.slice(b)
}
export function coastPlugin(options = {}) {
  const base = atlasPlugin(options)
  const { park, ...layout } = JSON.parse(source('promenade.json'))
  const excluded = new Set([...layout.removed, ...park.replaced])
  let out
  return {
    ...base,
    name: 'karasu-kiyi',
    // Only change the playable coast. The survey and the Atlas builds retain
    // their full source data. Use one set of IDs for map, physics and facades.
    configResolved(config) {
      out = resolve(config.build.outDir, 'world')
    },
    writeBundle() {
      const world = JSON.parse(readFileSync(archive + '/yali.json', 'utf8'))
      const surfaces = JSON.parse(readFileSync(archive + '/surfaces.json', 'utf8'))
      const retained = world.buildings.filter(b => !excluded.has(b.id))
      if (retained.length + excluded.size !== world.buildings.length)
        throw Error('Kıyı verisini npm run coast:layout ile yenileyin')
      world.buildings = retained.concat(park.buildings)
      world.places = world.places.filter(p => !excluded.has(p.buildingId))
      surfaces.plaza = park.plaza
      writeFileSync(resolve(out, 'yali.json'), JSON.stringify(world))
      writeFileSync(resolve(out, 'surfaces.json'), JSON.stringify(surfaces))
    },
    load(id) {
      if (id.endsWith('/src/promenade.json')) return JSON.stringify(layout)
      const original = base.load(id)
      if (id.endsWith('/district/map-index.json')) {
        const index = JSON.parse(original)
        index.buildings = index.buildings.filter(([id]) => !excluded.has(id))
        for (const b of park.buildings) index.buildings.push([b.id, 'park', null])
        return JSON.stringify(index)
      }
      return original
    },
    transformIndexHtml(html) {
      return controls(base.transformIndexHtml(html)).replace('Yalı Mahallesi · OpenCities', 'Yalı Mahallesi · Kıyı')
    },
    transform(input, id) {
      let code = treesPlugin(base.transform(input, id) ?? input, id)
      if (id.endsWith('/src/atmosphere.ts')) {
        code = "import {scattering,lightCoast} from '../coast/lighting'\n" + code
        code = inject(code, 'uniform sampler2D panorama;', 'uniform sampler2D panorama,air;')
        code = inject(
          code,
          'panorama: { value: hdr },',
          'panorama: { value: hdr },air:{value:scattering[0]},',
        )
        code = inject(
          code,
          'return base+vec3(1.,.795,.557)*forwardLobe*(1.-.95*cloudCover);',
          source('air.glsl'),
        )
        code = section(code, '      scene.environmentRotation.y =', '      sun.color.setHex', '')
        code = inject(
          code,
          '    }\n    const target = sun.target.position.set',
          `
       lightCoast(preset,axis,sun,hemisphere,fog,skyUniforms)
       scene.environmentRotation.y=solarAzimuth-Math.atan2(axis.z,axis.x)
       skyUniforms.skyYaw.value=scene.environmentRotation.y
       across.set(axis.z,0,-axis.x).normalize()
       vertical.crossVectors(axis,across)
    }
    const target = sun.target.position.set`,
        )
      }
      if (id.endsWith('/district/terrain.ts')) {
        code = inject(
          code,
          "} else if (vs.includes('p=(modelMatrix",
          ` } else if(vs.includes('p.y+=profile.x;')){
       vs=vs.replace('p.y+=profile.x;', 'p.y+=profile.x;p.y-=yaliBase;')
     } else if (vs.includes('p=(modelMatrix`,
        )
      }
      if (id.endsWith('/src/surf.ts')) {
        code = inject(code, 'horizonTint*mix(vec3(.78,.88,.94),vec3(1.),storm)', 'horizonTint')
        code = section(code, ' float wash(', ' // Same moving sheet', source('breakers.glsl'))
        code = section(
          code,
          '   float edge=1.2+',
          '   float distanceToTip=',
          '   float edge=swash(q.x*1.107)+.36*clumps.g+.14*fine.g;\n',
        )
        code = inject(
          code,
          'export const seaFragment =',
          `export const seaVertex=shoreGLSL+\`
       varying vec3 p; varying float whitewater;
       void main(){
         p=(modelMatrix*vec4(position,1.)).xyz;
         vec2 profile=breaker(p.xz,bank(p.xz));
         whitewater=profile.y;
         p.y+=profile.x;
         gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
       }\`
       export const seaFragment =`,
        )
        code = inject(code, ' varying vec3 p;\n', ' varying vec3 p; varying float whitewater;\n')
        code = inject(
          code,
          'float variance=dot',
          `vec3 geom=cross(dFdx(p),dFdy(p));
       sSea+=clamp(geom.xz*sign(geom.y)/max(.00000001,abs(geom.y)),vec2(-.61),vec2(.61));
       float variance=dot`,
        )
        code = inject(
          code,
          'wash(a,depth,mix(chop,fine,.57))',
          'whitewater*(1.54+.33*storm)+.094*(1.-smoothstep(.1,12.,depth))',
        )
      }
      if (id.endsWith('/src/sea.ts')) {
        code = "import {waterSurface} from '../coast/shelf'\nimport {seaVertex} from './surf'\n" + code
        code = section(code, '  const shape =', '  const material =', '')
        code = section(
          code,
          '    vertexShader:',
          '    fragmentShader: seaFragment',
          '    vertexShader: seaVertex,\n',
        )
        code = inject(
          code,
          'new T.Mesh(new T.ShapeGeometry(shape), material)',
          'waterSurface(coast,material)',
        )
      }
      if (id.endsWith('/atlas/facades.ts')) {
        code = inject(
          code,
          "import materials from './finishes/index.json'",
          `import original from './finishes/index.json'
       import synth from '../coast/maps/index.json'
       const materials=original.concat(synth)`,
        )
        code = inject(code, "glob('./finishes/*.webp'", "glob(['./finishes/*.webp','../coast/maps/*.webp']")
        code = inject(code, "urls['./finishes/' + id", "urls[(k<16?'./finishes/':'../coast/maps/')+id")
        code = inject(code, 'wallScales[16]', 'wallScales[18]')
        code = inject(code, 'k+16.', 'k+18.')
        code = inject(code, 'ri+16', 'ri+18')
        code = inject(
          code,
          'vec4 info=wallScales[int(k)];',
          `if(baseCourse && mod(salt,3.)==0.)k=17.;
       if(!baseCourse && k==4. && mod(salt,2.)==0.)k=16.;
       vec4 info=wallScales[int(k)];`,
        )
        code = inject(
          code,
          'if(!accent && k==4.)',
          'if(k==16.)body=mix(body,vec3(.28,.109,.063),.86); if(!accent && k==4.)',
        )
        code = inject(
          code,
          'vec2 xy=(response.rg-.5)*weight;',
          `vec2 xy=(response.rg-(k==16.?.455:.5))*weight;
       float damp=(1.-smoothstep(.03,.68,facadePoint.y+.17*(relative.g-.5)))*fade;
       diffuseColor.rgb*=1.-damp*vec3(.29,.25,.31);
       roughnessFactor*=1.-.09*damp;`,
        )
      }
      if (id.endsWith('/src/world.ts')) {
        code = "import {medianPaint} from '../coast/streets'\n" + code
        code = inject(code, '  const goldenSand =', '  medianPaint(scene,baked.median)\n  const goldenSand =')
      }
      if (id.endsWith('/src/main.ts')) {
        code = inject(
          code,
          'atlasCounts:atlasCounts(),',
          "spans:scene.getObjectByName('Yalı · hatlar')?.userData.spans,atlasCounts:atlasCounts(),",
        )
      }
      if (id.endsWith('/src/city.ts')) {
        code = "import {lines} from '../coast/streets'\n" + code
        code = inject(
          code,
          '  const common = { map, vertexColors:',
          '  lines(scene,tiles.values(),world.buildings)\n  const common = { map, vertexColors:',
        )
        code = inject(code, 'const steel = 0x70716d,', 'const steel = p.twin ? 0x303432 : 0x70716d,')
        code = "import {summerBay} from '../coast/balconies'\n" + code
        code = inject(
          code,
          'const shade = k % 2 ? 0xefe6ce : accent',
          'const shade = k % 2 ? 0xefe6ce : casementSeed%3===1?0xb44037:accent',
        )
        code = inject(
          code,
          '          const railTone = plan?.kind',
          `          if(close && plan && !profile && !enclosed && exposed && bay>2.35 && room>1.04 && h>2.65 && plan.style!=='screen')
       summerBay(l,{at,box,panel},u,y,bay,h,d,casementSeed+i*7+j*13+f*23)
       const railTone = plan?.kind`,
        )
      }
      if (options.capture && options.studio && id.endsWith('/src/main.ts')) {
        code = inject(
          code,
          'const pipeline = film(renderer)',
          'window.studio={scene,camera,referenceHeight};const pipeline = film(renderer)',
        )
      }
      code = transport(code, id)
      code = lifePlugin(code, id, options)
      return code === input ? undefined : code
    },
  }
}
