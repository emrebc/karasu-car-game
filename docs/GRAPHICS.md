# Görsel kalite ve ölçüm

Strada görsel hedef olarak seçildi. Garajdaki araçların gövdesi, tekerlekleri ve plakaları kodla modellenir. Binalarda üretilmiş ortak bir doku atlası kullanılır. Gerçekçi aydınlatma için Poly Haven gökyüzü, gölge haritası ve çevre yansıması birlikte çalışır.

- Asfaltın ıslak bölgeleri, yolun altından bakan düşük çözünürlüklü bir kameranın görüntüsünü okur. Ekonomik ayarda bu geçiş kapalıdır.
- Araç çevresi küp haritası seyrek yenilenir. Bu yüzden yakın çevre hareketi her karede yansımaya taşınmaz.
- Otomatik ayarda çözünürlük kare süresine göre değişir. Karşılaştırmada ekran ölçüsü, tarayıcı ve sürüş koşulu kaydedilmelidir.
- Shader denetimi WebGL'e verilen kodu yakalar. glslangValidator için Three.js'in average yardımcısının adı çakışmayı önlemek üzere yalnızca denetim kopyasında değiştirilir.

## 25 Aralık 2026 tarayıcı karşılaştırması

Chrome'da 1366 × 768 pikselde [Strada](https://strada-passo-sera.lexn8.chatgpt.site/) ve Karasu başlangıç kareleri incelendi. İki sahnede de araç duruyor, kamera arkada ve asfalt ıslak. Strada'da karşılama galerisinin kapanması ve sürüş göstergelerinin görünmesi beklendi. Farklı coğrafyalardaki iki sahne için gözleme dayalı değerlendirme yapıldı.

| Öğe | Gözlem | Karasu'da yapılan çalışma | Kalan fark |
|---|---|---|---|
| Yol | Strada'da ıslaklık ve yansıma yer yer değişiyor. | Teker izleri, ıslak kenarlar ve yansıma dağılımı yeniden işlendi. | Kaldırım, şerit ve refüjler yerel ölçüm gerektiriyor. |
| Işık | Strada'da yakın yüzeyler ve ufuk belirgin şekilde ayrılıyor. | Alçak güneş, atmosfer, bina tabanlarında ortam gölgesi, cam ve boya tepkisi değiştirildi. | Zemin ve bitki çeşitleri kısıtlı, boş arsalar tekdüze kalıyor. |
| Mimari | Yalı'da ortak cephe şablonları tekrar ediyor. | Süreklilik gösteren sahil cephelerinde balkon, alt kat camı ve söve ayrıntıları geliştirildi. Gerçek kaydı olmayan tabela isimleri kaldırıldı. | Her binanın pencere, giriş, renk, kat ve cephe dokusu birebir doğrulanmadı. |

İki hedef ayrı ölçülmeli. Görüntü kalitesi aynı konumdaki gündüz ve yağmur kareleriyle, konumsal doğruluk ise tarihli bina izi, giriş, kat ve işletme kayıtlarıyla karşılaştırılır.

## İkinci tarayıcı karşılaştırması

Strada'nın oynanabilir sürümünde Lago di Sera, San Luca, Costa d’Oro, Bosco Verde ve Val di Rocca için Chrome'da 1440 × 810 kareler alındı. Yalı'da da sekiz noktada önceki ve sonraki sürüm karşılaştırıldı. Kamera mesafesi değişti. Aynı noktaya yakın karelerde bile perspektif ve araç boyutu farklı.

San Luca'nın en belirgin üstünlüğü vitrin, tente ve sokak eşyalarının dükkâna göre değişmesi. Orman ve kıyı kesitlerinde alçak bitkiler, kenar gölgeleri ve uzakta sisle yumuşayan siluetler daha çeşitli. Karasu'da asfalt, kaldırım, ağaç kabuğu, yaprak ve çim için Poly Haven yüzeyleri kullanıldı. Gövdedeki yerel çevre yansıması yüksek ayarda yaklaşık 6 metre, otomatikte 12 metre, yavaş karelerde veya ekonomik ayarda 28 metre aralıkla yenilenir. Karasu kıyısı düz. Dış mahalleler ve uzak kent silueti modellenmedi.

## Aralık 2026 · Ortografik stüdyo ve hareket kontrolü

- `npm run verify:car` ile her model için dört ortografik açı ve 11 perspektif alınır. Yan izdüşümde yatay başlangıç, iki tampon arasının ortasıdır. Metre başına 250 piksel kullanılır. Tekerlek hizasını, davlumbazda arka plan sızıntısını ve tavanı önce bu açıda kontrol et. Ardından kıvrımları garajda, sürüşte ve alçak üç çeyrek açıda incele. Dış çizgilerin eşleşmesi yüzey normallerinin veya iç mekânın doğruluğunu göstermez.
- Cam ve kaportanın çevre yansımaları iki örnek arasında yumuşatılıyor. Işınlanmada eski çevre anında bırakılıyor. Kamera yapıdan uzaklaşırken ve araç vites değiştirirken ani sıçramayı azaltmak için zamana bağlı sönümleme var.
- Tarayıcıda aynı kalkış için 60 Hz sabit simülasyon saatiyle 5 m/s hızdan itibaren 164 ardışık kare alındı. 768 × 432 görüntüde sol üstü (317, 289) olan 134 × 78 piksellik bölgenin gri tonlarında, bitişik karelerin mutlak farkının piksel ortalaması hesaplandı. Mercedes bagajı üzerinde görülen en büyük değer 10,70'ten 6,38'e indi. Bu yalnızca bu sürüşün karşılaştırmasıdır. Kamera hareketi, yansıma ve JPEG sıkıştırması da fark yaratır. Yağmurlu Porsche kontrolünde gerçek tarayıcı saati kullanıldı.
- Bağımsız incelemeden sonra Mercedes davlumbazı, Scirocco farı, Ferrari hava kanalı, Porsche cam çıtası, şezlong yönü, pencere tekrarları ve köpük geçişi aynı açılarda yeniden incelendi. Su yüzeyi düz bir ağdır. Sığlık ve dalga etkisi, gerçek kıyı geometrisi boyunca değişen yansıma ve renklerle oluşturulur.
- Caddeye paralel ve çapraz bakışlarda dış çevre için sadece mevcut kayıtlardaki bina izleri ve yol geometrisi kullanılır. Bu binaların girişleri ve dükkânları doğrulanmadığından dış çevrede adres, tabela ve etkileşim yoktur. [Coğrafi veri notlarına](../tools/gis/README.md) bak.
