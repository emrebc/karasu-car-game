# Görsel kalite ve ölçüm

Strada görsel hedef olarak seçildi. Spor otomobilin gövdesi, tekerlekleri ve 54 YL 054 plakası kodla modellenir. Binalarda üretilmiş ortak bir doku atlası kullanılır. Gerçekçi aydınlatma için Poly Haven gökyüzü, gölge haritası ve çevre yansıması birlikte çalışır.

- Asfaltın ıslak bölgeleri, yolun altından bakan düşük çözünürlüklü bir kameranın görüntüsünü okur. Ekonomik ayarda bu geçiş kapalıdır.
- Araç çevresi küp haritası seyrek yenilenir. Bu yüzden yakın çevre hareketi her karede yansımaya taşınmaz.
- Otomatik ayarda çözünürlük kare süresine göre değişir. Karşılaştırmada ekran ölçüsü, tarayıcı ve sürüş koşulu kaydedilmelidir.
- Shader denetimi WebGL'e verilen kodu yakalar. glslangValidator için Three.js'in average yardımcısının adı çakışmayı önlemek üzere yalnızca denetim kopyasında değiştirilir.

## 25 Aralık 2026 tarayıcı karşılaştırması

Chrome'da 1366 × 768 pikselde [Strada](https://strada-passo-sera.lexn8.chatgpt.site/) ve Karasu başlangıç kareleri incelendi. İki sahnede de araç duruyor, kamera arkada ve asfalt ıslak. Strada'da karşılama galerisinin kapanması ve sürüş göstergelerinin görünmesi beklendi. Farklı coğrafyalardaki iki sahne için gözleme dayalı değerlendirme yapıldı.

| Öğe | Gözlem | Karasu'da yapılan çalışma | Kalan fark |
|---|---|---|---|
| Yol | Strada'da ıslaklık ve yansıma yer yer değişiyor. | Teker izleri, ıslak kenarlar ve yansıma dağılımı yeniden işlendi. | Kaldırım, şerit ve refüjler yerel ölçüm gerektiriyor. |
| Işık | Strada'da yakın yüzeyler ve ufuk belirgin şekilde ayrılıyor. | Alçak güneş, atmosfer, bina tabanlarında ortam gölgesi, cam ve boya tepkisi değiştirildi. | Ağaçlar ve park etmiş araçlar yakından belirgin biçimde basit görünüyor. |
| Mimari | Yalı'da ortak cephe şablonları tekrar ediyor. | Süreklilik gösteren sahil cephelerinde balkon, alt kat camı ve söve ayrıntıları geliştirildi. Gerçek kaydı olmayan tabela isimleri kaldırıldı. | Her binanın pencere, giriş, renk, kat ve cephe dokusu birebir doğrulanmadı. |

İki hedef ayrı ölçülmeli. Görüntü kalitesi aynı konumdaki gündüz ve yağmur kareleriyle, konumsal doğruluk ise tarihli bina izi, giriş, kat ve işletme kayıtlarıyla karşılaştırılır.
