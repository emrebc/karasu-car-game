# Sahil hareket rotaları

`index.ts` iki tahmini rota listesi verir. Konumlar gerçek bir bisiklet yolu
veya koşu parkuru kaydı olarak kullanılmamalıdır. Modeldeki yaya alanlarına
ve sabit nesnelere göre oyun için hesaplandılar.

- `corridors` 107 ayrı hat içerir. Toplam uzunluğu 7.641 m'dir.
  Bu toplam aynı sahil şeridindeki paralel hatları da içerir. Hatların 73'ü
  en az 60 m uzunluğundadır. 48'i 0,85 m bisiklet yarıçapı için yeterlidir.
  Diğer hatlar en az 0,58 m koşucu yarıçapına uygundur.
- `doubles` 40 çift yürüme hattı içerir. Her biri 13,35–22 m uzunluğundadır.
  İkinci kişi için her noktaya `beside` eklenir. İki merkez çizgisi arasındaki
  uzaklık en az 1,15 m'dir. Çiftlerin taş döşeme payı 0,512 m'dir.
  Bu hatlar yan yana şemsiyeli yürüyüş için boyutlandırılmadı.
- `points` metre cinsinden [X doğu, Z güney] sırasındadır. Arazi üzerine
  eklenecek yerel döşeme yüksekliği 0,115 m'dir. `width` hat boyunca
  ayrılmış toplam engelsiz genişliktir. Merkezden iki yana `width / 2`
  kullanılır. Koşucu ve bisiklet rotaları birbirinden, tüm araç yollarından
  ve mevcut yaya geçişlerinin yaklaşma alanlarından ayrı tutulur.

`generate.py` kıyı ekseni boyunca 2,25 m aralıklarla yanal adaylar çıkarır.
Bağlantının tamamı kullanılabilir yüzey içinde kalıyorsa adaylar birleştirilir.
En uzun kesintisiz güzergâhlar seçilirken yanal değişim azaltılır. Ardından
iki paralel rota arasında kalan açıklık paylaştırılır ve yuvarlanan noktalar
tekrar kontrol edilir. `doubles.py` diğer hatları koruyarak düz kaldırım
kesimlerinde ikinci kişinin de sığdığı şeritleri seçer.

Proje kökünden yeniden üretim için mevcut Atlas dünyası, geçiş rotaları ve
`.local/life/obstacles.json` sabit nesne önbelleği gerekir. Sokak yerleşiminde
`k=0` yaya adaylarının bu rotalardan sonra yerleştirileceği varsayılmıştır.
Diğer k değerlerindeki tüm donatı adayları korunur.

```sh
.venv/bin/python life/coastal/generate.py
.venv/bin/python life/coastal/doubles.py
node life/coastal/check.mjs
```

Veri kaynakları [Atlas](../../atlas/NOTICE.txt) ve [geçiş rotaları](../routes/README.md).
© [OpenStreetMap katkıcıları](https://www.openstreetmap.org/copyright),
ODbL 1.0. Sahil düzeni oyundaki tahmini çevre modelidir.
