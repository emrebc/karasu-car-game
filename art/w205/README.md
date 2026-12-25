# Mercedes-Benz C 200 · W205

[W205.blend](W205.blend) Blender 5.3.1 ile hazırlandı. F12 ile altı ışıklı stüdyoda 2.400 × 1.368 piksel render alınabilir. Modelin uzunluk birimi metredir. Blender'da araç +Y yönüne bakar, +Z yukarıdır. [Ölçü ve görsel kaynakları](../car/mercedes-references.md) ayrıca listelenmiştir.

## Düzenleme

- `Body` altında `Karoser • ana yüzey` ve `Tavan • camlar ve sütunlar` nesnelerinin kontrol noktalarını düzenleyebilirsin. Çamurluklar iki gizli kesici kullanır. Kapı çizgileri, amblemler, cam fitilleri ve farlar ayrı parçalardır.
- `WheelFL`, `WheelFR`, `WheelRL`, `WheelRR` ve aynı son ekleri taşıyan `Caliper` nesnelerinin merkezlerini koru. Tekerlekler ve fren kaliperleri direksiyonla birlikte yön değiştirir, yalnızca tekerlekler yuvarlanır.
- Stüdyo, kesiciler ve stüdyo plakası dışa aktarılmaz. Oyundaki Türk plakası yerel olarak üretilir.

## Doğrulama ve aktarım

Depo kökünde, Blender çalıştırılabilir dosyası komut yolundayken aşağıdaki komutlar kaydedilmiş sahneyi işler. macOS'ta `blender` yerine `/Applications/Blender.app/Contents/MacOS/Blender` kullanılabilir.

```sh
blender -b art/w205/W205.blend --python-exit-code 1 -P art/w205/sections.py
blender -b art/w205/W205.blend --python-exit-code 1 -P art/w205/export.py
npm run thumbnails
npm run verify
```

Kesit raporu `test-results/W205/sections.json` içine yazılır. Aktarım da aynı kontrolleri yapar. Eğriler ve değiştiriciler uygulanır, kısa mesafeli temas gölgeleri gövdenin köşe renklerine işlenir, ortak malzemeler birleştirilir. Çıktı `public/w205.glb` dosyasıdır. Tarayıcıda Blender veya MCP gerekmez.

```sh
WIDTH=2200 SPP=24 blender -b art/w205/W205.blend --python-exit-code 1 -P art/w205/studio.py -- nose rear
```

Blender olmadan `npm test` oyuna giden GLB'yi de açar. Gövdenin ön ve arka bölümünü ayrı ayrı 400, 680 ve 825 mm yükseklikte ölçer. Alt panelin fazla daralmasını, omuzların çamurlukları aşmasını ve sağ-sol asimetrisini denetler.

Stüdyo renderları `test-results/W205/` altındadır. Ek bakışlar için `front`, `back`, `side`, `above`, `light`, `lamp` ve `chase` kullanılabilir. WebGL testleri `test-results/car/ortho/` altında önden, arkadan, yandan ve üstten dik izdüşüm üretir.

## Sıfırdan üretim

`build.py` gövdeyi, `interior.py` kabini, `wheels.py` tekerlekleri üretir. `studio.py` ışıkları ve kamerayı ekler. Geometri betiklerinden yeniden üretmek için aşağıdaki komut boş bir oturum başlatır ve **W205.blend dosyasının üzerine yazar**. Blender'daki elle yapılan düzenlemeleri korumak için yalnızca yukarıdaki aktarım komutunu çalıştır.

```sh
blender --background --factory-startup --python-exit-code 1 --python art/w205/build.py
```
