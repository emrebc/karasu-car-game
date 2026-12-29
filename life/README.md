# Yalı Mahallesi’nde yayalar

[Oyunu aç](../play/Karasu-Kiyi.html) · [Oyun içi çekimi izle](../play/Yali-Yasam/Sokakta.mp4) · [Çevrimdışı paket](../play/Yali-Kiyi.zip)

Kıyı sürümünde sürücü başlangıçta Doğu Karadeniz Caddesi üzerindedir. İlk yakın geçiş, başlangıç noktasının yaklaşık 33 m doğusunda, karşı taşıt yolunda yer alır. 184. Sokak bağlantısı ve 66 Evler çevresi de aynı sistemi kullanır. Haritadan konum değiştirildiğinde eski konumdaki yaya ve trafik kararları temizlenir.

## Sürüş

- Yaya kaldırımda durur ve iki yöne bakar. Araç duramayacak kadar yakınsa yola adım atmaz. Trafik kendi şeridinde yavaşlar. Bir araç yol verirken komşu şeritten gelen araç bağımsız değerlendirilir.
- Geçişi kapatan bir araç olursa yaya bekler, gerekirse geri döner. Geçide sonradan giren aracı algıladığında hızlanabilir. Bir sürücü yol verirse selam verebilir.
- Oyuncunun gaz ve fren kontrolü sürücüde kalır. Yayalar aracın yönünü, yan kaymasını, genişliğini ve geçide varış süresini değerlendirir. Geçide çıkmış bir yaya tehlike algılarsa kaldırıma döner veya karşıya hızlanır. Geri manevrada arka tampon hesaba katılır.
- Bazı kişiler tek yürür, bazıları karşılaşıp sırayla konuşur veya yan yana yürür. Telefon, gözlük, şapka, çanta ve şemsiye kullanımı karaktere ve koşullara bağlıdır. Yağmurda açık banklar boşalır. Gece kaldırım nüfusu azalır.

Kişiler ve davranışlar kurgusaldır. [87 geçitten](routes/README.md) beşi OSM düğümüyle eşleşir. Diğerleri sahnedeki tahmini işaretlere dayanır. Gerçek yaya sayıları, kalıcı hane ilişkileri ve birebir insan kimlikleri modellenmedi. On iki yetişkin, dört çocuk modeli ve 24 hareket klibi yeniden kullanılır. Ortak doku 4096 × 4096 pikseldir. Saç ve kumaş hareketi yaklaşık hesaplanır.

## Günlük yaşam

Kaldırımlardaki 209 rotada bir yetişkin ve çocuk birlikte yürür. Geniş yerde yan yana ilerlerler. Dar yerde sıraya girerler. Molada konuşabilir, birbirlerine dönebilirler. 173 rotada bir kişi köpek gezdirir. Köpek durup çevreyi koklarken sahibi bekler. 185 rotada gündelik işlere çıkanlar vardır. Bazı dönüşlerde çanta taşırlar.

[Sahil şeritlerinde](coastal/README.md) toplam 7,64 km boyunca 48 bisiklet ve 59 koşu rotası ayrıldı. Bunlar oyun yüzeyi üzerinden hesaplanan rotalardır. Sahada doğrulanmış bisiklet yolları olarak yorumlanmamalıdır. Bisikletin tekeri ve pedalı yol aldığı mesafeye göre döner. Bisikletli durunca sağ ayağını yere indirir. Engellerde önce yavaşlar.

Rota sayıları aynı anda görünen kişi sayısını göstermez. Gündüz 08.00–19.00 ve gece 20.00–06.00 aralığı kendi içinde döner. Sürüşte 90 saniye bir oyun saatidir. Seçtiğin gökyüzü değişmez. Tempo, mola ve dışarı çıkanların oranı saate göre değişir. Okul, alışveriş ve eve dönüş gibi amaçlar yerel yürüyüşlere atanır. Kişiler gerçek ev veya okul adreslerini takip etmez.

[Quaternius hayvanları](https://poly.pizza/bundle/Animated-Animal-Pack-ILAPXeUYiS) arasından iki köpek modeli seçildi. Yürüme, dinlenme, başını eğme ve koşu hareketleri oyun için yeniden örneklendi. Tasma el ile boyun arasında hareket eder. [Araç çarpışmalarının sesleri](../src/impacts/README.md) ayrı bir sistemdir.

## Kaynak seçimi

22–27 Aralık 2026 tarihli X paylaşımlarında [Felix Rieseberg](https://x.com/felixrieseberg/status/2135253310651175345), [Shreyans Bhansali](https://x.com/shreyans___/status/2135523041027522723) ve [Dan Greenheck](https://x.com/dangreenheck/status/2135442553726210266) tarafından kullanılan [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) hazır iskeletler, giysili karakterler, hareketler ve MIT lisansı nedeniyle seçildi. [Karakterlerin üretimi](people/README.md) ve [atıfları](people/NOTICE.txt) ayrı tutulur.

[Monetrix’in gezinme önerisi](https://x.com/Monetrix1/status/2136990455279579582) doğrultusunda [Recast Navigation](https://github.com/recastnavigation/recastnavigation) ve [recast-navigation-js](https://github.com/isaac-mason/recast-navigation-js) gerçek kaldırım üçgenleri üstünde yol bulmak için kullanıldı. [MakeHuman ve MPFB önerisi](https://x.com/melfoy_work/status/2136215206598672888) incelendi. Bu paketteki gövdeler Rocketbox’tan gelir.

## Çalışma biçimi

Recast ve Detour çevrimdışı çalışır. Hazırlanan koridorlar kaldırım sınırları, bina, bitki, yol eşyası ve diğer yayalara ayrılan alanlara göre süzülür. Oyun açıldığında sahneyle ikinci bir denetim yapılır. Bu kesitte 1.564 kaldırım rotasının 1.053’ü uzatılabildi. 40 yolda yan yana yürüyüşe uygun ikinci şerit var. Ayrıca 30 refüjde taş kaplı bekleme cebi oluşturuldu.

Yakın grupların kararları araçlarla birlikte 120 Hz ilerler. Uzaktaki grupların durumu uyutulur. En yakın kişiler önceliklidir. Gövdeler tek ortak malzeme ve üç ayrıntı düzeyi kullanır. Adım fazı yürünmüş mesafeye bağlıdır. [Model testi](people/check.mjs) 60 kişiyle işlemcide poz ve geometri hazırlama süresini ölçer. Tam oyun FPS testi farklıdır.

## Yeniden üretim ve kontrol

Hazır karakter ve rota verisi depodadır. Kıyı sürümünde [Atlas harita kesiti](../atlas/README.md) ve önceki sahne bağımlılıkları kullanılır. Önce oyun oluşturulur. Paketleme ayrıca mevcut Kıyı galerisi ile Yalı Saha arşivini kullanır.

```sh
npm run coast
npm run verify:coast
npm run verify:life
node life/frame-check.mjs
npm run life:film
npm run verify:impacts
npm run coast:package
```

`verify:life` her geçitte tek yayayı yoğun araç trafiğiyle dener. Açık ve yağışlı koşullar rota numarasına göre dağılır. Her deneme geçiş tamamlandıktan bir saniye sonra veya 60 saniye sonunda biter. Ölçülen açıklık, araç eksenleri boyunca dikdörtgen gövde sınırından yaya merkezine en büyük eksen farkıdır. Bekleme anları ve kapalı geçitten dönüşler de hesaba katılır. Tüm olası sürücü manevralarını garanti etmez.

Yeni bir harita kesitinde önce `npm ci --prefix life/navigation --ignore-scripts`, ardından `npm run life:paths` çalıştırılır. Son aşama Chrome üzerinden gerçek sahnedeki engelleri alır. Yürüyüş ağını yeniden oluşturmak için oyun çalışırken dışarıya istek gönderilmez.

`life:film` Kıyı sürümünü ayrı, geçici bir kamerayla oluşturur. Kareler 120 Hz simülasyondan her beş adımda bir alınır. Video 24 kare/sn, 1280 × 720, sessizdir. Bu sabit zamanlı kayıt bir performans ölçümü değildir.

## Yerel performans denemesi

`node life/frame-check.mjs` çevrimdışı HTML dosyasını Chrome’da 1440 × 810 görünümle açar. Açık havada otomatik kalite ile Doğu Karadeniz Caddesi’nde 86,12 m süren örnek sürüşte 4,81 saniyede 235 kare sayıldı. Bu koşuda ortalama 48,9 FPS, yüzde 95’lik kare süresi 33,4 ms ve yakın çevredeki kişi sayısı 19–29 oldu. İç çözünürlük katsayısı 1’den 0,915’e indi. Tarayıcı yükü, hava, araç ve kamera açıları sonucu değiştirebilir.

Ayrı bir testte 1280 × 720 pencere ve sabit Yüksek ayarı kullanıldı. Başlangıç noktasında 40 kare ısınmanın ardından 120 karede açık havada 17,2 FPS ve yağmurda 19,7 FPS ölçüldü. Bu testte araç hareketsizdi. Her iki ölçüm de tek makineye ait kısa örneklerdir. Sürüş için Otomatik ayarı önerilir.
