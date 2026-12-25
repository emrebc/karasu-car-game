# Yalı Mahallesi harita üretimi

Oyunun harita verileri `public/world` içindedir. Oyun sırasında harita servisine istek gönderilmez. Kaynak arşivleri `tools/gis/snapshot` altındadır ve oyunun dağıtım paketine girmez.

## Aynı haritayı tekrar üretme

Proje kökünde Python bağımlılıkları hazırsa aşağıdaki komutlar kayıtlı kesiti kullanır.

```sh
.venv/bin/python tools/gis/extract.py
npm run verify:route
```

Yalnızca veri güncellemesi için `.venv/bin/python tools/gis/extract.py --refresh` kullanılabilir. Bu komut Nominatim ve Overpass üzerinden güncel verileri alır, Microsoft'un sabit sürümlü dosyasını doğrular, arşivleri ve iki JSON çıktısını yeniler. OpenStreetMap üzerinde yol kimlikleri değişirse başlangıç noktasının tekrar seçilmesi gerekebilir. Değişikliklerden sonra güzergâh testini yeniden çalıştırın.

## Kaynaklar ve kullanım koşulları

- [OpenStreetMap katkıda bulunanları](https://www.openstreetmap.org/copyright), [ODbL 1.0](../../public/world/ODbL-1.0.txt). [Yalı Mahallesi sınırı](https://www.openstreetmap.org/relation/11174169) ve 25 Aralık 2026 tarihli [Overpass](https://overpass-api.de/) kesiti. Oyun için birleştirilen veritabanı ODbL 1.0 kapsamındadır.
- [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), [CDLA Permissive 2.0](../../public/world/CDLA-Permissive-2.0.txt). Türkiye, 120323233 numaralı karo, 3 Şubat 2026 veri sürümü. Arşiv yalnızca çevreleyen dikdörtgene giren adayları, kaynak satır numaralarını, yükseklik alanlarını ve dış halkalarını içerir. Model çıktısı konum ve şekil hataları barındırabilir.

## Doğruluk ve kapsam

- 41,11° kuzey ve 30,69° doğu konumunda yerel metre koordinatları kullanılır. X doğuya, Z güneye ilerler. İlçe ölçeğinde düzlemsel bir yaklaşımdır. Zemin düzdür.
- 5,245 km²'lik yaklaşık oyun alanında 495 yol parçası vardır. 101,83 km toplam uzunluk bölünmüş yolların yönlerini ayrı sayar ve mahalle sınırındaki kavşaklarda 12 metrelik pay içerir.
- Yol genişlikleri eksik olduğunda yol sınıfından türetilir. Kaldırımlar, geçitler, şerit çizgileri, yön okları ve mazgallar görsel tahminlerdir.
- 1.070 bina tabanı OSM verisinden gelir. Çakışmalar elendikten sonra Microsoft kaynağından 1.406 ek taban kalır. Negatif kimlikler Microsoft kaynak satırının eksi işaretli halidir.
- 2.476 binanın 9'unda yükseklik ya da kat etiketi vardır. Kalan yükseklikler bina kimliğinden deterministik üretilir ve `estimated` işareti taşır. Dış cepheler modellenmiştir. Google Street View görüntüleri kullanılmamıştır.
- `yali.json` sınırı, kıyı hattını, geometrileri ve başlangıç konumunu içerir. `surfaces.json` ise kesişimleri birleştirilmiş yüzeyleri ve yol işaretlerini içerir.
