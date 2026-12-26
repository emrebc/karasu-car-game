---
name: karasu-texture-pipeline
description: Karasu ortamı için taranmış PBR malzemelerini KTX2 olarak üretirken, sıkıştırırken veya taşınabilir pakete eklerken kullan.
---

# Karasu doku üretimi

`art/materials/scans.json` içine lisansı denetlenmiş kaynak URL ve SHA-256 değerini ekle. `public/NOTICE.txt` atfını güncelle. `docs/MATERIALS.md` ile araç kurulumunu kontrol et. Örneğin `npm run materials -- asphalt` seçilen taramayı yeniden üretir. Kaynak indirmeyi derleme aracıyla sınırla.

Renk sRGB, normal RG ve pürüzlülük B doğrusal olmalı. `src/materials.ts` kütüphanesi ve `tools/portable.mjs` paketini birlikte doğrula. `npm test` sonrasında KTX2, kompakt zincir ve JPEG yedeğini çevrimdışı dene. Yüklenen miplerin boyutunu toplam ekran kartı belleği olarak raporlama.
