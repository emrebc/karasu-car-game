# Araç çarpışma sesleri

[9 saniyelik stereo örneği dinle](../../play/Yali-Yasam/Carpisma.wav) · [Kaynaklar ve lisanslar](NOTICE.txt)

Örnekte oyun içindeki çarpışma seslerini tek başlarına duyarsın. Sesleri Web Audio ile ürettik. Sürüşte motor, yağış ve yol sesleri de aynı anda duyulur. Son iki darbenin hızı ve yönü aynı. Kabin filtresinin etkisini kulaklıkla duyabilirsin.

| Başlangıç | Temas | Bağıl hız |
| --- | --- | --- |
| 0,24 sn | Hafif tampon teması | 1,55 m/sn |
| 1,34 sn | Soldaki araçla çarpışma | 5,7 m/sn |
| 2,78 sn | Sağ tarafta duvara sürtünme | Yüzey boyunca 13 m/sn başlangıç hızı |
| 4,87 sn | Sert çarpışma, dış kamera | 17,4 m/sn |
| 7,18 sn | Aynı darbe, kabin içi | 17,4 m/sn |

## Seslerin seçimi

[Kenney’nin güncelleme duyurusunda](https://x.com/KenneyNL/status/2038911927670255717) yarış kitine çarpışma seslerinin eklendiği belirtiliyor. [Joopino](https://x.com/joopinoNL/status/2040848383347241407) kiti kendi denemesinde kullanmış ve deneyimini olumlu aktarmış. [Paulo Marangoni](https://x.com/prmarangoni1/status/2044520404304236932) Kenney’nin kaynaklarını motor testlerinde kullandığını söylüyor. Bu yorumlar aracın çarpışma sesini özel olarak değerlendirmiyor. [Starter Kit Racing](https://github.com/KenneyNL/Starter-Kit-Racing) tampon vuruşunu, [Kenney Impact Sounds](https://github.com/Boyquotes/kenney-impact-sounds-for-godot) kısa metal titreşimini sağlıyor.

[Jacob Calta](https://x.com/stagescreen60/status/1644728940303450113) kendi yapımında Craig Smith’in USC koleksiyonunu düzenli kullandığını anlatıyor. [Sparsevector](https://x.com/sparsevector/status/1653512837598425096) aynı arşivi ses tasarımı için öneriyor. [İki araç çarpışması](https://freesound.org/people/craigsmith/sounds/675466/), [metal ezilmesi](https://freesound.org/people/craigsmith/sounds/675475/) ve [motorsuz sert darbe](https://freesound.org/people/craigsmith/sounds/675460/) bu koleksiyondan geliyor. Sağ ve sol sürtünmelerde qubodup’ın [metal sürtme](https://freesound.org/people/qubodup/sounds/743242/) ve [kısa kazıma](https://freesound.org/people/qubodup/sounds/743259/) kayıtları kullanılıyor. Bunlar ses efektleridir. Araç modellerine özel gerçek kaza ölçümleri yok.

## Çalışma ve doğrulama

- Fizik 120 Hz çalışır. İki araç arasındaki bağıl hız, dönme ve temas yüzeyinin normali darbe şiddetini belirler. Yüzeye paralel hız sürtünmeyi belirler. Aynı görüntü karesindeki temas noktaları tek darbede birleşir.
- Direksiyondaki oyuncunun trafik aracıyla ve fiziksel engelle teması ses üretir. Birbirinden bağımsız uzaktaki trafik araçları için kaza sesleri üretilmez. Bu sistem görsel hasar oluşturmaz.
- Ses, kamera yönüyle sağa ve sola kayar. Çarpışma kanalı kabinde 4,8 kHz, dışarıda 15 kHz alçak geçiren filtre kullanır. Böylece motorun kabin filtresi darbe sesini boğmaz. M tuşu oyunun sesini kapatır ve açar. Duraklatma ve sessize alma bekleyen sesleri temizler.
- `python3 src/impacts/bake.py` kaynak dosyaların SHA-256 özetlerini doğrular ve FFmpeg ile 32 kHz tek kanallı dokuz kesit hazırlar. Oyun hazır veriyi çevrimdışı kullanır. Yalnızca yeniden üretim için ağ gerekir.
- `npm run verify:impacts` araç temaslarını, yönü ve sessize almayı test eder. Chrome ve WebKit ile stereo çıkışın seviyesini ve kabin filtresini denetler. Örneği Chrome üzerinden 44,1 kHz stereo WAV olarak kaydeder.
