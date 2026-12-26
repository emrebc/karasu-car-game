# 66 Evler Öğretmenler Sitesi ve 184. Sokak

Oyunun haritasında **66 Evler** yazıp **Işınlan** seçildiğinde araç 184. Sokak'ta durur. Takip kamerası kısa süreliğine bahçe girişine döner. Hareket edildiğinde görüş yol yönüne geri gelir. Giriş ekseni tasarım tahminidir.

## İki sıra, on bir blok

[Karasu site dizini](https://konutkentgayrimenkul.com/site-rezidans/sakarya/karasu/) ve [EmlakClick](https://emlakclick.com/siteler/sakarya/karasu) Öğretmenler Sitesi 66 Evler adını listeliyor. Mahallede yalnızca “Öğretmenler Sitesi” adıyla geçen kayıtlar da bulunuyor. Overture işaretinin kimliği `9a65ba31-4d2b-434a-8bfd-ba47e203493f`. Yerleşkenin bu konumda olduğunu, on bir bitişik bloğun iki sıra oluşturduğunu ve kapıların bahçeye açıldığını kullanıcı doğruladı. Tekil bir daireye veya dükkâna atama yapılmadı.

| Özellik | Dayanak ve uygulama |
| --- | --- |
| Batı sırası | [OSM 846948674](https://www.openstreetmap.org/way/846948674). Yaklaşık 34 × 16,5 m. Beş giriş varsayıldı. |
| Doğu sırası | [OSM 846948675](https://www.openstreetmap.org/way/846948675). Yaklaşık 35 × 17 m. Altı giriş varsayıldı. |
| Çatılar | İki sıranın Sentinel-2 renk tahmini aynı kiremit grubunda. [Uydu görünümünde](https://www.google.com/maps/@?api=1&map_action=map&center=41.10723,30.698815&zoom=19&basemap=satellite) iki uzun çatı ve aralarındaki yeşil alan seçiliyor. Çatı eğimleri ve bacalar tahmini. |
| Kat ve renk | Kaynak GBHM tahminleri 8,61 ve 11,12 m. İki sıra için oyundaki saçak 9,28 m ve kat sayısı üç varsayıldı. Sıva, pencere, balkon kapaması, korkuluk, ışık ve basamaklar ölçülmedi. |
| Bahçe | Ortak alana yaya yolları, çalılar, ağaçlar, banklar, duvar ve giriş panosu eklendi. Kapının konumu, yazı stili ve peyzaj tasarımı temsili. Batıdaki [havuz](https://www.openstreetmap.org/way/846948671) ayrı bir [yerleşkenin](https://www.openstreetmap.org/way/846948672) içinde. |

## Sokaktan neler görülebiliyor?

Google Street View, [bahçe karşısında](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.107041%2C30.698703&heading=24), [173. Sokak'ta](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.107416%2C30.698381&heading=105) ve [180. Sokak'ta](https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=41.107074%2C30.699489&heading=298) inceleme sırasında görüntü sunmadı. Güncel bir site kapısı fotoğrafı doğrulanamadı.

- [Yandex, kuzeydeki Doğu Karadeniz Caddesi, 2014](https://yandex.com.tr/maps/104757/karasu/?ll=30.698810,41.107236&panorama%5Bpoint%5D=30.699253,41.108045&panorama%5Bdirection%5D=200%2C0&z=18) açık ve kapalı balkonları, üst kat çıkmalarını, dar ara geçidi ve zemin ticaretini gösteriyor. İstenen iç sokaktan caddeye yönlendirdi.
- [Yandex, doğu kolunun sahil çıkışı, 2014](https://yandex.com.tr/maps/104757/karasu/?ll=30.700715,41.107479&panorama%5Bpoint%5D=30.700793,41.107467&panorama%5Bdirection%5D=203%2C0&z=18) açık renkli kat bantlarını, girişlerin üzerinde balkonları ve sokağın devamındaki dar cepheli yapıları gösteriyor. Bu iki görüntüden güncel kiracı çıkarılmadı.
- [Mapillary kapsamı](https://www.mapillary.com/app/?lat=41.10723&lng=30.698815&z=17) sahil yolunda yoğunlaşıyor. [2020 yılına ait cadde karelerinin](https://www.mapillary.com/app/?pKey=311060433763507) önceki gözlemleri korundu.

## Sokağın tamamı

Oyun verisinde [214782187](https://www.openstreetmap.org/way/214782187) ve [1568785083](https://www.openstreetmap.org/way/1568785083) aynı 184. Sokak adını taşıyor. Bazı dizinlerde doğu-batı kolu farklı numaralandırılıyor. Oyun içindeki mevcut ad korundu. Kuzeydeki isimsiz 214781996 parçası belediye numara listesi ve yerel konum kontrolü üzerinden 174. Sokak olarak etiketlendi.

İki eksenin 30 m çevresindeki tüm yapı izleri incelendi. Bu mesafe, karşılıklı parselleri ve uçlardaki köşe yapılarını kapsayan çalışma sınırıdır. 31 izin ikisi siteyi oluşturuyor. 27'sinde konut veya karma cephe düzeni, birinde mevcut 35'lik Tekel Shop girişi, birinde küçük yardımcı yapı var. Merdiven aksları, giriş saçağı, cam veya metal korkuluk, kat silmeleri ve çıkmalar sokak boyunca farklılaşıyor. Tekil kapı numaraları uydurulmadı.

Microsoft Global ML Building Footprints kesitinden 10055, 36525, 43044, 60822 ve 71907 numaralı satırlar [ek katmana](../src/map/street184.json) alındı. Dört ham iz taşıt ve kaldırım payına giriyordu. Bir küçük iz önceki alan eşiğinin altındaydı. Kırpma sonrasında her duvar ile yol kaplaması arasında en az 1,35 m bulunuyor. Bu ek izler kadastro ölçümü değildir. 36525 çevresinde birden fazla işletme işareti çakışıyor. Bölüm yerleri belirsiz olduğu için isimli tabela verilmedi.

### Tekrar üretme

```sh
.venv/bin/python tools/gis/street184.py
.venv/bin/python tools/gis/footprint-audit.py --check
node --test tests/neighbourhood.test.mjs
```

Aşağıdaki dizinde mesafe, duvar ile en yakın 184. Sokak yol ekseni arasındaki en kısa uzaklıktır. Oyun koordinatları metredir.

| Bina | Kaynak | Taban, m² | Mesafe, m | Cephe yorumu |
| --- | --- | ---: | ---: | --- |
| -27355 | Microsoft | 391 | 10,0 | Batıdaki havuzlu yerleşke • yatay kaplama ve balkon silmeleri |
| -28836 | Microsoft | 174 | 8,9 | Batıdaki havuzlu yerleşke • yatay kaplama ve balkon silmeleri |
| -6007 | Microsoft | 305 | 6,0 | Güney sırası • merdiven çerçevesi ve çift balkon |
| 846948674 | OSM | 563 | 10,3 | 66 Evler • batı sırası, bahçeye bakan 5 giriş |
| -41503 | Microsoft | 322 | 7,0 | Güney sırası • merdiven çerçevesi ve çift balkon |
| 846948675 | OSM | 609 | 7,3 | 66 Evler • doğu sırası, bahçeye bakan 6 giriş |
| -71907 | Microsoft ek izi | 297 | 7,9 | Güney sırası • merdiven çerçevesi ve çift balkon |
| -43044 | Microsoft ek izi | 32 | 20,0 | Küçük yardımcı yapı • tahmini kullanım |
| -70373 | Microsoft | 305 | 8,2 | Kat silmeleri ve dolu parapetler |
| -46735 | Microsoft | 179 | 10,1 | Bitişik sokak cepheleri • düşey ahşap şerit ve giriş saçağı |
| -57445 | Microsoft | 155 | 10,2 | Kat silmeleri ve dolu parapetler |
| -26207 | Microsoft | 166 | 9,7 | Bitişik sokak cepheleri • düşey ahşap şerit ve giriş saçağı |
| -23221 | Microsoft | 148 | 9,2 | Bitişik sokak cepheleri • düşey ahşap şerit ve giriş saçağı |
| -24365 | Microsoft | 210 | 6,3 | Kat silmeleri ve dolu parapetler |
| -45641 | Microsoft | 325 | 7,8 | Bitişik sokak cepheleri • düşey ahşap şerit ve giriş saçağı |
| -30383 | Microsoft | 522 | 12,3 | Kapalı balkon ve yatay çerçeve |
| -49808 | Microsoft | 162 | 20,5 | Kapalı balkon ve yatay çerçeve |
| -75232 | Microsoft | 158 | 12,9 | Kapalı balkon ve yatay çerçeve |
| -10055 | Microsoft ek izi | 150 | 4,8 | Kat silmeleri ve dolu parapetler |
| -54375 | Microsoft | 353 | 12,7 | Kapalı balkon ve yatay çerçeve |
| -67345 | Microsoft | 304 | 14,4 | Köşe bloğu ve merdiven çerçeveleri |
| -74888 | Microsoft | 267 | 14,5 | Köşe bloğu ve merdiven çerçeveleri |
| -33081 | Microsoft | 270 | 14,1 | Köşe bloğu ve merdiven çerçeveleri |
| -70736 | Microsoft | 168 | 19,9 | Düşey çıkmalar ve balkon çiftleri |
| -48691 | Microsoft | 191 | 10,1 | Düşey çıkmalar ve balkon çiftleri |
| -60822 | Microsoft ek izi | 111 | 4,8 | Düşey çıkmalar ve balkon çiftleri |
| -60824 | Microsoft | 239 | 12,2 | Ahşap şeritli giriş, açık sıva |
| -20625 | Microsoft | 418 | 24,0 | Ahşap şeritli giriş, açık sıva |
| -31514 | Microsoft | 171 | 20,9 | Sahil ucunda açık renk bantlar ve düşey pencere aksları |
| -4854 | Microsoft | 216 | 11,4 | 35’lik Tekel Shop • harita eşleşmeli temsili giriş |
| -36525 | Microsoft ek izi | 281 | 4,8 | Sahil ucunda açık renk bantlar ve düşey pencere aksları |
