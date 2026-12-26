---
name: karasu-visual-benchmark
description: Karasu sürüşünde görsel kalite, açılış, kare süresi veya kaplama belleğini iki sürüm arasında ölçerken kullan.
---

# Karasu görsel karşılaştırması

Eski tek dosyayı yeniden derlemeden önce ayrı bir yola kopyala. Her iki sürüm için `node tools/material-benchmark.mjs DOSYA ETIKET` ve `node tools/city-views.mjs DOSYA ETIKET` çalıştır. GPU ölçümlerini sırayla al. `node tools/material-compare.mjs ESKI YENI` ile kaydırmalı görünümü üret.

Konum, araç, yön, ayrıntı düzeyi ve hava ayarlarını doğrula. Cam tekrarını sokak görünümünde, gölgeleri Piri Reis’te, zemin keskinliğini kaputta incele. Hareketli trafik birebir örtüşmeyebilir. Hazır olma süresini, sürüş kare hızını, yüzde 95 kare süresini ve yüklenen doku baytlarını ayrı raporla. Shader hatası olan çekimi reddet.
