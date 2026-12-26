import type { Building, Road, Place } from '../world'
import { gate66, teachersSource } from '../site66.ts'
import { inside, streets } from '../navigation.ts'

export type Point = [number, number]
export type XY = { x: number; z: number }
export type Spot = XY & { name: string; building?: Building; place?: Place; road?: Road }
export type Entry = { title: string; info: string; spot?: Spot; key: string; sourceURL?: string }
export const clean = (name: string) =>
  name
    .toLocaleLowerCase('tr-TR')
    .replaceAll('ı', 'i')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[.\s'-]+/g, ' ')
    .trim()
const roadKey = (r: string) => clean(r).replace(/ (sokak|caddesi|cd|sk)$/, '')
const pretty = (s: string) =>
  s.toLocaleLowerCase('tr-TR').replace(/(^| )\p{L}/gu, (c) => c.toLocaleUpperCase('tr-TR'))
export function placeOrigin(p: Place) {
  if (p.source === teachersSource) return 'Yerleşke doğrulandı · Giriş tahmini'
  const source = p.source?.split(':')[0]
  const label =
    source === 'osm'
      ? 'OpenStreetMap'
      : source === 'meb'
        ? 'MEB'
        : source === 'turcev'
          ? 'TÜRÇEV'
          : source === 'overture'
            ? 'Overture'
            : 'Yerel kayıt'
  return [label, p.warning, p.approximate ? 'Yaklaşık konum' : p.evidenceURL ? 'Bina eşleşmesi' : '']
    .filter(Boolean)
    .join(' · ')
}
export function directory(
  roads: Road[],
  buildings: Building[],
  places: Place[],
  registry: string[],
  companies: { name: string; address: string; source: string }[] = [],
) {
  const entries: Entry[] = []
  function add(title: string, info: string, spot?: Spot, extras = '') {
    entries.push({ title, info, spot, key: clean(title + ' ' + extras) })
  }
  const indexed = new Map<number | undefined, Building>(buildings.map((b) => [b.id, b]))
  const linked = new Map<number, Place[]>()
  const categories: Record<string, string> = {
    supermarket: 'Market',
    convenience: 'Bakkal market',
    cafe: 'Kafe',
    pharmacy: 'Eczane',
    restaurant: 'Restoran',
    fast_food: 'Hızlı yemek',
    school: 'Okul',
    harbour: 'Liman',
    fuel: 'Akaryakıt',
    guest_house: 'Pansiyon',
    hotel: 'Otel',
    bakery: 'Fırın',
    hairdresser: 'Kuaför',
    car_repair: 'Oto tamir',
    bank: 'Banka',
    estate_agent: 'Emlak',
    atm: 'ATM',
    pet: 'Evcil hayvan',
    furniture: 'Mobilya',
    computer: 'Bilgisayar',
    tattoo: 'Dövme stüdyosu',
    butcher: 'Kasap',
    building_or_construction_service: 'İnşaat',
    beach: 'Plaj',
    residential: 'Konut',
    shopping_mall: 'Çarşı',
  }
  const pois: Spot[] = places.map((p) => {
    const building = p.buildingId != null ? indexed.get(p.buildingId) : undefined
    if (p.buildingId != null) linked.set(p.buildingId, [...(linked.get(p.buildingId) || []), p])
    const spot = { x: p.x, z: p.z, name: p.name, place: p, building }
    const origin = placeOrigin(p)
    const category = categories[p.kind]
    add(
      p.name,
      [category, origin, p.address].filter(Boolean).join(' · '),
      spot,
      [p.address, category].filter(Boolean).join(' '),
    )
    return spot
  })
  for (const b of buildings) {
    const address = b.addresses?.join(', ')
    if (!b.name && !address) continue
    if (
      b.id != null &&
      linked.get(b.id)?.some((p) => p.name === b.name && (!address || p.address === address))
    )
      continue
    const [x, z] = b.points.reduce(
      ([x, z], [u, v]) => [x + u / b.points.length, z + v / b.points.length],
      [0, 0],
    )
    const name = b.name || address!
    add(name, b.name && address ? address : 'Bina', { x, z, name, building: b }, address)
  }
  const names = new Map<string, { road: Road; len: number; pos: XY }>()
  for (const road of roads) {
    if (!road.name) continue
    const key = roadKey(road.name)
    let len = 0
    const parts = road.points.slice(1).map(([u, v], i) => {
      const [x, z] = road.points[i],
        before = len
      len += Math.hypot(x - u, z - v)
      return { x, z, u, v, before, end: len }
    })
    if (len <= (names.get(key)?.len ?? 0)) continue
    const part = parts.find((p) => p.end >= len / 2)!
    const t = (len / 2 - part.before) / (part.end - part.before)
    names.set(key, {
      road,
      len,
      pos: { x: part.x + (part.u - part.x) * t, z: part.z + (part.v - part.z) * t },
    })
  }
  for (const { road, pos } of names.values())
    add(road.name, 'Yol · Yalı Mahallesi', { ...pos, name: road.name, road })
  for (const raw of registry)
    if (!names.has(roadKey(raw)))
      add(pretty(raw) + (/^\d/.test(raw) ? '. Sokak' : ''), 'Belediye kaydı · Konumu doğrulanmadı')
  for (const { name, address, source } of companies) {
    entries.push({
      title: name,
      info: address + ' · Konum doğrulanmadı',
      key: clean(name + ' ' + address + ' SATSO'),
      sourceURL: source,
    })
  }
  function find(query: string) {
    const q = clean(query)
    const words = q.split(' ')
    const rank = (e: Entry) => (e.key === q ? 0 : e.key.startsWith(q + ' ') ? 1 : e.key.startsWith(q) ? 2 : 3)
    return entries
      .filter((e) => words.every((w) => e.key.includes(w)))
      .sort(
        (a, b) =>
          rank(a) - rank(b) ||
          Number(!a.spot) - Number(!b.spot) ||
          a.title.localeCompare(b.title, 'tr', { numeric: true }),
      )
  }
  return { pois, find, linked }
}

// A road can run along either side of the district boundary. Only if
// its centreline projection is unusable, try an in-bounds point on the
// same named road, or within walking distance of the selected place.
export function landing(
  s: Spot,
  yaw: number,
  near: ReturnType<typeof streets>,
  roads: Road[],
  valid: (x: number, z: number) => boolean,
) {
  let p = near(s.x, s.z, yaw)
  if (s.place?.source === teachersSource) {
    const road = near(gate66.x, gate66.z, yaw)
    if (road.roadId === 214782187 && valid(road.x, road.z))
      return { ...road, distance: Math.hypot(s.x - road.x, s.z - road.z) }
  }
  if (s.building?.id === 997646850) {
    const plaj = roads.filter((r) => r.name === 'Plaj Caddesi')
    if (plaj.length) {
      const front = streets(plaj)(229, 1038, yaw)
      if (front.distance < 24 && valid(front.x, front.z))
        return { ...front, distance: Math.hypot(s.x - front.x, s.z - front.z) }
    }
  }
  // Pull up near the hotel corner so the chase camera clears the opposite tree.
  if (s.building?.id === 942466046) {
    const approach = near(66.6, 47.4, yaw)
    if (approach.name === '104. Sokak' && valid(approach.x, approach.z)) {
      return { ...approach, distance: Math.hypot(s.x - approach.x, s.z - approach.z) }
    }
  }
  // The centroid is closer to an unnamed side street than the documented
  // office entrance. Keep the pin on the building, land on the road in front.
  if (s.building?.id === 1308588666) {
    const avenue = roads.filter((r) => r.name === 'Doğu Karadeniz Caddesi')
    if (avenue.length) {
      const entrance = streets(avenue)(s.x, s.z, yaw)
      if (entrance.distance < 28 && valid(entrance.x, entrance.z)) return entrance
    }
  }
  if (s.road && p.name !== s.name) p = streets([s.road])(s.x, s.z, yaw)
  if (!s.road && p.distance > 85) return
  if (valid(p.x, p.z)) return p
  let best: typeof p | undefined
  for (const r of roads) {
    if (s.road && r.name !== s.name) continue
    for (let i = 1; i < r.points.length; i++) {
      const [a, b] = r.points[i - 1],
        [c, d] = r.points[i]
      const dx = c - a,
        dz = d - b,
        len = Math.hypot(dx, dz)
      if (len < 0.1 || Math.hypot(a - s.x, b - s.z) > len + (best?.distance ?? (s.road ? Infinity : 85)))
        continue
      const angle = Math.atan2(-dx, -dz)
      const direction = !r.oneway && Math.cos(angle - yaw) < 0 ? -1 : 1
      const steps = Math.ceil(len / 2)
      for (let j = 0; j < steps; j++) {
        const t = (j + 0.5) / steps,
          x = a + dx * t,
          z = b + dz * t
        const distance = Math.hypot(x - s.x, z - s.z)
        if (distance >= (best?.distance ?? (s.road ? Infinity : 85))) continue
        if (
          !valid(x, z) ||
          !valid(x + (direction * 6 * dx) / len, z + (direction * 6 * dz) / len) ||
          !valid(x - (direction * 3 * dx) / len, z - (direction * 3 * dz) / len)
        )
          continue
        best = {
          x,
          z,
          yaw: angle + (direction < 0 ? Math.PI : 0),
          oneway: !!r.oneway,
          roadId: r.id,
          name: r.name || 'Yalı Mahallesi',
          distance,
          onRoad: true,
        }
      }
    }
  }
  return best
}

// Coordinates are local metres, canvas interaction uses CSS pixels at all DPRs.
export class MapView {
  x = -75
  z = 255
  zoom = 1
  width = 1
  height = 1
  get scale() {
    return Math.min(this.width / 5250, this.height / 2870) * this.zoom
  }
  project(x: number, z: number): Point {
    return [(x - this.x) * this.scale + this.width / 2, (z - this.z) * this.scale + this.height / 2]
  }
  unproject(a: number, b: number): XY {
    return { x: this.x + (a - this.width / 2) / this.scale, z: this.z + (b - this.height / 2) / this.scale }
  }
  clamp() {
    const limit = (value: number, center: number, extent: number, view: number) => {
      const d = Math.max(0, extent / 2 - view / (2 * this.scale))
      return Math.max(center - d, Math.min(center + d, value))
    }
    this.x = limit(this.x, -75, 5250, this.width)
    this.z = limit(this.z, 255, 3750, this.height)
  }
  move(dx: number, dy: number) {
    this.x -= dx / this.scale
    this.z -= dy / this.scale
    this.clamp()
  }
  focus({ x, z }: XY, zoom: number) {
    this.x = x
    this.z = z
    this.zoom = Math.min(64, Math.max(1, zoom))
    this.clamp()
  }
  fit() {
    this.focus({ x: -75, z: 255 }, 1)
  }
  magnify(factor: number, a = this.width / 2, b = this.height / 2) {
    const p = this.unproject(a, b)
    this.zoom = Math.min(64, Math.max(1, this.zoom * factor))
    const next = this.unproject(a, b)
    this.x += p.x - next.x
    this.z += p.z - next.z
    this.clamp()
  }
}
export function footprintAt(buildings: Building[], p: XY) {
  return buildings.find((b) => inside(p.x, p.z, b.points))
}

export function coordinate({ x, z }: XY) {
  return (41.11 - z / 111063).toFixed(6) + ',' + (30.69 + x / 83995).toFixed(6)
}
export function googleSearch(query: string) {
  return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(query)
}
export function panorama(road: XY, target?: XY) {
  const url = new URL('https://www.google.com/maps/@')
  url.searchParams.set('api', '1')
  url.searchParams.set('map_action', 'pano')
  url.searchParams.set('viewpoint', coordinate(road))
  if (target && Math.hypot(target.x - road.x, target.z - road.z) > 3)
    url.searchParams.set(
      'heading',
      String(Math.round((Math.atan2(target.x - road.x, road.z - target.z) * 180) / Math.PI)),
    )
  return url.href
}
