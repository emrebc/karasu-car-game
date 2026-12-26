# Karasu • Yalı Mahallesi

Doğu Karadeniz Caddesi'nde başlayan tek oyunculu tarayıcı sürüşü. Garajdaki altı otomobilden biriyle sahil yolundan ayrılabilir, haritadan bir ara sokak seçebilir ve yağmurdan sonra asfaltın nasıl değiştiğini görebilirsin.

![Doğu Karadeniz Caddesi](docs/karasu.jpg)

## Oyna

Hazır pakette `play/Karasu.html` dosyasını güncel Chrome ile aç. Dosya yerel çalışır. Araç yol kenarında motor kapalı başlar. Kontak düğmesi, K tuşu veya ilk pedal komutuyla motor çalışır. Yağmurda silecekler otomatik devreye girer. İlk tuş veya dokunuş sesi etkinleştirir. Donanım hızlandırma ve WebGL 2 gerekir.

| Kontrol | Eylem |
|---|---|
| K | Araç duruyorken motoru çalıştır veya kapat |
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

Haritada tekerlek, iki parmak veya +/− ile yakınlaştır, sürükleyerek gezin. Harita tam genişlikte açılır. Üstteki arama alanından sokak ve yer seçebilirsin. Alttaki düğmeler binaları, yer işaretlerini ve yol adlarını ayrı ayrı açıp kapatır. Sokak, bina, site ve işletme araması Türkçe karakter olmadan da çalışır. Haritada bir yol veya yer seçince hedefin yanında açılan kartta yol adını ve uzaklığı görürsün. **Işınlan** ile onayla. **Vazgeç** veya **Esc** seçimi temizler. Seçim yokken **Esc** haritayı açtığın ekrana döner. Çarpı her zaman sürüşe döner. “≈” işareti yaklaşık konum anlamına gelir. Google Haritalar ve Street View bağlantıları tarayıcıda ayrı açılır ve internet gerektirir.

Yükleme bitince atmosferi, trafik yoğunluğunu, grafik kalitesini, kamerayı ve sesi seç. **Araç seç** ile galeriye geç. Son kullandığın araç seçili gelir. Her yeni açılışta altı araç da ilk boya seçeneğiyle gösterilir. Araç ve boya seçip **Sürüşe başla** düğmesine bas. **Esc** menüsündeki **Ayarlar** kartında hava durumunu, trafik yoğunluğunu, görüntü kalitesini, kamerayı ve sesi değiştirebilir, yola veya başlangıç noktasına dönebilirsin.

Hareket halindeyken yön tuşuyla birlikte Boşluk tuşuna basmak kayma sırasında dönüş yardımını devreye sokar. Virajda el frenini kısa süre çekip bırakınca arka lastikler tutuşu kademeli olarak geri kazanır. Kaymayı toplamak için ters yöne direksiyon verebilirsin.

Yağmurda ve yağmur sonrasında taş kaldırımlarda da yansıma görülür. Kumsaldaki altı oyun alanına ana yürüyüş yolundan ahşap geçişlerle ulaşılır. Sahilde dokuz noktada duş ve tuvalet alanları var. Bunlar, voleybol sahaları ve dükkân vitrinleri çevre dekorudur. Kara tarafındaki çitler ve taş duvarlar tahmini bahçe sınırlarını gösterir.

**Gece** seçildiğinde kısa farlar açılır. **L** ile kapatıp yeniden açabilirsin. **Trafik** için Seyrek, Normal veya Yoğun seç. Yoğunluk değişimleri uzaktaki araçlar üzerinden kademeli uygulanır. [Trafik modelleri ve lisansları](public/traffic/NOTICE.txt). Harita çıkışlarında kırmızı beyaz bariyerler yolu keser. Çarpınca geri vitese geçerek ayrılabilirsin.

**Garaj** menüsünde sağ ve sol oklarla model değiştir. Aracı sürükleyerek veya önizlemeye odaklanıp ok tuşlarıyla döndür. Renk örneğine tıklayınca adı ve kodu gösterilir. **Seç ve sür** renkleri bu oturum boyunca korur, seçili aracı tarayıcıya kaydeder. **Esc** değişiklikleri uygulamadan menüye döner. Depolama engelliyse seçim oturum boyunca geçerli olur. [Araçlar ve boya kaynakları](art/car/README.md).

Standart oyun koluyla garajda sağ ve sol yön tuşlarıyla araç seç, A ile onayla. Sürüşte sol çubuk yön, RT gaz, LT fren, A el freni, Y kamera, B kurtarma, Start duraklatma. Dokunmatik cihazda sol tarafta direksiyon, sağ tarafta gaz ve fren bulunur.

## Kaynaktan çalıştır

Node.js 25.2.1 ile test edildi. Kaynak depo, harita ve modellerin üretilmiş sürümlerini içerir. Python ve Blender yalnızca bunları yeniden üretmek için gereklidir.

```sh
npm ci
npm run dev
```

- `npm run build` statik siteyi `dist/` altında üretir. `npm run preview` ile kontrol edebilirsin.
- `npm run portable` tek HTML dosyasını üretir. Kaynak depoda üretilmiş HTML tutulmaz.
- `npm test` fizik ve navigasyon testlerini, `npm run verify:route` harita bütünlüğünü ve ilk beş saniyelik hızlanmayı sınar.
- `npm run verify:car` araç ölçülerini denetler. Her araç için 11 perspektif ve metre başına 250 piksellik dört dik izdüşüm üretir. İzdüşümler `test-results/car/ortho/` klasöründedir.
- Tam denetim için Chrome, Playwright WebKit (`npx playwright install webkit`) ve glslangValidator gerekir. `npm run verify` üretim derlemesi, çevrimdışı sürüş, WebKit, shader ve araç stüdyosu dahil tüm kontrolleri çalıştırır. Ekran görüntüleri `test-results/` altındadır. Bu klasör Git'e girmez.

## Veri, modeller ve doğruluk

Kaynak haritada 495 yol parçası ve 2.481 bina izi bulunur. Oyunda Batı ve Doğu Karadeniz caddelerinin deniz tarafındaki 76 bina kaldırıldı. Sahil Park içindeki yapılar korundu. Limanın 17 yapısı ayrıca çiziliyor. Haritada Karasu Limanı aramasıyla yakınına gidilebilir. Sahildeki yeni duraklar, oturma alanları, plaj donatıları, oyun grupları, amfi ve bahçeler oyun için tasarlandı. Yerel aramada [Karasu Belediyesi adres listesindeki](https://www.turkiye.gov.tr/karasu-belediyesi-arsa-rayic-degeri-sorgulama-v2) 250 adın 59'u yol çizgisiyle eşleşiyor. Eşleşmeyenler haritaya yerleştirilmedi. 268 yerin 209'u yaklaşık konumla gösteriliyor. Bir işletmenin listelenmesi güncel faaliyetini doğrulamaz.

Yalnızca dokuz binanın kat veya yükseklik etiketi var. Yüksekliklerin 2.117'si GBHM uydu modelinden, 349'u taban alanı ve yapı türünden, altısı sokak görüntülerinden tahmin edildi. 13 cephe rengi görsel tahmin. 1.201 çatı için Sentinel-2 renk sınıfı kullanılıyor. OSM sürüş yollarında genişlik vermediğinden şeritler, geçitler, yol tipi ve bina mesafeleri kullanıldı. [Çevre referansları](art/city/visual-references.md) hangi ayrıntıların doğrulanabildiğini gösterir. Diğer cepheler, girişler ve ağaçlar temsili. Park edilmiş örnek araçlar kaldırıldı. Bu sürüm navigasyon için uygun değildir.

- [Panorama deneyi ve kaynak kapsamı](tools/panorama/README.md)
- [Harita verisi ve üretim](tools/gis/README.md) · [Atıflar](public/world/ATTRIBUTION.txt) · [HDRI, Three.js ve yazı tipleri](public/NOTICE.txt)
- [Oyun tasarımı](docs/GDD.md) · [Mimari](docs/ARCHITECTURE.md) · [Dünya](docs/WORLD.md) · [Grafikler](docs/GRAPHICS.md) · [Yol haritası](docs/ROADMAP.md)
- [Geliştirme kuralları](AGENTS.md) · [Referans sürümleri](docs/references.lock)
