# Karasu Yalı • Yapılar ve sokak görünümleri

26 Aralık 2026 tarihli inceleme, oyundaki 287 yer kaydını kapsıyor. Aynı şubenin olası tekrarları ile aynı yapıdaki ayrı kurumlar kaynak kimlikleriyle korunuyor. 287 sayısı bağımsız bina veya faal işletme sayısı değildir. [64 SATSO unvanı](YALI-RESEARCH.md) yalnızca adres dizininde aranabilir.

[Satır satır inceleme dosyası](yerler.csv) UTF-8 ve noktalı virgül ayracı kullanır. Her kayıtta arama sorgusu, konum kararı, eldeki gözlem, erişilebilen kaynaklar ve yol üzerinden Street View bağlantısı bulunur. Otomatik aday sütunu yalnızca aramayı sürdürmek içindir. Bölge ve ad sözcükleri benzeşse bile sonuç başka bir yerle ilgili olabilir.

## Kapsam

- [Bina denetimi](FOOTPRINTS.md) 20 ek bağ sağladı. Üç eski bağ devre dışı bırakıldı. Oyunda 45 kayıt 41 ayrı bina ile eşleşiyor.
- [66 Evler ve 184. Sokak](66-EVLER.md) iki sıra, 11 giriş ve 31 yapı izini içeriyor. Site kaydı tek binaya bağlanmadığı için bu bağlantı sayısına dahil edilmedi.
- [Ticari girişler](SHOP-ENTRIES.md) 24 binayı kapsıyor. Beşinde yerle ilişkili görüntüler, 16'sında tahmini vitrinler, üçünde isimsiz girişler kullanıldı.
- [Kamu yapıları](CAMPUS.md) için 15 kayıt incelendi. İki okul aynı binada olduğundan beş kurum kaydı dört özel mimari modele karşılık geliyor.
- [Önceki görsel çalışma](../art/city/visual-references.md) Koç Otel, Filizfidanoğlu merkez ofisi, Little Caesars ve cadde üzerindeki önceki gözlemleri içeriyor.
- CSV'deki “Yapı fotoğrafı” sınıfı 13 kayıt ve 12 ayrı bina içeriyor. “Alan örneği” 15 kayıt, “Fotoğraf adayı” 15 kayıt, “Görsel belirsiz” 244 kayıt. Alan görüntüsü, aynı alandaki tüm binaların cephelerini göstermez. Bazı adaylar iç mekân, eski tarihli görüntü veya aynı adla anılan ayrı bir proje.
- Genişletilmiş konut tasarımları 149 yapı izi için sıva, merdiven aksı, kaplama, balkon ve çatı bitişlerini grupluyor. Bu sayı fotoğraf eşleşmesi sayısı değildir. On havuzda taş kenar, taşma kanalı ve metal merdiven var. Sanayi bölgesindeki 17 yüksek yapıda kepenkler, üst cam sıraları ve servis kapısı kullanıldı.

## Görsel kaynakların sınırları

Google Street View'da 66 Evler çevresindeki üç bakışın yanı sıra 10 örnek yol bağlantısı açıldı. İnceleme sırasında doğrudan görüntü alınamadı. Bu durum mahalle genelinde kapsama olmadığı anlamına gelmez. CSV'deki “Bağlantı hazır” durumu, bağlantının çalıştığını veya hedef cephenin göründüğünü garanti etmez.

[Yandex 2014 • Plaj Caddesi](https://yandex.com.tr/maps/org/yatas_bedding/232469744958/panorama/), [Vatan Caddesi](https://yandex.com.tr/maps/org/genc_reklam/227736078043/panorama/), [Doğu Karadeniz Caddesi](https://yandex.com.tr/maps/org/delfino_cafe_bar/22012905962/panorama/) ve [Sahil Park](https://yandex.com.tr/maps/org/karasu_sahil_park/4928716426/panorama/) görünümlerinde zemin dükkânları, kat çıkmaları, ağaçlar ve eski kıyı düzeni karşılaştırıldı. 66 Evler'e en yakın kullanılabilir iki çevre panoramasının yönleri [sokak dosyasında](66-EVLER.md). 2014 tarihli tabelalar güncel mağaza kanıtı olarak kullanılmadı.

[KartaView](https://kartaview.org/) 9 Ekim 2019 tarihli dört dizideki 150 küçük kare, yol çevresindeki doku ve yapı tipleri için topluca incelendi. 3450781 dizisi Plaj Caddesi boyunca 66 kare, 3450777 güney yaklaşımında 18 kare, 3450785 güneydoğuda 41 kare, 3450665 batı yaklaşımında 25 kare içeriyor. Kapsamı yerleşkenin bahçesine uzanmıyor. [Mapillary sahil örneği](https://www.mapillary.com/app/?pKey=311060433763507) ve [Panoramax incelemesi](../tools/panorama/README.md) ayrıca kayıtlı.

## Alanlardan modele

| Yer | Görsel dayanak | Yorum |
| --- | --- | --- |
| Merkez Mezarlığı | [Kültür Envanteri](https://kulturenvanteri.com/asset/karasu-merkez-mezarligi) | Çeşitli yüksekliklerde baş taşları ve ağaçlar. Yazı eklenmedi. Gerçek mezar konumları veya sayıları çıkarılmadı. |
| Işık Tatil Sitesi | [Havuz ve bahçe fotoğrafları](https://sagenearby.com/tr/detail/isik-tatil-sitesi) | Düşük katlı, kiremit tonlu evlerden hareketle 280027158 alanında ortak saçak ve köşe ayrıntıları. |
| Ekşioğlu City | [Proje görselleri](https://www.karasusatilikyazliklar.com/karasu-eksioglu-city/) | 991193783 numaralı büyük havuzu çevreleyen benzer binalara düşey cephe şeritleri. Blok adı eklenmedi. |
| Ekşioğlu Tatil Sitesi | [Havuz görünümü](https://www.karasusatilikyazliklar.com/eksioglu-tatil-sitesi/) | 991629345 çevresindeki altı yapı için açık sıva ve kat bantları. |
| Yeşil Vadi 4 | [Yüklenici galerisi](https://www.eksioglukarasuevleri.com/projeler/eksioglu-yesil-vadi-evleri-4) | Koyu renk merdiven çerçevesi benzer havuzlu avluda kullanıldı. İşaret ile havuz arasında yaklaşık 63 m var. Blok düzeyinde kanıt yok. |
| Ekşioğlu İlksan | [Site fotoğrafları](https://www.karasusatilikyazliklar.com/eksioglu-ilksan-sitesi/) | Önemli konum farkı nedeniyle fotoğraftaki havuz ve giriş tekil bir binaya atanmadı. |
| Filizkent ve Ayyıldız | [Filizkent poligonu](https://www.openstreetmap.org/way/997359550) ve [Ayyıldız poligonu](https://www.openstreetmap.org/way/317527409) | Sekiz ve altı yapılık iki grup. Cepheler grup içindeki benzer planlardan yorumlandı. |
| Karasu Elmas Otel, Yataş ve A-Max | [Otel](https://www.obilet.com/otel/karasu-elmas-otel), [mağaza](https://sagenearby.com/tr/detail/yatas-bedding-i-karasu) ve [oto yıkama](https://sagenearby.com/tr/detail/a-max-premium-oto-yikama) | Fotoğraf görüldü. Oyun izini, dış kapıyı ve kat bilgisini birlikte teyit edecek yeterli kanıt bulunmadı. |

[Oyun atıfları](../public/world/ATTRIBUTION.txt) kaynakları listeler. Fotoğraf ve panorama görüntüleri modele kaplanmadı. Dış sayfalara yalnızca inceleme bağlantısı açıldığında gidilir. Karşılaştırma kareleri iki yerel oyun sürümünden aynı kamera açılarıyla alındı.
