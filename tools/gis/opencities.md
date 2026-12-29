# Karasu · Yalı Mahallesi

`index.html` dosyasını WebGL 2 destekli bir tarayıcıda açın. Harita çevrimdışı çalışır. Üst menüden Yalı Mahallesi, 184. Sokak veya 66 Evler görünümünü seçin. Sürükleyerek hareket edin, tekerlekle yakınlaşın. Sol alttaki kutu mahalle sınırını veya iki yol eksenini açıp kapatır. Sarı işaret 66 Evler’e gider. Sağdaki düğmeler açı, dönüş ve yakınlaştırma ayarlarını değiştirir. Nişangâh başlangıç görünümüne döndürür.

Bu dosya OpenCities ile oluşturulan mahalle haritasıdır. Ayrıntılı cephe ve malzeme denemesi ayrı bir pilot sahnededir.

## Kaynak ve kapsam

[OpenCities](https://github.com/william-wei-zhu/opencities/tree/22e5ba38c69c4f889f582b9324677199d864d60b) projesinin `buildScene` işlevi ve `mountCity` görüntüleyicisi kullanıldı. Oyun deposundaki 25 Aralık 2026 tarihli OpenStreetMap kesiti, Microsoft yapı izleri ve yerel yol düzeltmeleri aynı ölçekte birleştirildi. Harita bu kayıtlı kesitten üretildi. Canlı harita servisine bağlanmadı.

- Mahallede 1.070 OpenStreetMap izi ve 1.416 Microsoft izi var. Bu toplam, 184. Sokak için önceki çalışmada eklenen 5 Microsoft izini içeriyor. Mahallenin ham yapı seçimi, oyundaki sahil düzenlemesinin gizlediği izleri de koruyor.
- 495 yol parçasına sınır kavşaklarındaki 12 m pay da dahil. Kıyı ve kumsal, mahalle sınırını aşan çevreyi de gösterir. Karasu Kanalı’nın üç açık kesiti, kayıtlı 4 m genişlikten hesaplandı. Zemin düzdür.
- Taban sahnesindeki yüksekliklerin 6’sı doğrudan kayıtlı, 3’ü kayıtlı kat sayısından türetilmiş, kalan 2.477’si tahminidir. Park ve bahçe bitki örtüsü temsili. 32 ağaç kaydından OpenCities yakın konumları ayıkladı. Kalan 29 kayda 8 bahçe ağacı ve algoritmanın yerleştirdiği 111 ağaç eklendi.
- Pilot alan, 184. Sokak’ın iki eksenine en fazla 30 m uzaklıktaki 31 bina izini kapsıyor. OpenCities yol sınıfından 6 m, oyun ise 6,6 m genişlik tahmin ediyor.
- 66 Evler Öğretmenler Sitesi’nde bahçeye bakan iki sıra ve toplam 11 bitişik blok kullanıcı tarafından doğrulandı. Harita iki ana yapıyı gösteriyor. 5 + 6 dağılımı, katlar, 9,28 m saçak, 2,16 m çatı, renkler, bahçe yolları ve bitki konumları tahminidir.
- Ticari tabelalar, dükkanlar ve adresler eklenmedi. Harita bina konumları ve hacimleri içindir. Ekrandaki araçlar ve pencereler OpenCities’in ürettiği görsel ayrıntılardır.

## Veri dosyaları

- `place.json`, `scene.json`, `border.json` ve `trees.bin` konumu, temel geometrileri, sınırı ve ağaçları taşır. `scene.json` doğu ve kuzey yönlerinde yarım metre birimleri kullanır. Yol genişlikleri metredir.
- `facts.json`, `road-facts.json` ve `street.json` harita bilgilerini tamamlar. `edits.json` ve `edits-light.json` yalnızca iki site sırasının çatı ve cephe düzenlemesini taşır.
- `inventory.json` dosyasında kaynak sürümü, girdi özetleri ve bütün yapıların temel sahnedeki indisleri bulunur. Microsoft izleri OpenCities’e ek geometriler olarak verildi. Harita kimlikleri 0’dır. Konum eşlemesi halkalarla yapılır. Oyundaki negatif kimlikler Microsoft kaynak satırını gösterir.
- `pilot184.json` içindeki `points` dizisi, oyunun yuvarlanmamış yerel verisini metre cinsinden doğu ve güney eksenlerinde saklar. `openCities` alanları ilgili temel sahne satırına ve OpenCities tarafından hesaplanan değerlere bağlanır. İndisler düzenlemeler uygulanmadan önceki `scene.json` için geçerlidir.
- Kod lisansları `LICENSES.txt` içinde, harita lisansları ve kaynaklar `ATTRIBUTION.txt` ile birlikte pakette yer alır. Harita [OpenCities](https://opencities.dev) · © [OpenStreetMap katkıda bulunanları](https://www.openstreetmap.org/copyright) · [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) · Microsoft Global ML Building Footprints · GBHM, Chen vd. · Copernicus Sentinel-2.

## Oyun deposunda yeniden üretim

Proje bağımlılıkları kurulmuş olmalı. Node.js 25.2.1, Git, npm, zip ve unzip ile denendi. İlk kurulumda proje kökünde aşağıdaki komutları çalıştırın.

```sh
git clone --depth=1 --filter=blob:none --sparse https://github.com/william-wei-zhu/opencities.git .local/references/opencities
(
  cd .local/references/opencities || exit 1
  git sparse-checkout set packages/opencities
  git fetch --depth=1 origin 22e5ba38c69c4f889f582b9324677199d864d60b
  git checkout --detach FETCH_HEAD
  npm ci --workspace opencities --ignore-scripts --no-audit --no-fund
)
```

Sonraki üretimler ve çevrimdışı tarayıcı kontrolleri için aynı kök dizinde aşağıdaki komutları kullanın. Kontroller yerel Chrome ve Playwright WebKit kurulumunu kullanır.

```sh
node tools/gis/opencities.mjs
node tools/gis/opencities-check.mjs
node tools/gis/opencities-check.mjs --webkit
```

Üretim `play/OpenCities-Yali/` klasörünü ve `pilot184/data.json` dosyasını günceller. Arşiv `play/OpenCities-Yali/Yali-OpenCities.zip` içinde, test kareleri `.local/gis184/` altındadır. Oyunun çalışma zamanı ve genel mahalle malzemeleri değişmez.
