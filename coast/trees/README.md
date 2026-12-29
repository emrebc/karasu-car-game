# Yalı Mahallesi ağaçları

[TreeGen Studio 2.28.0](https://github.com/SamG-Coder/ProcThreeTree/releases/tag/v2.28.0)
ile beş türün dal, yaprak, çiçek ve kabuk modelleri üretildi. Doğu çınarı, karaçam,
gümüşi ıhlamur, ortanca ve zakkum seçimi görsel bir yorumdur. Tek tek ağaçların
türleri sahada doğrulanmadı. Aynı koordinat her ayrıntı düzeyinde aynı türü seçer.
Atlas bitki konumlarını ve ağaç yüksekliği katsayılarını sağlar. Bu katman yeni
dikim noktası eklemez. Dünya eksenlerinde x doğuya, z güneye doğru metre cinsindendir.

## Kullanım

Vite içinde `treesPlugin(atlasPlugin().transform(code, id) ?? code, id)` sırasıyla
uygulanır. Dönüşüm yalnızca `src/plants.ts` modülünü hedefler. Hazır `grove.gz`
paketi yapı sırasında koda gömülür ve tarayıcı açılışta `DecompressionStream` ile
bir kez çözer. Çalıştırmak için ayrı TreeGen kurulumu veya ağ erişimi gerekmez.
Dağıtımda [NOTICE.txt](NOTICE.txt) dosyasını koruyun.

Aynı türü ve aynı ayrıntı düzeyini kullanan örnekler her 96 metrelik hücrede
birlikte çizilir. Geçişleri mevcut şehir sistemi yönetir. Hücre merkezine
yaklaşırken kullanılan eşikler aşağıdadır. Uzaklaşırken geçişler geciktirilir.

| Düzey | Masaüstü | Mobil | Bitki başına üçgen |
| --- | ---: | ---: | ---: |
| Yakın, gölgeli | 154 m | 112 m | 1.280–3.222 |
| Orta | 284 m | 210 m | 606–2.038 |
| Uzak, iki yandan ve üstten görünüm | 610 m | 380 m | 6 |

Yakın ve orta düzeyde kabuğun normal haritası, yaprağın farklı çözünürlüklerde
saydamlığı ve mevcut rüzgâr saati kullanılır. Yakındaki ayrı kıyı otları
tablodaki sayılara dahil değildir.

## Doğrulama

Proje kökünde Three.js r187 ve Node 24 veya üstüyle çalıştırın.

```sh
node coast/trees/check.mjs
./node_modules/.bin/tsc -p coast/trees/tsconfig.json
./node_modules/.bin/tsc --noEmit --ignoreConfig --skipLibCheck --strict --target ES2022 --module ESNext --moduleResolution Bundler --allowImportingTsExtensions --types vite/client .local/coast/trees/actual.ts
```

Test, Atlas ve ağaç dönüşümlerini gerçek kaynak üstüne uygular. 66 Evler
bahçesini, Atlas örtü verisindeki adayları ve iki çalı türüne ait test noktalarını
her üç ayrıntı düzeyinde oluşturur. Kök matrislerini, yükseklikleri, üçgen
sayılarını ve doku çözünürlüklerini denetler. Aday sayısı sahadaki kesin ağaç
sayısını göstermez. Atlas çakışan noktaları ayrıca eler.

Görsel kontrol için `site` kamerası 66 Evler bahçesini, `piri` ile `piri-yagmur`
aynı yolun iki hava koşulunu, `panorama` da yukarıdan görülen taçları gösterir.

## Modeli yeniden üretme

Bu adım yalnızca tür profilini veya dokuları değiştirmek için gerekir.
GitHub sürüm ekindeki resmi `threejs-tree-gen` paketi kullanılır.
İndirmeden sonraki üretim adımları çevrimdışı çalışır.

```sh
mkdir -p .local/coast/trees
curl -fL https://github.com/SamG-Coder/ProcThreeTree/releases/download/v2.28.0/threejs-tree-gen-2.28.0.tgz -o .local/coast/trees/treegen.tgz
echo '3f44d28028661f69ff3343bb22013a0f6e7e184818366238df1c0a6cc9de38e1  .local/coast/trees/treegen.tgz' | shasum -a 256 -c - && tar -xzf .local/coast/trees/treegen.tgz -C .local/coast/trees
node coast/trees/generate.mjs
node coast/trees/check.mjs
```

`recipes.mjs` tür parametrelerini ve sabit rastgelelik tohumlarını tanımlar.
`generate.mjs` paketin `ThreeJSTreeGen` ve `createMeshLOD` işlevlerini çağırır.
`raster.mjs` uzak görünümleri yüksek çözünürlükte örnekler. Üretilen `grove.gz`
paketi geometri ve dokuları içerir.
