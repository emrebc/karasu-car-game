export function inject(code, from, to) {
  if (!code.includes(from)) throw Error('Uyumsuz oyun sürümü: ' + from)
  return code.replace(from, to)
}
export function study(on, size) {
  return {
    name: 'karasu-184-study',
    enforce: 'pre',
    transform(code, id) {
      if (id.endsWith('/src/main.ts')) {
        // Native UHD captures bypass the game's 4 megapixel interactive limit.
        // No upscaling, no changes to normal or 1080p renders.
        if (size === 3840) {
          code = inject(code, 'quality === 1 ? 4 : mobileRender', 'quality === 1 ? 8.30 : mobileRender')
          code = inject(code, 'quality === 1 ? 1.25 : 1', '1')
        }
        if (on) {
          code = "import { install, relight, joinPilot } from '/pilot184/stage.ts'\n" + code
          code = inject(
            code,
            'const clearance = cameraClearance',
            'joinPilot(world);const clearance = cameraClearance',
          )
          code = inject(
            code,
            'const pipeline = film(renderer)',
            'await install(scene,camera,renderer);const pipeline = film(renderer)',
          )
          code = inject(
            code,
            'ui.update(road.name, t)',
            'if(window.shot)relight(weather,night);ui.update(road.name, t)',
          )
        }
        code = inject(
          code,
          'inspectDrive: () => ({',
          `
      shotAt: (pos,pose,w,n) => {
        const [x,z,d]=pos; reset({...near(x,z,d),yaw:d})
        window.shot={pose,count:0,stamp:performance.now(),timings:[]}
        weather=w; night=n; signals.headlights=n; t=8.5; city.update(s.x,s.z,true)
        el("guide").hidden=true;el("notice").textContent="";pipeline.reset()
      }, inspectDrive: () => ({`,
        )
        code = inject(code, 't += dt', 'if (!window.shot)t += dt')
        code = inject(
          code,
          'traffic.step(s, model.spec, 1 / 120, density)',
          'if(!window.shot)traffic.step(s, model.spec, 1 / 120, density)',
        )
        code = inject(
          code,
          'traffic.render(weather, night)',
          `
        if (window.shot?.pose) {
          const [x,y,z,u,v,w,f]=window.shot.pose
          camera.position.set(x,y,z);camera.lookAt(u,v,w);camera.fov=f
          camera.updateProjectionMatrix();car.root.visible=false
        } else { car.root.visible=true;traffic.render(weather, night) }`,
        )
        code = inject(
          code,
          'if (overlay) rear.show()',
          `
        if(window.shot){
          const a=window.shot; a.count++;
          const now=performance.now(); if(a.count>18)a.timings.push(now-a.stamp)
          a.stamp=now
        }
        if (overlay) rear.show()`,
        )
        return code
      }
      if (!on) return
      if (id.endsWith('/src/meadow.ts')) {
        return inject(
          code,
          'if (!empty(px, pz)) continue',
          `
        if (!empty(px, pz)) continue
        const ux=(px-745.605)*.9088+(pz-325.325)*.41724
        const dz=(pz-325.325)*.9088-(px-745.605)*.41724
        if(Math.abs(ux)<16.75&&dz>-35.65&&dz<5.61)continue
      `,
        )
      }
      if (id.endsWith('/src/city.ts')) {
        code =
          "import { pilotIds, finishGlass, finishWalls, gardenLights } from '/pilot184/stage.ts'\n" + code
        code = inject(
          code,
          'installNight(scene, emitters, solid, storefronts)',
          'installNight(scene, emitters.concat(gardenLights), solid, storefronts)',
        )
        code = inject(code, 'class Batch {', 'class Batch {\n  pilotRanges: [number,number][]=[]')
        code = inject(
          code,
          'g.setIndex(this.idx)',
          `
        if(this.pilotRanges.length){
          const marked=new Uint8Array(this.pos.length/3)
          for (const [a,b] of this.pilotRanges)marked.fill(1,a,b)
          g.setAttribute('is184',new T.BufferAttribute(marked,1))
        }
        g.setIndex(this.idx)`,
        )
        code = inject(
          code,
          'buildHouse(l, b, b.background ? Math.min(detail, 1) : detail)',
          `
        const start=l.glass.pos.length/3,solidStart=l.solid.pos.length/3
        buildHouse(l, b, b.background ? Math.min(detail, 1) : detail)
        if(pilotIds.has(b.house.id)) {
          l.glass.pilotRanges.push([start,l.glass.pos.length/3])
          l.solid.pilotRanges.push([solidStart,l.solid.pos.length/3])
        }`,
        )
        code = inject(
          code,
          'const cutout = new T.MeshLambertMaterial',
          'finishGlass(glass);finishWalls(solid);const cutout = new T.MeshLambertMaterial',
        )
        return code
      }
      if (id.endsWith('/src/film.ts')) {
        code = "import { contact184 } from '/pilot184/stage.ts'\n" + code
        code = inject(
          code,
          'let color = raw.texture',
          'let color = !studio && window.shot ? contact184(raw) : raw.texture',
        )
        code = inject(code, 'draw(resolve, next, raw.texture)', 'draw(resolve, next, color)')
        code = inject(
          code,
          'u.contactGain.value = doContact ? 1 : 0',
          'u.contactGain.value = doContact && !window.shot ? 1 : 0',
        )
        code = inject(
          code,
          'if (doContact) draw(ao, contact, raw.texture)',
          'if (doContact && !window.shot) draw(ao, contact, raw.texture)',
        )
        return code
      }
    },
  }
}
