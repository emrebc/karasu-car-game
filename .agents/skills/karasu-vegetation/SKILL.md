---
name: karasu-vegetation
description: Karasu ağaçları, atlas yaprakları, refüj otları veya çayır dokularını değiştirirken kullan.
---

# Karasu bitki örtüsü

`src/plants.ts` içinde dal atlasının UV kenarlarını ve uzakta yaprak örtücülüğünü denetle. KTX2 renk haritası alfa içerir. JPEG yedeğinde maske ayrıdır.

`src/median-grass.ts` kökleri refüj üçgenlerinden örnekler. Sabit tohum, örneklenmiş geometri ve mesafe geçişini koru. Ekonomik modda çim grubunu gizle. Ağaç tabanı temasını `src/ground-light.ts` üzerinden yüzeye uygula. Yüksekliği sabit gölge plakası çimde gövdeyi kesebilir. Piri Reis, Lozan ve sahil karelerinde kökleri, silueti ve hareketli kenarları karşılaştır.

`src/meadow.ts` 112 m genişliğinde hareketli bir maske tutar. Kökleri dünya koordinatlarında üret. Maskeyi 16 m ileri taşıyıp örtüşen bölgedeki kökleri karşılaştır. Örnekleme alanını değiştirirsen son görünürlük mesafesini yarı genişlik eksi yarım adımdan kısa tut. Kum, deniz ve bina dışlama maskelerini yeni bitki türüne de uygula.
