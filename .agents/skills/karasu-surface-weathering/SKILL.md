---
name: karasu-surface-weathering
description: Karasu yüzeylerine nem, toz, aşınma, akıntı, kum veya yaşlanma etkisi eklerken kullan.
---

# Karasu yüzey aşınması

Dünya koordinatlarında geniş renk değişimini, yüzeye bağlı mikro ayrıntıyı ve geçici hava etkisini ayrı tut. `src/materials.ts` içindeki doğrusal wear kanallarını ve `src/ground-light.ts` temas alanını incele. Temas alanının kenarındaki yumuşak sönümü koru.

`src/surface-detail.ts` tarafından işlenen normal ve pürüzlülüğü tek örnekten al. Shader eklerken önceki onBeforeCompile zincirini ve program anahtarını koru. Kıyıda `src/surf.ts` içindeki dalga çizgisi, kabartma ve ıslaklığı aynı koordinatlara bağla. Açık, yağmurlu ve yağmur sonrası hallerde güneş parlamasını kontrol et. Paketi yenileyip `npm run verify:shaders` çalıştır.
