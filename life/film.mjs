// Offline diagnostic camera. No scene editor or test controls in the shipped game.
import { build, preview } from 'vite'
import { chromium } from 'playwright'
import { resolve } from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
import { coastPlugin } from '../coast/plugin.mjs'
import { inject } from '../pilot184/hooks.mjs'
const folder = '.local/life'
await mkdir(folder, { recursive: true })
const plugin = coastPlugin()
const config = {
  configFile: false,
  base: './',
  logLevel: 'error',
  build: { outDir: resolve(folder, 'camera'), emptyOutDir: true },
  preview: { host: '127.0.0.1', port: 0 },
}
await build({
  ...config,
  plugins: [
    {
      ...plugin,
      transform(input, id) {
        let code = plugin.transform(input, id) ?? input
        if (!id.endsWith('/src/main.ts')) return code
        code = inject(
          code,
          'inspectRoadside: () =>',
          `
  survey:()=>({objects:roadside.map(o=>[o.kind,o.points]),trees:city.plantRoots.map(({x,z})=>[x,z])}),
  driveTo:({at,view,weatherId=1,dark=false,seconds=0,hide=false})=>{
    const [x,z,d]=at
    reset({...near(x,z,d),x,z,yaw:d})
    weather=weatherId;night=dark;signals.headlights=dark;accum=0
    density=2;window.lens=view
    el('hud').hidden=true;el('guide').hidden=true;el('notice').textContent=''
    city.update(s.x,s.z,true);car.root.visible=!hide
    t=0
    for(let i=0;i<Math.round(seconds*120);i++){
      newStreet.step(s,model.spec,traffic.agents,1/120,night,weather)
      traffic.step(s,model.spec,1/120,density)
      t+=1/120
    }
    pipeline.reset()
  },
  oneFrame:(ticks,view)=>new Promise(done=>{if(view)window.lens=view;window.pending={done,ticks}}),
  inspectRoadside: () =>`,
        )
        code = inject(
          code,
          'const elapsed = last ?',
          `if(ready&&!window.pending)return
    const elapsed = last ?`,
        )
        code = inject(
          code,
          'dt = Math.min(0.1, elapsed * 0.001)',
          'dt = window.pending?window.pending.ticks/120:1/60',
        )
        code = inject(
          code,
          'traffic.render(weather, night)',
          `traffic.render(weather, night)
    if(window.lens){
      const [x,y,z,u,v,w,f]=window.lens
      camera.position.set(x,y,z);camera.lookAt(u,v,w);camera.fov=f;camera.updateProjectionMatrix()
    }`,
        )
        code = inject(
          code,
          'if (overlay) rear.show()',
          `if (overlay) rear.show()
    if(window.pending){
      window.pending.done(renderer.domElement.toDataURL("image/jpeg",.96))
      window.pending=null
    }`,
        )
        return code
      },
    },
  ],
})
const server = await preview(config)
const b = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
const width = Number(process.env.WIDTH || 1280)
try {
  const page = await b.newPage({ viewport: { width, height: Math.round((width * 9) / 16) } })
  page.setDefaultTimeout(60000)
  page.on('pageerror', (e) => console.error(e.message.slice(0, 150)))
  page.on('console', (e) => {
    if (e.type() === 'error') console.error(e.text().slice(0, 180))
  })
  await page.goto(server.resolvedUrls.local[0] + '?test')
  await page.waitForSelector('[data-ready]')
  await page.waitForSelector('#loading', { state: 'hidden' })
  await page.locator('#quality button').nth(1).click()
  await page.click('#settingsDone')
  await page.click('#applyCar')
  const start = async (shot) => await page.evaluate((shot) => window.driveTo(shot), shot)
  const frame = async (ticks, name, view) => {
    const jpg = await page.evaluate(([n, v]) => window.oneFrame(n, v), [ticks, view])
    const data = Buffer.from(jpg.split(',')[1], 'base64')
    if (name) await writeFile(name + '.jpg', data)
    return data
  }
  const inspect = () => page.evaluate(() => window.inspectDrive())
  if (process.argv[2] === 'survey') {
    await writeFile(folder + '/obstacles.json', JSON.stringify(await page.evaluate(() => window.survey())))
    console.log('survey complete')
  } else {
    const { run } = await import('../' + (process.argv[2] || 'life/shots.mjs'))
    await run({ page, start, frame, inspect, folder })
  }
} finally {
  await b.close()
  await server.close()
}
