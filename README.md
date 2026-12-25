# Karasu • Yalı Mahallesi

Doğu Karadeniz Caddesi'nde başlayan tek oyunculu tarayıcı sürüşü. Garajdaki altı otomobilden biriyle sahil yolundan ayrılabilir, haritadan bir ara sokak seçebilir ve yağmurdan sonra asfaltın nasıl değiştiğini görebilirsin.

![Doğu Karadeniz Caddesi](docs/karasu.jpg)

## Oyna

Hazır pakette `play/Karasu.html` dosyasını güncel Chrome ile aç. Dosya yerel çalışır. İlk tuş veya dokunuş sesi etkinleştirir. Donanım hızlandırma ve WebGL 2 gerekir.

| Kontrol | Eylem |
|---|---|
| W / ↑ | Gaz |
| S / ↓ | Fren, durunca basılı tutarak geri vites |
| A D / ← → | Direksiyon |
| Boşluk | El freni |
| C / B | Kamera değiştir / basılı tutarak arkaya bak |
| Fareyle sürükle | Etrafa bak |
| R | Yakın yola dön |
| Esc | Sürüşü duraklat ve Harita, Garaj, Ayarlar kartlarını aç |
| Tab / mini harita | Büyük haritada konum ara |
| G | Garajı aç ve aracı boya |
| H / M | Göstergeler / ses |

Haritada tekerlek, iki parmak veya +/− ile yakınlaştır, sürükleyerek gezin. Sokak, bina, site ve işletme araması Türkçe karakter olmadan da çalışır. Yakından bir binaya veya işaretli noktaya dokununca sarı halka aracın gideceği yakın yolu gösterir. **Işınlan** ile onayla. **Vazgeç** veya **Esc** seçimi temizler. Seçim yokken **Esc** haritayı açtığın ekrana döner. Çarpı her zaman sürüşe döner. “≈” işareti yaklaşık konum anlamına gelir. Google Haritalar ve Street View bağlantıları tarayıcıda ayrı açılır ve internet gerektirir.

Oyun her açılışta son kullandığın araçla seçim ekranında bekler. Araç ve boya seçip **Sürüşe başla** düğmesine bas. **Esc** menüsündeki **Ayarlar** kartında hava durumunu, görüntü kalitesini, kamerayı ve sesi değiştirebilir, yola veya başlangıç noktasına dönebilirsin.

**Garaj** menüsünde sağ ve sol oklarla model değiştir. Aracı sürükleyerek veya önizlemeye odaklanıp ok tuşlarıyla döndür. Renk örneğine tıklayınca adı ve kodu gösterilir. **Seç ve sür** tüm renk tercihlerini ve seçili aracı bu tarayıcıya kaydeder. **Esc** değişiklikleri uygulamadan menüye döner. Depolama engelliyse seçim oturum boyunca geçerli olur. [Araçlar ve boya kaynakları](art/car/README.md).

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
- Tam denetim için Chrome, Playwright WebKit (`npx playwright install webkit`) ve glslangValidator gerekir. `npm run verify` üretim derlemesi, çevrimdışı sürüş, WebKit, shader ve araç stüdyosu dahil tüm kontrolleri çalıştırır. Ekran görüntüleri `test-results/` altındadır. Bu klasör Git'e girmez.

## Veri, modeller ve doğruluk

Haritada 495 yol parçası ve 2.476 bina izi bulunur. Yerel aramada [Karasu Belediyesi adres listesindeki](https://www.turkiye.gov.tr/karasu-belediyesi-arsa-rayic-degeri-sorgulama-v2) 250 adın 59'u yol çizgisiyle eşleşiyor. Eşleşmeyenler haritaya yerleştirilmedi. 215 yerin 156'sı yaklaşık konumla gösteriliyor. Bir işletmenin listelenmesi güncel faaliyetini doğrulamaz.

Yalnızca dokuz binanın kat veya yükseklik etiketi var. 2.199 yükseklik uydu verisinden, 268'i taban alanı ve bina türünden tahmin edildi. Sahilde sınırlı sayıda cephede 2020 görüntüleri kullanıldı. Diğer cepheler, girişler ve ağaçlar temsili. Park edilmiş örnek araçlar kaldırıldı. Bu sürüm navigasyon için uygun değildir.

- [Panorama deneyi ve kaynak kapsamı](tools/panorama/README.md)
- [Harita verisi ve üretim](tools/gis/README.md) · [Atıflar](public/world/ATTRIBUTION.txt) · [HDRI, Three.js ve yazı tipleri](public/NOTICE.txt)
- [Oyun tasarımı](docs/GDD.md) · [Mimari](docs/ARCHITECTURE.md) · [Dünya](docs/WORLD.md) · [Grafikler](docs/GRAPHICS.md) · [Yol haritası](docs/ROADMAP.md)
- [Geliştirme kuralları](AGENTS.md) · [Referans sürümleri](docs/references.lock)
