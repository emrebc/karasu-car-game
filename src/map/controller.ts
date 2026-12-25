import type { createWorld } from '../world'
import type { Drive } from '../drive'
import { streets } from '../navigation'
import {
  directory,
  footprintAt,
  MapView,
  panorama,
  googleSearch,
  coordinate,
  type Spot,
  type Entry,
} from './model'
import registry from './directory.json'
import { mapRenderer } from './render'
import { gestures } from './input'

type Finder = ReturnType<typeof streets>
type Target = ReturnType<Finder>
export function createMap(
  world: ReturnType<typeof createWorld>,
  car: Drive,
  near: Finder,
  valid: (x: number, z: number) => boolean,
  travel: (p: Target) => void,
) {
  const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
  const menu = get<HTMLDialogElement>('menu'),
    canvas = get<HTMLCanvasElement>('full')
  const query = get<HTMLInputElement>('mapSearch'),
    results = get('mapResults')
  const mapLink = get<HTMLAnchorElement>('googleMaps'),
    panoLink = get<HTMLAnchorElement>('streetView')
  const named = streets(world.roads.filter((r) => r.name))
  const view = new MapView()
  const index = directory(world.roads, world.buildings, world.places, registry)
  const renderer = mapRenderer(canvas, world, view, index.pois)
  let pending: Target | undefined, spot: Spot | undefined
  let frame = 0
  function full() {
    if (!menu.open) return
    renderer.draw(car, pending, spot)
    get<HTMLButtonElement>('zoomIn').disabled = view.zoom >= 64
    get<HTMLButtonElement>('zoomOut').disabled = view.zoom <= 1
  }
  function schedule() {
    if (!frame)
      frame = requestAnimationFrame(() => {
        frame = 0
        full()
      })
  }
  function roadName(p: Target) {
    if (p.name !== 'Yalı Mahallesi') return p.name
    const closest = named(p.x, p.z)
    return 'Adı kayıtlı değil · ' + closest.name + ' (' + Math.round(closest.distance) + ' m)'
  }
  function closeResults() {
    results.hidden = true
    query.setAttribute('aria-expanded', 'false')
  }
  function choose(p?: Target, s?: Spot, invalid = false) {
    pending = p
    spot = s
    closeResults()
    get('actions').hidden = !p
    get('location').textContent = p ? 'SEÇİLEN KONUM' : 'YALI MAHALLESİ'
    get('street').textContent = p
      ? s?.name || roadName(p)
      : invalid
        ? 'Burada uygun bir yol yok'
        : 'Haritadan bir yol seç'
    const notes: string[] = []
    if (p && s && !s.road) {
      const b = s.building
      if (s.place) notes.push(s.place.approximate ? 'Overture · Yaklaşık konum' : 'OpenStreetMap')
      if (b)
        notes.push(
          (b.source === 'Microsoft' ? 'Uydu tespiti' : 'OSM bina izi') +
            ' · ' +
            (b.levels
              ? b.levels + ' kat'
              : (b.heightSource === 'GBHM' ? 'Uydu tahmini ' : b.estimated ? 'Taban alanından tahmin ' : '') +
                Math.round(b.height) +
                ' m'),
        )
      if (s.place?.address) notes.push(s.place.address)
      if (!s.place && b?.addresses?.length && b.name) notes.push(b.addresses.join(', '))
      notes.push(roadName(p) + ' · ' + Math.round(p.distance) + ' m uzakta')
    }
    get('mapDetails').textContent = notes.join(' / ')
    get('hint').textContent = p
      ? 'Bu noktaya ışınlanmak istiyor musun?'
      : invalid
        ? 'Mahalle sınırları içindeki bir yola dokun.'
        : 'Yakınlaştır, sürükle veya adla ara.'
    mapLink.href = googleSearch(coordinate(s ?? p ?? car))
    panoLink.href = panorama(p ?? car, s)
    full()
  }
  function locate(s: Spot) {
    const p = near(s.x, s.z, car.yaw)
    if (s.road && p.name !== s.name) Object.assign(p, streets([s.road])(s.x, s.z, car.yaw))
    const ok = p.distance <= 85 && valid(p.x, p.z)
    choose(ok ? p : undefined, s, !ok)
    if (!ok) {
      get('street').textContent = s.name
      get('hint').textContent = 'Yakınında uygun bir yol bulunamadı.'
      panoLink.href = panorama(s)
    }
  }
  function pick(a: number, b: number) {
    query.value = ''
    const pos = view.unproject(a, b)
    const poi = renderer.hit(a, b)
    if (poi) {
      locate(poi)
      return
    }
    if (!valid(pos.x, pos.z)) {
      choose(undefined, undefined, true)
      return
    }
    const building = view.scale > 0.6 ? footprintAt(world.buildings, pos) : undefined
    if (building) {
      const links = building.id != null ? index.linked.get(building.id) : undefined
      locate({
        ...pos,
        building,
        name:
          building.name ||
          building.addresses?.[0] ||
          links?.map((l) => l.name).join(' · ') ||
          'Bina · Adı kayıtlı değil',
      })
      return
    }
    const p = near(pos.x, pos.z, car.yaw)
    if (!valid(p.x, p.z) || p.distance > Math.min(85, Math.max(9, 16 / view.scale)))
      choose(undefined, undefined, true)
    else choose(p)
  }
  const clearPointers = gestures(canvas, view, schedule, pick)
  const show = (s: Spot) => {
    view.focus(s, s.road ? 8 : 16)
    locate(s)
    canvas.focus({ preventScroll: true })
  }
  function cancel() {
    if (!results.hidden) {
      closeResults()
      return true
    }
    if (!pending && !spot) return false
    choose()
    return true
  }
  function entryButton(e: Entry) {
    const link = e.spot ? document.createElement('button') : document.createElement('a')
    const label = document.createElement('span'),
      info = document.createElement('small')
    label.textContent = e.title
    info.textContent = e.info
    link.append(label, info)
    if (link instanceof HTMLAnchorElement) {
      link.href = googleSearch(e.title + ', Yalı Mahallesi, Karasu, Sakarya')
      link.target = '_blank'
      link.rel = 'noopener noreferrer'
      info.textContent += ' · Google Haritalar ↗'
    } else
      link.onclick = () => {
        query.value = e.title
        show(e.spot!)
      }
    return link
  }
  function search() {
    const text = query.value.trim()
    if (!text) {
      closeResults()
      return
    }
    results.replaceChildren()
    const values = index.find(text)
    for (const entry of values.slice(0, 40)) results.append(entryButton(entry))
    if (!values.length)
      results.append(entryButton({ title: text, key: text, info: 'Yerel kayıtlarda bulunamadı' }))
    results.hidden = false
    results.scrollTop = 0
    query.setAttribute('aria-expanded', 'true')
  }
  query.oninput = () => {
    if (pending || spot) choose()
    search()
  }
  query.onfocus = search
  query.onkeydown = (e) => {
    if (e.isComposing) return
    if (e.key === 'ArrowDown' || e.key === 'Enter') {
      e.preventDefault()
      const first = results.firstElementChild as HTMLElement | null
      if (results.hidden) search()
      else if (e.key === 'Enter' && first instanceof HTMLButtonElement) first.click()
      else first?.focus()
    }
  }
  results.onkeydown = (e) => {
    const target = e.target as HTMLElement
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault()
      const next = e.key === 'ArrowUp' ? target.previousElementSibling : target.nextElementSibling
      ;((next ?? query) as HTMLElement).focus()
    }
  }
  menu.addEventListener('pointerdown', (e) => {
    if (!(e.target as Element).closest('#searchBox')) closeResults()
  })
  get('confirmTravel').onclick = () => {
    if (pending) travel(pending)
  }
  get('cancelTravel').onclick = () => {
    query.value = ''
    choose()
  }
  get('zoomIn').onclick = () => {
    view.magnify(1.6)
    full()
  }
  get('zoomOut').onclick = () => {
    view.magnify(1 / 1.6)
    full()
  }
  get('fitMap').onclick = () => {
    view.fit()
    full()
  }
  get('locateCar').onclick = () => {
    query.value = ''
    view.focus(car, Math.max(8, view.zoom))
    choose()
  }
  function expand(active: boolean) {
    menu.classList.toggle('atlas', active)
    get('expandMap').textContent = active ? 'Menü' : 'Büyüt'
    get('expandMap').setAttribute('aria-pressed', String(active))
    full()
  }
  get('expandMap').onclick = () => expand(!menu.classList.contains('atlas'))
  get('mapClose').onclick = () => menu.close()
  new ResizeObserver(full).observe(canvas)
  function openMap(expanded = false) {
    clearPointers()
    view.fit()
    query.value = ''
    expand(expanded)
    choose()
    if (expanded) canvas.focus({ preventScroll: true })
  }
  return { full, cancel, openMap }
}
