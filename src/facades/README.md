# Yalı’da cephe derinliği

[Yakın çekim videosu](../../play/Yali-Yasam/Cepheler.mp4) 66 Evler avlusunda başlar. İkinci çekimde yan söve camın bir bölümünü örter. Üçüncü çekimde girişe doğru bakarken merdivenin ve posta kutularının kapı koluna göre yer değiştirdiği görülebilir. Son iki çekim Doğu Karadeniz Caddesi ile gece yağmurda 66 Evler’i gösterir.

## Model

- Yakın ayrıntı düzeyinde ana duvar ve üzerindeki kaplama, her pencere ve giriş boşluğunun çevresinde ayrı yüzeylere bölünür. Kesilen parçalar aynı doku koordinatlarını paylaşır. Bu sayede duvar boyunca tuğla ve derz sıraları devam eder.
- Pencere camı yerel duvar düzleminden 15,5–22,8 cm, apartman giriş camı 39–59 cm içeridedir. Söve, kasa, kanat, kol, eşik ve eğimli denizlikler katı yüzeylerdir. Bazı üst kat kanatları aralık durur. Yeni görünüm yakın konut cephelerinde, uygun vitrinlerde ve 66 Evler’in iki sırasında kullanılır. Atölyeler, özel dükkânlar ve bazı garaj kapıları kendi tasarımlarını korur.
- Bina oturumları ve giriş yerleri korunur. Derinlik, renk, kanat açısı, iç mekân ve aydınlatma görsel tahmindir. İçeride yürünemez. Merdiven, antre, perdeler ve odalar bakış açısına göre cam üzerinde hesaplanır. Sürüş ve çarpışma sınırları değişmez.
- Ayrıntı, aracın konumuna göre yüklenen mevcut şehir hücreleriyle açılır. Uzaktaki cepheler daha az yüzey kullanır. Yakın geometri mevcut duvar ve cam gruplarına yazılır. Ek ağ isteği yoktur.

## Kod ve lisanslar

- [X’teki bina örneği](https://x.com/XtraAi/status/2118404134273704369) üzerinden incelenen [BuildingGeneratorThreeJS](https://github.com/achrefelouafi/BuildingGeneratorThreeJS/tree/74cb71b0db1efa894a9763fba3ae67ca8ea54547) deposunun `src/rng.ts` işlevleri ile `src/generator.ts` dosyasındaki `windowCellContent` kanat yerleştirmesi, [casements.ts](casements.ts) içinde uyarlandı. [MIT lisansı](BuildingGeneratorThreeJS-LICENSE.txt) pakete eklenir. Binaya ve pencereye bağlı değerler her yüklemede aynı kalır. Açılma açısı duvar kalınlığına göre sınırlanır. Depodaki bina modelleri kullanılmadı.
- [Geliştiricinin paylaşımında](https://x.com/codedgar_dev/status/2067680201845231976) gösterilen [three-fenestra](https://github.com/codedgar/three-fenestra) Kıyı sürümünde zaten kullanılan oda ve perde kaynağıdır. [Cam gölgelendiricisi](../../pilot184/windows.ts) artık pencere başına oda derinliğini değiştirir ve perdeyi daha yakında tutar. Gerçek kasanın üstüne ikinci bir çerçeve çizilmez.
- [Duvar, söve ve kapı geometrisi](openings.ts) ve [girişteki merdiven izdüşümü](../window-depth.ts) bu oyun için yazıldı.

## Yeniden üretme

`npm test` kesilen yüzeyleri, doku hizasını, kanat açılarını ve iki sıranın giriş sayılarını denetler. `npm run coast` ve `npm run verify:coast` ile Kıyı sürümünü üretip doğrula. `npm run coast:facades` yerel Chrome ve FFmpeg ile oyundan beş çekim alır. Kayıt 120 Hz simülasyonda her beş adımda bir kare alır. Videonun 24 kare/sn olması canlı sürüş hızını ölçmez. Mevcut galeri ve saha dosyalarıyla `npm run coast:package` çalıştırıldığında video başlatıcıdan ve çevrimdışı paketten açılır.
