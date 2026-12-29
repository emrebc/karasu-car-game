// Offline, isolated QA frames. Run from the project root.
import { build } from 'vite'
import { chromium } from 'playwright'
import { mkdirSync, writeFileSync } from 'node:fs'
import { hash } from './motion.ts'
const out = new URL('../../.local/life/people/', import.meta.url)
mkdirSync(out, { recursive: true })
const seeds = Array.from({ length: 8 }, (_, i) => {
  for (let seed = 0; seed < 10000; seed++) {
    const h = hash(seed)
    if ((h & 7) !== i) continue
    if (i === 1 && (h >>> 12) % 13 !== 1) continue
    if (i === 2 && (h >>> 12) % 5 !== 1) continue
    return seed
  }
})
const source = `
import * as T from 'three'
import {makePeople} from '../../../life/people/index.ts'
import {cycles} from '../../../life/cycles.ts'
const scene=new T.Scene()
scene.background=new T.Color(0xdbe4ed)
const camera=new T.OrthographicCamera(-4.4,4.4,2.2,-2.2,.1,90)
camera.position.set(0,1.72,10);camera.lookAt(0,2.12,0)
const renderer=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
renderer.setSize(1280,640)
document.body.appendChild(renderer.domElement)
scene.add(new T.HemisphereLight(0xfff9f5,0xcac9c3,1.96))
const sun=new T.DirectionalLight(0xfff4e5,2.36)
sun.position.set(4,8,6)
scene.add(sun)
const group=new T.Group()
scene.add(group)
const {draw}=makePeople(group)
const mount=cycles(group)
const plinth=new T.Mesh(new T.BoxGeometry(9,.02,1.3),new T.MeshStandardMaterial({color:0xacb09e}))
plinth.position.y=2.16;scene.add(plinth)
const bench=new T.Mesh(new T.BoxGeometry(9,.05,.33),new T.MeshStandardMaterial({color:0xab704a}))
bench.position.set(0,.439,.02);scene.add(bench)
const seeds=${JSON.stringify(seeds)}
const points=new T.Group()
scene.add(points)
const marker=new T.MeshStandardMaterial({color:0xb2361d})
function solid(group,x,y,z,w,h,d){
 const cube=new T.Mesh(new T.BoxGeometry(w,h,d),marker)
 cube.position.set(x,y,z)
 group.add(cube)
}
function contacts(p){
 const axis=new T.Group()
 axis.position.set(p.x,p.y,p.z)
 axis.rotation.y=p.yaw
 points.add(axis)
 solid(axis,0,.895,0,.159,.03,.23)
 solid(axis,0,1.12,.56,.73,.029,.029)
 solid(axis,0,.305,.18,.032,.02,.028)
 for(const sign of [1,-1]){
   const a=p.phase*2*Math.PI
   solid(axis,sign*.15,.31+sign*.17*Math.cos(a),.18+sign*.17*Math.sin(a),.11,.031,.105)
 }
}

window.snap=(which)=>{
 bench.visible=which===1
 const actors=Array.from({length:16},(_,i)=>{
   const action=which===1?(i<8?'walk':'sit'):which===2?(i<8?'phone':'hurry'):which===3?(i<8?'talk':'wave'):(i<8?'wait':'walk')
   const moving=action==='hurry'||action==='walk'
   return {x:(i%8-3.5)*1.075,y:i<8?2.17:0,z:0,yaw:which===1?1.19:which===2?.32:i<8?0:-.44,seed:seeds[i%8],phase:(i%8)*.131,stature:1,effort:moving?1:0,rain:which===2||which===1&&i<8,action,look:which===3?Math.sin(i)*.75:0,distance:3}
 })
 points.clear()
 if(which===4)actors.forEach((p,i)=>{
   p.child=i<8;p.jog=i>=8;p.action=i>=8?'hurry':'walk';p.effort=1
   p.yaw=i<4?0:i<8?1.1:i<12?.25:1.32
   p.rain=i>3&&i<8
 })
 if(which===5)actors.forEach((p,i)=>{
   p.ride=true
   p.action='walk'
   p.effort=i===7||i===15?0:1
   p.yaw=i<8?Math.PI*.5:i<12?0:1.04
   p.stature=.95+(i%5)*.025
   contacts(p)
 })
 if(which===6)actors.forEach((p,i)=>{
   p.child=i%2===0;p.dog=i===3;p.bag=i===1||i===7;p.rain=i===5||i===4
   p.action=i>=8?'walk':'wait';p.effort=i>=8?1:0
   p.seed=i%2===0?[18,13,8,9][(i/2)%4]:seeds[Math.floor(i/2)%8]
 })
 if(which===7){
   actors.splice(8)
   actors.forEach((p,i)=>{
    p.x=(i%4-1.5)*2.18-.22
    p.y=i<4?2.17:0
    p.ride=true;p.action='walk';p.wheel=0
    p.yaw=i<4?Math.PI*.50:.83
    p.effort=i%4===3?0:1
    p.stature=.965+(i%3)*.04
    p.look=i<4?.05:-.32
   })
 }
 draw(actors,2.21)
 mount(which===7?actors:[])
 renderer.render(scene,camera)
 return renderer.domElement.toDataURL('image/png')
}
`
writeFileSync(new URL('preview-entry.mjs', out), source)
const bundle = await build({
  configFile: false,
  logLevel: 'error',
  build: {
    target: 'esnext',
    write: false,
    minify: false,
    rollupOptions: { input: '.local/life/people/preview-entry.mjs' },
  },
})
const code = bundle.output.find((c) => c.type === 'chunk').code
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu'] })
try {
  const page = await browser.newPage()
  page.on('pageerror', (e) => console.warn(e))
  page.on('console', (m) => console.log(m.type(), m.text().slice(0, 500)))

  await page.goto('about:blank')
  await page.addScriptTag({ type: 'module', content: code })
  await page.waitForFunction(() => !!window.snap, null, { timeout: 4500 })
  for (const index of [0, 1, 2, 3, 4, 5, 6, 7]) {
    const image = await page.evaluate((i) => window.snap(i), index)
    writeFileSync(new URL('preview-' + index + '.png', out), Buffer.from(image.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
