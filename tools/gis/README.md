# Yalı Mahallesi harita üretimi

Oyunun harita verileri `public/world` içindedir. Oyun sırasında harita servisine istek gönderilmez. Kaynak arşivleri `tools/gis/snapshot` altındadır ve oyunun dağıtım paketine girmez.

## Aynı haritayı tekrar üretme

Proje kökünde Python, Shapely 2.1, NumPy ve Pillow hazırsa aşağıdaki komutlar kayıtlı kesiti kullanır.

```sh
.venv/bin/python tools/gis/extract.py
node --test tests/gis.test.mjs
npm run verify:route
```

Yalnızca veri güncellemesi için `.venv/bin/python tools/gis/extract.py --refresh` kullanılabilir. Bu komut Nominatim ve Overpass üzerinden güncel verileri alır, Microsoft, Overture, GBHM ve Sentinel-2 kaynaklarının sabit sürümlerini okur, arşivleri ve iki JSON çıktısını yeniler. Uydu verilerini yenilemek için ayrıca pyproj ve rasterio gerekir. [Overpass sorgusu](yali.ql) çevredeki ilişkileri de denetlemeye imkân verir. Bu kesitte bağımsız bina izi ekleyen bir çokgen ilişkisi bulunmadı. Ham sorgudaki gereksiz etiketler yerel arşive girmez. OpenStreetMap üzerinde yol kimlikleri değişirse başlangıç noktasının tekrar seçilmesi gerekebilir. Değişikliklerden sonra güzergâh testini yeniden çalıştırın.

## Kaynaklar ve kullanım koşulları

- [OpenStreetMap katkıda bulunanları](https://www.openstreetmap.org/copyright), [ODbL 1.0](../../public/world/ODbL-1.0.txt). [Yalı Mahallesi sınırı](https://www.openstreetmap.org/relation/11174169) ve 25 Aralık 2026 tarihli [Overpass](https://overpass-api.de/) kesiti. Oyun için birleştirilen veritabanı ODbL 1.0 kapsamındadır.
- [Microsoft Global ML Building Footprints](https://github.com/microsoft/GlobalMLBuildingFootprints), [CDLA Permissive 2.0](../../public/world/CDLA-Permissive-2.0.txt). Türkiye, 120323233 numaralı karo, 3 Şubat 2026 veri sürümü. Arşiv yalnızca çevreleyen dikdörtgene giren adayları, kaynak satır numaralarını, yükseklik alanlarını ve dış halkalarını içerir. Model çıktısı konum ve şekil hataları barındırabilir.

## Doğruluk ve kapsam

- 41,11° kuzey ve 30,69° doğu konumunda yerel metre koordinatları kullanılır. X doğuya, Z güneye ilerler. İlçe ölçeğinde düzlemsel bir yaklaşımdır. Zemin düzdür.
- 5,245 km²'lik yaklaşık oyun alanında 495 yol parçası vardır. 101,84 km toplam uzunluk bölünmüş yolların yönlerini ayrı sayar ve mahalle sınırındaki kavşaklarda 12 metrelik pay içerir.
- 495 sürüş parçasının hiçbirinde OSM genişlik etiketi bulunmuyor. Dört adet 4 m genişlik etiketi Karasu Kanalı'na ait. Her yolun `widthEstimated` alanı bu nedenle doğru, `widthSource` alanı yöntem bilgisini taşıyor. İstanbul Caddesi'nin iki kesitinde üç şerit için 3 × 3,2 m ayrıldı. Üç ana yol kesitinde en az ikişer yaya geçidinin eksene dik izdüşümü, iki garaj yolunda servis yolu etiketi kullanıldı.
- 11 dar sokakta eksene dik, iki yanda cephe bulan en az dört örnek 7 m aralıklarla toplandı. Karşılıklı cephe mesafelerinin alt çeyreğinden iki yanda 1,35 m kaldırım ve 1,2 m çekme payı çıkarıldı. Kalan 477 kesitte yol sınıfı kullanıldı. Son çakışma düzeltmelerinden önceki genişlikler değişen parçalarda `nominalWidth` alanında saklanır. Önceki kesite göre 18 genişlik değişti.
- 1.070 bina tabanı OSM, 1.411 taban Microsoft kaynaklıdır. Negatif kimlikler Microsoft kaynak satırının eksi işaretli halidir. Eski 2.476 taban korundu. Önceki yakınlık filtresinden elenen beş aday, boş zeminde 200–2.000 m² alan, en az 60 cm yapı aralığı, 75 cm yol payı, üç tarihte de kiremit tonlu çatı ve GBHM yükseklik sinyaliyle eklendi. Bu kayıtların `confirmation` değeri `Sentinel-2+GBHM`. Overture'daki aynı Microsoft tabanları ikinci kaynak sayılmadı.
- 2.481 tabanın altısında OSM yüksekliği, üçünde OSM kat sayısı var. Katlar 3,1 m katsayısıyla yüksekliğe çevrildi. Altı sahil yapısında [fotoğraf incelemesinden](../../src/city-profiles.ts) yaklaşık görünür kat sayısı ve yükseklik alındı. Kalan 2.117 yükseklik GBHM, 349 yükseklik taban alanı ve bina türüyle tahmin edildi. `estimated` tüm türetilmiş yüksekliklerde doğru, `heightSource` ve `levelsSource` bağımsız alanlardır.
- 158 çevre kaydı arasında 32 ağaç, 13 trafik ışığı, 12 yol ver işareti, altı geçit, üç okul, 10 havuz, bisiklet yolu, kanal ve yaya köprüleri var. `bearing` yerel +X ekseninden +Z'ye doğru radyandır. Altı geçit yol eksenine taşındı. Diğer yol işaretlemelerinde görsel tahminler bulunur. 174 yapı, merkezi ve alanının en az %65'i aynı etiketli bölge içindeyse o bölgeyle ilişkilendirildi. Arazi kullanım etiketleri binanın işlevini tek başına doğrulamaz.
- [Sahil Parkı](https://www.openstreetmap.org/way/391941024) alanı kıyının yaklaşık 79 m gerisinde biter. Kıyı hattı korunur. Yol ve yapı boşlukları dışarıda bırakılınca park içindeki tahmini döşeme alanı 25.824 m² olur. OSM su kanalı, havuz, otopark, saha, yaya yolu, avlu ve çakıl yüzeyleri ayrı katmanlardadır.
- `yali.json` sınırı, kıyı hattını, geometrileri ve başlangıç konumunu içerir. `surfaces.json` ise kesişimleri birleştirilmiş yüzeyleri ve yol işaretlerini içerir.

## Yer adları ve adresler

- 215 adlandırılmış noktanın 59'u OSM, 156'sı [Overture Maps Places](https://docs.overturemaps.org/attribution/) 2026-12-16.0 sürümünden gelir. 123 noktada adres alanı doludur. Adresler kısmi olabilir. 28 OSM noktası doğrudan bina kaydı ya da tek bir taban poligonunun içine düşen konumla eşleşir. Overture noktaları `approximate: true` işareti taşır ve cepheye bağlanmaz. `confidence` Overture kayıt puanıdır. Konum hassasiyeti ölçmez.
- Overture arşivinde yalnızca CDLA Permissive 2.0 ve CC0 1.0 katkıları tutulur. Bu kesitte Meta, Microsoft, Uberall, AllThePlaces ve Overture katkıları bulunur. Arşiv kimlik, kategori, işletme ya da site adı, kısaltılmış adres, konum, güven puanı ve kaynaklarla sınırlıdır. Genel eşik 0,85, site ve apartman adları için 0,78'dir. Kapanmış, yinelenen ve belirgin konum tutarsızlığı olan kayıtlar elenir. Veriler güncel olmayabilir.
- [66 Evler Öğretmenler Sitesi](https://emlakclick.com/siteler/sakarya/karasu) adının Overture karşılığı “Evler Ögretmenler Sitesi” olarak geçer. Bu istisnai kaydın puanı 0,646, kimliği `9a65ba31-4d2b-434a-8bfd-ba47e203493f` ve konumu yaklaşıktır. Bina veya blok numarası atanmamıştır.
- [173. Sokak](https://www.haritamap.com/yer/173-sokak-karasu) merkez noktası, [İlkay Eczanesi adresi](https://nobetcieczaneleri.com/sakarya/karasu/ilkay-eczanesi) ve [yerel sağlık merkezi haberi](https://www.karasuhaberleri.com/yali-saglikli-hayat-merkezi-insaati-bes-ay-gecikmeyle-basladi) birlikte değerlendirilerek [214782196](https://www.openstreetmap.org/way/214782196) numaralı yola ad eklenmiştir. Bu yerel eşleşme `nameSource: local:173` ile işaretlenir. Toplam 96 yol parçasında 61 farklı ad vardır. Diğer parçaların adı boş bırakılır.
- 996692200 numaralı çıkmazın son noktası, 996692197 numaralı bina köşesiyle çakışmayı gidermek için yaklaşık 6,6 metre kaydırılmıştır. Bu düzeltme, mahalle genelindeki yol genişliği hesabından önce uygulanır.

## Uydu tahmini

[Chen ve diğerleri, GBHM 10 m](https://doi.org/10.5281/zenodo.13285155) Sentinel tabanlı yükseklik verisi [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) kapsamında kullanılır. `--refresh` için curl ve bsdtar gerekir. `GBH_lonA030_latA040.tif` dosyasından mahalle çevresi kırpılır. Merkezi ve alanının en az yarısı bina içinde kalan 2,5–45 m aralığındaki hücrelerin medyanı alınır. `heightSamples` kullanılan hücre sayısıdır. Küçük veya bitişik yapılarda hata büyük olabilir. [Makale](https://doi.org/10.1016/j.habitatint.2025.103617) ve [tam atıf](../../public/world/ATTRIBUTION.txt) dağıtım bilgileri arasındadır.

## Çatı ve cephe renkleri

OSM kesitinde boya ve çatı rengi etiketi bulunmuyor. 13 cephe tonu ve iki çatı tonu tarihli fotoğraflardaki yaklaşık görünüme dayanır. Tam kaynak listesi [atıf dosyasında](../../public/world/ATTRIBUTION.txt). Sokak fotoğrafları ve bunlardan kesilmiş dokular dağıtımda yer almaz.

1.201 binada [Copernicus Sentinel-2 L2A](https://registry.opendata.aws/sentinel-2-l2a-cogs/) 36TUL karosunun 12 Temmuz, 27 Temmuz ve 21 Ağustos 2026 tarihli 10 m çözünürlüklü RGB gözlemlerinden çatı tonu tahmin edildi. Her sahnede bina tabanının en az %70'ini kapladığı piksellerin medyanı alınır. En az bir pikselde kaplama %84'ü geçmelidir. Renk sınıfı en az iki tarihte, tek pikselli tabanlarda üç tarihte aynı olmalıdır. Aşırı parlak, gölgeli ve yeşile kayan örnekler elenir. `roofSamples` piksel sayısı, `roofColor` oyun paletindeki yaklaşık karşılık, `roofColorSource` ise kaynaktır. Geri kalan tabanlarda görsel tercihi çizim katmanı yapar. Uydu çatı rengi cepheye aktarılmaz. Geometrisi değişmiş bir binaya eski örnekler uygulanmaz.

## Yol ve bina çakışma testi

`clearance.py`, bina tabanlarını sabit tutarak yol eksenlerine yerel düzeltmeler uygular. Aynı yerdeki kavşak düğümleri birlikte hareket eder. Kaynak veride birbirine temas eden 1.085 yol çifti korunur. Eksen düzeltmesi en fazla 3,75 metredir. Bu kesitte 23 yol parçası daraltılmıştır. En dar kesit 208. Sokak'ta 3,9 metredir. Yol kenarının bina tabanına mesafesi en az 55 cm olarak hesaplanır. Kaldırımlar bina sınırına 3,5 cm kala kesilir. Bu genişlikler oyun içi tahmindir.

- Üretimde `extract.py`, asfaltın her kenarından 1,55 metre çıkarıldığında tüm eksenleri kapsayan tek bağlantılı bir sürüş alanı kaldığını kontrol eder. Böylece oyun aracına ayrılan orta koridor en az 3,1 metre genişliğindedir.
- `node --test tests/gis.test.mjs
npm run verify:route` yalnızca dağıtıma çıkan iki JSON dosyasını kullanır. Python bağımlılığı olmadan her yolun tam genişliğini, asfalt, kaldırım ve bordür üçgenlerini, olukları, iki tür çizgiyi, geçitleri, yön oklarını ve mazgalları bina çokgenleriyle karşılaştırır. Tek bir temas testi başarısız kılar. Buna ek olarak, yol eksenine paralel iki sürüş yönünde de altı modelin tamponlarının duvara değmeyeceğini sınar. Oyun içinde ayrıca üretilen ağaçlar, direkler ve balkonlar bu veri kontrolüne dahil değildir.
- İlk kesitte asfalt 127, kaldırım 382, bordür 158 bina tabanıyla kesişiyordu. Düzeltilen kesitte üç sayı da sıfırdır. Yeni sekiz yüzeyin üçgenleri de bina çakışması denetiminden geçer. Üretim sırasında taban kimlikleri, çokgen geçerliliği, karşılıklı alan çakışmaları ve deniz kesişimleri kontrol edilir.
- Refüj tahmini karşı yönlerde ilerleyen iki sahil yolunun tampon bölgelerindeki kesişimden üretilir. Refüj üçgenleri de bina denetiminden geçer.
- Tarayıcıdaki `verify:drive` testi ağaç gövdesi, bank, elektrik hattı ve ışık direği gibi nesnelerin gerçek çarpışma çokgenlerini yol genişlikleriyle karşılaştırır.

## Sınırın karşı tarafı

`backdrop.py` aynı arşivlerdeki bina ve yol izlerini mahalle dışındaki 265 metrelik şeritte ayrıca işler. Bu kesitte 173 OSM ve 360 Microsoft bina izi var. Yükseklik sıralaması mahalle içindeki yöntemle aynı. Bu yapılar `surfaces.json` içindeki `skyline` dizisinde, yollar `outside` yüzeyinde. Arka plan yalnızca görüntü ve gölgeler için kullanılır. Yalı'nın 2.481 bina sayısına, adreslere, çarpışma nesnelerine, sürüş alanına veya ışınlanma hedeflerine eklenmez. Çevre yollarının genişlikleri etiket veya yol sınıfı üzerinden yaklaşık hesaplanır.

Yalı sınırını izleyen bir yolun ortası bazen dışarıda kalır. Harita, adla aranan bir cadde için aynı adlı yolun içeride kalan kısmını tarar. Diğer hedeflerde kayıtlı konumu korur ve en fazla 85 m uzakta bir yol noktası gösterir. Başlıktaki kuş uçuşu mesafe aracın hedefe uzaklığı, yol adının yanındaki değer ışınlanma noktasının hedefe uzaklığıdır. Aramada koordinatı olan 312 kaydın iki farklı yaklaşım yönü için sınır ve eksen testi bulunur.
