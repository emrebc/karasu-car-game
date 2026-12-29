# Yalı batı kavşağı

`play/Yali-Saha/index.html` tek dosya olarak WebGL 2 ile çevrimdışı çalışır.
`Yali-Saha.zip` aynı görüntüleyici, iki test karesi, kaynaklar, lisanslar,
`saha.json` ve Gaussian PLY modelini içerir. 1–3 ile çekim konumları, 4 ile
birlikte kestirilen beton yüzey incelenebilir. Bu çalışma ayrı bir saha
incelemesidir. Ana sürüşe veya başka sokakların cephelerine doku eklemez.

## Yeniden üretim

Proje kökünden çalıştırın. Node 22.12 veya üstü, kökün Rolldown,
Playwright ve Sharp bağımlılıkları, Chromium ve Python 3.12 kullanıldı.
`atlas/gis/world.json` sınırı kontrol eder. Görüntüler ilk çalıştırmada
Panoramax'tan alınır. Özgün dosyaların SHA-256 değerleri değişirse yeniden
işaretleme gerektiği için işlem durur.

```sh
npm ci --prefix coast/survey --ignore-scripts --no-audit --no-fund
uv venv --python 3.12 .local/coast/survey/venv
uv pip install --python .local/coast/survey/venv/bin/python -r coast/survey/requirements.txt
.local/coast/survey/venv/bin/python coast/survey/project.py
node coast/survey/build.mjs
node coast/survey/check.mjs
.local/coast/survey/venv/bin/python coast/survey/archive.py
```

İzole npm paketleri Three.js r188 ve [Gaussian Splat Lite 2.0.0](https://github.com/WilliamLiu-1997/Gaussian-Splat-Lite)
sürümlerini sabitler. İncelenen kaynak sürümü `4828feb7a12c9c1e5050d248186cfb5e24a68e9e`.
Görüntüleyici Three.js ile GaussianSplatRenderer, ProceduralSplats ve SplatMesh
kullanır. HTML içine kaynak örneklerinin renkleri ve santimetreye yuvarlanmış
yatay uzaklıklar gömülür. Bu yuvarlama biçimi ölçüm hassasiyetini göstermez.
Tarayıcı bu verilerle X, Y ve Z konumları, renk ve yarıçapları oluşturur.
Yapının katmanlarında normal doğrultusu için ayrıca kuaterniyon kullanılır.

## Veri ve sınırlar

[Panoramax](https://api.panoramax.xyz/api/collections/b84e10b4-5612-41c9-ab5a-a87953dd1437)
© burakonder. 29 Mayıs 2026 tarihli üç fotoğraf ve bunlardan üretilen
görsel veriler [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
kapsamındadır. Üç konum da Yalı sınırı içindedir. Mahalle kontrolü için
[OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright) verisi kullanıldı.

- `solve.py` her 7680 × 3840 görüntüde 12 eşleşen ayrıntı kullanır. Yatay GPS
  konumu, yön, yatay seviye ve kamera yüksekliği yumuşak öncüllerdir.
  Dikey düzlem ve üç kameranın parametreleri birlikte en küçük karelerle
  kestirilir. 36 gözlemin izdüşüm hatası 5,26 pikseldir. Arazi kontrol noktası yoktur.
- `project.py` ortak ön yüzde en yakın görüntüyü temel alır. Diğer iki
  bakışın renklerini örtülme ve görüntü uyuşmazlığına göre ağırlıklandırır.
  Yan yüz ve üst çıkıntıların konumları silüetlere dayalı yaklaşık modeldir.
  Arka yüz ve örtülü yatay yüzler eksiktir. Üç kamera görünümünde çevre
  için zemin, elle işaretlenmiş yaklaşık derinlikler ve uzak bir fon kullanılır.
- PLY dosyasında yerel metreler X doğu, Y yukarı, Z güney yönündedir.
  Oyun X ve Z değerleri için `saha.json` içindeki `panel.origin` eklenir.
  Oyun merkezinin enlem ve boylamı 41.11 ve 30.69'dur. Mutlak kot çıkarılmadı.
  Bu model fotoğrafa dayalı, prosedürel Gauss örneklerinden oluşur.
  Öğrenilmiş 3DGS, LiDAR veya kadastro ölçümü uygulanmadı.
