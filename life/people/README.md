# Yalı Mahallesi yayaları

`makePeople(group)` bir kez çağrılır. Dönen nesnenin `draw(people, time)`
işlevi oyuncuya yakın kişileri çizer. Süre saniye, konum ve mesafe metredir.
X doğuya, Z güneye, Y yukarıya gider. Pozda ileri yön +Z, yön açısı
`Math.atan2(dx, dz)` olur. `y` zeminin üstüdür. Bank oturağı bu seviyenin
0,464 m üstündedir. `look` başın gövdeye göre yatay dönüşünü −1 ile 1
arasında verir. `phase` bir sağ ve bir sol adımda 0'dan 1'e ilerler.
Hareket sayacı yürünmüş metreyi `stride(seed, hurry, child, jog) * stature` değerine
bölerek artırılır. `effort` dururken 0, tam adım boyunda 1 olur.

10 gündelik yetişkin, 2 sporcu ve 4 çocuk modelinin toplam dört ayrı
iskelet düzeni vardır. Yüz, saç ve giysiler 4096 × 4096 piksellik ortak
bir doku kullanır. Çocukların temel boyları yaklaşık 1,43 metredir.
`stature` bütün modellerde gerçek boyu çarpan bir katsayıdır.

Gezinti, yürüyüş, hızlı yürüyüş, yavaş koşu, tempolu koşu, bekleme, oturma,
selam, konuşma, mesaj yazma, şemsiye ve çanta tutuşu için 24 özgün FBX
hareketi örneklendi. Çocuklar için eklem dönüşleri kendi iskeletlerine
uyarlandı. İleri hareketi oyun belirler. Geçişte üst gövde 0,24 saniye
boyunca eski pozdan yeni poza döner. Kumaş ve saç hareketleri düşük genlikli
görsel yaklaşımlardır. Giysi renkleri ile kişilerin görünüşü tohuma bağlıdır.

## Özel hareketler

- `child` dört çocuk modelinden birini, `jog` koşu klibini seçer. Koşucular
  ve bisikletliler spor giysileriyle görünür.
- `ride` ile eklemler ters kinematikle çözülür. İki el gidona, iki ayak
  krankın açılarına göre pedal yüzeyine yerleşir. İleri yön +Z iken
  sele yaklaşık 0,91 m, gidon 1,12 m ve aynakol 0,31 m yüksekliktedir.
  Krank boyu 0,17 m'dir. `phase` tam devrin kesridir. Hareket katsayısı
  `effort` 0,2'nin altına indiğinde sağ ayak yere basar.
- `bag` bez çantayı etkinleştirir. `dog` sağ eli tasma tutuşuna getirir.
  `draw` sonrasında `dog` için `hand`, `ride` için `head` alanlarına dünya
  konumları metre cinsinden yazılır. `head` baş kemiğinin pivotudur.
  Bu noktalara arazi yüksekliği görselleştirici tarafından eklenir.

Liste en yakından uzağa sıralanır. En çok 112 kişi işlenir. İlk 12 kişiden
21 m içindekiler özgün ayrıntıda, ilk 36 kişiden 47 m içindekiler en çok
2.800 üçgende, geri kalanlar en çok 840 üçgende çizilir. Tüm gövdeler tek
geometri ve ortak bir doku kullanır. Beş aksesuar türü bir ikinci malzeme
ile toplu çizilir. Sürüş sırasında ağ çağrısı yapılmaz. Modül açılırken
`pack.ts` içindeki sıkıştırılmış sayısal veriler ve WebP doku çözülür.

Kişiler ve davranışlar kurgudur. Görsel kaynak ve MIT lisansı
[NOTICE.txt](NOTICE.txt) dosyasındadır.

## Doğrulama

Proje kökünde çalıştırılır. İlk iki komut tarayıcı gerektirmez. Son komut
Chrome ile sekiz kontrol karesini `.local/life/people` dizinine yazar.

```sh
./node_modules/.bin/tsc -p life/people
node life/people/check.mjs
node life/people/preview.mjs
```

## İsteğe bağlı yeniden üretim

Dağıtım için hazır `pack.ts` yeterlidir. Yeniden üretirken ilk komut yalnızca
seçili FBX ve renk dosyalarını Microsoft Rocketbox kaynak sürümünden indirir.
Sabitlenmiş Git nesnelerini doğrular ve büyük TGA dosyalarını küçültür.
İkinci komut yerel dosyalardan ağırlıkları, hareketleri, ayrıntı seviyelerini
ve doku atlasını tekrar hesaplar.

```sh
.venv/bin/python -B life/people/acquire.py
node life/people/bake.mjs
node life/people/check.mjs
```
