# Karasu · Yalı Mahallesi

İletişim ve oyun arayüzü Türkçe. Ürün bir tarayıcıda serbest araç sürüşü deneyimi. Strada sürüş ve görüntü kalitesi için referans. Kendi model ve algoritmalarımızı kullanıyoruz.

## Proje kuralları

- Kaynak harita ölçülerini koru. X doğu, Y yukarı, Z güney. Mesafeler metre, zaman saniye. İleri yön (-sin(yaw), 0, -cos(yaw)). Pozitif kontrol sağa döndürür.
- Ölçülen, algoritmayla tespit edilen ve tahmini verileri ayır. Kurmaca tabela ekleme. Doğrulanmayan işletme ve site konumlarını yaklaşık olarak işaretle. Bina eşleşmesi bulunmayan noktaları cephelere bağlama. Görsel lisanslarını, kaynakları ve atıfları güncelle.
- Gerçek zamanlı döngüye ağ isteği ekleme. Web sürümü göreli yollardan çalışmalı. Yeni dosyaları taşınabilir pakete de dahil et.
- Fizik sabit 120 Hz adımlarla ilerler. Yeni sürüş davranışı için Node testi ekle.
- Ajanlara ayrı dosya sahipliği ver. Koordinasyon ana ajanda. GIS ve şehir ajanları world.ts veri sözleşmesini birlikte kontrol eder. Ortak değişiklikleri ana ajan birleştirir.
- İlgili beceriler yerel .agents/skills altında. Kod çalıştırmadan önce dış kaynaklı araçların etkisini kontrol et. Kaynak depolar .local/references altında Git ağacı ve README içerir.
- Oyun ve performans testi için Playwright kullanılabilir. Görsel kaliteyi aynı konumda gündüz ve yağmurlu sürüş kareleriyle karşılaştır.
- Düzenleme sonrası npm test, npm run verify:route, npm run build ve npm run verify:drive çalıştır. Teslim öncesi paket ve shader testleri için README'yi izle.
- Kişisel ayarlar, erişim bilgileri, kaynak depo klonları, yerel bağımlılıklar ve üretilen dağıtımlar Git dışında kalır. Kullanıcı istemedikçe uzak depoya gönderme.
