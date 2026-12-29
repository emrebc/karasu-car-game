# Yalı Mahallesi · OpenCities

[Galeriyi aç](../play/Yali-Galeri/index.html) · [Render arşivini indir](../play/Yali-Galeri/Yali-Render.zip) · [Sürüşe başla](../play/Karasu-Atlas.html) · [Yapıları ve yol eğimini incele](../play/Yali-Atlas/index.html)

Galeride **Cepheler** sekmesini seçin. **Dokuya bak** binaya atanan ana yüzeyin işlenmeden önceki renk örneğini gösterir. **Büyüt** ve **4K JPG** aynı kameranın 3840 × 2160 piksel çıktısını açar. Ok tuşları veya parmağınızı kaydırarak gezinebilirsiniz. ZIP dosyasını kullanıyorsanız önce klasörün tümünü çıkarın.

Sürüş dosyası yerel çalışır. Chrome, donanım hızlandırma ve WebGL 2 gerekir. Ayrıntılı gölgeler için yüksek kaliteyi seçin. Haritayı **Tab** ile açıp **184. Sokak** veya **66 Evler** arayın ve **Işınlan** düğmesine basın. Gece ve yağmur ayarları **Esc** menüsündedir.

## Yapı ve arazi verisi

[OpenCities](https://github.com/william-wei-zhu/opencities/tree/22e5ba38c69c4f889f582b9324677199d864d60b) ile Yalı sınırı içinde yeniden kurulan sahnede 1.070 OpenStreetMap ve 1.889 Overture Microsoft izi var. 27 Aralık 2026 OSM kesiti ve 16 Aralık Overture sürümü kullanıldı. [Harita notları](gis/README.md) ham geometrileri, yükseklik kaynaklarını ve çevrimdışı yeniden üretim adımlarını açıklar.

- Harita 2.959 izi korur. Sürüşte 2.942 yapı var. 2.651 iz santimetre toleransıyla korunurken 291 izde çakışma veya yol payı için geometri düzeltildi. Yol üzerine taşan 17 Microsoft tahmini yalnızca haritada gösterildi. Geometri bağları [map-index.json](map-index.json) içinde saklanır. Microsoft sıra numaraları sadece bu veri kesiti için geçerlidir.
- Sürüş yolları aynı OSM kesitinden tam hassasiyetle oluşturuldu. 495 yol parçasında yol yüzeyi, kavşaklar, kaldırım ve araç geçişleri yeniden hesaplandı. [Eğimler](../tools/gis/terrain.md) yaklaşık 30 m aralıklı Copernicus GLO-30 yüzeyinden türetildi. Küçük rampalar ve tek tek giriş kotları belirsizdir. Görsel arazi kamerayı ve yolun görünümünü etkiler. Araç fiziğinde eğime bağlı ek kuvvet hesaplanmaz.
- Altı yükseklik ve üç kat sayısı doğrudan harita kaydına dayanır. Çoğu yükseklik GBHM veya OpenCities tahminidir. 66 Evler için iki yapı izi ve ortak bahçeye bakan toplam 11 bitişik birim kullanıldı. İki sıra arasındaki 5 + 6 dağılımı, üç kat ve renkler tahminidir.
- 12 Temmuz, 27 Temmuz ve 21 Ağustos 2026 tarihli Sentinel-2 görüntülerinden 1.331 çatı için geniş renk sınıfları tahmin edildi. Sürüşe bunların 1.327’si girdi. Uydu çözünürlüğü yaklaşık 10 m. Komşu çatının, ağacın ve zeminin rengi sonucu etkileyebilir. Duvar boyasını bu görüntülerden çıkarmadık.

## Cephe ve sokak katmanları

[Dani Marín’in Granollers yazısındaki](https://x.com/danimarindev/status/2135683322739146906) küçük malzeme kitaplığı ve yakın planda ayrıntı ekleme yaklaşımını Yalı’ya uyarladık. [Poly Haven](https://polyhaven.com/license) kaynaklı 12 duvar ve 4 kiremit yüzeyinde renk, normal ve pürüzlülük kullanılıyor. [Doku kayıtları](finishes/index.json) ölçüleri, üreticileri ve kaynak dosyalarını içerir. Renk ve yüzey verileri 640 × 640 piksel çözünürlükte 32 WebP ile paketlenir. Oyunda dokular tek bir WebGL 2 dizisinde tutulur. Yakındaki binalarda duvar ayrıntısı 62–128 m, çatı ayrıntısı 110–220 m arasında kademeli azalır.

[Palet](palette.mjs), [chroma.js](https://github.com/gka/chroma.js) ile 18 ana tonun algısal farkını hesaplar. 43 m çevredeki önceden boyanmış binaları dikkate alır. En yakınında aynı kaplama seçildiyse mimari tipin diğer seçeneklerine geçer. Dokuz vurgu tonu, taş kaide, değişen pencere aralığı ve cam alanı, denizlik, panjur, balkon ve klima detaylarıyla birleşir. Bu işlem 2.727 yapıya uygulanır. Duvar rengi, vurgu rengi ve ana malzeme birlikte sayıldığında 2.605 farklı bileşim bulunur. Yakın tonların bir kısmı gözle benzer görünür. Özel modeller, kurum yapıları ve malzemesi veya rengi kayıtlı yapılar kendi kurallarını korur. **Cephe örnekleri görsel tasarımdır.** Tek tek binaların bugün hangi renkte ve malzemede olduğunu belgeleyen bir saha çalışması yapılmadı.

[Andy Szybalski’nin önerisi](https://x.com/andyszy/status/2136996883440755194) ve [kıyı yorumu](https://x.com/andyszy/status/2136988980734533649) üzerine [Jetpack City su kodundan](https://github.com/dannomayernotabot/jetpack-city/blob/415b984888afdf558024dbdc25d7f725f4ccc06a/src/scene/water.ts) rüzgâr, yüzey eğimi, Fresnel ve güneş parlaması hesaplarını uyarladık. [Sokak katmanında](street/STREET.md) 898 olası yaya güzergâhı, 64 bisiklet, 79 bank ve 102 çöp sepeti var. Aynı anda kameranın yakınındakiler çizilir. Bunlar yaya sayımı veya donatı envanteri değildir. OpenCities ağaç akışından bina, yol ve mevcut bitkilerle çakışmayan 1.102 ek ağaç konumu kullanıldı.

## Yeniden üretim

Kök proje bağımlılıklarını, [OpenCities kurulumunu](../tools/gis/opencities.md) ve [Python ortamını](../tools/gis/terrain.md) hazırlayın. Komutlar proje kökünde çalışır. Chrome, WebKit, glslangValidator ve zip gerekir.

```sh
npm ci --prefix pilot184 --ignore-scripts --legacy-peer-deps
npm ci --prefix atlas --ignore-scripts
npm run atlas:world
npm run atlas
npm run verify:atlas
node atlas/gis/check.mjs
node atlas/gis/check.mjs --webkit
npm run atlas:gallery
```

Üretim arşivdeki kesitleri ve sınıfları okur. Sürüş verisi `.local/atlas/world` altına yazılır. `atlas/scans.mjs`, `atlas/canopy.mjs` ve `atlas/sentinel.py` dış kaynaklardan ilgili katmanı yenilemek içindir. Standart üretim bunları çağırmaz. [Atıflar ve lisanslar](../play/Yali-Galeri/KAYNAKLAR.txt) galeride ve arşivde bulunur.
