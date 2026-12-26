import type { Road } from './world.ts'

// Karasu Belediyesi, Yalı Mahallesi, cadde/sokak listesi (.local/cadde.json).
// https://www.turkiye.gov.tr/karasu-belediyesi-arsa-rayic-degeri-sorgulama-v2
// Belediye listesi adları doğrular. Yol kimlikleri yerel eşleştirmedir.
// Barbaros ve Ankara caddeleri arasındaki kavşaklar ile etiket yönü
// https://www.google.com/maps/@41.103157,30.7003578,17z?hl=tr üzerinde kontrol edildi.
// Ek kontroller: https://www.haritamap.com/yer/227-sokak-karasu ve
// https://www.haritamap.com/yer/233-sokak-karasu. Geometri mevcut OSM verisidir.
const numbers = new Map<number, number>([
  // The northern frontage of the two confirmed rows. See docs/66-EVLER.md.
  [214781996, 174],
  // Barbaros Cd. → 224 → 234 → Ankara Cd.
  [1568725725, 223],
  [215072670, 223],
  [1568788278, 223],
  [997240285, 224],
  [996692217, 225],
  [214781982, 226],
  [214782214, 227],
  [997240255, 228],
  [214782165, 229],
  [214782172, 230],
  [214782079, 232],
  [214782219, 233],
  // 226 ve 223 kesişimlerinden sonra 668157890 zaten 234. Sokak adını taşıyor.
  [215072757, 234],
  [690336365, 234],
  [214782206, 237],
])

export function labelRoad(road: Road): Road {
  const number = numbers.get(road.id)
  if (road.name || !number) return road
  return { ...road, name: number + '. Sokak', nameSource: 'local:' + number }
}
