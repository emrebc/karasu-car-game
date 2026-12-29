# Yalı yaya geçişleri

87 tahmini yaya rotası, Atlas sürüşündeki 124 boyalı geçitten seçildi.
5 boya konumu OpenStreetMap geçit düğümüyle eşleşir. 82 konum, sürüş
sahnesi hazırlanırken tahmini olarak işaretlendi. 13 aday kavşak veya
bitişik asfalt, 24 aday iki uçta yeterli kaldırım ve mahalle içi alan
bulunamadığı için elendi. Bu çalışma saha güvenliği değerlendirmesi içermez.

`crossingRoutes` içinde `id`, `surfaces.crossings` dizisinin sıfır tabanlı
indeksidir. `osmId` yalnızca doğrudan eşleşen düğümlerde vardır. Tüm
noktalar metreyle [X doğu, Z güney] düzenindedir. `points` sırasıyla
yaklaşma, bekleme, karşı kaldırımda bekleme ve uzaklaşmadır.
`edges` merkezden iki asfalt sınırına uzaklıkları, `ramps` mevcut sahne
rampalarını aynı sırada verir. Rota tersine çevrilirse uç sıraları da değişir.

30 geçitte ilk uç, mevcut yükseltilmiş refüje önerilen taş kaplı bekleme
cebindedir. `refugeMedian`, `surfaces.median` yerine geçer. `refugePaving`
kaldırıma eklenir. Dönüşüm 266,91 m² alan kullanır. Her yaya geçişi tek
asfalt bölümünü keser. Karşı yöndeki taşıt yoluna kendiliğinden uzatılmaz.
Başlangıca en yakın aday 103, 184. Sokak bağlantısındaki aday 102 ve
Plaj Caddesi kıyı ucundaki aday 37'dir. 66 Evler'e en yakın aday 103
yaklaşık 92 m uzaktadır. 184. Sokak içinde yeni boya eklenmedi.

Kaldırım yaklaşma payı 0,60 m, statik engel payı 0,67 m'dir. Oyun açıldığında üretilen nesneler ve ağaçlar önce sahneden alınır, sonra
çizgi boyunca en çok 0,88 m kaydırılarak uygun bir yürüme hattı aranır.
Son kontrolde geçişler bina, ağaç ve donatılarla birlikte tekrar sınanır.

Kaynaklar `.local/atlas/world` içindeki Yalı, yüzey ve sahil dosyaları,
`src/street-details.json`, `atlas/street/sites.json` ve `atlas/trees.json`.
Atlas kesiti 2026-12-27T02:55:34Z. © [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright),
ODbL 1.0. Ek veri ve kullanım koşulları [Atlas kaynaklarında](../../atlas/NOTICE.txt).

Proje kökünden üretim ve bağımsız üçgen kontrolü

```sh
node life/film.mjs survey
.venv/bin/python life/routes/generate.py
node life/routes/check.mjs
```
