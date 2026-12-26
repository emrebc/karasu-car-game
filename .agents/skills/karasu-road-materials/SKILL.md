---
name: karasu-road-materials
description: Karasu oyununda asfalt, şerit, bordür, yaya rampası veya ıslak yol kaplamasını değiştirirken kullan.
---

# Karasu yol malzemeleri

`src/world.ts` içindeki kaplama ölçeğini ve `src/ground-light.ts` içindeki UV dönüşümünü birlikte oku. Aynı koordinatları yolun rengine, normaline ve pürüzlülüğüne uygula. Haritanın dışındaki yolla fazı koru. Boya ve rögar ayrıntıları için `src/road-detail.ts` katmanını kullan.

Kuru zeminde güneş yönünde şeritlerin okunmasını, yağmurda derzlerin yansıma altında kalmasını kontrol et. `src/reflections.ts` içinde yol ve kaldırımı ayrı değerlendir. Görsel değişiklikte fizik ve bordür yüksekliğini sabit tut. Açık, yağmurlu, kaput ve Plaj Caddesi karelerini karşılaştır.
