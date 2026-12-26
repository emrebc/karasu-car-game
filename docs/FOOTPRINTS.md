# Karasu Yalı • Yer ve bina eşleştirmeleri

26 Aralık 2026 tarihinde 287 kayıt tek tek kimlik, adres, geometrik konum ve olası tekrar açısından tarandı. [Denetim tablosunda](footprint-audit.json) her kaynak kimliği bir kez yer alıyor. Tablodaki 40 kaydın ayrıca doğrudan bir inceleme bağlantısı var. Her yer için bağımsız saha ziyareti veya cephe fotoğrafı bulunmadı.

**Oyun 45 yer adını 41 farklı yapıyla eşleştiriyor.** [Yeni eşleştirmeler](../src/map/confirmed-links.json) 20 adı 17 yapıya bağlıyor. Yedi okul, iki cami ve on bir işletme bu grupta. Gazi ve Şehit Ferhat Sözer yerleşkelerindeki ilkokul ile ortaokul ortak bina kullanıyor. KarPet ve Diamond Yapı aynı binada yer alıyor. İsmail Sivişoğlu için seçilen yapının eski Ma2e kaydı da var. Bunlar tek bir tabelada birleştirilmedi.

## Kaynaklar ve sınırlar

[Oyunun kesitindeki](../public/world/yali.json) 2.481 yapıdan [kıyı düzenlemesi](../src/promenade.json) ile dışarıda kalan 76 iz ayrıldı. [184. Sokak ekindeki](66-EVLER.md) beş yapı ile toplam 2.410 geçerli oyun poligonu ve 495 yol parçası üzerinden ölçüm yapıldı. Mesafeler yerel metre cinsinden, iki boyutlu. Yapı içindeki bir işaretin poligona uzaklığı sıfırdır. Ondalık basamaklar hesap hassasiyetini gösterir. GPS veya kadastro doğruluğu anlamına gelmez.

- 59 [OpenStreetMap](https://www.openstreetmap.org/copyright) işareti 25 Aralık 2026 arşivindeki tür, kimlik ve konumla karşılaştırıldı. Bunların 12'si doğrudan bina, 16'sı tek bina izinin içinde bulunan düğümlerdi.
- 224 [Overture Places](https://docs.overturemaps.org/guides/places/) işareti 2026-12-16.0 sürümündeki 981 satırlık bölgesel Parquet kesitinden kimlik, konum ve katkıda bulunan veri kümeleriyle kontrol edildi. 223 satırın faaliyet durumu boş. Tek açık durum kaydı Shell. Boş alan, işletmenin açık veya kapalı olduğunu göstermiyor. Sağlayıcı puanı konum hassasiyeti olarak kullanılmadı.
- [İlk araştırmadaki](YALI-RESEARCH.md) üç MEB ve bir TÜRÇEV kaydı dahil edildi. Bina izleri OSM ve Microsoft kaynaklı. [Atıflar ve veri lisansları](../public/world/ATTRIBUTION.txt) aynı şekilde geçerli.
- 192 noktada kısmi veya tam adres var. Sokak adı 186, dış kapı bilgisi 155 kayıtta ayrıştırılabildi. Aynı adlı yol ekseni 151 kayıtta 85 metre içinde, 10 kayıtta daha uzakta kaldı. 25 kaydın yol adı oyun kesitinde bulunmuyor. Yol adlarının eksikliği ve yerleşke büyüklüğü nedeniyle bu test tek başına ret gerekçesi değil.
- [SATSO firma dizinindeki](../src/map/yali-registry.json) 64 kayıtla yol ve dış kapı karşılaştırması yapıldı. 13 noktada ortak adres bulundu. Birden fazla firmanın aynı binada kayıtlı olabildiği göz önünde tutuldu. Örneğin Batı Karadeniz 244/1 eşleşmesi, liman adresini paylaşan akaryakıt noktası ile denizcilik firmasını aynı işletme yapmaz.
- 79 işaret bir poligon içinde veya sınırında. 107 işaretin 15 metre çevresinde birden çok bina var. Yalnız yakınlık veya içerme üzerinden yeni bir tabela oluşturulmadı.

## Sonuçlar

| Denetim sınıfı | Adet | Yorum |
| --- | ---: | --- |
| `osm-footprint` | 12 | Doğrudan yapı kimliği |
| `osm-node` | 16 | Mevcut düğüm eşleşmesi. Üçü güncel kullanımda devre dışı |
| `reviewed` | 20 | İsim, kurum veya işletme adresi, plan ve konum birlikte incelendi |
| `candidate` | 126 | 23 işaret içeride veya sınırda, 103 işaret 15 metre yakınında. Ek kanıt gerekli |
| `area-or-point` | 58 | Park, plaj, site, depo bölgesi ve benzeri alanlar veya bağımsız noktalar |
| `conflict` | 12 | Farklı konum, şube, adres veya faaliyet işareti nedeniyle beklemede |
| `unresolved` | 43 | Yeterli konum kanıtı yok |

[Oyun katmanı](../src/map/survey.ts) üç eski eşleşmeyi kullanmıyor. [İlkay Eczanesi](https://www.eczaneler.gen.tr/eczane/sakarya-karasu-ilkay-eczanesi) için adres değişikliği, [Eminoğulları](https://restaurantguru.com/Erzurum-Cag-Kebabi-Karasu) için kapanış bildirimi ve [Özpaş](https://www.ozpasmarket.com/ozpas-supermarket-karasu) için şube uyuşmazlığı görüldü. Bu üçü denetim tablosunda önceki kaynak kimlikleri ve uyarılarıyla saklandı.

## Yeni bina bağlarının dayanakları

Her bağlantı bina düzeyinde bir değerlendirmedir. Dış kapı, vitrin sırası, cephenin güncel biçimi ve işletmenin faaliyeti ayrıca kontrol edilmelidir. Pozitif bina kimlikleri OSM yollarına, negatifler Microsoft yapı satırlarına karşılık gelir. Aşağıdaki uzaklık, oyun işaretinin seçilen yapı poligonuna mesafesidir.

| Kurum veya işletme | Bina | Uzaklık | Gerekçe |
| --- | ---: | ---: | --- |
| [Çarşı Tekel Shop 2](https://com.com.tr/sakarya/karasu/tutuncu) | -33482 | 0,27 m | OSM işareti cepheden 27 cm uzakta. Adres dizini ve Foursquare Doğu Karadeniz 92 veriyor. 96 ve 98'in hemen batısındaki ilk cephe. Yol üzerindeki tekrar bağlanmadı. |
| [Karasu Atatürk Anadolu Lisesi](https://kaal54.meb.k12.tr/tema/iletisim.php) | -15336 | 0,00 m | Ankara 52 adresi ve MEB işaretiyle eşleşen 1.443 m² ana yapı. OSM okul alanı 263649278 içindeki diğer iz 36 m². |
| [Yalı İlkokulu](https://yaliilkokulu.meb.k12.tr/tema/iletisim.php) | -46365 | 0,00 m | 180. Sokak 4 adresi MEB ile aynı. OSM 279627952 okul alanında tek yapı, alan merkezi de iz içinde. |
| [Şehit Ferhat Sözer İlkokulu](https://sehitferhatsozerilkokulu.meb.k12.tr/tema/iletisim.php) | 997240217 | 5,19 m | Sahil 25 adresli 992697909 yerleşkesinde okul türü taşıyan tek yapı. Ortak ana bina eşleşmesi, giriş belirsiz. |
| [KarPet Veteriner Kliniği](https://rksworld.com/firma/sakarya/karasu/karpet-veteriner-klinigi) | 997960305 | 0,00 m | Plaj 65/A Demirali Ekşioğlu Sitesi işareti yapı içinde. Aynı adresin 65B bölümünde ikinci işletme kaydı var. Diğer izler 51 m ötede. |
| [Mevlana Cami](https://www.nerede360.com/firma-mevlana-cami-245803) | 992697888 | 20,05 m | OSM cami türü ile örtüşen tek yerel iz. İstanbul 112 dizin işareti bu izden 6 m, Overture işareti 20 m uzakta. Sokak adresleri farklı. |
| [Köfteci Serdar](https://tr.restaurantguru.com/Kofteci-Serdar-Karasu) | 998097085 | 0,00 m | Plaj 75 restoran kaydı. Overture noktası 6,4 m içeride, restoran dizininin noktası aynı yapının 6,3 m batısında. Bina Plaj cephesinde. |
| [Gazi Ortaokulu](https://karasugaziortaokulu.meb.k12.tr/tema/iletisim.php) | -42291 | 1,41 m | Işık Sitesi yanındaki 612 m² yapı. MEB ve Overture işaretleri aynı izin kenarına 0,5 ve 1,4 m uzaklıkta. İkinci aday 57 m uzakta. |
| [Lassa](https://www.otopratik.com.tr/otopratik-eyupoglu-ticaret-oto-servis) | 997646809 | 0,00 m | İstanbul 62 Sanayi Yolu üzerinde Eyüpoğlu bayisi. Overture noktası tek yapı içinde ve diğer izler 35 m ötede. Tabelanın güncel markası teyitsiz. |
| [Osman Usta Akçaabat Köfte Salonu](https://yandex.com.tr/maps/104757/karasu/house/Z0kYcA5iTUYEQFprfX1xd3tlYQ%3D%3D/) | 991632030 | 0,00 m | Plaj 103B adres dizini işletmeyi aynı numarada gösteriyor. İşaret yapı içinde, 101 numaralı komşu yapı güneyde. |
| [Hamide Baş Cami](https://www.nerede360.com/firma-hamide-bas-cami-245749) | 991629370 | 31,46 m | 234. Sokak 96 işareti OSM cami izinin kenarından 0,7 m uzakta. Overture noktasına daha yakın konut elendi. |
| [Hilal Can Veteriner Kliniği](https://veterinex.com/en/clinic/hilal-can-veteriner-klinigi-veteriner-hekim-gencer-gulden) | -25094 | 0,56 m | Barbaros 23/A adresi ve veteriner dizini noktası aynı yapıyı gösteriyor. Dizin işareti iz içinde, Overture noktası kenardan 0,6 m uzakta. |
| [Kanatçım](https://yandex.com.tr/maps/org/kanatcim/233000747780/) | 991632029 | 0,00 m | Foursquare işareti Plaj 103B'nin hemen güneyindeki iz içinde. Adresler Plaj 101 üzerinde uyuşuyor. B ve D farkı nedeniyle bölüm bilinmiyor. |
| [Şehit Ferhat Sözer Ortaokulu](https://sfsortaokulu.meb.k12.tr/tema/iletisim.php) | 997240217 | 8,41 m | MEB işareti OSM okul izinin içinde. Sahil 25 aynı yerleşkedeki ilkokulla ortak adres. |
| [A101 Yalı Mahallesi](https://ticaret.satso.org.tr/firma/36678/yeni-magazacilik-anonim-sirketi-yali-mahallesi-karasu-sakarya-subesi.aspx) | 997240216 | 0,00 m | SATSO ve şube kaydında Sahil 44AC. AllThePlaces işareti sahil cephesindeki tek izin içinde. Şube dizininde mahalle farklı, giriş bilinmiyor. |
| [A101 Pazar Yeri](https://enyakinsubesi.com/a101/sakarya/pazar-yeri) | 997651840 | 0,00 m | Fevzi Paşa 61 şube işareti tek izin 4 m içinde. Aynı numara banka şube listesinde de var. Oyun yolunun adı kayıtsız. |
| [İsmail Sivişoğlu İnşaat](https://www.ismailsivisoglu.com/iletisim) | 1308588668 | 0,00 m | Şirket adresi 96/A. Overture işareti 98/A ile kayıtlı yapının hemen batısındaki Doğu Karadeniz cepheli iz içinde. Ma2e ile ortak yapı, dükkân sırası bilinmiyor. |
| [Diamond Yapı](https://ticaret.satso.org.tr/firma/32497/karasu-diamond-yapi-insaat-turizm-sanayi-ve-ticaret-limited-sirketi.aspx) | 997960305 | 1,62 m | SATSO Demirali Ekşioğlu Sitesi Plaj 65B. 65/A ile aynı bina önünde, Overture işareti izden 1,6 m uzakta. Ayrı dükkân. |
| [Gazi İlkokulu](https://karasugazi.meb.k12.tr/tema/iletisim.php) | -42291 | 23,75 m | İki okul Işık Sitesi'ndeki aynı yerleşkeyi kullanıyor. Ortaokulun MEB noktası ana izin kenarında. İlkokulun işareti 24 m batıda, kapı teyitsiz. |
| [Karasu Zübeyde Hanım Anaokulu](https://karasuzubeydehanim.meb.k12.tr/tema/iletisim.php) | -46723 | 0,00 m | MEB iletişim sayfasındaki 153. Sokak 5 işareti tek yapının 9,5 m içinde. Diğer tabanlar en az 13 m uzakta. |

[A101 mağaza listesi](https://www.denizbank.com/_files/a101-liste.pdf#page=85), [Lassa bayileri](https://www.lassa.com.tr/bayi-bulucu/sakarya-karasu-lastik-bayileri), [Eyüpoğlu işletme dizini](https://yandex.com.tr/maps/org/lassa_eyupoglu/204288521867/) ve [Filizfidanoğlu merkez ofisinin 98/A adresi](https://www.filizfidanoglu.com/iletisim) ikinci kontrol kaynakları arasında. Şehit Ferhat Sözer İlkokulunun MEB işareti binadan 32 m uzakta. Bu seçim, aynı 25 numaralı yerleşke içindeki okul türü, ana kütle ve ortaokul işaretiyle desteklendi.

## Tekrarlar ve belirsizlikler

Altı olası tekrar çifti kaydedildi. Aynı ada ve birbirine yakın noktalara sahip İnci Evler blokları ayrı bina kimlikleri taşıyor. Çarşı Tekel Shop 2 için ikinci işaret yolun ortasına düştüğünden yalnız OSM işareti kullanılıyor. Petrol Ofisi, McDonald's, Burger King ve Tavuk Dünyası çiftleri otomatik birleştirilmedi.

[Markanın Burger King şubesi sayfası](https://www.burgerking.com.tr/restoranlar-subeler/sakarya/karasu/sakarya-karasu) 112 A2 Blok/8 veriyor. Aynı sayfadaki yapılandırılmış harita işareti iki yerel konumdan yaklaşık 89–92 m uzakta. OSM ve Overture işaretleri birbirine yakın olsa da hangi blok olduğu belirsiz. [MESEM](https://karasumesem.meb.k12.tr/tema/iletisim.php) işareti ise Sanayi Camii işaretinin de yakınındaki bir yapıda. İkisine de yeni bina bağı eklenmedi.

## Tekrar çalıştırma

Proje kökünde aşağıdaki komut mevcut dosyaları değiştirmeden iki çıktıyı denetler.

```sh
.venv/bin/python tools/gis/footprint-audit.py --check
```

İlk araştırmadaki Parquet kesiti varsa `--parquet dosya.parquet` ekleyerek 224 kaydı doğrudan ham veriyle de sınayabilirsin. `--check` olmadan çalıştırmak JSON çıktılarını yeniler. İşaretlerin kaynağı ve sayısal sınırlar değişince inceleme kararları gözden geçirilmelidir.

`source` değişmeyen kayıt kimliğidir. `buildingId` temel ve incelenen bağları, `usableBuildingId` güncel oyun kararını gösterir. `nearestId`, `insideId` ve `candidateId` geometri gözlemleridir. Tek başlarına bağlantı yetkisi vermezler. `reviewURL` ek inceleme sayfasını, `reviewPinOffsetM` varsa o sayfadaki işaret ile oyun noktası farkını, `reviewPinToFootprintM` ise bu ek işaretin yapıya uzaklığını gösterir. `satsoAddressIds` portal kimlikleri [firma dosyasındaki](../src/map/yali-registry.json) kaynak adreslerinde bulunabilir.
