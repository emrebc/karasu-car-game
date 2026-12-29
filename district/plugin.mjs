import { study, inject } from '../pilot184/hooks.mjs'
// Compile the district as a separate entry point. No photography controls in
// the distributed game. Every hook fails fast if the target signature changes.
export function cityPlugin({ capture = false, width = 1920 } = {}) {
  const shots = study(false, width),
    regular = study(true, width)
  return {
    name: 'karasu-yali',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/three/build/three.module.js')) {
        return inject(
          code,
          'material.onBeforeCompile( parameters, _this );',
          'material.onBeforeCompile( parameters, _this );globalThis.__karasuTerrain?.(scene,parameters);',
        )
      }
      if (id.endsWith('/src/world.ts')) {
        code = "import { drape } from '../district/terrain'\n" + code
        return inject(
          code,
          'if (!indices.length) return',
          `if (!indices.length) return
           ;({vertices,uvs,indices}=drape(vertices,uvs,indices,name))`,
        )
      }
      if (id.endsWith('/src/main.ts')) {
        if (capture) code = shots.transform(code, id)
        code = "import {installDistrict,advance,referenceHeight} from '../district/stage'\n" + code
        code = inject(
          code,
          'const pipeline = film(renderer)',
          'installDistrict(scene,camera,renderer,world);const pipeline = film(renderer)',
        )
        code = inject(
          code,
          'ui.update(road.name, t)',
          `advance(camera,s.x,s.z,weather,night,${capture ? '!!window.shot' : 'false'},ahead);ui.update(road.name,t)`,
        )
        return inject(
          code,
          'inspectDrive: () => ({',
          'inspectDrive: () => ({ terrainHeight:referenceHeight(s.x,s.z),',
        )
      }
      if (id.endsWith('/src/meadow.ts')) {
        code = regular.transform(code, id)
        // More variation at the edges of undeveloped parcels. The same
        // exclusion map still masks sidewalks, crossings and occupied land.
        code = inject(code, 'const clusters = extent * extent', 'const clusters = extent * extent * 2')
        code = inject(
          code,
          'coords[n++] = size',
          `coords[n++] = size
         const u2=i+roll(),v2=j+roll()
         if(size>.91 && empty(u2,v2) && !(Math.abs(ux)<18&&dz>-37&&dz<7)){
           coords[n++]=u2; coords[n++]=v2; coords[n++]=roll()*Math.PI*2; coords[n++]=.33+size*.64
         }`,
        )
        return code
      }
      if (id.endsWith('/src/city.ts'))
        return regular.transform(code, id).replace('/pilot184/stage.ts', '/district/stage.ts')
      if (id.endsWith('/src/film.ts')) {
        code = regular.transform(code, id).replaceAll('window.shot', '(m?.quality === 1 && !mobileRender)')
        // The initial automatic frame uses the base AO pass. Exercise the
        // district's separate High pass once, using the populated depth buffer.
        return inject(code, 'pending = renderer.compileAsync(scene, camera)', `
          pending = renderer.compileAsync(scene, camera)
          if (stats.hdr && !studio && !mobileRender) contact184(raw)
        `)
      }
    },
  }
}
