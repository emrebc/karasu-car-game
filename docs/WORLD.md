# Karasu koordinatları

Mahalle sınırı [OSM R11174169](https://www.openstreetmap.org/relation/11174169). Belediye onaylı sınır doğrulaması yapılmadı. Yerel başlangıç 30,69° doğu, 41,11° kuzey. X için boylam farkı 83.995, Z için kuzeye negatif enlem farkı 111.063 ile çarpılır. Yol yüksekliği sıfırdır. Ayrıntılar [veri notlarında](../tools/gis/README.md).

Geometriler `public/world/yali.json`, üçgenlenmiş yol ve zeminler `surfaces.json` içindedir. Mahalle genelindeki statik yüzeyler bellekte kalır. Şehir ayrıntıları yaklaşık 510 m yarıçap çevresinde, 96 m hücrelerde üç farklı ayrıntı seviyesinde üretilir. Bina ve çevre çarpışmaları çizim mesafesinden bağımsızdır.

Gelecek cephe çalışmalarında bina kimliğiyle kaynak URL'si, gözlem tarihi, izin, görülen cephe ve güven düzeyi eşleştirilmelidir. Google Street View görüntüsü veya bu görüntülerden çıkarılan geometri kullanılmadı.
