# Karasu • Yalı Mahallesi

Doğu Karadeniz Caddesi'nde başlayan tek oyunculu tarayıcı sürüşü. KARA 54 S ile sahil yolundan ayrılabilir, haritadan bir ara sokak seçebilir ve yağmurdan sonra asfaltın nasıl değiştiğini görebilirsin.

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
| Esc / mini harita | Duraklat, konum seç, hava ve görüntü ayarları |
| H / M | Göstergeler / ses |

Haritada tekerlek veya +/− ile yakınlaştır, sürükleyerek gezin. Bir yola tıkladığında sarı halka aracın gideceği noktayı gösterir. Yol adını kontrol edip **Işınlan** ile onayla. Adı haritada kayıtlı olmayan yollarda en yakın adı bilinen yola olan kuş uçuşu mesafe gösterilir. **Vazgeç** veya **Esc** seçimi temizler. Seçim yokken **Esc** sürüşe döner.

Standart oyun kolunda sol çubuk yön, RT gaz, LT fren, A el freni, Y kamera, B kurtarma, Start duraklatma. Dokunmatik cihazda sol tarafta direksiyon, sağ tarafta gaz ve fren bulunur.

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

495 yol kaydı toplam 101,83 km merkez çizgisi içerir. Bölünmüş yolların karşılıklı taşıt yolları ayrı sayılır. 1.070 OSM bina izine 1.406 Microsoft bina tespiti eklendi. Yalnızca 9 binada kat veya yükseklik etiketi var. 2.467 yükseklik tahmini, cepheler, park etmiş araçlar ve dükkanlar prosedüreldir. Harita navigasyon amacı taşımaz.

- [Harita verisi ve üretim](tools/gis/README.md) · [Atıflar](public/world/ATTRIBUTION.txt) · [HDRI, Three.js ve yazı tipleri](public/NOTICE.txt)
- [Oyun tasarımı](docs/GDD.md) · [Mimari](docs/ARCHITECTURE.md) · [Dünya](docs/WORLD.md) · [Grafikler](docs/GRAPHICS.md) · [Yol haritası](docs/ROADMAP.md)
- [Geliştirme kuralları](AGENTS.md) · [Referans sürümleri](docs/references.lock)
