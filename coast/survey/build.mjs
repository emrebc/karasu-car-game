import { rolldown } from 'rolldown'
import { readFileSync as read, writeFileSync as write } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const cache = path.join(root, '.local/coast/survey')
const out = path.join(root, 'play/Yali-Saha')
const model = JSON.parse(read(path.join(out, 'saha.json'), 'utf8'))
const image = (file) =>
  'data:image/' +
  (file.endsWith('png') ? 'png' : 'jpeg') +
  ';base64,' +
  read(path.join(cache, file)).toString('base64')
for (const v of model.views) {
  v.img = image(v.n + 'rect.jpg')
  v.depth = image(v.n + 'depth.png')
}
for (const layer of model.panel.layers) layer.png = image(layer.name)
model.licenses = [
  'three/LICENSE',
  'gaussian-splat-lite/NOTICE',
  'gaussian-splat-lite/LICENSE',
  'gaussian-splat-lite/THIRD_PARTY_LICENSES.md',
]
  .map((s) => s + '\n' + read(path.join(here, 'node_modules', s), 'utf8'))
  .join('\n\n')
const bundle = await rolldown({ input: path.join(here, 'view.mjs'), platform: 'browser' })
const { output } = await bundle.generate({ format: 'iife', minify: true, codeSplitting: false })
await bundle.close()
if (output.length !== 1 || !output[0].code) throw Error('Tek dosya derlenemedi')
const safe = (s) => s.replace(/<\/script/gi, '<\\/script')
const template = read(path.join(here, 'template.html'), 'utf8')
const page = template
  .replace('@@RMS@@', model.rmsPx.toLocaleString('tr-TR'))
  .replace('@@DATA@@', () => safe(JSON.stringify(model)))
  .replace('@@VIEW@@', () => safe(output[0].code))
write(path.join(out, 'index.html'), page)
console.log('index.html', page.length)
const credits = `Karasu · Yalı Mahallesi · Batı kavşağı
29 Mayıs 2026

KULLANIM
index.html dosyasını WebGL 2 destekli bir tarayıcıda açın.
1, 2 ve 3 çekim konumlarını, 4 ise birleşik yapıyı gösterir.
Bakış açısı için sürükleyin. Kaydırma tekeri veya + ve − ile yaklaşın.
Küçük yatay yer değiştirmeler için Yana kay sürgüsünü kullanın.
İlk açıya dönmek için Sıfırla düğmesini veya 0 tuşunu kullanın.
Görüntüleyici tüm verileri içerir ve internet gerektirmez.

FOTOĞRAFLAR VE UYARLAMA
© burakonder, Panoramax, GoPro MAX2, 29 Mayıs 2026.
Özgün panoramalar, türetilen görsel veriler ve Yali-bati.ply
Creative Commons Atıf-AynıLisanslaPaylaş 4.0 Uluslararası kapsamında.
https://creativecommons.org/licenses/by-sa/4.0/
Uyarlamalar yeniden izdüşüm, kırpma, farklı bakışlardan renk birleştirme
ve üç boyutlu Gauss örneklerine dönüştürme işlemlerini içerir.
Bu verileri tekrar dağıtırken atıfları ve lisans bilgisini koruyun.
${[...model.views]
  .reverse()
  .map(
    (v, i) =>
      '\nÇekim 0' +
      (i + 1) +
      ' · ' +
      v.utc +
      '\n' +
      v.catalog +
      '\n' +
      v.source +
      '\nSHA-256 ' +
      v.sha256,
  )
  .join('\n')}

KAPSAM VE BELİRSİZLİK
Bu çekimler mahallenin batı ucundaki kavşağı gösterir.
İşaretli istasyonlar telefon veya kamera konum etiketlerinden gelir.
Yatay doğruluk etiketi 4 m'dir. Üç görüntüdeki 12 ortak ayrıntıyla
dikey ön yüz ve kamera pozları birlikte kestirildi. Karesel ortalama
izdüşüm hatası ${model.rmsPx.toLocaleString('tr-TR')} pikseldir. Bu değer arazi doğruluğunu göstermez.
Ön yüz dokusunun üç görüntüden ortalama katkıları yakın çekimden başlar.
${model.panel.frontWeights.map((f) => '%' + (100 * f).toFixed(1).replace('.', ',')).join(' · ')}
Yan yüz, üst bölüm ve çıkıntılar silüete göre yaklaşık konumlandırıldı.
Dış çevrede yol düzlemi ve işaretli nesnelerin derinliği varsayıldı.
Görülmeyen yüzeyler eksiktir. Açılarda boşluk ve renk kayması görülebilir.
Veri ölçüm için uygun değildir. Eğitimli 3DGS modeli kullanılmadı.

ÜÇ BOYUTLU VERİ
Yali-bati.ply görünür beton yüzeylerin ${model.panel.n.toLocaleString('tr-TR')} Gauss örneğini içerir.
SH derecesi 0, ölçek doğal logaritma, opaklık logit, kuaterniyon wxyz.
Birim metre. X doğu, Y yukarı, Z güney. Yerel sıfır ön yüz tabanının ortası.
saha.json içindeki panel.origin yaklaşık oyun [X,Z] konumudur.
[${model.panel.origin.join(', ')}]
Y sıfırı yerel zemin düzlemidir. Mutlak rakım belirlenmedi.
saha.json içinde lat, lon, azimuth ve accuracy kaynak üstverisidir.
station, yaw, tilt, roll ve eye kestirimdir. heading gösterim yönüdür.
Mahalle sınır kontrolü Yalı Atlas üzerinde yapıldı.
Harita verisi © OpenStreetMap katkıcıları, ODbL 1.0.
https://www.openstreetmap.org/copyright

YAZILIM
Gaussian Splat Lite 2.0.0 · William Liu · Apache 2.0
https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite
Three.js r188 · MIT · https://threejs.org/
`
write(path.join(out, 'KAYNAKLAR.txt'), credits)
write(path.join(out, 'LISANSLAR.txt'), model.licenses)
