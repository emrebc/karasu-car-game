# Yalı Atlası

Arşivden çıkardığınız `index.html` dosyasını WebGL 2 destekli tarayıcıda açın. İnternet bağlantısı gerekmez. Ekranı sürükleyin, kaydırarak yakınlaşın. Bir binaya dokununca veri kaynağıyla yükseklik bilgisi açılır.

- **Yalı Mahallesi** görünümünde sınır ve tahmini kot renklerini açıp kapatabilirsiniz.
- **184. Sokak** sekmesi iki kolu işaretler. **66 Evler** ortak bahçeye bakan iki sırayı gösterir. On bir bitişik blok kullanıcı tarafından doğrulandı. Beş ve altı olarak bölünmeleri, kapılar, renkler, çatılar, üç kat, 9,28 m saçak ve bahçe düzeni varsayımdır.
- **Eğim** sekmesinde yol parçasını seçin. Grafikte hareket ettikçe haritada ilgili konum işaretlenir. Kotlar Copernicus GLO-30 yüzeyinden tahmin edildi. Yerinde doğrulanmış bir eğim ölçümü yoktur.
- **Yerler** sekmesi 49 adlandırılmış OSM kaydına gider. İşletme adları güncel olmayabilir. Nokta kayıtları bina veya kapı numarasına bağlanmadı.

## Veriler

[OpenCities](https://github.com/william-wei-zhu/opencities/tree/22e5ba38c69c4f889f582b9324677199d864d60b) motoru, 27 Aralık 2026 tarihli [Overpass](https://overpass-api.de/) verisi, [Yalı Mahallesi sınırı](https://www.openstreetmap.org/relation/11174169) ve 16 Aralık 2026 [Overture Maps](https://docs.overturemaps.org/attribution/) sürümü kullanıldı. Yerleşim bu girdilerden yeniden üretildi. Zemin önceden hazırlanmış GLO-30 ızgarasıdır.

`scene.json` özgün OpenCities geometrilerini taşır. Merkez 41,11° K ve 30,69° D. Koordinatlar yarım metre cinsinden doğu ve kuzey yönündedir. 1.070 OSM izi ile 1.889 Overture Microsoft izi var. Microsoft kayıtlarının OpenCities kimliği 0’dır. Negatif yerel oyun kimlikleri bu kesitin satır sırasına aittir. Görüntüleyici için kaynak sahnenin ayrı bir kopyasına yükseklikler ve malzemeler uygulanır.

- Altı doğrudan OSM yüksekliği, üç kat kaydı, 2.357 GBHM tahmini ve 593 OpenCities tahmini bulunur. Üç özel yapı OpenCities biçiminde korunur. 66 Evler ayrı düzenlenmiştir.
- 1.331 iz için Sentinel-2 çatı renk sınıfı hesaplandı. Çatı biçimi ve cepheler yaklaşık gösterilir.
- 495 yol parçası 491 farklı yol kaydından gelir. Bazı yollar sınırda birkaç parçaya ayrıldı. Bir yaya üstgeçidi de yer alır. Genişlikler tahminidir. Kıyı çizgisi, denizi doğru kapatmak için sınır dışına uzatıldı.
- 32 OSM ağacına 1.243 ağaç tepesi ve 3 yeşil alan tahmini eklendi. [Meta ve WRI CHMv2](https://registry.opendata.aws/dataforgood-fb-forestsv2/) modelinin yerel görüntü tarihi bilinmiyor.
- Harita kaynakları ve kullanım koşulları `ATTRIBUTION.txt`, kod lisansları `LICENSES.txt` içinde bulunur. Harita verisi © OpenStreetMap contributors, Overture Maps Foundation · ODbL 1.0.

## Tekrar üretme

Oyun deposunda OpenCities sürümünü `tools/gis/opencities.md` belgesine göre kurun. `atlas/gis/source/` dizinindeki sıkıştırılmış kesitler, `atlas/roofs.json.gz`, `atlas/crowns.json.gz` ve `district/terrain.json` ile aşağıdaki adımlar çevrimdışı çalışır.

```sh
.venv/bin/python -B atlas/gis/clip.py
node atlas/gis/build.mjs
node atlas/gis/pack.mjs
node atlas/gis/check.mjs
node atlas/gis/check.mjs --webkit
```

`clip.py` sınır ve yol boşluklarını uygular. `build.mjs` OpenCities modülleriyle ham sahneyi ve oyun metrelerine çevrilmiş `atlas/gis/world.json` dosyasını üretir. `pack.mjs` ile `freeCrowns`, `shopsFrom`, `liftedFrom`, `applyEdits` ve `cut` çalışır. Tarayıcıda `mountCity` kullanılır. `inventory.json` kaynak özetlerini kaydeder.
