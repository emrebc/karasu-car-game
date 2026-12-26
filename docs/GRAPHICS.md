# Görsel kalite ve ölçüm

Strada görsel hedef olarak seçildi. Garajdaki altı araç yerel GLB dosyalarından yüklenir. Malzemeler ve tekerlek bağlantıları oyun içinde hazırlanır. Binalarda üretilmiş ortak bir doku atlası kullanılır. Gerçekçi aydınlatma için Poly Haven gökyüzü, gölge haritası ve çevre yansıması birlikte çalışır.

- Asfaltın ıslak bölgeleri, yolun altından bakan düşük çözünürlüklü bir kameranın görüntüsünü okur. Ekonomik ayarda bu geçiş kapalıdır.
- Araç çevresi küp haritası seyrek yenilenir. Bu yüzden yakın çevre hareketi her karede yansımaya taşınmaz.
- Otomatik ayarda çözünürlük kare süresine göre değişir. Karşılaştırmada ekran ölçüsü, tarayıcı ve sürüş koşulu kaydedilmelidir.
- Shader denetimi WebGL'e verilen kodu yakalar. glslangValidator için Three.js'in average yardımcısının adı çakışmayı önlemek üzere yalnızca denetim kopyasında değiştirilir.

## Güncel görüntü hattı

- `atmosphere.ts` çevre haritasındaki güneş tepesini sınırlar ve yönlü ışığı panorama ile hizalar. Gökyüzü ve su aynı ufuk rengini kullanır. Islak asfaltın düzlem yansımasıyla araçların yerel küp haritası ayrı hesaplanır. Yerel harita yüksek ayarda 5 m, otomatikte 10 m, yavaş karelerde veya ekonomik ayarda 24 m hareketten sonra yenilenir. Aynalar arkaya bakan ayrı kamera kullanmaz.
- `surface-detail.ts` ortak eğim ve pürüzlülük haritasını fiziksel malzemelere yüzey türüne göre uygular. Asfalt kendi normal haritasını korur. Yağmurda otomobil boyası ve camdaki damlalar ile lastiklerin savurduğu su sürüşe özeldir. Işık kaynakları, saydam efektler, gökyüzü ve su kendi gölgelendiricilerini kullanır.
- `film.ts` doğrusal HDR görüntüyü yarım çözünürlüklü temas gölgesi, zamansal birleştirme, çeyrek çözünürlüklü parlama ve ACES ton eşlemeden geçirir. Kamera ve araç için ayrı dönüşümler kullanılır. Tekerler tek araç dönüşümüne dahildir. Ani kamera ve hava değişimlerinde geçmiş temizlenir. Hareketi azaltma tercihi hız bulanıklığını kapatır. Arayüz görüntü işlemenin dışındadır.
- Otomatik ayarda yük arttığında önce gölge ayrıntısı, parlama ve hız bulanıklığı kademeli azalır. Yüksek ayarda 2,6 milyon pikselin altında desteklenen cihazlarda dört örnekli MSAA da uygulanır. Ekonomik ayar veya kayan noktalı renk hedefi desteğinin olmaması durumunda sahne doğrudan çizilir. Garaj sabit kareler için MSAA ve parlama kullanır.
- `?test` ile açılan oyunda `inspectDrive()` son karenin efekt durumunu ve çizim sayaçlarını verir. Sayaçlar o karede yapılan çevre haritası ve ayna çizimlerini de kapsar. `npm run verify:portable` yüksek ve ekonomik ayarlar arasında geçişi çevrimdışı sınar.

## Araç ışıklarının kontrolü

`src/cars/optics.ts` her modelin kendi camı üzerinde dört ayrı maske kullanır. R kanalı park ve gündüz farlarını, G fren ve kısa farları, B sinyalleri, alfa geri vitesi taşır. Çizgiler oyundaki modelin ortografik görünüşünden, metre başına 600 piksel ölçeğinde ölçüldü. Bunlar temsili LED düzenleridir. Model değiştiğinde camın dışına taşma ve sinyal ile geri vitesin çakışması kontrol edilmelidir.

- Q ve E ile iki tarafı ayrı ayrı dene. B tuşuna basılı tutup önden bakınca ekrandaki taraf tersine döner. X ile iki sinyal aynı fazda yanıp söner. L ile kısa far mercekleri aydınlanır.
- İleri giderken S ile fren LED'leri ve orta stop yanar. Araç durup geri vitese geçtiğinde beyaz ışık açılır. Geri giderken W ile fren yapılır. El freni tek başına fren LED'lerini yakmaz.
- `tests/signals.test.ts` yanıp sönme evrelerini, tek taraf seçimini ve dönüş sonrası iptali sınar. Fizik 120 Hz adımlarla devam ederken sinyal süresi oyun saatine bağlıdır.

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

## Plaka ve dikiz aynası kontrolü

- TAA kamera kaymasını sürüş geçişinde plaka yüzeyi ve çerçevesinden çıkarıyoruz. Bu pikseller geçmişten renk toplamıyor. Hüzmeler RGB kanallarını toplarken aracın örtü maskesini değiştirmiyor. Kontrol için yüksek ayarda gün ışığında durup aynı plaka bölgesini sekiz örnek boyunca izle. Ardından aynı kalkışı gece dene.
- Üç aynanın gerçek yüzeyleri modelden ayrılıyor. Garajda stüdyo ortamını yansıtırlar. Sürüşte üçü de arkaya bakan tek kameranın farklı bölümlerini gösterir. Bağımsız göz konumu ve yakın mesafe paralaksı modellenmez. Arka görüntü otomatik yavaşlama veya ekonomik ayarda en çok 10 Hz, kokpit veya sanal aynada en çok 30 Hz, diğer durumlarda en çok 12 Hz yenilenir. Işınlanmada konum eşiği bu sınırlamayı kaldırır.
- V ile üst aynayı aç. Yan şeritte yaklaşan araç soldaysa görüntünün solunda kalmalı. B ile arkaya bakarken sanal ayna gizlenir. Kamera değişimleri ve açık menülerin ardından aynı denemeyi yap.
- Kaldırım kontrolünde önce tek ön tekerleği, ardından aynı taraftaki arka tekerleği 11,5 cm bordüre çıkar. Tekerlerin temas gölgelerini ve araç içinden gövde yatışını izle. Trafik ayrı örneklenmiş geometriler kullanır.

## 26 Aralık 2026 • Yalı işletme cepheleri

[İki Blender modeli ve üç bina referansı](../art/city/visual-references.md) mevcut OSM izlerini kullanıyor. Model dosyalarına başlangıçta erişilir. 630 m dışında iki sahne de gizlenir. 175 m içinde metal, korkuluk camı ve bitki ayrıntıları, 115 m içinde opak yüzeylerin gölgeleri, 65 m içinde yaprak dokulu dallar görünür. Giydirme camlarda araç kamerasının çevre haritası paylaşılır. Bina bazında ayrı bir yansıma çekimi yapılmadığı için özellikle yandan ve uzaktan bakıldığında yansıma yaklaşık kalır. Sıva aşınması, şeritlerden gelen ışık ve yeşil bitki aydınlatması yüzey gölgelendiricisinde hesaplanır.

Genel dükkânların sekiz işlevine ait dörder düzen, ortak vitrin atlasından gelir. Duvar, tavan, tezgâh ve mobilyalar görüş açısına göre farklı miktarlarda kayar. Pencere ve vitrinlerin ardı girilebilir bir oyun mekânı olarak tasarlanmadı.

### Varış denemesi

Chrome, WebGL 2, Apple M4, 16 GB, 1440 × 810, otomatik kalite, yağmur sonrası. Çevrimdışı HTML paketinde harita aramasından ışınlanıldı. Araç dururken 2,1 saniye beklendi, sonraki iki saniyede tarayıcının çizim çağrıları sayıldı. Çizim ve üçgen sütunları tek karedeki tüm geçişleri içerir. Bunlar donanımlar arası performans hedefi olarak kullanılmamalı.

| Hedef | Varış yolu | FPS | Çizim çağrısı | Üçgen |
| --- | --- | ---: | ---: | ---: |
| Koç Otel | 104. Sokak | 60 | 606 | 3.822.629 |
| Filizfidanoğlu Merkez Ofis | Doğu Karadeniz Cd. | 54 | 515 | 3.203.294 |
| Little Caesars | Doğu Karadeniz Cd. | 54 | 507 | 2.915.966 |

Takip kamerası bu üç noktada cepheye döner. Gaz ve fren girdisiyle yaklaşık yarım saniyede normal görüşe döner. Otel için karşıdaki ağacın kamerayı kapatmadığı yol noktası, ofis için adresteki cadde seçildi. İşaretçilerin konumları değiştirilmedi.
