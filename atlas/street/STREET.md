# Yalı’da yaya hareketi ve sokak donatıları

Yürüyüşler güncel insan konumu, yaya sayımı veya belirli bir güzergâhın kaydı değildir. Yaya kıyafetleri, hareket hızı, şapka ve şemsiye dağılımı, bisikletler, oturma bankları ve sepetler görsel tahmindir. Karakterler kaldırımlarda kalır. Bu katman araç fiziğine yeni çarpışma nesneleri eklemez.

## Konumlar

`walks.py` OpenCities ile kurulan sürüş haritasının kaldırım üçgenlerini, sahil yürüyüş yolunu ve geçitleri kullanır. Yaya güzergâhının tamamı, dönüş ve şemsiye payıyla birlikte kaldırımda olmalıdır. Rampa, yaya geçidi, otobüs durağı, mevcut kıyı bankları ve sepetler çevresinde yer ayrılır. Konum seçenekleri `sites.json` içinde tutulur. Sahne kurulurken `placement.ts` aktif binaları, yol kenarlarını, bitki köklerini, mevcut donatıları ve seçilen diğer güzergâhları yeniden kontrol eder. Sayılar sahneye giren engellere göre değişir.

Yeniden üretmek için proje kökünde sürüş verileri oluşturulduktan sonra `.venv/bin/python atlas/street/walks.py` ve `node atlas/street/check.mjs` çalıştırılır. Üretim ve denetim `.local/atlas/world` klasörünü kullanır. Oyun döngüsü yalnızca yüklenmiş yerel içerikle çalışır.

## Kaynak ve lisans

Yaya modeli [Casual Male - Architectural and Mobile Games](https://sketchfab.com/3d-models/caac59c9b30c4c428a3116d3f7ec8748) adlı çalışmadan gelir. Modelin yapımcısı [manoeldarochadeoliveira](https://sketchfab.com/manoeldarochadeoliveira), lisansı [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Projedeki `public/driver.glb` kopyasının doku çözünürlüğü daha önce azaltılmıştır. Bu katmanda orijinal iskelet üzerine yeni yürüyüş, dönüş ve şemsiye tutuş pozları hesaplandı. Giysi tonları ve beden ölçeği değiştirildi. Şapka, şemsiye, bisiklet, park demiri, bank ve sepet modelleri bu proje için kodla oluşturuldu.

[OpenStreetMap katılımcılarının](https://www.openstreetmap.org/copyright) yol verileri [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) kapsamındadır. Mahallede kullanılan diğer konumsal veri kaynakları ana haritanın atıf dosyasında belirtilir.
