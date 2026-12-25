# Yalı Mahallesi harita üretimi

Oyunun harita verileri `public/world` içindedir. Oyun sırasında harita servisine istek gönderilmez. Kaynak arşivleri `tools/gis/snapshot` altındadır ve oyunun dağıtım paketine girmez.

## Aynı haritayı tekrar üretme

Proje kökünde Python bağımlılıkları hazırsa aşağıdaki komutlar kayıtlı kesiti kullanır.

```sh
.venv/bin/python tools/gis/extract.py
npm run verify:route
```

Yalnızca veri güncellemesi için `.venv/bin/python tools/gis/extract.py --refresh` kullanılabilir. Bu komut Nominatim ve Overpass üzerinden güncel verileri alır, Microsoft, Overture ve GBHM kaynaklarının sabit sürümlerini indirir, arşivleri ve iki JSON çıktısını yeniler. OpenStreetMap üzerinde yol kimlikleri değişirse başlangıç noktasının tekrar seçilmesi gerekebilir. Değişikliklerden sonra güzergâh testini yeniden çalıştırın.

## Kaynaklar ve kullanım koşulları

- [OpenStreetMap katkıda bulunanları](https://www.openstreetmap.org/copyright), [ODbL 1.0](../../public/world/ODbL-1.0.txt). [Yalı Mahallesi sınırı](https://www.openstreetmap.org/relation/11174169) ve 25 Aralık 2026 tarihli [Overpass](https://overpass-api.de/) kesiti. Oyun için birleştirilen veritabanı ODbL 1.0 kapsamındadır.
- [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), [CDLA Permissive 2.0](../../public/world/CDLA-Permissive-2.0.txt). Türkiye, 120323233 numaralı karo, 3 Şubat 2026 veri sürümü. Arşiv yalnızca çevreleyen dikdörtgene giren adayları, kaynak satır numaralarını, yükseklik alanlarını ve dış halkalarını içerir. Model çıktısı konum ve şekil hataları barındırabilir.

## Doğruluk ve kapsam

- 41,11° kuzey ve 30,69° doğu konumunda yerel metre koordinatları kullanılır. X doğuya, Z güneye ilerler. İlçe ölçeğinde düzlemsel bir yaklaşımdır. Zemin düzdür.
- 5,245 km²'lik yaklaşık oyun alanında 495 yol parçası vardır. 101,84 km toplam uzunluk bölünmüş yolların yönlerini ayrı sayar ve mahalle sınırındaki kavşaklarda 12 metrelik pay içerir.
- Yol genişlikleri eksik olduğunda yol sınıfından türetilir. Kaldırımlar, geçitler, şerit çizgileri, yön okları ve mazgallar görsel tahminlerdir.
- 1.070 bina tabanı OSM verisinden gelir. Çakışmalar elendikten sonra Microsoft kaynağından 1.406 ek taban kalır. Negatif kimlikler Microsoft kaynak satırının eksi işaretli halidir.
- 2.476 binanın 9'unda yükseklik ya da kat etiketi vardır. Altısında doğrudan yükseklik, üçünde kat sayısı bulunur. Kat sayısı 3,1 metreyle çarpılır. 2.199 yükseklik GBHM uydu tahmininden, 268 yükseklik taban alanı ve bina türünden elde edilir. Türetilmiş tüm yükseklikler `estimated` işareti taşır. `heightSource` kaynağı belirtir. Dış cepheler modellenmiştir. Google Street View görüntüleri kullanılmamıştır.
- `yali.json` sınırı, kıyı hattını, geometrileri ve başlangıç konumunu içerir. `surfaces.json` ise kesişimleri birleştirilmiş yüzeyleri ve yol işaretlerini içerir.

## Yer adları ve adresler

- 215 adlandırılmış noktanın 59'u OSM, 156'sı [Overture Maps Places](https://docs.overturemaps.org/attribution/) 2026-12-16.0 sürümünden gelir. 123 noktada adres alanı doludur. Adresler kısmi olabilir. 28 OSM noktası doğrudan bina kaydı ya da tek bir taban poligonunun içine düşen konumla eşleşir. Overture noktaları `approximate: true` işareti taşır ve cepheye bağlanmaz. `confidence` Overture kayıt puanıdır. Konum hassasiyeti ölçmez.
- Overture arşivinde yalnızca CDLA Permissive 2.0 ve CC0 1.0 katkıları tutulur. Bu kesitte Meta, Microsoft, Uberall, AllThePlaces ve Overture katkıları bulunur. Arşiv kimlik, kategori, işletme ya da site adı, kısaltılmış adres, konum, güven puanı ve kaynaklarla sınırlıdır. Genel eşik 0,85, site ve apartman adları için 0,78'dir. Kapanmış, yinelenen ve belirgin konum tutarsızlığı olan kayıtlar elenir. Veriler güncel olmayabilir.
- [66 Evler Öğretmenler Sitesi](https://emlakclick.com/siteler/sakarya/karasu) adının Overture karşılığı “Evler Ögretmenler Sitesi” olarak geçer. Bu istisnai kaydın puanı 0,646, kimliği `9a65ba31-4d2b-434a-8bfd-ba47e203493f` ve konumu yaklaşıktır. Bina veya blok numarası atanmamıştır.
- [173. Sokak](https://www.haritamap.com/yer/173-sokak-karasu) merkez noktası, [İlkay Eczanesi adresi](https://nobetcieczaneleri.com/sakarya/karasu/ilkay-eczanesi) ve [yerel sağlık merkezi haberi](https://www.karasuhaberleri.com/yali-saglikli-hayat-merkezi-insaati-bes-ay-gecikmeyle-basladi) birlikte değerlendirilerek [214782196](https://www.openstreetmap.org/way/214782196) numaralı yola ad eklenmiştir. Bu yerel eşleşme `nameSource: local:173` ile işaretlenir. Toplam 96 yol parçasında 61 farklı ad vardır. Diğer parçaların adı boş bırakılır.
- 996692200 numaralı çıkmazın son noktası, 996692197 numaralı bina köşesiyle çakışmayı gidermek için yaklaşık 6,6 metre kaydırılmıştır. Bu düzeltme, mahalle genelindeki yol genişliği hesabından önce uygulanır.

## Uydu tahmini

[Chen ve diğerleri, GBHM 10 m](https://doi.org/10.5281/zenodo.13285155) Sentinel tabanlı yükseklik verisi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) kapsamında kullanılır. `--refresh` için curl ve bsdtar gerekir. `GBH_lonA030_latA040.tif` dosyasından mahalle çevresi kırpılır. Bir bina içinde merkezi bulunan, 2,5–45 metre aralığındaki hücrelerin medyanı alınır. Küçük veya bitişik yapılarda hata büyük olabilir. [Makale](https://doi.org/10.1016/j.habitatint.2025.103617) ve [tam atıf](../../public/world/ATTRIBUTION.txt) dağıtım bilgileri arasındadır.


## Yol ve bina çakışma testi

`clearance.py`, bina tabanlarını sabit tutarak yol eksenlerine yerel düzeltmeler uygular. Aynı yerdeki kavşak düğümleri birlikte hareket eder. Kaynak veride birbirine temas eden 1.085 yol çifti korunur. Eksen düzeltmesi en fazla 3,75 metredir. Bu kesitte 25 yol parçası daraltılmıştır. En dar kesit 208. Sokak'ta 3,7 metredir. Yol kenarının bina tabanına mesafesi en az 55 cm olarak hesaplanır. Kaldırımlar bina sınırına 3,5 cm kala kesilir. Bu genişlikler oyun içi tahmindir.

- Üretimde `extract.py`, asfaltın her kenarından 1,55 metre çıkarıldığında tüm eksenleri kapsayan tek bağlantılı bir sürüş alanı kaldığını kontrol eder. Böylece oyun aracına ayrılan orta koridor en az 3,1 metre genişliğindedir.
- `npm run verify:route` yalnızca dağıtıma çıkan iki JSON dosyasını kullanır. Python bağımlılığı olmadan her yolun tam genişliğini, asfalt, kaldırım ve bordür üçgenlerini, olukları, iki tür çizgiyi, geçitleri, yön oklarını ve mazgalları bina çokgenleriyle karşılaştırır. Tek bir temas testi başarısız kılar. Buna ek olarak, yol eksenine paralel iki sürüş yönünde de altı modelin tamponlarının duvara değmeyeceğini sınar. Oyun içinde ayrıca üretilen ağaçlar, direkler ve balkonlar bu veri kontrolüne dahil değildir.
- İlk kesitte asfalt 127, kaldırım 382, bordür 158 bina tabanıyla kesişiyordu. Düzeltilen kesitte üç sayı da sıfırdır. 2.476 bina tabanı değişmemiştir.
- Refüj tahmini karşı yönlerde ilerleyen iki sahil yolunun tampon bölgelerindeki kesişimden üretilir. Refüj üçgenleri de bina denetiminden geçer.
- Tarayıcıdaki `verify:drive` testi ağaç gövdesi, bank, elektrik hattı ve ışık direği gibi nesnelerin gerçek çarpışma çokgenlerini yol genişlikleriyle karşılaştırır.
