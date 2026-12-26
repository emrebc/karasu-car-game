import { build } from 'vite'
import sharp from 'sharp'
import { mkdir, readFile, writeFile, readdir } from 'node:fs/promises'
const dir = '.local/portable'
await build({
  base: './',
  build: {
    outDir: dir,
    emptyOutDir: true,
    assetsInlineLimit: (file, data) => file.endsWith('basis_transcoder.wasm') || data.length < 100000,
    rolldownOptions: { output: { codeSplitting: false } },
  },
})
let html = await readFile(dir + '/index.html', 'utf8')
const inline = async (rx, tag) => {
  const [element, path] = html.match(rx)
  const text = await readFile(dir + '/' + path, 'utf8')
  html = html.replace(element, () => tag(text))
}
// Parse the loading screen before the large offline payload.
const entry = html.match(/<script type="module"[^>]* src="[^"]+"[^>]*><\/script>/)[0]
html = html.replace(entry, '').replace('</body>', () => entry + '</body>')
const packed = {}
const materials = (await readdir('public/materials'))
  .filter((n) => /\.(jpg|ktx2)$/.test(n))
  .sort()
  .map((n) => 'materials/' + n)
const cars = (await readdir('public/garage')).filter((n) => n.endsWith('.webp')).map((n) => 'garage/' + n)
for (const name of [
  ...cars,
  ...[0, 1, 2, 3].map((i) => 'menu/sky' + i + '.jpg'),
  ...materials,
  'sky.hdr',
  'sail.glb',
  'driver.glb',
  'traffic/fleet.glb',
  'c63.glb',
  'f80.glb',
  'scirocco.glb',
  'ferrari.glb',
  'aventador.glb',
  'porsche.glb',
  'juniper.glb',
  'world/koc.glb',
  'world/ofis.glb',
  'world/surfaces.json',
  'world/yali.json',
]) {
  // Only uncompressed fallback devices need the legacy photos.
  const data =
    name.startsWith('materials/') && name.endsWith('.jpg')
      ? await sharp('public/' + name)
          .jpeg({ quality: 83, chromaSubsampling: '4:4:4' })
          .toBuffer()
      : await readFile('public/' + name)
  packed[name] = data.toString('base64')
}
await inline(/<link rel="stylesheet"[^>]* href="([^"]+)"[^>]*>/, (s) => '<style>' + s + '</style>')
await inline(
  /<script type="module"[^>]* src="([^"]+)"[^>]*><\/script>/,
  (s) => `<script type="module">
 window.karasuFiles={}
 for(const [name,base] of Object.entries(${JSON.stringify(packed)})){
   // Decode only the selected texture set. Keep a fast path for older WebKit.
   Object.defineProperty(window.karasuFiles,name,{configurable:true,get(){
     let bytes
     if(Uint8Array.fromBase64) bytes=Uint8Array.fromBase64(base)
     else {
       const raw=atob(base)
       bytes=new Uint8Array(raw.length)
       for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
     }
     const url=URL.createObjectURL(new Blob([bytes]))
     Object.defineProperty(window.karasuFiles,name,{value:url})
     return url
   }})
 }
 ${s.replace(/<\/script/gi, '<\\/script')}
 </script>`,
)
const svg = 'data:image/svg+xml;base64,' + (await readFile('public/mark.svg')).toString('base64')
html = html.replaceAll(/(?:\.\/)?mark\.svg/g, svg)
const licenses = []
for (const name of [
  'NOTICE.txt',
  'traffic/NOTICE.txt',
  'world/ATTRIBUTION.txt',
  'world/ODbL-1.0.txt',
  'world/Apache-2.0.txt',
  'world/CDLA-Permissive-2.0.txt',
])
  licenses.push(await readFile('public/' + name, 'utf8'))
await mkdir('play', { recursive: true })
await writeFile(
  'play/Karasu.html',
  html.replace(
    '</body>',
    () => '<script type="text/plain" id="licenses">' + licenses.join('\n') + '</script></body>',
  ),
)
