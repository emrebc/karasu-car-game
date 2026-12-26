# Karasu çevre kaplamaları

## Kaynak ve üretim

Hazır KTX2 dosyaları `public/materials` altındadır. Oyunu derlemek veya sürmek için kaynak taramaları indirmen gerekmez. [Poly Haven](https://polyhaven.com/license) taramalarının adresleri ile SHA-256 özetleri [kaynak listesinde](../art/materials/scans.json), eser ve sanatçı bilgileri [atıflarda](../public/NOTICE.txt) bulunur.

Yeniden üretim için Node.js 25, npm bağımlılıkları, curl ve [KTX-Software 4.4.2](https://github.com/KhronosGroup/KTX-Software/releases/tag/v4.4.2) kullanıldı. `ktx` ve `toktx` çalıştırılabilirlerini PATH veya proje içindeki `.local/ktx/bin` üzerinden erişilebilir kıl. macOS ARM64 paketinde gerekiyorsa `libktx*.dylib` dosyalarını aynı dizin ağacındaki `lib` altında tut. Yeniden üretimde seçilen kaynaklar doğrulandıktan sonra `.local/pbr/scans` içinde önbelleğe alınır.

```sh
npm ci
npm run materials -- asphalt
npm run materials
npm test
npm run build
npm run portable
```

İlk malzeme komutu yalnızca asfaltı, ikincisi tüm kütüphaneyi üretir. Her dosya kopyalanmadan önce `ktx validate` çalışır. İçerik özeti uyuşmazsa kaynak ile atıfları gözden geçir. Araçlar indirme sırasında farklı içeriği kabul etmez.

| İçerik | Renk | Doğrusal yüzey |
|---|---|---|
| Asfalt | 4096² UASTC | 2048² UASTC |
| Kaldırım taşı ve kum | 4096² ETC1S | 2048² UASTC |
| Çim ve ağaç kabuğu | 2048² ETC1S | 2048² UASTC |
| Yaprak | 2048² ETC1S ve alfa | — |
| Boyalı sıva | Bina rengi | 2048² UASTC, alfa içinde renk değişimi |

Renkler sRGB olarak saklanır. Yüzeylerin R ve G kanalları teğet uzayındaki OpenGL normalinin X ve Y bileşenleridir. B pürüzlülüğü taşır. Z aydınlatma sırasında hesaplanır. Yalnızca küçük oyukların karartması renge işlenir. Yüzey, renk ve yansımaların doku koordinatları birlikte değişmelidir.

`src/materials.ts` aygıta göre dönüştürme biçimi seçer. Kaba işaretçi algılandığında renk en çok 2048, normal ve pürüzlülük en çok 1024 piksel olarak GPU'ya aktarılır. Bu işlem dosyanın indirme boyutunu küçültmez. Sıkıştırma desteği yoksa veya yükleme başarısız olursa yedi JPEG kullanılır. Taşınabilir dosyada iki set ve Basis dönüştürücüsü birlikte bulunur. Sürüş sırasında çevrimiçi kaynak gerekmez.

## Şehir ve bitki örtüsü

Görsel kaydı olmayan konutlarda [sekiz cephe tasarımı](../src/architecture.ts) komşu binalara, bina yüksekliğine ve kalıcı bir tohuma göre dağıtılır. Aynı atama giriş genişliği, balkon, vitrin, pencere ve çatı için kullanılır. Çatı rengi ve şekli kayıtta varsa korunur. [Mevcut eşleşmeler](../src/city-profiles.ts), [özel yerleşkeler](../src/neighbourhood.ts) ve işletme profilleri önceliklidir. Oda ve vitrin dekorları ile yeni mimari ayrıntılar görsel yorumdur. Adres, işyeri, bina izi veya yükseklik ölçümü oluşturmaz.

Klinker, taş, ahşap ve metal kaplamalar [metre ölçeğinde](../src/wall-cladding.ts) hesaplanır. [Yakın çayır](../src/meadow.ts) her 16 metrede bir çevredeki 112 metrelik alanı değerlendirir. Yol, bina, kum ve su gibi yüzeyler ekim dışında bırakılır. [Refüj otları](../src/median-grass.ts) doğrudan refüj üçgenlerinden üretilir. Ekonomik mod iki geometri katmanını da kapatır.

## Aynı konumda karşılaştırma

Eski tek dosyayı derlemeden önce farklı bir adla sakla. Aşağıdaki örnekte bu dosyanın yolu `.local/pbr/before.html` olarak alınır. Tarayıcı ölçümlerini aynı cihazda tek tek çalıştır. Harita konumları ve yönleri uyuşmadığında karşılaştırma üretimi durur.

```sh
node tools/material-benchmark.mjs .local/pbr/before.html eski
node tools/city-views.mjs .local/pbr/before.html eski
node tools/material-benchmark.mjs play/Karasu.html yeni
node tools/city-views.mjs play/Karasu.html yeni
node tools/material-compare.mjs eski yeni
EMBED=1 node tools/material-compare.mjs eski yeni
node tools/material-benchmark.mjs play/Karasu.html yedek --legacy
node tools/material-benchmark.mjs play/Karasu.html kompakt --compact
```

`test-results/materials/karsilastirma.html` PNG dosyalarını yan klasörlerden yükler. `EMBED=1` ile `play/CevreKarsilastirma.html` altında kendi içinde çalışan bir kopya üretilir. Karşılaştırmada 19 sabit görünüm vardır. Hareketli sürüş kareleri trafik ve zaman farkından dolayı ayrı kaydedilir.

Açılış süresi, çevrimdışı dosyaya geçiş ile hazır sinyali arasındadır. FPS ve %95 kare süresi her aşamada 40 kare ısınma ve 120 karelik ölçümden gelir. Ölçümde Chrome, 1280 × 720 ve yüksek kalite seçilir. Yüksek kalite en fazla 4 milyon piksel bütçesi içinde 1,25 kat örnekleme hedefler. Şehir kareleri 1440 × 810 boyutundadır. Zamanlama, GPU biçimi ve trafik cihazdan cihaza değişir.

Doku belleği yalnızca kütüphanedeki mip seviyelerinin toplamıdır. Eski JPEG seti için RGBA8 tahmini kullanılır. Bina atlasları, araç kaplamaları, gölgeler, ekran tamponları ve işlem sırasındaki geçici bellek hariçtir.
