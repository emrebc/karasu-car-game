# Karasu koordinatları

Mahalle sınırı [OSM R11174169](https://www.openstreetmap.org/relation/11174169). Belediye onaylı sınır doğrulaması yapılmadı. Yerel başlangıç 30,69° doğu, 41,11° kuzey. X için boylam farkı 83.995, Z için kuzeye negatif enlem farkı 111.063 ile çarpılır. Yol yüksekliği sıfırdır. Ayrıntılar [veri notlarında](../tools/gis/README.md).

Geometriler `public/world/yali.json`, üçgenlenmiş yol ve zeminler `surfaces.json` içindedir. Mahalle genelindeki statik yüzeyler bellekte kalır. Şehir ayrıntıları yaklaşık 510 m yarıçap çevresinde, 96 m hücrelerde üç farklı ayrıntı seviyesinde üretilir. Bina ve çevre çarpışmaları çizim mesafesinden bağımsızdır.

Doğu Karadeniz Caddesi için [Haziran](https://www.mapillary.com/app/?pKey=817664549136094) ve [Kasım 2020](https://www.mapillary.com/app/?pKey=311060433763507) görünümlerindeki çatı, cam, bina dizisi ve renkler gözle yorumlandı. Fotoğraflar oyun paketine girmedi. `src/city-profiles.ts` içindeki 11 kimlik ve `src/city.ts` içindeki 2 kıyı yapısı bu tür görsel tahminler içeriyor. Kıyıdaki -15330 ve -31889 yapılarında ham uydu tahmininden daha alçak siluet çizilir. Refüj, bitkiler, bordür boyası, elektrik hattı ve direk aralıkları tahminidir. Google Street View görüntüsü veya bu görüntülerden çıkarılan geometri kullanılmadı.

## Ad araması ve kaynak ayrımı

`src/map/directory.json` için 25 Aralık 2026 tarihinde [Karasu Belediyesi arsa rayiç değeri sorgusunda](https://www.turkiye.gov.tr/karasu-belediyesi-arsa-rayic-degeri-sorgulama-v2) YALI seçildi. “Tümü” seçeneği dışındaki 250 yol adı Türkçe sıralandı. Bu listede geometri ve kapı numarası yok. Adın yol geometrisiyle eşleştirilmesi için noktalama, büyük harf ve cadde/sokak ekleri normalize edilir. Başarısız eşleştirmeler yalnızca arama sonucunda yer alır.

Seçilen binanın yüzeyinde turuncu vurgu, yakın yolda sarı halka gösterilir. Bir yerin koordinatı tek başına bir binaya tabela yerleştirmeye yetmez. [Panorama deneyi](../tools/panorama/README.md) oyunun dışında çalışır.
