# Garaj ve boya seçenekleri

Açılışta sürüş ayarlarını onayladıktan sonra araç seçim ekranına geçersin. Her yeni oturumda renk paletinin ilk rengi seçilir. İlk seçimi **Sürüşe başla** ile kaydet. Sürüşte **G** ile garajı aç. Bir modelin üzerinde çalışırken seçtiğin boya o modelde kalır. Başka bir araca geçip geri döndüğünde seçtiğin rengi görürsün. Değişiklikleri **Seç ve sür** kaydeder. **Esc** veya çarpı işareti son kayda döner. Her tarayıcı kendi yerel kaydını tutar.

| Araç | Boya seçeneği | Kaynak |
|---|---:|---|
| Mercedes-AMG C 63 Coupé C205 | 10 | [2016 C-Serisi, s. 9](https://xr793.com/wp-content/uploads/2023/10/2016-Mercedes-Benz-C-Class-Sedan-Estate-AUS.pdf#page=9) |
| BMW M3 F80 | 18 | [BMW 3 Serisi, s. 26](https://www.bmw.co.nz/content/dam/bmw/marketNZ/bmw_co_nz/ebrochures/F30_eBrochure.pdf#page=26) |
| Volkswagen Scirocco III | 14 | [2015 Scirocco](https://www.volkswagen.co.uk/idhub/content/dam/onehub_pkw/importers/gb/downloads/brochures/used-cars/scirocco-gp/scirocco-gp-brochure-dec-2015.pdf#page=20) ve [renk kombinasyonları](https://oemwolf.com/wiki/volkswagen/local_market/scirocco/2015/color_combinations.html) |
| Ferrari LaFerrari | 19 | [2020 SF90 boya kodları](https://www.automotivetouchup.com/touch-up-paint/ferrari/2020/sf90/) |
| Lamborghini Aventador LP 700-4 | 13 | [LP 700-4 sipariş kılavuzu, s. 7](https://www.ausmotive.com/downloads/Lamborghini/LP700-4-ordering-guide.pdf#page=7) |
| Porsche 911 Carrera 4S 992 | 17 | [2026 dış renkler](https://www.carsdirect.com/porsche/911/2026/colors) ve [boya kodları](https://autopaintusa.com/paint/2026/porsche/911) |
| Tesla Model Y Juniper | 6 | [Tesla boya kodları](https://service.tesla.com/docs/BodyRepair/Body_Repair_Procedures/Model_Y_2025/en_us/GUID-769C9625-76EE-467B-B756-C9032AC2B99A.html) · [Blender sahnesi ve model lisansı](../juniper/README.md) |

Bu seçki farklı pazar ve donanımlardan derlenmiştir. Her rengin Türkiye'deki her paketle satışa çıktığı doğrulanmadı. Adların yanındaki değerler kaynağa göre boya veya sipariş kodudur. İki BMW Individual rengi 490 sipariş kodunu paylaşır. Garaj ikisini ayrı kaydeder. Renklerin RGB karşılıkları ve vernik özellikleri ışık altında görsel olarak tahmin edilmiştir.

Yedi otomobil ve direksiyon hareketini takip eden sürücü GLB dosyalarından yüklenir. [Model kaynakları ve lisansları](../../public/NOTICE.txt). Renk tablosu farklı model yıllarından örnekleri içerir. İçten yanmalı araçlarda motor sesi devir ve yüke göre üretilir. Model Y tek oranlı elektrikli sürüş, hız ve pedala bağlı motor sesi ve gazı bırakınca artan yavaşlama kullanır.

Porsche’de sabit Aerokit kanadının yerini alan spoyler oyun için özel ayarlandı. 72 km/sa hızda tek kademede açılır ve 64 km/sa hızda kapanır. Her hareket 0,7 saniye sürer. Spoyler yol tutuşunu değiştirmez.

## Arşiv · Mercedes-Benz C 200 W205 sedan

Bu önceki modelin yerini C 63 Coupé aldı.

[Blender kaynağı](../w205/W205.blend) düzenlenebilir gövde yüzeylerini, farları, kabini, tekerlekleri ve Cycles stüdyosunu içerir. [Aktarım ve kesit kontrolü](../w205/README.md) sonrasında oyun `public/w205.glb` dosyasını kullanır. `src/cars/mercedes.ts` boya, cam, ışık, tekerlek ve kaliper hareketini yönetir.

- [Mercedes-Benz C-Class Saloon kullanım kılavuzu](https://static.oneweb.mercedes-benz.com/css-oom-assets/en-du/pdf/mercedes-c-class-saloon-2018-september-w205-comand-owners-manual-1.pdf#page=488) gövde ölçüleri için başvuru kaynağıdır.
- [2016 C 200 fotoğrafları](https://www.autocar.co.th/2016-mercedes-benz-c200-w205-2-0-sedan/) ön ızgaranın, farların, dört kapılı yan profilin ve arka stopların biçimi için görsel referanstır.

Modelin hedef ölçüleri 4,686 m uzunluk, aynalarla 2,020 m genişlik, 1,442 m yükseklik ve 2,840 m dingil aralığıdır. Yüzey eğrileri ve selenit grisi metalik boya fotoğraflara göre yaklaşık olarak modellenmiştir. Kabin dışarıdan görülecek ölçüde detaylandırılmıştır. Kapılar sabittir.

`npm run verify:car` komutu Chrome'da gerçek geometri boyutlarını ve aks konumlarını denetler. Farklı bakış açılarını ve fren lambalarını karşılaştırmak için kareleri `test-results/car/` dizinine yazar.

Gövde modelini değiştirdikten sonra `npm run thumbnails` ile yedi araç kartının saydam WebP görsellerini yenile. Duraklatma menüsündeki Garaj kartı, seçili boya ile oyuncu seçimini onayladığında yeniden çizilir.

## Çok açılı model incelemeleri

[Mercedes-Benz C 200](mercedes-references.md) · [BMW 320i ve Volkswagen Scirocco](euro-references.md) · [Ferrari SF90 Stradale ve Lamborghini Aventador](super-references.md) · [Porsche 911 Carrera](porsche-references.md) · [Tesla Model Y Juniper](../juniper/README.md)

Stüdyoda ve araç seçim kartlarında aynı ışık düzeni kullanılıyor. Sürüş sırasında yansımalar için otomobilin çevresi altı yönden örnekleniyor. Stüdyo testinin sabit ışığı, geometri değişikliklerini önceki sürümle aynı koşullarda karşılaştırmaya yarar. Her modelin 11 perspektif görünüşü ile aynı ölçekte ön, arka, yan ve üst izdüşümleri alınır. Test ayrıca köşelerin ve yüzey normallerinin geçerli sayılardan oluştuğunu denetler.
