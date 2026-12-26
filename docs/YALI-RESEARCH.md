# Karasu Yalı Mahallesi • Adlar ve konumlar

26 Aralık 2026 taramasında iki farklı liste oluşturuldu. [SATSO dizininde](../src/map/yali-registry.json) her satır bir firma veya şube sayfasına gidiyor. [Yer listesinde](../src/map/yali-research.json) her satır haritada aranabilen bir nokta. Aynı işletme iki listede de geçebilir. Bir kurumun tescilli adı, cephe yazısı ve fiilî faaliyeti farklı kanıtlar gerektiriyor.

| Veri | Kayıt | Kullanım |
| --- | ---: | --- |
| [Mevcut dünya kesiti](../public/world/yali.json) | 268 | OSM ve Overture kayıtları, eski sürümdeki olası tekrarlar dahil |
| [SATSO Ticaret Portalı](https://ticaret.satso.org.tr/) | 64 | Koordinatsız unvan ve adres araması |
| [Overture Places](https://docs.overturemaps.org/guides/places/) ek seçkisi | 15 | Yaklaşık konum |
| MEB okul sayfaları ve TÜRÇEV | 4 | Kurumların yayımladığı yaklaşık konum |

Harita 287 yer kaydına ulaşır. Ham ek listede tüm noktalarda `approximate: true` kullanıldı. [İkinci incelemede](FOOTPRINTS.md) doğrulanan bağlar oyuna yükleme sırasında ekleniyor. 64 firma kaydını bu toplama eklemek yanıltıcı olur.

## SATSO kaydını nasıl yorumlamalı?

Firma sayfaları cadde, mahalle, sektör ve şirket adlarıyla arandı. Açılabilen 69 adres satırından Kocaali ve Serdivan'daki iki kayıt ile yalnızca kişi adı taşıyan üç satır çıkarıldı. Kurum sayfasında adresi Yalı Mahallesi, Karasu olarak belirtilen 64 ayrı portal kimliği kaldı. Bu örneklem ilçenin tüm ticaret sicilini, belediyenin ruhsat listesini veya bugün açık olan dükkânların tamamını kapsamıyor. Oda kayıtlarındaki şirket türleri A.Ş. ve Ltd. Şti. olarak kısaltıldı. Adresler sokak ve dış kapı düzeyine indirildi. İletişim bilgileri ve şahsi irtibat verileri alınmadı.

| Adres grubu | Firma ve şube kayıtları |
| --- | ---: |
| Doğu Karadeniz Caddesi | 13 |
| Batı Karadeniz Caddesi | 12 |
| Plaj Caddesi | 10 |
| İstanbul Caddesi | 9 |
| Sahil Caddesi | 4 |
| Ankara Caddesi | 3 |
| Piri Reis, Vatan ve Üniversite caddeleri | 3 |
| Numaralı sokaklar | 10 |

Örneğin [Migros Karasu Liman MJet](https://ticaret.satso.org.tr/firma/19583/migros-ticaret-anonim-sirketi-karasu-liman-mjet-subesi.aspx) için Batı Karadeniz 51, [Şok](https://ticaret.satso.org.tr/firma/17414/sok-marketler-ticaret-anonim-sirketi-sakarya-karasu-plaj-caddesi-sok-satis-magazasi.aspx) için Plaj 112 ve [Koçtaş](https://ticaret.satso.org.tr/firma/28398/koctas-yapi-marketleri-ticaret-anonim-sirketi-sakarya-karasu-subesi.aspx) için Plaj 116B, mevcut oyun kayıtlarıyla uyuşuyor. Yeni işaretçi eklenmedi. Plaj 137A ve Batı Karadeniz 139 gibi adreslerde birden fazla firma kayıtlı. Aynı adresi paylaşmaları, o binada hepsinin ayrı dükkânı olacağını göstermez.

## Konaklama ve cephe araştırması

[Kültür ve Turizm Bakanlığı sorgu ekranının](https://www.ktb.gov.tr/genel/searchhotelgenel.aspx?lang=tr) yayımladığı tabloda il Sakarya ve ilçe Karasu olarak süzüldü. Yedi satır bulundu. Bakanlığın belirttiği güncelleme gecikmeleri ve mahalle alanının bulunmaması nedeniyle işletmelerin kendi adresleri ayrıca kontrol edildi.

| Bakanlık kaydı | Belge numarası | Yalı için değerlendirme |
| --- | --- | --- |
| Koç Otel | 2022-54-0196 | Basit Konaklama. Durum ve sınıf alanları boş. [Otelin sayfası](https://kocotelkarasu.com/) Yalı, 101. Sokak adresini veriyor. |
| Karasu Riva Otel | 26845 | Belgeli, üç yıldızlı. [Otel](https://www.karasurivaotel.com/iletisim) ve [SATSO](https://ticaret.satso.org.tr/firma/35856/karasu-riva-otelcilik-ticaret-limited-sirketi.aspx) Plaj Caddesi 50/1 üzerinde uyuşuyor. |
| Özcan Konaklama | 25890 | [İşletme](https://hotelozcan.com/) Aziziye Mahallesi yazıyor. Kapsam dışı. |
| Karsu Life | 26285 | [İşletme](https://www.karsulife.com/sayfa/hakkimizda) İncilli Mahallesi yazıyor. Kapsam dışı. |
| Eminoğlu Zümrüt Otel | 2022-54-0198 | Basit Konaklama. Yalı konumu doğrulanamadı. |
| Klas Otel | 2022-54-0430 | Basit Konaklama. Yalı konumu doğrulanamadı. |
| Mehmet Akyurt İnşaat Enerji Yatırım Sağlık Turizm | 2022-54-0363 | Pansiyon kaydı. Yalı konumu doğrulanamadı. |

### Görsel kaynakların konumla ilişkisi

- [Koç Otel galerisi](https://kocotelkarasu.com/galeri.php) ve [OSM bina izi](https://www.openstreetmap.org/way/942466046) birlikte değerlendirilebilir. Otelin sitesinde verilen 41.1096032, 30.6907518 konumu, oyun geometrisinde bu izden yaklaşık 1,1 metre dışarıda. Sekiz metre içinde başka taban yok. Yıldız sayısı teyit edilmedi.
- [Karasu Riva galerisi](https://www.karasurivaotel.com/galeri) ve Plaj 50/1 adresi isim için güçlü kaynak. Sayfadaki harita merkezini binanın girişi kabul etmedik.
- [Filizfidanoğlu](https://www.filizfidanoglu.com/iletisim) ve [SATSO](https://ticaret.satso.org.tr/firma/15623/filizfidanoglu-taahhut-muhendislik-insaat-sanayi-ve-ticaret-limited-sirketi.aspx) Doğu Karadeniz 98/A'da uyuşuyor. Oyunda [merkez ofis](https://www.openstreetmap.org/way/1308588666) ayrı bir bina. Hemen yanındaki [İsmail Sivişoğlu](https://www.ismailsivisoglu.com/iletisim) 96/A'da bulunuyor. İki cephe aynı konumda çizilmemeli.
- [Burger King şube sayfası](https://www.burgerking.com.tr/restoranlar-subeler/sakarya/karasu/sakarya-karasu) Doğu Karadeniz 112 A2 Blok/8 yazıyor. Mevcut iki yakın nokta iki ayrı şube olarak sayılmamalı.
- [Şehit Ferhat Sözer Ortaokulu okul görselleri](https://sfsortaokulu.meb.k12.tr/tema/dosyadetay.php?KATEGORINO=503538&git=1), [ilkokul adresi](https://sehitferhatsozerilkokulu.meb.k12.tr/tema/iletisim.php) ve [ortaokul adresi](https://sfsortaokulu.meb.k12.tr/tema/iletisim.php) aynı kampüsün denetiminde kullanılabilir. İki kurumun da adresi Sahil 25.
- [Ekşioğlu City proje görüntüleri](https://www.eksioglukarasuevleri.com/projeler/eksioglu-city) ve [Sahil Park Halk Plajı görselleri](https://www.mavibayrak.org.tr/turkiye/plaj.aspx?plaj_refno=2119) çevre için ek referanslar. Proje görsellerinin tamamı çekilmiş fotoğraf olarak doğrulanmadı.

Bu listede bağlantılar araştırma amacıyla verildi. Kaynak fotoğrafları, logoları veya panoramaları bu veri katmanına kopyalamadık. Bir fotoğrafın açık web'de bulunması, oyun dokusu olarak yeniden dağıtılabileceğini göstermez.

## Yeni harita noktalarının kanıtları

[Overture 2026-12-16.0](https://docs.overturemaps.org/attribution/) kesiti, projenin [places.py](../tools/gis/places.py) sorgusundaki batı 30,66, güney 41,096, doğu 30,718, kuzey 41,127 kutusundan alındı. 981 adaydan mahalle içinde olanlar seçildi. Mevcut kimlikler, kapalı olarak işaretlenmiş yerler ve isimsizler elenince 519 aday kaldı. Adres, yakın yol, aynı adlı eski noktalar ve ikinci kaynaklar üzerinden elle seçilen 15 kayıt aşağıda. Sağlayıcı puanı konum hassasiyetini ölçmez. Kaynak kimlikleri JSON'da saklanıyor.

| Yeni adlar | Dayanak ve belirsizlik |
| --- | --- |
| A101 Papatya, Plaj, Pazar Yeri ve Yalı Mahallesi | Overture marka alanı ve [Papatya](https://enyakinsubesi.com/a101/sakarya/papatya), [Plaj](https://enyakinsubesi.com/a101/sakarya/plaj), [Pazar Yeri](https://enyakinsubesi.com/a101/sakarya/pazar-yeri), [Yalı](https://enyakinsubesi.com/a101/sakarya/yali-mahallesi) şube dizini kayıtları. Yalı şubesinde serbest adres Kabakoz diyor. Nokta Yalı poligonunda ve [SATSO](https://ticaret.satso.org.tr/firma/36678/yeni-magazacilik-anonim-sirketi-yali-mahallesi-karasu-sakarya-subesi.aspx) Sahil 44AC için Yalı diyor. İki eski A101 noktasının yakınındaki iki başka aday elendi. |
| Türkiye İş Bankası Karasu Sahil ATM | AllThePlaces banka ve ATM alanı. Kapı girişini temsil etmiyor. |
| Karasu Teras Kebap | [Yerel yayın](https://www.sakaryamedya.com.tr/karasu-teras-kebap-lezzetin-adresi/24777/) ve [adres dizini](https://rksworld.com/firma/sakarya/karasu/karasu-teras-kebap). Overture noktası 101. Sokak ekseninden 15 m uzakta. |
| Sahil Tattoo | [Dizin](https://www.alrandevu.com/isletme/sahil-tattoo-sakarya) ve Overture, Plaj 137/3. |
| Hanefi Yapı | [İşletme dizini](https://esnafatlasi.com/firma/hanefi-yapi) ve Overture. Sahil 100/A, Papatya ile ortak adres görünüyor. Faaliyetin aynı dönemde sürdüğü belirsiz. |
| İsmail Sivişoğlu İnşaat | [Şirket iletişim sayfası](https://www.ismailsivisoglu.com/iletisim), Doğu Karadeniz 96/A. SATSO'da benzer soyadlı farklı şirketler bulunuyor. |
| Başka Beach | [Dizin](https://sagenearby.com/tr/detail/baska-beach) Doğu Karadeniz 86. Mevsimsel işletmenin güncel durumu bilinmiyor. |
| Ekşioğlu City | [Proje sayfası](https://www.eksioglukarasu.com/konut-projeleri/eksioglu-city/) ve Overture'da iki yakın kayıt. Tek nokta bırakıldı. |
| Yataş Bedding Karasu | [Dizin](https://sagenearby.com/tr/detail/yatas-bedding-i-karasu), Plaj 43. Alt kapı bilgisi alınmadı. |
| Yalı Kasap | [Adres kontrolü](https://yandex.com.tr/maps/org/yali_kasap/107411438546/) Plaj 105. Kapı eki farklı. Koordinat Overture'dan. |
| Diamond Yapı | Overture Plaj 65, [SATSO](https://ticaret.satso.org.tr/firma/32497/karasu-diamond-yapi-insaat-turizm-sanayi-ve-ticaret-limited-sirketi.aspx) 65B. Düşük puanlı aday, isim ve numara eşleşmesiyle dahil edildi. |
| Karasu Açık Hava Çarşısı | Foursquare üzerinden Overture'da Doğu Karadeniz Caddesi kaydı. Ticari unvan, güncel faaliyet ve giriş doğrulanmadı. |

Kalan dört nokta kurumların kendi sayfalarındaki harita işaretlerinden alındı. Adresleri [Gazi İlkokulu](https://karasugazi.meb.k12.tr/tema/iletisim.php) için Işık Sitesi arkası, [Karasu Anaokulu](https://karasuanaokulu.meb.k12.tr/tema/iletisim.php) için Barbaros 63, [Zübeyde Hanım Anaokulu](https://karasuzubeydehanim.meb.k12.tr/tema/iletisim.php) için 153. Sokak 5. [TÜRÇEV 2119](https://www.mavibayrak.org.tr/turkiye/plaj.aspx?plaj_refno=2119) Sahil Park Halk Plajı'nı işaretliyor. Plajın eski kaydı ayrı nokta olarak eklenmedi. [32 Evler Plajı](https://www.mavibayrak.org.tr/turkiye/plaj.aspx?plaj_refno=1701) işareti oyun sınırının dışında kaldı.

[Sakarya İl Sağlık Müdürlüğü](https://sakaryaism.saglik.gov.tr/TR%2C31203/aile-sagligi-merk-ve-aile-hek-birimleri.html) 21 Aralık 2026 listesinde Yalı ASM için Sahil 44, Aziziye 2 Nolu ASM için Yalı 234. Sokak 99 yazıyor. Overture'un 173. Sokak yakınındaki sağlık ocağı işareti ilk adresle uyuşmuyor. Her iki kuruma da yeni işaretçi koymadık.

## Teknik doğrulama

Dönüşümde `x = (boylam - 30.69) × 83995` ve `z = (41.11 - enlem) × 111063` kullanıldı. X doğuya, Z güneye metre cinsinden artıyor. [OSM sınırı](https://www.openstreetmap.org/relation/11174169) kullanıldı. 19 noktanın tamamı içeride. En yakın yol ekseni mesafeleri 1,1 ile 75,1 metre arasında. İki sürüş yönüyle 38 denemede de [harita hedefi](../src/map/model.ts) bulunabildi. Dizin aramasında 64 SATSO sayfasının tamamı koordinatsız, 19 yeni yerin tamamı bina bağlantısı olmadan bulundu.

Yeni Overture satırlarının beşi AllThePlaces, sekizi Meta, ikisi Foursquare katkılıdır. Kaynaklar ve lisans metinleri [oyun atıflarında](../public/world/ATTRIBUTION.txt) yer alıyor. SATSO, MEB, TÜRÇEV ve Bakanlık sayfaları canlı kaynaklardır. Liste güncellendiğinde her kaydın adres ve faaliyet durumunu yeniden kontrol etmek gerekir.
