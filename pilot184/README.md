# 184. Sokak ve 66 Evler

Bu önizleme Karasu oyununun 8df01eb sürümündeki Three.js sahnesini kullanır. Render işlemi Vite üzerinden ayrı bir yerel sunucu açar. Yalnızca bu sunucuda eklenen parçalar çalışma bitince kapanır. Ana oyunun kaynakları, harita dosyaları, fizik kuralları ve taşınabilir sürümü değişmez.

- [Yalı Mahallesi haritası](../play/OpenCities-Yali/index.html) çevrimdışı çalışır. [GIS notları](../tools/gis/opencities.md) ve [harita paketi](../play/OpenCities-Yali/Yali-OpenCities.zip) aynı kesite aittir.
- [Görüntü karşılaştırması](../play/Yali-184/index.html) tek HTML dosyasıdır. Önce, Karşılaştır ve Yeni düğmeleri arasında geçiş yapın. Görüntünün üzerinde sürükleyerek ayırıcı çizgiyi hareket ettirin.
- [Render arşivi](../play/Yali-184/Yali-184-renderlar.zip) aynı dosya adlarıyla eşleştirilmiş 17 çift 1080p görüntüyü, sekiz ek 4K kareyi, kamera verilerini, açıklamaları ve atıfları içerir.

## Kapsam ve doğruluk

[OpenCities](https://github.com/william-wei-zhu/opencities/tree/22e5ba38c69c4f889f582b9324677199d864d60b) ile 25 Aralık 2026 tarihli kayıtlı mahalle kesitinden 2.486 yapı izi ve 495 yol kaydı işlendi. Taban haritasındaki 2.477 yükseklik tahmindir. 184. Sokak'ın iki koluna 30 metre içindeki 31 izden ikisi OpenStreetMap, 29'u Microsoft kaynağından gelir. data.json içindeki OpenCities indisleri, sahneye özel düzenlemelerden önceki satırlara karşılık gelir. stage.ts kimlikleri ve tüm köşeleri oyundaki kayıtlarla karşılaştırır. Oyun için metre cinsinden doğu ve güney koordinatları ile 6,6 m yol genişliği korundu. OpenCities temel sahnesi yarım metre hassasiyet ve 6 m yol genişliği kullanır.

66 Evler Öğretmenler Sitesi'nde bahçeye bakan iki sırada 11 bitişik blok önceki çalışmada doğrulandı. [Site notlarındaki](../docs/66-EVLER.md) 5 ve 6 bloklu dağılım, 3 kat, 9,28 m saçak ve 2,16 m çatı yükselişi birer varsayımdır. Sıva, renkler, cam arkasındaki odalar, tenteler, klima üniteleri, kiremitler, aydınlatma ve peyzaj da görsel yorumdur. Sahada yeni ölçüm yapılmadı. Yeni adres, işletme veya tabela bilgisi eklenmedi.

## Görselleştirme

- [MapSynth](https://github.com/xirtus/Mapsynth/tree/f214b8ba8571c7a2834779e0368d5d0a961302d5) ile Poly Haven taramalarından uyarlanan road_damaged, worn_cracked_plaster ve grass_path_2 ön ayarlarından 1024 piksel ayrıntı katmanları üretildi. Bunlar oyunun mevcut malzemeleri ile harmanlanır. Çim parlaklığı alfa kanalında yer alır. MapSynth MPL 2.0 lisanslıdır ve yalnızca üretim sırasında kullanılır.
- [JakSim](https://github.com/alexandephilia/JakSim/blob/bcace6c017e4960b949f0978bbd779ab71969a19/src/world/ground-facade-grammar.js) yol kenarı tozu, tekerlek izi ve ıslak yüzey pürüzlülüğü için uyarlandı. asphalt.glsl ve JakSim-LICENSE.txt aynı klasördedir.
- [three-hex-tiling](https://github.com/Ameobea/three-hex-tiling) 0.1.5 asfalt ve çimdeki tekrarları azaltır. Yalnızca shader parçası kullanılır. [three-fenestra](https://github.com/codedgar/three-fenestra) 0.3.0 başlangıç atlaslarıyla bakışa göre değişen temsili odaları, perdeleri ve gece ışıklarını üretir. İki kütüphane de MIT lisanslıdır.
- [N8AO](https://github.com/N8python/n8ao) 2.1.2, CC0, yakın yüzeylerin birbirini gölgelemesini hesaplar. Yerel önizlemede ışık, sis, gölge haritası ve ekran genelindeki gölgeleme işlemi tüm kadraja etki eder. Yeni yapı ve malzeme ayrıntıları yalnızca pilot alandadır. Yerel harita görüntüleyicisinin ve üretim oyununun genel malzemeleri aynı kalır.

## Yeniden üretim

Proje kökünde Node.js 25.2.1, Chrome, Playwright WebKit, zip ve unzip kullanıldı. Önce ana projenin bağımlılıklarını ve yukarıdaki GIS notlarına göre OpenCities çıktısını hazırlayın. Pilot bağımlılıkları ana projeyle aynı Three.js ve postprocessing kurulumunu paylaşır. Dokular assets klasöründe hazırdır.

```sh
npm ci --prefix pilot184 --ignore-scripts --legacy-peer-deps
node_modules/.bin/tsc -p pilot184
node pilot184/decor-check.ts
node pilot184/render.mjs base
node pilot184/render.mjs pilot
WIDTH=3840 SAMPLES=28 node pilot184/render.mjs pilot avlu kapi yakin balkon ust surus zemin gece-kapi
node pilot184/gallery.mjs
node pilot184/review-check.mjs
```

İsteğe bağlı doku üretimi için yukarıda belirtilen MapSynth sürümünü .local/references/Mapsynth altında hazırlayın. Orada `cargo build --locked --release --bin mapsynth` ve oyun kökünde `node pilot184/assets.mjs` çalıştırın.

## Kontroller

- decor-check.ts 31 yapıyı, 11 bloğu, yüzey normallerini ve ek mimarinin 707.658 üçgen kenarını denetledi. Modellenen araç yolu kenarına en yakın ek parça 53 cm uzakta. Zeminden ilk 2 m içindeki en yakın parça 94 cm uzakta. Bu kontrol yeni mimari geometrisini kapsar.
- gallery.mjs aynı açılı kareler için konum, araç, yön, kamera, hava, gece ayarı, çözünürlük ve görüntü içeriğini denetler. review-check.mjs Chrome ile WebKit üzerinde ağ bağlantısı olmadan çalışır ve dar ekranları da kontrol eder.
- Oyun testleri, rota doğrulaması, üretim derlemesi, taşınabilir paket, shader kontrolleri ve iki sürüş testi ana oyunun ayrı bir kopyasında çalıştırıldı. Pilot shader'ları Chrome'un WebGL 2 derleyicisinde çekim sırasında kontrol edildi.
- 1080p için 2400 × 1350 iç çözünürlük kullanıldı. Sekiz 4K görüntü 3840 × 2160 çözünürlükte doğrudan çizildi. 17 sabit çekimin kare süresi medyanlarının ortanca değeri önce 16,7 ms, sonra 24,7 ms oldu. Bunlar kısa, sabit çekimlerdir. Ek geometri ve ekran gölgelemesinin sürüş sırasında ve fiziksel telefondaki maliyeti ölçülmedi.
