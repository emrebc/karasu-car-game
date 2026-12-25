# Yalı panorama deneyi

[Pano2Cloud](https://github.com/Giser317/Pano2Cloud/tree/e16913b22509ef1851de31ba8e2bb1eb365b447f) sürümünün yalnızca küp projeksiyonu denendi. `check.py` yerel kopyanın modül özetini doğrular ve altı yöndeki yüzleri bellekte hesaplar. Kendi ters izdüşümümüzle orijinal geri dönüşün hatasını karşılaştırır. Görüntüyü veya modeli oyuna yazmaz. Depoda README içinde adı geçen LICENSE ve demo.sh bulunmadığından üçüncü taraf kodu dağıtıma eklenmedi.

## Tekrarlama

Yerel Python ortamında NumPy, OpenCV ve Pillow gerekir. Test için kullanma iznin olan 2:1 equirectangular panoramalar seç. Komutları proje kökünden çalıştır.

```sh
git clone https://github.com/Giser317/Pano2Cloud.git .local/references/Pano2Cloud
git -C .local/references/Pano2Cloud checkout e16913b22509ef1851de31ba8e2bb1eb365b447f
.venv/bin/python tools/panorama/check.py .local/????????-????-????-????-????????????.jpg
```

## Ölçüm

[Panoramax dizisi](https://api.panoramax.xyz/api/collections/b84e10b4-5612-41c9-ab5a-a87953dd1437), burakonder, 29 Mayıs 2026, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Üç görüntü aynı kavşak çevresinde yaklaşık 33 metrelik bir kesiti kapsar. Aşağıdaki her kayıt için assets.sd.href görüntüsü yerelde kimlik.jpg olarak kullanıldı.

| Panoramax kaydı | Orijinal dönüş | Düzeltilmiş dönüş |
|---|---:|---:|
| [2f2ce291-abae-42c6-b098-9395fc0eddd4](https://api.panoramax.xyz/api/collections/b84e10b4-5612-41c9-ab5a-a87953dd1437/items/2f2ce291-abae-42c6-b098-9395fc0eddd4) | 8,41 dB | 26,39 dB |
| [b56b7fed-0e14-48a4-8e0b-332f07e7e34b](https://api.panoramax.xyz/api/collections/b84e10b4-5612-41c9-ab5a-a87953dd1437/items/b56b7fed-0e14-48a4-8e0b-332f07e7e34b) | 8,66 dB | 26,99 dB |
| [e0117ce9-3806-41dc-8680-9482703d5355](https://api.panoramax.xyz/api/collections/b84e10b4-5612-41c9-ab5a-a87953dd1437/items/e0117ce9-3806-41dc-8680-9482703d5355) | 8,56 dB | 26,63 dB |

PSNR, 2048×1024 piksel kaynaktan 256 piksel kenarlı küp yüzlerine ve 1024×512 piksel panoramaya dönüşteki görüntü kaybını ölçer. Yüksek değer daha az kayıp gösterir. Bu ölçüm 3B konum, yükseklik veya cephe doğruluğu hakkında bilgi vermez. Projeksiyondan sonra derinlik, cephe maskeleri, kamera yönleri, çoklu görüntü eşleştirmesi, ölçek ve bağımsız geometri kontrolü gerekir.

## Diğer kaynaklar

[Mapillary sahil örneği](https://www.mapillary.com/app/?lat=41.108402199998&lng=30.6978676&z=17&pKey=311060433763507), boracasli, 10 Kasım 2020. Normal kamera görüntüsü. KartaView'daki 2019 örnekleri de düzlemsel. Bunların kapsamı ve çekim tarihleri mahalledeki güncel dükkânların tümünü doğrulamaya yetmiyor.

[Google yönergesi](https://about.google/brand-resource-center/products-and-services/geo-guidelines/#street-view) ve [Street View Insights kullanım kapsamı](https://developers.google.com/maps/documentation/street-view-insights/permitted-use-cases) incelendi. Oyunda yalnızca kullanıcının tıklamasıyla açılan [Google Maps URL'leri](https://developers.google.com/maps/documentation/urls/get-started) var. Konumlar oyun haritasından hesaplanır. Google görselleri ve işletme dizinleri kopyalanmaz.

## İncelenen örnekler

[BeamNG topluluk deneyi](https://www.reddit.com/r/BeamNG/comments/1srff4y/i_photo_scanned_my_town_from_google_street_view/) ve [şehir ölçeğinde Gaussian Splatting deneyi](https://www.reddit.com/r/GaussianSplatting/comments/1yphmv5/splatting_an_entire_city_with_google_street_view/) benzer görselleştirmeler sunuyor. Bu örneklerin hiçbiri Yalı için veri kapsamı, konumsal doğruluk veya yeniden kullanım izni sağlamıyor. X aramasında Yalı'da sınanabilecek ek bir uygulama doğrulanamadı. [OrthoFacade](https://github.com/louis-e/orthofacade) Mapillary panoraması, bina izi ve eşleşen kamera verisinin birlikte bulunduğu kesitler için başka bir aday.
