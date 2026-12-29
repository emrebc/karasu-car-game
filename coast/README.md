# Karasu · Yalı Mahallesi · Kıyı

[Tüm görünümleri aç](../play/Yali-Basla.html) · [Taşınabilir ZIP](../play/Yali-Kiyi.zip) · [Sürüş](../play/Karasu-Kiyi.html) · [4K galeri](../play/Yali-Kiyi/index.html) · [Fotoğraflarla batı kavşağı](../play/Yali-Saha/index.html)

Sürüş için donanım hızlandırması açık Chrome ve WebGL 2 kullan. Yüksek kaliteyi seç. Haritada **184. Sokak** veya **66 Evler** araması yapabilirsin. Galeride **Seçki** sekmesinde iki ışın izlemeli kare, **Cepheler** sekmesinde 13 farklı duvar örneği bulunur. **Dokuya bak** ile yüzeyin renk haritasını inceleyebilirsin. Arşivdeki kamera kayıtlarında X doğu, Z güney, Y yukarı yönündedir. Ölçüler metredir.

[Cepheler videosunda](../play/Yali-Yasam/Cepheler.mp4) 66 Evler’de ve Doğu Karadeniz Caddesi’nde kamerayı camlara paralel hareket ederken görebilirsin. [Yeni kapı ve pencere modeli](../src/facades/README.md) oyunda ve bu çekimde yer alıyor. 4K galeri önceki çekimleri koruyor.

## Modelin kapsamı

[OpenCities Atlas](../atlas/README.md) kesitindeki 2.942 yapı izinden 113 tanesi açık kumsal için oyun dünyasından çıkarıldı. Liman korundu. Belediye Parkı’ndaki 13 genel bina yerine önceki sürümün sekiz yapısı, çimleri ve meydanı geri alındı. Sürüş, harita ve çarpışma katmanlarında 2.824 yapı var. Ham coğrafi veri değişmedi. Plaj donatılarının yerleri tasarıma dayanıyor.

Yollar ve filtrelenmiş Copernicus GLO-30 arazi verisi korundu. Arazi modeli bölgesel yükseltiyi verir. Araç fiziği ve yol ağı önceki düzeni kullanır. Her kapının kotu, kat yüksekliği, ağaç türü veya iş yeri sahada ölçülmüş değildir.

- Takram Three Atmosphere ile yarım gökküre boyunca 128 × 64 saçılma örneği alındı. Üç gündüz tablosu gök ve suya ortaktır. Lumio Lighting verisindeki altı ayarın ışık rengi, güneş yüksekliği, ortam ışığı ve sis parametreleri sürüş ölçeğine uyarlandı.
- Tidewater projesinin sığ su dalga denklemleri, oyun için basitleştirilip GLSL’ye aktarıldı. Kıyı şekli haritadan gelir. Eğim 0,066 olarak varsayılır. Deniz tabanı ölçümü yapılmadı. Liman çevresinde kıyı kıvrımlarına dalga ağı uygulanmaz.
- Synth-6K WebGPU çözücüsü iki adet 4K kaynak kaydını 2048 × 2048 çözünürlükte işledi. Çevrimdışı oyun, mevcut 640 × 640 doku dizisindeki 18 renk ve 18 yüzey katmanını kullanır. 101 binaya kırmızı tuğla seçildi. 1.031 binanın alt duvarları için çakıl deseni atandı. Bunlar malzeme atamalarıdır. Özel geometri veya kaplama her duvarda görünmesine izin vermeyebilir.
- Bölgedeki Mapillary görüntüleri camlı balkon, hasır perde, tente, refüj boyası ve kablo ayrıntılarına görsel referans oldu. Görüntü dosyaları cephelere kopyalanmadı. Gerçek özellikleri doğrulanmış binalara bu yöntemle balkon atanmıyor. [Kaynaklar](NOTICE.txt)
- [TreeGen Studio](trees/README.md) ile karaçam, doğu çınarı, gümüşi ıhlamur, ortanca ve zakkum üretildi. Üç ayrıntı düzeyi kullanılır. Türler temsili, 1.102 kökteki yükseklik çarpanı WRI / Meta örtü verisinden gelir.
- [Gaussian Splat Lite saha çalışması](survey/README.md) üç Panoramax çekimi üzerinden batı kavşağını gösterir. Fotoğraflar 29 Mayıs 2026 tarihli, © burakonder, CC BY-SA 4.0. Konumlar ve ortak yüzeyin derinliği yaklaşık. 184. Sokak ve 66 Evler bu çekimlerin dışında kalır.

## Açılış ve sürüşte bölge yükleme

Çevrimdışı oyun harita verisini başlangıçta okur. Şehir 96 m kenarlı bölgelere ayrılır. Masaüstünde ilk görünüm için bölge merkezine göre yaklaşık 154 m yakın, 284 m orta, 610 m uzak ayrıntı hazırlanır. Sürüş yönüne göre en fazla 90 m ilerisi önceden hesaplanır. Bölge değişiminde görünürlük ve geçiş mesafeleri korunur.

Masaüstü açılışında başlangıç yönündeki ilk 2 km içinde bina yüksekliği toplamı fazla olan bölgelerin yakın geometrisi ayrıca hazırlanır. Ekran kartına küçük bir ekran dışı çizimle aktarılır ve gerektiğinde aynı geometri kullanılır. Geometri dizilerinin toplam sınırı 112 MiB’dir. Ekran kartındaki kopyalar ve diğer nesneler ek bellek kullanır. Dokunmatik mobil profilde bu ek bellek ayrılmaz. Farklı yöndeki ve kalan bölgeler sürüşte hesaplanır.

## Sabit görüntü kalitesi

Otomatik ayarı, seçilen ekran boyutuna ve cihazın piksel yoğunluğuna göre başlangıç çözünürlüğünü belirler. Sürüşte FPS düşerse seçilen piksel bütçesi, yüzey dokuları, ortam gölgeleri ve çim görünürlüğü korunur. Ekonomik ayarı sürücü seçebilir. Çevre yansıması yolda birkaç kare boyunca aynı noktadan örneklenir. Altı yön hazır olunca yeni yansımaya geçilir.

## Sürüşte görünürlük

Araç hızına, geri vitese ve yan kaymaya göre önündeki en fazla 90 metrelik koridorun modelleri erkenden hazırlanır. Dokunmatik cihazlarda sınır 42 metredir. Mevcut yakın alan korunur. Hazırlanan modellerin çizimi daha kısa bir mesafeden başlar. Ağaçlar ve bina katmanları 0,42 saniye boyunca birbirini tamamlayan piksel desenleriyle değişir. Cephe ekleri, bahçeler ve sahil donatıları mesafeye göre kademeli görünür. Bunlar görsel geçişlerdir. Fizik engelleri görsel detay düzeyiyle değişmez.

## Işık ve görüntü

[Afterlight makalesindeki](https://developers.openai.com/blog/building-afterlight-with-astra) doğrudan ışık ile yansıyan ışığı ayırma yaklaşımı burada açık hava sürüşüne uyarlandı. Üç hava durumunda 6 metre aralıkla, iki yükseklikte, konum başına 768 örnek ve en fazla beş sekme kullanılır. Işık hesabı metre çözünürlüklü yaklaşık bina hacimlerini, yüzey renklerini ve yerel düz zemini kullanır. Balkon ve yaprak gibi küçük parçalar bu çevrimdışı hesaba girmez. Güneş gölgelerini oyun çizer. Farların tek sekmeli dolaylı ışığı masaüstünde hesaplanır. Tarayıcıdaki HDR ara görüntü, ekrana uyarlanmış renklerle sunulur.

**I** tuşu veya ayarlardaki **Dolaylı ışık** seçeneği dolaylı katkıyı açıp kapatır. **Doğal** seçeneği cihazın piksel oranını donanım sınırına kadar kullanır. Hassas görüntü kontrolleri için `?fixedLight` otomatik pozlamayı kilitler. Geometri değiştiğinde sırasıyla `npm run coast:layout`, `npm run coast`, `npm run coast:light` ve tekrar `npm run coast` çalıştır. Işık verisini üretmek için C++17 derleyicisi, Python, Pillow ve NumPy gerekir.

## Üretim

Depo kökünde Atlas bağımlılıklarını ve yerel veri kesitini hazırla. Önceden üretilmiş gökyüzü, doku ve ağaç dosyalarıyla oyun doğrudan derlenir.

```sh
npm run coast
npm run verify:coast
```

Yeni sürüm Vite dönüşümlerini yalnızca `--coast` ile uygular. Kaynak imzaları değişirse derleme durur. Sürüşte dış veri veya WebGPU gerekmez. Diğer HTML paketlerinin üzerine yazılmaz.

### Gökyüzü ve doku verilerini yenileme

[Kaynak revizyonlar](NOTICE.txt) ile eşleşen Synth-6K ağacını `.local/references/synth-6k` altında tut. Chrome’un WebGPU desteği açık olmalı. Lumio ayarları `light.json` içinde Golden Dusk, High Noon, Winter Overcast, Blue Hour, Moonlit Blue ve Neon Rain sırasındadır.

```sh
mkdir -p .local/coast
npm ci --prefix coast/bake --ignore-scripts --legacy-peer-deps
node coast/bake/sky.mjs
node coast/bake/synth.mjs
```

### Stüdyo ve galeri

[ThreeRT b3b23ca](https://github.com/meshy-dev/ThreeRT/tree/b3b23cae452524ff70d39c05b24c186c13677ea9) kaynak ağacı `.local/coast/native` içinde olmalı. macOS üzerinde Rust 1.100.0 ve Apple Metal ışın izleme desteğiyle sınandı. Ayrı stüdyo paketinin Three.js sürümü r188’dir. Sürüş r187 kullanır. Gürültü giderme adımı NumPy, Pillow ve Intel Open Image Denoise 2 gerektirir. Varsayılan kitaplık Blender’ın macOS kopyasından gelir. Başka bir kurulumda `OIDN_LIB` ile yolu belirt.

```sh
npm ci --prefix coast/studio --ignore-scripts
cargo build --locked --release --manifest-path .local/coast/native/path/Cargo.toml --bin threert-path-sample
npm run coast:studio
npm run coast:gallery
```

Stüdyo sürüş kamerasının yakınındaki geometrileri çıkarır. Zemine aynı çift doğrusal yükseklik örneklemesini uygular ve merkez noktasını kameraya taşır. Uzak detaylar azaltılır. Standart PBR malzemeleri, ayrı ışık, asfalt ve cam ayarları kullanılır. Oyun içi ekran efektleri ve sonradan eklenen hatlar bu iki özel kareye dahil değildir. 184. Sokak’ın 180. Sokak ile kesişimine bakan kare Three GPU Pathtracer, 66 Evler girişi ise ThreeRT ile üretildi. İki görüntü de 3840 × 2160 ve piksel başına 40 örnektir. [Stüdyo kaynakları](studio/NOTICE.txt)

Galeri 41 oyun karesi ile iki stüdyo karesini `play/Yali-Kiyi/` altında birleştirir. `Yali-Render.zip` içinde JPG dosyaları, kamera kayıtları, kaynaklar ve çevrimdışı galeri bulunur. Saha uygulamasının ayrı CC BY-SA arşivi `play/Yali-Saha/Yali-Saha.zip` içindedir.


## Tek paket

Yakın plan videosunu ve beş fotoğrafı üretmek için Chrome ve FFmpeg ile `npm run coast:facades` çalıştır. Galeri, oyun, ses, sokak çekimleri ve saha uygulaması hazırken `npm run coast:package` komutunu çalıştır. `play/Yali-Kiyi.zip` içindeki klasörü bütünüyle çıkar ve `Yali-Basla.html` dosyasını aç. Başlangıç ekranı yeni avlu çekimiyle açılır. Oklarla galeriden beş kareye daha ulaşabilirsin. Fotoğraflı saha çalışması kendi klasöründe ve kendi atıflarıyla yer alır.
