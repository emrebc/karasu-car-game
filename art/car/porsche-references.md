# Porsche 911 Carrera Coupé · 992.2

Oyundaki 2026 Carrera için 992.2 neslinin standart coupé gövdesini temel aldım. Gövdeyi, jantları ve aydınlatmayı [Three.js ile üreten dosya](../../src/cars/porsche.ts) dışında bir model, fotoğraf veya üretici dokusu yüklenmiyor. Referans fotoğraflarındaki farklı donanımları ayırmak için önce Porsche’nin yayımladığı yan ve ön görünüşleri kullandım.

## Görsel kaynaklar ve seçimler

- [Porsche UK · 911 Carrera](https://www.porsche.com/uk/models/911/carrera-models/911-carrera/) sayfasındaki mavi aracın profilinde tavanın en yüksek noktasını, kapı camının başlangıcını, kol hizasını, marşpiyeli ve çamurluk açıklıklarını karşılaştırdım. Ön görünüşte dört odacıklı Matrix LED farı ve yatay hava kanallarını, egzoz yakın planında ise paslanmaz çelik çerçevenin eğimini esas aldım.
- [Porsche Newsroom · Exterior design and body](https://newsroom.porsche.com/en/press-kits/911/Exterior--design-and-body.html) gövde uzunluğunu ve model farklarını doğruluyor. GTS’nin ön tamponundaki dikey kanatları ve sabit Aerokit kanadını kullanmadım.
- [Car and Driver · 2025 Carrera sürüş galerisi](https://www.caranddriver.com/photos/g61543891/2025-porsche-911-carrera-drive-gallery/) içindeki mavi otomobilin tam yandan görüntüsünde cam açıklığını, ön tekerlek ve göbek yakın planlarında beş geniş kolun dışa açılmasını inceledim. Açık spoylerin arka çapraz ve üstten fotoğraflarında kalkış yönünü ve stopla arasındaki boşluğu karşılaştırdım.
- [James Lipman, Car and Driver · 2025 Carrera dış çekimleri](https://www.caranddriver.com/photos/g63829703/2025-porsche-911-carrera-test-exterior-gallery/) içindeki gri aracın tam ön, tam arka, viraj ve düşük açılı arka çapraz çekimlerinde kaputun farlar arasında alçalmasını ve stopların yan yüzeye geçişini inceledim. Far yakın planı ortada tek büyük projektör gösteriyor. Bu biçimi ilk turda denedim. Son sürümde Porsche UK’nin dört odacıklı farını seçtim. Gri otomobilin oval spor egzozları ve ince çift kollu jantları da farklı donanım.
- [Stuttcars · Carrera Coupé 992.2 galerisi](https://www.stuttcars.com/porsche-911-carrera-coupe-9922-pictures/) içindeki Slate Grey Neo aracın önden ve arkadan hareketli karelerinde omuz çizgisinin kapıya geçişini, plaka çevresini ve arka çamurlukta yansımanın nasıl döndüğünü karşılaştırdım.

## Karşılaştırma turları

| Tur                    | Görseldeki sorun                                                                                                                                                           | Değişiklik ve kontrol                                                                                                                                                                                                                                                                                                                      |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Başlangıç              | Farlar kaputa çok yakındı. Kaput çizgileri birleşmiyor, stoplar arkadan bakınca yan gövdeye ulaşmadan bitiyordu. Yan cam alt sınırı ve kapı kesiti referansla uyuşmuyordu. | Ön, arka, profil, iki çapraz, yüksek arka, üç ayrıntı ve iki geniş açıdan başlangıç karelerini kaydettim.                                                                                                                                                                                                                                  |
| 1 · Gövde              | Profilden ön ve arka tampon altları gereğinden fazla içeri kaçıyordu.                                                                                                      | Tampon kesitini genişlettim. Kaput merkezini aşağı çektim, farları dışarı aldım. Cam tabanını yükseltip tavan yayını, arka yan camı ve kapı kesitini değiştirdim. Ön çapraz yakın planda far çevresinde sert bir ek, kaput çizgisinde kesinti kaldı.                                                                                       |
| 2 · Yüzey birleşimleri | Önceki turun far çanağı çamurluğun üzerinde ayrı parça gibi duruyordu. Arka ışık şeridinin uçları düz kesiliyordu.                                                         | Çamurluğun kendi yüzeyini eğimli far düzlemine uydurdum. Kaput aralığını yüzey üçgenlerine, stopları ve reflektörleri tamponun köşe eğrisine taşıdım. Egzoz ağızlarını iç duvar, çelik ağız ve karanlık boşluk olarak katmanladım. Arka yakın planda alt plastik sınırının çok dik kaldığını gördüm.                                       |
| 3 · Profil ve donanım  | Üreticinin yan görünüşünde farın merkezi ön aksa daha yakındı. Cam daha geriden başlıyor, stop ve alt plastik farklı eğimlerle bitiyordu.                                  | Far merkezini 114 mm arkaya taşıdım. Yan camın ön ucunu 128 mm geriye aldım. Bunlar iki model sürümü arasındaki farklar. Tampon altını ve stop uçlarını eğimli kestim. Beş geniş kollu jant, delikli disk, lastik yanakları, yakıt kapağı ve iki renkli ayna oluşturdum. Mavi boyada ön ve arka sütun birleşimlerini tekrar kontrol ettim. |
| 4 · Işık ve hareket    | Garaj ışığında farın içi koyu oval görünüyordu. Arka yazı ve açık spoylerin altı uzaktan seçilmiyordu.                                                                     | Lens altına dört ayrı projektör ve dört aydınlık şerit yerleştirdim. Camda ışığın yayılımını hesapladım. Arka yazıyı eğrilerle çizdim. Spoylere kalkarken eğim, iki destek ve altta gölgeli yuva ekledim. Fren kaliperini direksiyonla yönelen taşıyıcıya, diski dönen göbeğe bağladım.                                                    |

## Doğrulama

İzole Vite sunucusunda otomatik yenilemeyi kapatıp Playwright ile Chrome’da [önizlemeyi](preview.html?car=porsche) çalıştırdım. Karşılaştırmada 1120 × 708 çözünürlükte aynı kamera konumlarını ve aynı açık gri boyayı korudum. Ek olarak garajın sahne ışıklarını, varsayılan kamera yönünü ve GT Silver Metallic boyayı kullanarak dört görünüşü kontrol ettim. Bunlardan biri fren ve açık spoyler durumunu gösteriyor.

| Ölçü                   |  Üretici | Oyun modeli |
| ---------------------- | -------: | ----------: |
| Uzunluk                | 4.542 mm |    4.542 mm |
| Aynalar dahil genişlik | 2.033 mm | 2.032,88 mm |
| Yükseklik              | 1.302 mm |    1.302 mm |
| Dingil mesafesi        | 2.450 mm |    2.450 mm |

Aynasız genişlik için üretici değeri 1.852 mm. Geometri testi aynaları da içeren dış sınırı ölçüyor. 60 parçanın verilerinde ve duruş, hızlanma, fren, direksiyon ve geri sürüş sırasında dönüşüm matrislerinde geçersiz sayı bulunmadı. Başlangıçtaki önizlemede 61 çizim çağrısı ve 163.046 üçgen vardı. Son önizlemede 69 çizim çağrısı ve 196.230 üçgen ölçüldü. Bu ölçüm mahalle içindeki kare hızını göstermiyor.

Yerel karşılaştırma çıktıları `.local/round3/porsche/` altında. `compare.jpg` aynı açılarda gövdeyi, `details-compare.jpg` far, tekerlek ve stop yakın planlarını yan yana gösteriyor. Bu görseller oyun paketinin parçası değil.

Yüzey eğrileri, kabin ayrıntıları ve boya karşılıkları gözle yorumlandı. Fotoğraflarda perspektif ve donanım farkları var. Üreticinin CAD yüzeyleri veya tarama verileri kullanılmadı.

## 992.2 Carrera iz genişliği

[Porsche 911 Carrera teknik verileri, s. 3](https://download.newsroom.porsche.com/dam/jcr%3A7f3751ae-477c-48a5-b087-31f4fde1c124/pag-911-carrera-en.pdf.PDF#page=3) esas alınarak ön aks 1.597 mm, arka aks 1.551 mm iz genişliğine taşındı. Tekerlek çevresindeki dış silüet ve iç davlumbazlar ön, arka ve yan izdüşümlerden kontrol edildi. Çamurluk kesitleri hâlâ görsel yaklaşımdır.
