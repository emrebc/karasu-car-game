# Yalı Mahallesi genelinde sürüş ve kotlar

[Karasu-Yali.html](../play/Karasu-Yali.html) dosyasını güncel Chrome ile açın. Donanım hızlandırma ve WebGL 2 gerekir. Bu sürüm ve [OpenCities haritası](../play/Yali-Arazi/index.html) çevrimdışı çalışır. Önceki Karasu.html paketi ve [184. Sokak çalışması](../pilot184/README.md) ayrı tutuldu.

[Haritada](MAP.md) **Tahmini zemin kotu** alanını açın. **Eğim** sekmesi 495 yol parçasının yükselti profilini verir. [Galeride](../play/Yali-Render/index.html) eski düz zemini ve yeni sahneyi aynı 23 açıdan karşılaştırabilirsiniz. [Arşivde](../play/Yali-Render/Yali-renderlar.zip) ayrıca 12 adet 4K kare, kamera bilgileri ve kaynaklar bulunur. Görüntüler oyun motorundan alınmıştır. Bina cepheleri, ışık ve malzemeler görsel yorum içerir.

## Yöntem ve sınırlar

OpenCities çıktısında 2.486 yapı izi var. Sahil düzenlemesindeki 76 iz çıkarıldıktan sonra sürüşte 2.410 yapı kalıyor. 12 özel model korunuyor. 2.398 yapı için yakın çevrede ek ayrıntılar oluşturuluyor. 66 Evler için önceki model ve varsayımlar korunuyor. Kentteki yapı yüksekliklerinin çoğu tahmindir.

[Copernicus GLO-30 verisinden türetilen arazi](../tools/gis/terrain.md) kıyıdan içeriye doğru mahallede yaklaşık 0–5,1 m kot aralığı gösterir. Kaynak yaklaşık 30 m aralıklı bir yüzey modelidir. Filtrelerle yapı ve bitki etkisi azaltıldı, kıyıda deniz seviyesine geçiş modellendi. Sokak girişleri ve kısa rampalar güvenilir biçimde ayırt edilemez. Kaynak kesitin güneydeki yüksek alanları mahalle dışında kalır.

Yolun kayıt yönünde 20 m arayla başlayan 200 m uzunluğundaki kesimler karşılaştırıldı. En yüksek mutlak ortalama eğim 226. Sokak üzerinde 180. metreden 380. metreye yaklaşık %0,8 çıktı. 200 m'den kısa yol parçaları bu sıralamaya girmez. OpenCities haritası kotları desimetre adımlarıyla, sürüş sahnesi aynı temel yüzeyi kayan noktalı değerlerle işler. Arazi ve kamera eğimi görseldir. Taşıtın ivmelenme, fren ve yerçekimi hesapları korunmuştur.

## Yeniden üretim

Önce kök bağımlılıklarını, [OpenCities kurulumunu](../tools/gis/opencities.md) ve [arazi ortamını](../tools/gis/terrain.md) hazırlayın. Node 25, Chrome, Playwright WebKit, zip ve glslangValidator kullanıldı. Komutları proje kökünde çalıştırın.

```sh
npm ci --prefix pilot184 --ignore-scripts --legacy-peer-deps
.venv/bin/python tools/gis/terrain.py --check
node tools/gis/opencities.mjs --terrain
node tools/gis/opencities-check.mjs --terrain
node tools/gis/opencities-check.mjs --terrain --webkit
npm run district
npm run verify:district
```

Harita üretimi district/map-index.json dosyasındaki eşleşmeleri de yeniler. Kontrol, harita dosyalarının özetlerini, yapı ve yol kayıtlarını, 7.529 noktada zemin farklarını, cepheleri, shader derlemeyi ve çevrimdışı sürüşü sınar.

```sh
node pilot184/render.mjs original
node pilot184/render.mjs district
WIDTH=3840 SAMPLES=28 node pilot184/render.mjs district plaj plaj-islak bati piri egim ev-gece daire sahil yali kopru surus sokak
node pilot184/gallery.mjs --district
node pilot184/review-check.mjs --district
```
