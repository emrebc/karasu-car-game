# Karasu koordinatları

Mahalle sınırı [OSM R11174169](https://www.openstreetmap.org/relation/11174169). Belediye onaylı sınır doğrulaması yapılmadı. Yerel başlangıç 30,69° doğu, 41,11° kuzey. X için boylam farkı 83.995, Z için kuzeye negatif enlem farkı 111.063 ile çarpılır. Yol yüksekliği sıfırdır. Ayrıntılar [veri notlarında](../tools/gis/README.md).

Geometriler `public/world/yali.json`, üçgenlenmiş yol ve zeminler `surfaces.json` içindedir. Mahalle genelindeki statik yüzeyler bellekte kalır. Şehir ayrıntıları yaklaşık 510 m yarıçap çevresinde, 96 m hücrelerde üç farklı ayrıntı seviyesinde üretilir. Bina ve çevre çarpışmaları çizim mesafesinden bağımsızdır.

Gelecek cephe çalışmalarında bina kimliğiyle kaynak URL'si, gözlem tarihi, izin, görülen cephe ve güven düzeyi eşleştirilmelidir. Google Street View görüntüsü veya bu görüntülerden çıkarılan geometri kullanılmadı.

## Ad araması ve kaynak ayrımı

`src/map/directory.json` için 25 Aralık 2026 tarihinde [Karasu Belediyesi arsa rayiç değeri sorgusunda](https://www.turkiye.gov.tr/karasu-belediyesi-arsa-rayic-degeri-sorgulama-v2) YALI seçildi. “Tümü” seçeneği dışındaki 250 yol adı Türkçe sıralandı. Bu listede geometri ve kapı numarası yok. Adın yol geometrisiyle eşleştirilmesi için noktalama, büyük harf ve cadde/sokak ekleri normalize edilir. Başarısız eşleştirmeler yalnızca arama sonucunda yer alır.

Seçilen binanın yüzeyinde turuncu vurgu, yakın yolda sarı halka gösterilir. Bir yerin koordinatı tek başına bir binaya tabela yerleştirmeye yetmez. [Panorama deneyi](../tools/panorama/README.md) oyunun dışında çalışır.
