import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { chromium } from 'playwright'
import { pathToFileURL } from 'node:url'

const labels = process.argv.slice(2)
assert.equal(labels.length, 2, 'İki çekim klasörü belirtin.')
const paths = labels.map((label) => 'test-results/materials/' + label + '/')
const json = async (name) =>
  Promise.all(paths.map(async (root) => JSON.parse(await readFile(root + name + '.json', 'utf8'))))
const [before, after] = await json('stats')
const [oldCity, newCity] = await json('city')
for (const key of Object.keys(oldCity)) {
  for (const f of ['x', 'z', 'yaw', 'road', 'vehicle', 'mode'])
    assert.equal(oldCity[key][f], newCity[key][f], key + ' ' + f)
}
for (const stage of ['clear', 'rain']) {
  for (const f of ['x', 'z', 'yaw', 'road', 'mode', 'vehicle', 'quality', 'weather', 'night'])
    assert.equal(before.samples[stage][f], after.samples[stage][f], stage + ' ' + f)
}
assert.deepEqual(before.viewport, after.viewport)
const groups = [
  [
    'Sokaklar',
    [
      ['sokak', '186. Sokak'],
      ['sokak-side', '186. Sokak · Ahşap ve taş'],
      ['plaj', 'Plaj Caddesi'],
      ['plaj-side', 'Plaj Caddesi · Klinker'],
      ['vatan', 'Vatan Caddesi'],
      ['vatan-side', 'Vatan Caddesi · Balkonlar'],
      ['sahil', 'Sahil Caddesi'],
      ['lozan', 'Lozan Caddesi'],
      ['piri', 'Piri Reis Caddesi'],
      ['ankara', 'Ankara Caddesi'],
    ],
  ],
  [
    'Doğu Karadeniz Caddesi',
    [
      ['clear', 'Gündüz · Açık'],
      ['rain', 'Gündüz · Yağmurlu'],
      ['after', 'Gündüz · Yağmur sonrası'],
      ['night', 'Gece · Açık'],
      ['night-rain', 'Gece · Yağmurlu'],
      ['night-after', 'Gece · Yağmur sonrası'],
      ['facade', 'Vitrinler ve kapalı balkonlar'],
      ['beach', 'Plaj ve yürüyüş yolu'],
      ['hood', 'Kaput kamerası'],
    ],
  ],
]
const shots = groups.flatMap((g) => g[1])
const embeds = process.env.EMBED === '1'
const pairs = []
for (const [key] of shots) {
  const urls = []
  for (let i = 0; i < 2; i++) {
    const name = key + '.png'
    const bytes = await readFile(paths[i] + name)
    urls.push(
      embeds
        ? 'data:image/png;base64,' + bytes.toString('base64')
        : encodeURIComponent(labels[i]) + '/' + name,
    )
  }
  pairs.push(urls)
}
const number = (n) => n.toLocaleString('tr-TR', { maximumFractionDigits: 2 })
const data = [before, after]
const row = (name, fn, unit) =>
  '<tr><th>' +
  name +
  '</th>' +
  data.map((s) => '<td>' + number(fn(s)) + ' ' + unit + '</td>').join('') +
  '</tr>'
const template = `<!doctype html><html lang="tr"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Karasu · Çevre karşılaştırması</title>
<style>
*{box-sizing:border-box}body{margin:0;background:#101518;color:#f2f6f8;font:15px system-ui,sans-serif}main{width:min(97%,1440px,151vh);margin:auto;padding:18px 0 28px}header,nav,footer,.labels{display:flex;align-items:center;gap:10px}header,footer,.labels{justify-content:space-between}header{margin-bottom:13px}h1{font-size:20px;letter-spacing:-.6px;margin:0}small{font-size:12px;color:#b3bfc4}b{color:#efbc74}button,select{background:#1c252b;border:1px solid #47535a;color:inherit;font:inherit;height:39px;padding:0 13px;border-radius:8px;cursor:pointer}button:hover,select:hover{background:#394953}select{max-width:56vw}figure{margin:0;position:relative;aspect-ratio:16/9;isolation:isolate;overflow:hidden;border-radius:11px;--pos:50%;background:#1c252b}figure img{position:absolute;width:100%;inset:0}#new{clip-path:inset(0 0 0 var(--pos))}#edge{background:white;width:2px;height:100%;position:absolute;left:var(--pos);box-shadow:0 0 6px #222}#edge:after{content:'‹  ›';white-space:pre;position:absolute;top:50%;left:1px;transform:translate(-50%,-50%);line-height:44px;text-align:center;font-weight:600;color:#162327;font-size:24px;width:44px;border-radius:50%;background:#fff;box-shadow:0 2px 12px #0003}input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0;touch-action:pan-y}figure:focus-within{outline:3px solid #efbc74}.labels{pointer-events:none;position:absolute;inset:15px 15px auto}.labels span{padding:6px 12px;border-radius:6px;background:#0b1015cf;font-weight:600;font-size:13px}footer{padding:12px 0;flex-wrap:wrap}details{margin-top:5px;border-block:1px solid #334149}summary{padding:13px 0;cursor:pointer}table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}td,th{border-top:1px solid #283338;padding:7px 0;text-align:right}th:first-child{text-align:left;font-weight:400}p{font-size:13px;line-height:1.5;color:#b3bfc4}button:focus-visible,select:focus-visible{outline:2px solid #efbc74}
@media(max-width:760px){header{flex-wrap:wrap}main{width:94%}nav{gap:6px}button,select{font-size:13px;padding:0 10px}header nav{width:100%}select{flex:1;max-width:none;min-width:0}h1{font-size:17px}.labels{inset:8px 8px auto}#edge:after{line-height:32px;width:32px;font-size:18px}}
</style><main>
<header><h1>Karasu <b>·</b> Çevre karşılaştırması</h1><nav>
<button aria-label="Önceki açı" id="prev">←</button><select id="view" aria-label="Konum ve görünüm">${groups.map(([group, items]) => '<optgroup label="' + group + '">' + items.map(([k, s]) => '<option value="' + k + '">' + s + '</option>').join('') + '</optgroup>').join('')}</select><button id="next" aria-label="Sonraki açı">→</button></nav></header>
<figure id="stage"><img id="old" alt="Önceki oyun görüntüsü"><img id="new" alt="Güncel oyun görüntüsü"><div id="edge"></div>
<div class="labels"><span id="a">Önce</span><span id="b">Sonra</span></div><input id="range" aria-label="Önce ve sonra ayracı" type="range" min="0" max="100" step=".1" value="50"></figure>
<footer><small id="page" aria-live="polite"></small><nav><button data-x="100">Önce</button><button data-x="50">Karşılaştır</button><button data-x="0">Sonra</button></nav></footer>
<details><summary>Performans ve doku belleği</summary>
<table><thead><tr><th>Doğu Karadeniz Caddesi</th><th>Önce</th><th>Sonra</th></tr></thead><tbody>
${row('Açılış', (s) => s.readyMs / 1000, 'sn')}
${row('Açık hava', (s) => s.samples.clear.fps, 'FPS')}
${row('Yağmur', (s) => s.samples.rain.fps, 'FPS')}
${row('Yağmurda sürüş', (s) => s.samples.drive.fps, 'FPS')}
${row('Sürüşte kare süresi · %95', (s) => s.samples.drive.p95Ms, 'ms')}
${row('Kaplama seti', (s) => s.materialMiB ?? (7 * 4 * 4) / 3, 'MiB')}
${row('Taşınabilir paket', (s) => s.bytes / 1e6, 'MB')}</tbody></table>
<p>Chrome ${after.browser.split('.')[0]} · Yüksek · 1280 × 720 · her ölçüm 120 kare. Açılış, dosyanın açılmasından oyunun hazır sinyaline kadar geçen süredir. Bu cihazdaki tek koşudur. Trafik ve yağmur damlaları değişebilir. Önceki yedi JPEG için RGBA8 ve mip seviyeleri üzerinden tahmin, yeni set için sıkıştırılmış miplerin toplamı kullanıldı. Toplam ekran kartı belleği bu ölçüme dahil değildir.</p></details></main>
<script>
const pairs=${JSON.stringify(pairs)}
const el=id=>document.getElementById(id)
const view=el('view'),range=el('range')
function change(dir){
 view.selectedIndex=(view.selectedIndex+dir+pairs.length)%pairs.length
 const i=view.selectedIndex
 el('old').src=pairs[i][0];el('new').src=pairs[i][1]
 el('page').textContent=(i+1)+' / '+pairs.length+'   ·   Ayracı sürükleyin veya ok tuşlarını kullanın.'
}
function slide(){
 el('stage').style.setProperty('--pos',range.value+'%')
 el('a').style.visibility=range.value<14?'hidden':'visible'
 el('b').style.visibility=range.value>86?'hidden':'visible'
}
range.oninput=slide;view.onchange=()=>change(0);el('prev').onclick=()=>change(-1);el('next').onclick=()=>change(1)
document.querySelectorAll('[data-x]').forEach(button=>button.onclick=()=>{range.value=button.dataset.x;slide()})
change(0);slide()
</script></html>`
const out = embeds ? 'play/CevreKarsilastirma.html' : 'test-results/materials/karsilastirma.html'
await mkdir('play', { recursive: true })
await writeFile(out, template)
const browser = await chromium.launch({ channel: process.env.CHROME_CHANNEL || 'chrome' })
try {
  const page = await browser.newPage()
  await page.context().setOffline(true)
  await page.goto(pathToFileURL(out).href)
  for (const [key] of shots) {
    await page.selectOption('#view', key)
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode())))
    assert.equal(await page.evaluate(() => new Set([...document.images].map((i) => i.naturalWidth)).size), 1)
  }
  await page.click('[data-x="0"]')
  assert.equal(await page.inputValue('#range'), '0')
  await page.click('#next')
  assert.equal(await page.inputValue('#view'), shots[0][0])
  await page.setViewportSize({ width: 390, height: 840 })
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  console.log(out, pairs.length, 'açı doğrulandı')
} finally {
  await browser.close()
}
