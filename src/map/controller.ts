import type { createWorld } from '../world'
import type { Drive } from '../drive'
import { streets } from '../navigation'
import {
  directory,
  landing,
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
  const distance = (pt: { x: number; z: number }) => Math.hypot(pt.x - car.x, pt.z - car.z)
  const metres = (d: number) =>
    d < 1000 ? Math.round(d) + ' m' : (d / 1000).toLocaleString('tr', { maximumFractionDigits: 1 }) + ' km'
  for (const key of ['Buildings', 'Places', 'Streets'] as const) {
    const button = get('toggle' + key)
    button.onclick = () => {
      renderer.layers[key] = !renderer.layers[key]
      button.setAttribute('aria-pressed', String(renderer.layers[key]))
      full()
    }
  }
  function full() {
    if (!menu.open || !menu.classList.contains('atlas')) return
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
    get('mapDock').scrollTop = 0
    for (const item of get('nearby').querySelectorAll('button'))
      item.setAttribute('aria-current', String(item.dataset.name === s?.name))

    get('location').textContent = p ? 'SEÇİLEN KONUM' : invalid ? 'KONUM SEÇİMİ' : 'KARASU  /  SAKARYA'
    get('distance').textContent = p ? metres(distance(s ?? p)) + ' · kuş uçuşu' : ''
    get('external').hidden = invalid && !s
    get('street').textContent = p
      ? s?.name || roadName(p)
      : invalid
        ? 'Burada uygun bir yol yok'
        : 'Yalı Mahallesi'
    const notes: string[] = []
    if (s && !s.road) {
      const b = s.building
      if (s.place) notes.push(s.place.approximate ? 'Overture · Yaklaşık konum' : 'OpenStreetMap')
      if (b)
        notes.push(
          (b.source === 'Microsoft' ? 'Uydu tespiti' : 'OSM bina izi') +
            ' · ' +
            (b.levels
              ? (b.levelsSource === 'Mapillary:visual'
                  ? 'Fotoğraftan tahmin '
                  : b.levelsSource && !/osm/i.test(b.levelsSource)
                    ? 'Tahmini '
                    : '') +
                b.levels +
                ' kat'
              : (b.heightSource === 'GBHM' ? 'Uydu tahmini ' : b.estimated ? 'Taban alanından tahmin ' : '') +
                Math.round(b.height) +
                ' m'),
        )
      if (b?.roofColorSource === 'Sentinel-2:estimate') notes.push('Çatı rengi · Sentinel-2 tahmini')
      if (b?.colorSource?.includes('visual')) notes.push('Cephe · Fotoğraftan tahmin')
      if (s.place?.address) notes.push(s.place.address)
      if (!s.place && b?.addresses?.length && b.name) notes.push(b.addresses.join(', '))
      if (p) notes.push(roadName(p) + ' · Hedefe ' + metres(p.distance))
    }
    if (p && (!s || s.road)) {
      const road = s?.road ?? world.roads.find((r) => r.id === p.roadId)
      if (road) {
        notes.push(
          [
            road.widthEstimated === false ? 'Genişlik' : 'Tahmini genişlik',
            road.width.toLocaleString('tr', { maximumFractionDigits: 1 }),
            'm',
          ].join(' ') + (road.oneway ? ' · Tek yön' : ''),
        )
      }
    }
    get('mapDetails').textContent = notes.join('\n')
    get('hint').textContent = p
      ? 'Bu noktaya ışınlanmak istiyor musun?'
      : invalid
        ? 'Mahalle sınırları içindeki bir yola dokun.'
        : 'Işınlanmak için haritadan bir yol seç veya bir yer ara.'
    mapLink.href = googleSearch(coordinate(s ?? p ?? car))
    panoLink.href = panorama(p ?? car, s)
    full()
  }
  function locate(s: Spot) {
    const p = landing(s, car.yaw, near, world.roads, valid)
    if (s.road && p) {
      s = { ...s, x: p.x, z: p.z, road: world.roads.find((r) => r.id === p.roadId) ?? s.road }
      view.focus(s, view.zoom)
    }
    choose(p, s, !p)
    if (!p) {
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
    const building =
      renderer.layers.Buildings && view.scale > 0.6 ? footprintAt(world.buildings, pos) : undefined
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
    view.focus(s, Math.max(s.road ? 5 : 9, (s.road ? 1.1 : 2.1) / (view.scale / view.zoom)))
    locate(s)
    canvas.focus({ preventScroll: true })
  }
  const filters: Record<string, RegExp> = {
    shop: /supermarket|market|convenience|grocery|bakkal|migros|a101|şok|bim/i,
    food: /bakery|fast_food|restaurant|cafe|pastry|lokanta|kafe|fırın|pastane/i,
    site: /site(si|leri)|konutları/i,
  }
  let category = 'all'
  function nearby() {
    const list = get('nearby')
    list.replaceChildren()
    const names = new Set<string>()
    const local = index.pois
      .filter(
        (p) =>
          !filters[category] || filters[category].test(p.place!.kind + ' ' + p.name.toLocaleLowerCase('tr')),
      )
      .sort((a, b) => distance(a) - distance(b))
    for (const point of local) {
      if (names.has(point.name)) continue
      names.add(point.name)
      const item = document.createElement('button')
      item.innerHTML =
        '<svg viewBox="0 0 24 24"><path d="M19 10c0 5-7 12-7 12S5 15 5 10a7 7 0 1114 0Z"/><circle cx="12" cy="10" r="2.4"/></svg><span></span><small></small>'
      item.querySelector('span')!.textContent = (point.place?.approximate ? '≈ ' : '') + point.name
      item.dataset.name = point.name
      item.title = point.name + (point.place?.approximate ? ' · Yaklaşık konum' : '')
      item.querySelector('small')!.textContent = metres(distance(point))
      item.onclick = () => {
        query.value = point.name
        show(point)
      }
      list.append(item)
      if (names.size === 12) break
    }
    if (!names.size) list.textContent = 'Kayıtlı yer bulunamadı.'
  }
  const filtersUI = get('categories').querySelectorAll('button')
  filtersUI.forEach(
    (button) =>
      (button.onclick = () => {
        category = button.dataset.kind!
        filtersUI.forEach((b) => b.setAttribute('aria-pressed', String(b === button)))
        nearby()
      }),
  )
  function cancel() {
    if (!results.hidden) {
      closeResults()
      return true
    }
    if (!pending && !spot) return false
    query.value = ''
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
    view.focus(car, Math.max(8, view.zoom, 1.5 / (view.scale / view.zoom)))
    choose()
  }
  new ResizeObserver(full).observe(canvas)
  function openMap() {
    clearPointers()
    nearby()
    view.fit()
    query.value = ''
    choose()
    canvas.focus({ preventScroll: true })
  }
  return { full, cancel, openMap }
}
