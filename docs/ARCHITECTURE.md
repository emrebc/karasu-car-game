# Çalışma düzeni

Vite ve TypeScript ile derlenen uygulama, Three.js WebGL 2 üzerinde çalışır. Dağıtımda sunucu API'si veya veri anahtarı gerekmez.

1. `world.ts` yerel verileri yükler. `city.ts` görünür hücreleri, çarpışma engellerini ve bina malzemelerini üretir.
2. `drive.ts` sabit 1/120 saniye adım kullanır. Ön ve arka aks kayması, dönüş momenti, fren, vites ve karoserin beş dairelik çarpışma yaklaşımı özgün TypeScript ile hesaplanır. Rapier kurulu, sürüş döngüsünde kullanılmıyor.
3. `navigation.ts` yol yakınlığı, mahalle sınırı ve kamera mesafesini çözer. `hud.ts` mini harita, hız ve devir göstergesini çizer. `src/map` altında model, vektör çizimi, dokunmatik ve fare hareketleri, arama ve ışınlanma onayı ayrı modüllerdedir.
4. `main.ts` simülasyonu, kamerayı, işleyicileri ve ekran boyutunu yönetir. `audio.ts` Web Audio osilatörleri ve filtreli gürültü ile motor ve yol sesini üretir.
5. `asset.ts` aynı veriyi statik sitenin göreli yollarından veya taşınabilir belgenin yerel Blob adreslerinden sağlar.
6. `car.ts` araç ve boya listesini yönetir. `garage.ts` ayrı bir önizleme sahnesi açar ve değişiklikte yeniden çizer. Seçim onaylandığında dingil mesafesi, tampon ve karoser ölçüleri, kamera ve çevre yansıması güncellenir. Araçların vites, motor sesi ve temel yol tutuş karakteri ortaktır.

## Üretim ortamı

`uv sync --python 3.12` GIS araçlarını kilitli sanal ortama kurar. Blender betiği `blender -b --factory-startup --python-exit-code 1 --python art/sail.py` ile yelkenlinin .blend ve GLB çıktılarını yeniler. Elle düzenlenmiş dosyaları önce ayrıca kaydet.

Codex için dokuz uzman rolü .codex/agents içindedir. Ana ajan görev dağıtımını üstlenir. Yeni bir çalışma kopyasında `bash tools/install-skills.sh` yerel Codex skill-installer aracını kullanır. Üçüncü taraf beceriler Git dışında tutulur.

Blender MCP komutu proje ayarlarında 2.7.0'a sabitlidir. Eklentinin otomatik sunucu açması bu makinede kapalı. Etkileşimli kullanım için Blender içindeki MCP for Blender panelinden yerel sunucuyu başlat. Eklenti Blender içinde kod çalıştırabilir. Normal oyun ve çevrimdışı dışa aktarım sunucu gerektirmez.
