# Karasu • Yalı Mahallesi

Doğu Karadeniz Caddesi'nde başlayan tek oyunculu tarayıcı sürüşü. Garajdaki yedi otomobilden biriyle sahil yolundan ayrılabilir, haritadan bir ara sokak seçebilir ve yağmurdan sonra asfaltın nasıl değiştiğini görebilirsin.

![Karasu sahilinde Tesla Model Y Juniper](public/karasu-model-y.jpg)

## Oyna

Hazır pakette `play/Karasu.html` dosyasını güncel Chrome ile aç. Dosya yerel çalışır. Araç yol kenarında motor kapalı başlar. Her araç değişiminde yeni aracın motoru kapalıdır. Elektrikli Model Y ilk gaz veya geri hareket komutunda devreye girer. Diğer araçlarda aynı komut otomatik marşı çalıştırır. Marş bitince pedal hâlâ basılıysa araç hareket eder. Yağmurda silecekler otomatik devreye girer. İlk tuş veya dokunuş sesi etkinleştirir. Donanım hızlandırma ve WebGL 2 gerekir.

| Kontrol | Eylem |
|---|---|
| W / ↑ | Gaz |
| S / ↓ | Fren, durunca basılı tutarak geri vites |
| A D / ← → | Direksiyon |
| Boşluk | El freni |
| Q / E | Sol / sağ sinyal. Aynı tuşla veya dönüşten sonra direksiyon düzeldiğinde kapanır. |
| X / L | Dörtlü / kısa farlar. Ekranın sağ üstündeki düğmelerle de kullanılabilir. |
| V | Sanal dikiz aynasını aç veya kapat. Kaputta ve iç aynası kadraja girmeyen kokpitlerde otomatik açılır. |
| C / B | Takip, araç içi ve kaput kameraları arasında geç / basılı tutarak arkaya bak |
| Fareyle sürükle | Bakış yönünü sabitle. Gaza basıp hareket edince kamera hıza göre toparlanır. |
| R | Yakın yola dön |
| Esc | Sürüşü duraklat ve Harita, Garaj, Ayarlar kartlarını aç |
| Tab / mini harita | Büyük haritada konum ara |
| G | Garajı aç ve aracı boya |
| H / M | Göstergeler / ses |

Haritada tekerlek, iki parmak veya +/− ile yakınlaştır, sürükleyerek gezin. Harita tam genişlikte açılır. Üstteki arama alanından sokak ve yer seçebilirsin. Alttaki düğmeler binaları, yer işaretlerini ve yol adlarını ayrı ayrı açıp kapatır. Sokak, bina, site ve işletme araması Türkçe karakter olmadan da çalışır. Haritada bir yol veya yer seçince hedefin yanında açılan kartta yol adını ve uzaklığı görürsün. **Işınlan** ile onayla. Takip kamerasında Koç Otel, Filizfidanoğlu İnşaat Merkez Ofis veya Little Caesars seçildiğinde kamera cepheye döner. Gaza veya frene dokununca sürüş açısına geri gelir. SATSO bağlantıları adresi gösterir ve tarayıcıda oda sayfasını açar. **Vazgeç** veya **Esc** seçimi temizler. Seçim yokken **Esc** haritayı açtığın ekrana döner. Çarpı her zaman sürüşe döner. “≈” işareti yaklaşık konum anlamına gelir. Google Haritalar ve Street View bağlantıları tarayıcıda ayrı açılır ve internet gerektirir.

Yükleme bitince atmosferi, trafik yoğunluğunu, grafik kalitesini, kamerayı ve sesi seç. **Araç seç** ile galeriye geç. Son kullandığın araç seçili gelir. Her yeni açılışta yedi araç da ilk boya seçeneğiyle gösterilir. Araç ve boya seçip **Sürüşe başla** düğmesine bas. **Esc** menüsündeki **Ayarlar** kartında hava durumunu, trafik yoğunluğunu, görüntü kalitesini, kamerayı ve sesi değiştirebilir, yola veya başlangıç noktasına dönebilirsin.

Hareket halindeyken yön tuşuyla birlikte Boşluk tuşuna basmak kayma sırasında dönüş yardımını devreye sokar. Virajda el frenini kısa süre çekip bırakınca arka lastikler tutuşu kademeli olarak geri kazanır. Kaymayı toplamak için ters yöne direksiyon verebilirsin.

Yağmurda ve yağmur sonrasında taş kaldırımlarda da yansıma görülür. Kumsaldaki altı oyun alanına ana yürüyüş yolundan ahşap geçişlerle ulaşılır. Sahilde dokuz noktada duş ve tuvalet alanları var. Bunlar, voleybol sahaları ve dükkân vitrinleri çevre dekorudur. Kara tarafındaki çitler ve taş duvarlar tahmini bahçe sınırlarını gösterir.

Gündüz ve gece için açık, yağmurlu veya yağmur sonrası hava seçebilirsin. **Gece** seçildiğinde kısa farlar açılır. **L** ile kapatıp yeniden açabilirsin. **Trafik** için Seyrek, Normal veya Yoğun seç. Yoğunluk değişimleri uzaktaki araçlar üzerinden kademeli uygulanır. [Trafik modelleri ve lisansları](public/traffic/NOTICE.txt). Harita çıkışlarında kırmızı beyaz bariyerler yolu keser. Çarpınca geri vitese geçerek ayrılabilirsin.

**Garaj** menüsünde sağ ve sol oklarla model değiştir. Aracı sürükleyerek veya önizlemeye odaklanıp ok tuşlarıyla döndür. Renk örneğine tıklayınca adı ve kodu gösterilir. **Plaka** alanına en çok 8 harf veya rakam ve iki boşluk yazabilirsin. Türkçe harfler Latin karşılıklarına dönüşür. Alanı temizlersen 54 FB 054 geri gelir. **Seç ve sür** renkleri bu oturum boyunca korur, seçili aracı ve her aracın plakasını tarayıcıya kaydeder. **Esc** değişiklikleri uygulamadan menüye döner. Depolama engelliyse seçim oturum boyunca geçerli olur. [Araçlar ve boya kaynakları](art/car/README.md).

Standart oyun koluyla garajda sağ ve sol yön tuşlarıyla araç seç, A ile onayla. Sürüşte sol çubuk yön, RT gaz, LT fren, A el freni, Y kamera, B kurtarma, Start duraklatma. Dokunmatik cihazda sol tarafta direksiyon, sağ tarafta gaz ve fren bulunur.

## Kaynaktan çalıştır

Node.js 25.2.1 ile test edildi. Kaynak depo, harita ve modellerin üretilmiş sürümlerini içerir. Python ve Blender yalnızca bunları yeniden üretmek için gereklidir.

```sh
npm ci
npm run dev
```

- `npm run build` statik siteyi `dist/` altında üretir. `npm run preview` ile kontrol edebilirsin.
- [Çevre kaplamaları ve şehir çeşitliliği](docs/MATERIALS.md) doku üretimini, mimari tasarımları ve aynı konumdaki görsel testleri açıklar.
- `npm run portable` tek HTML dosyasını üretir. Kaynak depoda üretilmiş HTML tutulmaz.
- `npm test` fizik ve navigasyon testlerini, `npm run verify:route` harita bütünlüğünü ve ilk beş saniyelik hızlanmayı sınar.
- `npm run verify:car` araç ölçülerini denetler. Her araç için 11 perspektif ve metre başına 250 piksellik dört dik izdüşüm üretir. İzdüşümler `test-results/car/ortho/` klasöründedir.
- Tam denetim için Chrome, Playwright WebKit (`npx playwright install webkit`) ve glslangValidator gerekir. `npm run verify` üretim derlemesi, çevrimdışı sürüş, WebKit, shader ve araç stüdyosu dahil tüm kontrolleri çalıştırır. Ekran görüntüleri `test-results/` altındadır. Bu klasör Git'e girmez.

Karasu Car Game ticari amaç taşımayan bir projedir.
