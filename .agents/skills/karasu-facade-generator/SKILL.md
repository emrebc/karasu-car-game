---
name: karasu-facade-generator
description: Karasu konutlarının pencere, balkon, çatı, vitrin ve kaplama çeşitliliğini artırırken veya cephe tekrarını incelerken kullan.
---

# Karasu cepheleri

Önce `src/city-profiles.ts`, `src/neighbourhood.ts`, `src/shop-entries.ts` ve özel bina eşleştirmelerini kontrol et. Bilinen renk, kat ve profili koru. Belgesiz konutların tasarımını `src/architecture.ts` ile bir kez belirle. Aynı kararı tüm detay düzeyleri, giriş yolu ve bahçede kullan.

`src/city.ts` içindeki `facade` koordinatlarını kullanarak kaldırım açıklığını koru. 64–67 yüzeyleri için `src/wall-cladding.ts`, iç mekânlar için `src/window-depth.ts` kullan. Tabela veya işletme uydurma. `tests/architecture.test.mjs` ve `tools/city-views.mjs` ile komşu bina tekrarını ve pencere oranlarını denetle.
