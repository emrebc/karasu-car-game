# Model Y Juniper

[Juniper.blend](Juniper.blend) düzenlenebilir Blender sahnesi. Oyun [sıkıştırılmış modeli](../../public/juniper.glb) ve [garaj görselini](../../public/garage/juniper.webp) yerel olarak yükler. Araç seçicisinde yedinci sıradadır.

## Kaynak ve kullanım

Dış gövde BloxBloger'ın [2025 Tesla Model Y](https://sketchfab.com/3d-models/2025-tesla-model-y-619601e7800d418da5922c4fa7833f74) modelinden uyarlandı. [Tesla Studio](https://github.com/aditano/tesla-studio/blob/main/public/models/juniper/CREDITS.md) için aditano, OBJ dosyasını metre ölçeğinde GLB'ye dönüştürüp malzeme atamış. Kaynak ve uyarlanmış araç [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) kapsamındadır. **Kullanım ticari olmayan projelerle sınırlı.** Atıf ve değişiklik kaydı için [NOTICE.txt](../../public/NOTICE.txt) dosyasına bak. [Ekrandaki Karasu haritasının kaynakları](../../public/world/ATTRIBUTION.txt) ayrıca listelenmiştir.

Kabin modellemesinde [Tesla'nın yeni Model Y tanıtımı](https://www.tesla.com/learn/introducing-new-model-y) ile [Car and Driver kabin fotoğrafları](https://www.caranddriver.com/photos/g65567289/2026-tesla-model-y-long-range-awd-test-interior-gallery/) kullanıldı. [Dış çekimler](https://www.caranddriver.com/photos/g63387797/2025-tesla-model-y-juniper-gallery/) ve [arka ışığın yakın planları](https://www.notateslaapp.com/news/2502/a-closer-look-at-the-new-2025-model-y-juniper-refresh/) ışıkların yerleşimine referans oldu. Fotoğraflar oyun dosyalarına eklenmedi.

## Sahne ve oyun

- Blender'da ileri yön +Y, yukarı +Z. Birim metre. Modelleme yardımcıları milimetre alır. Oyunda ileri −Z, yukarı +Y. İki aksın ortası başlangıç noktasıdır. Modelin boyu 4,794 m, aks merkezleri arası 2,905 m. Kabin ölçüleri ve döşeme profilleri fotoğraflardan tahmin edildi.
- **Ön koltuklar** ve **Arka sıra** kameraları minderleri, sırtlıkları, dikişleri, kemerleri ve başlıkları gösterir. **Kabin**, **Sürücü** ve **Dış • ön** kameraları diğer açılardır. Sahnede orta ekran için oyun haritasını içeren [parked.png](parked.png) paketlidir.
- Blender sahnesinde `Body`, `Rim`, dört `Wheel` ve dört `Caliper` grubu korunmalı. Direksiyon merkezini değiştirirken [el ve bilek konumlarını](../../src/cars/driver.ts) ve [kamera ile ekran düzlemini](../../src/cockpit.ts) birlikte kontrol et.
- Oyunda hız, vites ve harita canlı çizilir. Sürücü, plaka, dikiz görüntüleri, silecekler ve [ışık devreleri](../../src/cars/optics.ts) oyun çalışırken eklenir. Far parlaklıkları, gövde üzerindeki kırmızı yansıma, elektrik motoru sesi ve tek oranlı sürüş eğrisi oyun için ayarlandı.

## Düzenlenen sahneyi oyuna aktarma

Proje kökünde, bağımlılıklar kurulu ve Blender 5.3 erişilebilirken aşağıdaki komutları çalıştır. macOS'ta `blender` yerine `/Applications/Blender.app/Contents/MacOS/Blender` kullanılabilir. [Dışa aktarma betiği](export.py) ayrı bir Blender işleminde çalışır ve kaynak sahneyi kaydetmez.

```sh
blender -b art/juniper/Juniper.blend --python-exit-code 1 -P art/juniper/export.py
node_modules/.bin/gltf-transform meshopt .local/juniper/baked.glb public/juniper.glb --level medium --quantize-position 16
node_modules/.bin/gltf-transform validate public/juniper.glb
npm run thumbnails
npm run verify
```

`npm run thumbnails` bütün garaj kartlarını yeniler. `npm run verify:car` iki kamera modunda düz, sağ ve sol direksiyon konumlarında Juniper'ın el temasını denetler. `npm run verify` taşınabilir HTML paketini de günceller.

## Kaynaktan sahneyi yeniden üretme

Normal düzenleme için doğrudan Blender dosyasını aç. [Modelleme betiği](build.py) çalıştırıldığında `Juniper.blend` yeniden oluşturulur. Elle yapılan değişiklikleri korumak için önceden ayrı bir kopyaya kaydet. [Kaynak GLB](https://github.com/aditano/tesla-studio/tree/main/public/models/juniper) dosyasını `.local/juniper/source.glb` konumuna yerleştir. Nesne sırası önemli olduğu için SHA-256 değeri `0813f6f75ead4a7713cab819114802eda86ce2668140554e0f0c233fa65805c2` olan sürümü kullan.

```sh
node_modules/.bin/gltf-transform copy .local/juniper/source.glb .local/juniper/source-raw.glb
blender -b --factory-startup --python-exit-code 1 -P art/juniper/build.py
```

Blender MCP ile çalışırken aynı betiği boş bir sahnede `runpy.run_path` ile tam dosya yolundan çalıştırabilirsin. Ardından dışa aktarma adımlarını uygula.
