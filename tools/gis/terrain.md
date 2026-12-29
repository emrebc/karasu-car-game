# Yalı Mahallesi için arazi modeli

Kaynak [Copernicus GLO-30 Public](https://registry.opendata.aws/copernicus-dem/) verisinin AWS üzerindeki 2021 sürümüdür. [Copernicus](https://dataspace.copernicus.eu/explore-data/data-collections/copernicus-contributing-missions/collections-description/COP-DEM) bu ürünü bina, ağaç ve altyapıları da içeren bir sayısal yüzey modeli olarak tanımlar. Zemin kotunu tahmin etmek için yüzey verileri süzüldü. Yerel nivelman veya yol ölçümü bulunmadığından çıktılar saha ölçümü doğruluğunda değerlendirilemez.

## Yeniden üretme

Projedeki Python ortamında NumPy, Shapely 2 ve Pillow kullanılır. Varsayılan üretim ve kontrol, arşivdeki kesitle çevrimdışı çalışır.

```sh
.venv/bin/python tools/gis/terrain.py
.venv/bin/python tools/gis/terrain.py --check
```

`--refresh` seçeneği ayrıca requests ile N41E030 hücresinin dört GeoTIFF dosyasını indirir. Her dosyanın SHA-256 özeti sabit sürümle eşleşirse `terrain-N41E030.npz` kesitini günceller. Dört katman yüzey yüksekliğini (DEM), radar yükseklik hatası göstergesini (HEM), su maskesini (WBM) ve düzenlenen pikselleri (EDM) içerir. Arşivde bu dört katmanın yanında kaynak adresleri, lisans, atıf ve kırpma sınırları saklanır.

## Kaynaktan oyun koordinatlarına

[AWS hücre düzeninde](https://copernicus-dem-30m.s3.amazonaws.com/readme.html) başlangıç WGS 84 üzerinde 30° doğu ve 42° kuzeydir. Örnekler bir yay saniyesi aralıklı noktalardır. Yalı çevresindeki yatay aralık yaklaşık 23,33 × 30,85 m’dir.

- Oyundaki başlangıç 41,11° kuzey ve 30,69° doğudur. Kaynak rasterdeki sütun 2484 ve satır 3204 bu konuma denk gelir. X doğuya, Z güneye artar.
- Ham veride suya düşen veya düzenlenen noktalar ile geçerli HEM değeri bulunmayanlar elenir. Oyun haritasındaki 2.486 yapı izinin birleşimi üzerinde her kaynak hücre için 5 × 5 noktada örtülme oranı hesaplanır. %20 ve üstü elenir. Daha az örtülen hücrelere ve yüksek HEM değerlerine daha az ağırlık verilir.
- Art arda uygulanan dört Gauss filtresinde standart sapmalar 105, 90, 85 ve 80 m alınır. Her aşamada tahminin üstündeki yüksek değerlere daha düşük ağırlık verilir. Bu tercih ağaç ve çatı etkisini azaltır. Seyrek verili kıyı kesimlerinde filtre genişliği 180 m’ye çıkar. Tüm eşikler modelleme tercihleridir.
- EGM2008 kaynak kotları çift doğrusal kestirimle 20 m aralıklı bir ızgaraya aktarılır. Bu aralık kaynak çözünürlüğünü artırmaz. Düşey abartı uygulanmaz. Kıyının ilk 9 metresi ve deniz sıfır kotuna sabitlenir. Karaya doğru 114 metreye kadar yumuşak bir geçiş uygulanır. Kıyı çizgisi OpenStreetMap kesitinden gelir. Dalgakıranlar ve dar kıyı yapıları bu ölçekte çözülemez.
- Sonuç `district/terrain.json` içinde metredir. `heights[j * nx + i]` değeri `x = x0 + i * step`, `z = z0 + j * step` noktasının kotudur. Hücre arasında çift doğrusal kestirim kullanılır. Uçlarda en yakın kenar değeri korunur.

## Doğrulama ve belirsizlik

`--check` girdileri ve çıktıları karşılaştırır. Kıyı her 2 m’de bir örneklenir. Izgara dışına taşma, deniz düğümlerinde sıfırdan farklı kot veya kıyı boyunca 3 cm’den fazla sayısal sızıntı hata verir. Bu eşik görüntüleme denetimidir.

`stats` içindeki HEM istatistikleri, ham verideki radar kaynaklı hata göstergelerini özetler. Ağaç, çatı, zemin süzme veya kıyı uyumu hatalarını kapsamaz. Yol değerleri her parçanın en fazla 10 m aralıklı örneklerinden hesaplanan model tanılarıdır. Sürekli 200 metrelik bir mesafenin ortalama eğimi, kısa aralıklı örneklerde görülen en yüksek değerden farklı olabilir. Çıktıdaki ondalık basamaklar hesaplama tutarlılığı içindir.

Dağıtımda [terrain-attribution.txt](../../district/terrain-attribution.txt) dosyasını, kaynak ve sorumluluk bildirimlerini koruyun. Veri ve kullanım koşulları [Copernicus WorldDEM-30 lisansında](https://dataspace.copernicus.eu/sites/default/files/media/files/2025-06/copernicus_contributing_mission_data_access_v2_cop_dem_licenses.pdf) yer alır. Mahalle sınırı, kıyı ve yapı izleri için [harita kaynaklarına](../../public/world/ATTRIBUTION.txt) bakın.
